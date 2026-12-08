import { inheritedPageSize } from '../../utils/pageSize';
import { importProject } from '../../utils/projectFile';
import React, { useCallback } from 'react';
import { loadPdfJs } from '../../utils/pdfjsLoader';
import type { AnnotationItem, LessonDocument, LessonPage, PageTemplate } from '../../types/lesson';
import { PAGE_WIDTH } from '../../utils/pageBasics';
import { uid } from '../../utils/geometry';
import { saveActiveDocumentLocal, saveArchiveBackupLocal } from '../../utils/localDocStore';
import type { AppStateApi } from './useAppState';
import type { ViewerSetupApi } from './useViewerSetup';
import type { DocumentPersistenceApi } from './useDocumentPersistence';

/** Apertura e chiusura documenti, nuovi fogli, inserimento ed eliminazione di pagine, segnalibri. */
export function useDocumentManagement(deps: AppStateApi & ViewerSetupApi & DocumentPersistenceApi) {
  const {
    addPageTemplate,
    computeFitZoom,
    docRef,
    saveToArchive,
    setActivePageIndex,
    setBookmarkModalState,
    setDoc,
    setHomeRefreshSignal,
    setImportBusy,
    setImportStatus,
    setIsProjectionMode,
    setLastRecognizedShape,
    setLatexModalState,
    setMobileMenuOpen,
    setPdfDocProxy,
    setRecovery,
    setRedoStack,
    setSaveError,
    setSearchOpen,
    setSearchQuery,
    setSelectedAnnotationIds,
    setThumbnailsModalOpen,
    setUndoStack,
    setWritingOptionsOpen,
    setZoom,
    showToast,
    viewportRef,
  } = deps;


  // Return cleanly to the startup Home screen without deleting recent private documents
  const handleCloseDocument = useCallback(() => {
    const current = docRef.current;
    if (current) {
      void saveActiveDocumentLocal(current).catch(() => setSaveError(true));
      void saveArchiveBackupLocal(current, false).catch(() => showToast("Archivio locale: salvataggio non riuscito."));
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    setIsProjectionMode(false);
    setSearchOpen(false);
    setSearchQuery('');
    setMobileMenuOpen(false);
    setWritingOptionsOpen(false);
    setThumbnailsModalOpen(false);
    setLatexModalState({ open: false, editingAnn: null });
    setBookmarkModalState(null);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedAnnotationIds([]);
    setLastRecognizedShape(null);
    setPdfDocProxy(null);
    setActivePageIndex(0);
    setDoc(null);
    setHomeRefreshSignal((s) => s + 1);
  }, [showToast]);

  // Open a local PDF file (from file picker or Home drag-and-drop)
  const loadPdfFile = useCallback(
    async (file: File) => {
      setImportBusy(true);
      setImportStatus(`Apertura: ${file.name}…`);
      let task: { promise: Promise<any>; destroy: () => Promise<void> } | undefined;
      let timer: number | undefined;
      try {
        if (/\.leopen$/i.test(file.name)) {
          const restored = await importProject(file);
          setUndoStack([]); setRedoStack([]); setSelectedAnnotationIds([]); setLastRecognizedShape(null); setActivePageIndex(0); setDoc(restored); setRecovery(null);
          void saveToArchive(restored, true); setImportStatus(null); return;
        }
        const buffer = await file.arrayBuffer();
        
        const pdfjsLib = await loadPdfJs();
        task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const proxy = await Promise.race([task.promise, new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error('PDF.js non risponde entro 45 secondi')), 45000); })]);
        window.clearTimeout(timer);

        const pages: LessonPage[] = [];
        for (let i = 1; i <= proxy.numPages; i++) {
          const pdfPage = await proxy.getPage(i);
          const vp = pdfPage.getViewport({ scale: 1 });
          const scaledH = Math.round((vp.height / vp.width) * PAGE_WIDTH);
          pages.push({
            index: i - 1,
            width: PAGE_WIDTH,
            height: scaledH,
            pdfWidth: vp.width,
            pdfHeight: vp.height,
            template: 'pdf',
            pdfPageNumber: i,
            label: `Pagina ${i}`,
          });
        }

        const nextDoc: LessonDocument = {
          id: uid('pdfdoc'),
          title: file.name.replace(/\.pdf$/i, ''),
          courseName: docRef.current?.courseName ?? 'Matematica · Lavagna',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          pdfBase64: null,
          pdfBlob: file,
          pages,
          annotations: [],
        };

        const pageCount = proxy.numPages;

        setUndoStack([]);
        setRedoStack([]);
        setSelectedAnnotationIds([]);
        setLastRecognizedShape(null);
        setActivePageIndex(0);
        setDoc(nextDoc);
        setRecovery(null);
        if (window.innerWidth < 860) {
          setZoom(computeFitZoom());
        }
        setMobileMenuOpen(false);

        void saveToArchive(nextDoc, true);
        showToast(`PDF caricato (${pageCount} pagine).`);
      } catch (error) {
        console.error('Leo Pen: importazione fallita', error);
        setImportStatus(`Errore: ${error instanceof Error ? error.message : String(error)}`);
        return;
      } finally {
        window.clearTimeout(timer);
        if (task) void task.destroy().catch(console.error);
        setImportBusy(false);
      }
      setImportStatus(null);
    },
    [saveToArchive, computeFitZoom, showToast]
  );

  // Upload local PDF via file input
  const handlePdfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadPdfFile(file);
  };

  // Generate new template PDF
  const handleGenerateDocument = async (options: {
    title: string;
    courseName: string;
    pageCount: number;
    template: PageTemplate;
  }) => {
    const { createGeneratedLessonDocument } = await import('../../utils/pdfVector');
    const nextDoc = createGeneratedLessonDocument({
      ...options,
    });
    setUndoStack([]);
    setRedoStack([]);
    setSelectedAnnotationIds([]);
    setLastRecognizedShape(null);
    setActivePageIndex(0);
    setDoc(nextDoc);

    void saveToArchive(nextDoc, true);
    showToast(`Creato "${nextDoc.title}" (${nextDoc.pages.length} pagine).`);
  };

  // Insert intermediate blank/grid page right after target pageIndex
  const handleInsertPageAfter = useCallback(
    (afterIndex: number) => {
      const curDoc = docRef.current;
      if (!curDoc) return;
      const insertAt = Math.min(curDoc.pages.length, Math.max(0, afterIndex + 1));
      const insertedPage: LessonPage = {
        index: insertAt,
        ...inheritedPageSize(curDoc.pages, Math.max(0, insertAt - 1)),
        template: addPageTemplate,
        label: `Foglio aggiuntivo`,
      };

      const nextPages = [
        ...curDoc.pages.slice(0, insertAt),
        insertedPage,
        ...curDoc.pages.slice(insertAt),
      ].map((p, idx) => ({ ...p, index: idx }));

      const shiftAnns = (anns: AnnotationItem[]) =>
        anns.map((a) => (a.pageIndex >= insertAt ? { ...a, pageIndex: a.pageIndex + 1 } : a));

      const nextDoc: LessonDocument = {
        ...curDoc,
        pages: nextPages,
        annotations: shiftAnns(curDoc.annotations),
        updatedAt: Date.now(),
      };

      setUndoStack((u) => u.map(shiftAnns));
      setRedoStack((r) => r.map(shiftAnns));
      setDoc(nextDoc);
      setSelectedAnnotationIds([]);

      showToast(afterIndex < 0 ? "Inserito foglio all’inizio." : `Inserito foglio dopo pagina ${afterIndex + 1}.`);

      window.requestAnimationFrame(() => {
        setActivePageIndex(insertAt);
        const el = viewportRef.current?.querySelector(`[data-page-index="${insertAt}"]`);
        el?.scrollIntoView({ behavior: 'instant', block: 'start' });
      });
    },
    [addPageTemplate, showToast]
  );

  // Delete an added non-PDF page cleanly
  const handleDeletePage = useCallback(
    (targetIndex: number) => {
      const curDoc = docRef.current;
      if (!curDoc) return;
      const targetPage = curDoc.pages[targetIndex];
      if (!targetPage || targetPage.template === 'pdf' || curDoc.pages.length <= 1) return;

      const nextPages = curDoc.pages
        .filter((_, idx) => idx !== targetIndex)
        .map((p, idx) => ({ ...p, index: idx }));

      const shiftAfterDelete = (anns: AnnotationItem[]) =>
        anns
          .filter((a) => a.pageIndex !== targetIndex)
          .map((a) => (a.pageIndex > targetIndex ? { ...a, pageIndex: a.pageIndex - 1 } : a));

      const nextDoc: LessonDocument = {
        ...curDoc,
        pages: nextPages,
        annotations: shiftAfterDelete(curDoc.annotations),
        updatedAt: Date.now(),
      };

      setUndoStack((u) => u.map(shiftAfterDelete));
      setRedoStack((r) => r.map(shiftAfterDelete));
      setDoc(nextDoc);
      setSelectedAnnotationIds([]);
      setActivePageIndex((prev) => Math.max(0, Math.min(nextPages.length - 1, prev > targetIndex ? prev - 1 : prev)));

      showToast(`Foglio alla pagina ${targetIndex + 1} eliminato.`);
    },
    [showToast]
  );

  // Bookmark modal open & save
  const handleOpenBookmarkEditor = useCallback((pageIndex: number) => {
    const p = docRef.current?.pages[pageIndex];
    if (!p) return;
    setBookmarkModalState({
      pageIndex,
      title: p.bookmarkTitle || '',
      hasExisting: Boolean(p.bookmarkTitle),
    });
  }, []);

  const handleSaveBookmark = (pageIndex: number, title: string | undefined) => {
    const curDoc = docRef.current;
    if (!curDoc) return;
    const trimmed = title?.trim() || undefined;
    const nextPages = curDoc.pages.map((p) =>
      p.index === pageIndex ? { ...p, bookmarkTitle: trimmed } : p
    );
    const nextDoc: LessonDocument = {
      ...curDoc,
      pages: nextPages,
      updatedAt: Date.now(),
    };
    setDoc(nextDoc);

    setBookmarkModalState(null);
    showToast(trimmed ? `Segnalibro "${trimmed}" salvato.` : 'Segnalibro rimosso.');
  };

  return {
    handleCloseDocument,
    handleDeletePage,
    handleGenerateDocument,
    handleInsertPageAfter,
    handleOpenBookmarkEditor,
    handlePdfFileUpload,
    handleSaveBookmark,
    loadPdfFile,
  };
}

export type DocumentManagementApi = ReturnType<typeof useDocumentManagement>;
