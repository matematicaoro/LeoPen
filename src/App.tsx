import { inheritedPageSize } from './utils/pageSize';
import leoPenBrand from './assets/leo125-icon.png';
import { exportProject, importProject } from './utils/projectFile';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PenTool,
  Highlighter,
  Eraser,
  Lasso,
  Hand,
  Shapes,
  Undo2,
  Redo2,
  Plus,
  ZoomIn,
  ZoomOut,
  Trash2,
  ShieldCheck,
  HardDrive,
  LayoutGrid,
  FileUp,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Grid,
  FilePlus2,
  Crosshair,
  Sigma,
  ImagePlus,
  Search,
  Bookmark,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  X,
  Menu,
  SlidersHorizontal,
  BookOpen,
  Home,
} from 'lucide-react';
import type {
  AnnotationItem,
  EraserMode,
  ImageAnnotation,
  InteractionMode,
  LatexAnnotation,
  LessonDocument,
  LessonPage,
  PageTemplate,
  StrokeAnnotation,
  ToolType,
} from './types/lesson';
import {
  base64ToUint8Array,
  createGeneratedLessonDocument,
  exportVectorPdf,
  PAGE_WIDTH,
} from './utils/pdfVector';
import { isShapeAnnotation, uid } from './utils/geometry';
import {
  clearExportHandle,
  loadExportHandle,
  saveExportHandle,
  type ExportFileHandle,
} from './utils/exportHandleStore';
import {
  saveActiveDocumentLocal,
  loadActiveDocumentChecked,
  saveArchiveBackupLocal,
} from './utils/localDocStore';
import { QUOTA_WARN_RATIO, isQuotaError } from './utils/storageHealth';
import { useStorageHealth } from './hooks/useStorageHealth';
import { useAutoBackup } from './hooks/useAutoBackup';
import { BackupModal } from './components/BackupModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { PdfPageCanvas } from './components/PdfPageCanvas';
import { GeneratePdfModal } from './components/GeneratePdfModal';
import { LocalArchiveModal } from './components/LocalArchiveModal';
import { PageThumbnailsGridModal, SidebarThumbnailsList } from './components/PageThumbnails';
import {
  OfflineIndicator,
  PWAInstallButton,
  PWAInstallGuideModal,
} from './components/PWAInstallButton';
import { PrivacyModal } from './components/PrivacyModal';
import { InsertLatexModal } from './components/InsertLatexModal';
import { WelcomeHomeScreen } from './components/WelcomeHomeScreen';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PEN_COLORS = [
  { hex: '#0F172A', label: 'Nero Inchiostro' },
  { hex: '#1D4ED8', label: 'Blu Cobalto' },
  { hex: '#DC2626', label: 'Rosso Correzione' },
  { hex: '#059669', label: 'Verde Teorema' },
  { hex: '#7C3AED', label: 'Viola Dimostrazione' },
];

const PASTEL_HIGHLIGHTERS = [
  { hex: '#FEF08A', label: 'Giallo Limone Pastello' },
  { hex: '#FBCFE8', label: 'Rosa Quarzo Pastello' },
  { hex: '#BAE6FD', label: 'Azzurro Cielo Pastello' },
  { hex: '#BBF7D0', label: 'Verde Menta Pastello' },
  { hex: '#DDD6FE', label: 'Lavanda Pastello' },
];

const PEN_WIDTHS = [1.5, 2.5, 4, 6];
const HIGHLIGHTER_WIDTHS = [14, 22, 32];

// Chiave storica mantenuta per compatibilità con i dati locali.

const EMPTY_ANNOTATIONS: AnnotationItem[] = [];

export default function App() {
  const [doc, setDoc] = useState<LessonDocument | null>(null);
  const { health: storageHealth } = useStorageHealth();
  const [fileBackupOpen, setFileBackupOpen] = useState(false);
  const [homeRefreshSignal, setHomeRefreshSignal] = useState(0);
  const { isInstallable, isInstalled, install: triggerPwaInstall } = usePWAInstall();
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('write');
  const [tool, setTool] = useState<ToolType>('pen');

  // Pen & Highlighter Settings
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState(2.5);
  const [highlighterColor, setHighlighterColor] = useState(PASTEL_HIGHLIGHTERS[0].hex);
  const [highlighterWidth, setHighlighterWidth] = useState(22);

  // Eraser Settings
  const [eraserMode, setEraserMode] = useState<EraserMode>('partial');
  const [eraserRadius, setEraserRadius] = useState(14);

  // Smart Assistance & Palm Rejection
  const [shapeRecognitionEnabled, setShapeRecognitionEnabled] = useState(true);
  const [scribbleAutoEraseEnabled, setScribbleAutoEraseEnabled] = useState(true);
  const [palmRejectionEnabled, setPalmRejectionEnabled] = useState(true);
  const [stylusOnlyMode, setStylusOnlyMode] = useState(false);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<AnnotationItem[][]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationItem[][]>([]);

  // Selection & Auto-Recognized Shape Revert Banner
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>([]);
  const [lastRecognizedShape, setLastRecognizedShape] = useState<{
    id: string;
    label: string;
    originalStroke: StrokeAnnotation;
  } | null>(null);

  // Viewport & PDF State
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    if (window.innerWidth >= 860) return 1;
    return Math.max(0.35, Math.min(1, Number(((window.innerWidth - 20) / PAGE_WIDTH).toFixed(2))));
  });
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [pdfDocProxy, setPdfDocProxy] = useState<PDFDocumentProxy | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [savedExportFileName, setSavedExportFileName] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [thumbnailsSidebarOpen, setThumbnailsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [writingOptionsOpen, setWritingOptionsOpen] = useState(false);

  // Modals & Punto 1/2 Overlays
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [thumbnailsModalOpen, setThumbnailsModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [addPageTemplate, setAddPageTemplate] = useState<PageTemplate>('grid5mm');
  const [insertAfterIndex, setInsertAfterIndex] = useState<number | null>(null);
  const [latexModalState, setLatexModalState] = useState<{
    open: boolean;
    editingAnn: LatexAnnotation | null;
  }>({ open: false, editingAnn: null });
  const [bookmarkModalState, setBookmarkModalState] = useState<{
    pageIndex: number;
    title: string;
    hasExisting: boolean;
  } | null>(null);
  const [isProjectionMode, setIsProjectionMode] = useState(false);

  // PDF Text Search State
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<{ pageIndex: number; count: number; snippet: string }[]>([]);
  const [searchCurrentIdx, setSearchCurrentIdx] = useState(0);
  const [isSearchingPdf, setIsSearchingPdf] = useState(false);

  // Private Local Archive & Optional Live Session Status
  const [archiveStatus, setArchiveStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);

  const docRef = useRef(doc);
  docRef.current = doc;
  const backup = useAutoBackup(docRef, doc);
  const activePageIndexRef = useRef(activePageIndex);
  activePageIndexRef.current = activePageIndex;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pdfTextCacheRef = useRef<{ docId: string; pages: Map<number, string> }>({
    docId: '',
    pages: new Map(),
  });
  const exportFileHandleRef = useRef<ExportFileHandle | null>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const computeFitZoom = useCallback(() => {
    const vw = viewportRef.current?.clientWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1024);
    const padding = vw < 640 ? 20 : 48;
    return Math.max(0.35, Math.min(3, Math.floor((vw - padding) / PAGE_WIDTH * 100) / 100));
  }, []);

  const computePageZoom = useCallback(() => {
    const el = viewportRef.current;
    const page = doc?.pages[activePageIndex] ?? doc?.pages[0];
    if (!el || !page) return computeFitZoom();
    const css = window.getComputedStyle(el);
    const h = el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - 48;
    return Math.max(0.1, Math.min(computeFitZoom(), Math.floor(h / page.height * 100) / 100));
  }, [doc, activePageIndex, computeFitZoom]);

  // Fit once after the document viewport has mounted.
  useEffect(() => {
    if (!doc?.id) return;
    const frame = window.requestAnimationFrame(() => setZoom(computeFitZoom()));
    return () => window.cancelAnimationFrame(frame);
  }, [doc?.id, computeFitZoom]);

  // Populate canonical URL and absolute og:url / og:image metadata for SEO & social cards
  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const absoluteImg = `${window.location.origin}${import.meta.env.BASE_URL}icons-official-127/leopen-512.png`;

    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalUrl;

    const setMeta = (attr: 'property' | 'name', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };
    setMeta('property', 'og:url', canonicalUrl);
    setMeta('property', 'og:image', absoluteImg);
    setMeta('name', 'twitter:image', absoluteImg);
  }, []);

  // Restore remembered export file handle from IndexedDB & reset search text cache when switching documents
  useEffect(() => {
    const docId = doc?.id;
    exportFileHandleRef.current = null;
    setSavedExportFileName(null);
    if (!docId) {
      pdfTextCacheRef.current = { docId: '', pages: new Map() };
      setSearchMatches([]);
      setSearchCurrentIdx(0);
      return;
    }

    let cancelled = false;
    pdfTextCacheRef.current = { docId, pages: new Map() };
    setSearchMatches([]);
    setSearchCurrentIdx(0);

    loadExportHandle(docId).then((saved) => {
      if (cancelled || !saved) return;
      exportFileHandleRef.current = saved.handle;
      setSavedExportFileName(saved.fileName);
    });

    return () => {
      cancelled = true;
    };
  }, [doc?.id]);

  // Load PDF.js proxy whenever doc.pdfBase64 changes
  useEffect(() => {
    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    const pdfBase64 = doc?.pdfBase64;
    const pdfBlob = doc?.pdfBlob;

    if (!pdfBase64 && !pdfBlob) {
      setPdfDocProxy(null);
      return;
    }

    (async () => {
      try {
        const bytes = pdfBlob ? new Uint8Array(await pdfBlob.arrayBuffer()) : base64ToUint8Array(pdfBase64!);
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({ data: bytes });
        const proxy = await loadingTask.promise;
        if (!cancelled) {
          setPdfDocProxy(proxy);
        }
      } catch (err) {
        console.error('Errore apertura PDF:', err);
        if (!cancelled) showToast('Impossibile decodificare il PDF selezionato.');
      }
    })();

    return () => {
      cancelled = true;
      loadingTask?.destroy().catch(() => {});
    };
  }, [doc?.pdfBase64, doc?.pdfBlob, showToast]);

  const [saveError, setSaveError] = useState(false);
  const [activeSaveStatus, setActiveSaveStatus] = useState<'saving' | 'saved' | 'error'>('saved');
  const [activeSavedAt, setActiveSavedAt] = useState<number | null>(null);
  const saveGeneration = useRef(0);
  const [retrySave, setRetrySave] = useState(0);
  const [recovery, setRecovery] = useState<LessonDocument | null>(null);
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);
  const [saveErrorQuota, setSaveErrorQuota] = useState(false);
  useEffect(() => {
    void loadActiveDocumentChecked().then((result) => {
      setRecovery(result.document);
      if (result.problem) setRecoveryNote(`L'ultimo lavoro salvato è danneggiato e non si può recuperare (${result.problem}). Prova dagli archivi o da un file .leopen.`);
      else if (result.dropped > 0) setRecoveryNote(`${result.dropped} elementi danneggiati sono stati scartati dal recupero; il resto è intatto.`);
    }).catch(() => setSaveError(true));
  }, []);
  useEffect(() => {
    if (!doc) return;
    setRecovery(null);
    const generation = ++saveGeneration.current;
    setActiveSaveStatus('saving');
    void saveActiveDocumentLocal(doc).then(() => {
      if (generation !== saveGeneration.current) return;
      setSaveError(false); setSaveErrorQuota(false); setActiveSaveStatus('saved'); setActiveSavedAt(Date.now());
    }).catch(error => {
      console.error('Leo Pen: salvataggio sessione', error);
      if (generation !== saveGeneration.current) return;
      setSaveError(true); setSaveErrorQuota(isQuotaError(error)); setActiveSaveStatus('error');
    });
  }, [doc, retrySave]);
  useEffect(() => {
    if (!saveError && activeSaveStatus !== 'saving') return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveError, activeSaveStatus]);

  // Automatic Private Local Archive (debounced 1200ms in browser IndexedDB)
  const saveToArchive = useCallback(async (targetDoc: LessonDocument, createSnapshot = false) => {
    setArchiveStatus('saving');
    try {
      const res = await saveArchiveBackupLocal(targetDoc, createSnapshot);
      setArchiveStatus('saved');
      setLastBackupAt(res.updatedAt || Date.now());
      return true;
    } catch {
      setArchiveStatus('offline');
      showToast('Archivio locale: salvataggio non riuscito. Esporta il PDF.');
      return false;
    }
  }, [showToast]);

  // Salvataggio immediato quando la scheda passa in background o viene chiusa
  // (su tablet è l'evento più affidabile prima che il browser sospenda l'app).
  useEffect(() => {
    const flush = () => {
      const current = docRef.current;
      if (!current) return;
      void saveActiveDocumentLocal(current).catch((error) => console.error('Leo Pen: flush sessione', error));
      void saveToArchive(current, false);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [saveToArchive]);

  useEffect(() => {
    if (!doc) return;
    const timer = window.setTimeout(() => {
      void saveToArchive(doc, false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [doc, saveToArchive]);

  const exportTracked = useCallback(
    (target: LessonDocument) => exportProject(target).then(() => backup.noteManualExport()),
    [backup.noteManualExport]
  );

  // History helpers
  const pushUndoState = useCallback((snapshotAnns: AnnotationItem[]) => {
    setUndoStack((prev) => [...prev.slice(-39), snapshotAnns]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (!doc || undoStack.length === 0) return;
    const prevAnns = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, doc.annotations]);
    const nextDoc = { ...doc, annotations: prevAnns, updatedAt: Date.now() };
    setDoc(nextDoc);
    setSelectedAnnotationIds([]);

  }, [undoStack, doc]);

  const handleRedo = useCallback(() => {
    if (!doc || redoStack.length === 0) return;
    const nextAnns = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, doc.annotations]);
    const nextDoc = { ...doc, annotations: nextAnns, updatedAt: Date.now() };
    setDoc(nextDoc);
    setSelectedAnnotationIds([]);

  }, [redoStack, doc]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+F, Escape projection, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (doc && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }
      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (isProjectionMode) {
          setIsProjectionMode(false);
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          }
          return;
        }
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!doc) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationIds.length > 0) {
        e.preventDefault();
        const delSet = new Set(selectedAnnotationIds);
        pushUndoState(doc.annotations);
        setDoc((prev) =>
          prev
            ? {
                ...prev,
                annotations: prev.annotations.filter((a) => !delSet.has(a.id)),
                updatedAt: Date.now(),
              }
            : prev
        );

        setSelectedAnnotationIds([]);
        setLastRecognizedShape(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedAnnotationIds, doc, pushUndoState, searchOpen, isProjectionMode]);

  // Commit new stroke or recognized shape
  const handleCommitAnnotation = useCallback(
    (ann: AnnotationItem, autoRecognizedLabel?: string) => {
      const current = docRef.current;
      if (!current) return;
      pushUndoState(current.annotations);
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              annotations: [...prev.annotations, ann],
              updatedAt: Date.now(),
            }
          : prev
      );


      if (autoRecognizedLabel && isShapeAnnotation(ann) && ann.originalPoints) {
        setSelectedAnnotationIds([ann.id]);
        setLastRecognizedShape({
          id: ann.id,
          label: autoRecognizedLabel,
          originalStroke: {
            id: uid('stroke'),
            kind: 'stroke',
            pageIndex: ann.pageIndex,
            points: ann.originalPoints,
            color: ann.color,
            width: ann.width,
            isHighlighter: false,
            createdAt: ann.createdAt,
          },
        });
      } else {
        setLastRecognizedShape(null);
      }
    },
    [pushUndoState]
  );

  // Update one or more annotations during/after move or resize handle drag
  const dragStartAnnsRef = useRef<AnnotationItem[] | null>(null);
  const handleUpdateAnnotations = useCallback(
    (updatedItems: AnnotationItem[], commitHistory = false) => {
      const current = docRef.current;
      if (!current) return;
      if (!dragStartAnnsRef.current) {
        dragStartAnnsRef.current = current.annotations;
      }
      if (commitHistory && dragStartAnnsRef.current) {
        pushUndoState(dragStartAnnsRef.current);
        dragStartAnnsRef.current = null;
      }
      const updatedMap = new Map(updatedItems.map((item) => [item.id, item]));
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              annotations: prev.annotations.map((a) => updatedMap.get(a.id) ?? a),
              updatedAt: Date.now(),
            }
          : prev
      );
      for (const ann of updatedItems) {

      }
    },
    [pushUndoState]
  );

  const handleBatchReplace = useCallback(
    (removeIds: string[], addItems: AnnotationItem[], feedbackMsg?: string) => {
      const current = docRef.current;
      if (!current) return;
      pushUndoState(current.annotations);
      const removeSet = new Set(removeIds);
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              annotations: [...prev.annotations.filter((a) => !removeSet.has(a.id)), ...addItems],
              updatedAt: Date.now(),
            }
          : prev
      );

      setSelectedAnnotationIds((prev) => prev.filter((id) => !removeSet.has(id)));
      if (feedbackMsg) showToast(feedbackMsg);
    },
    [pushUndoState, showToast]
  );

  const handleRevertRecognizedShape = () => {
    if (!lastRecognizedShape) return;
    handleBatchReplace(
      [lastRecognizedShape.id],
      [lastRecognizedShape.originalStroke],
      'Tratto originale ripristinato'
    );
    setLastRecognizedShape(null);
    setSelectedAnnotationIds([]);
  };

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
      let task: ReturnType<typeof pdfjsLib.getDocument> | undefined;
      let timer: number | undefined;
      try {
        if (/\.leopen$/i.test(file.name)) {
          const restored = await importProject(file);
          setUndoStack([]); setRedoStack([]); setSelectedAnnotationIds([]); setLastRecognizedShape(null); setActivePageIndex(0); setDoc(restored); setRecovery(null);
          void saveToArchive(restored, true); setImportStatus(null); return;
        }
        const buffer = await file.arrayBuffer();
        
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
  const handleGenerateDocument = (options: {
    title: string;
    courseName: string;
    pageCount: number;
    template: PageTemplate;
  }) => {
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

  // Image insert helper (file upload + Ctrl+V paste)
  const insertImageDataUrl = useCallback(
    (rawDataUrl: string) => {
      const img = new Image();
      img.onload = () => {
        const natW = Math.max(1, img.naturalWidth || 400);
        const natH = Math.max(1, img.naturalHeight || 300);

        // Downscale huge photos to max 1400px side to keep PDF & backups fast
        let finalDataUrl = rawDataUrl;
        const maxSide = 1400;
        if (natW > maxSide || natH > maxSide) {
          const scale = maxSide / Math.max(natW, natH);
          const c = document.createElement('canvas');
          c.width = Math.round(natW * scale);
          c.height = Math.round(natH * scale);
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, c.width, c.height);
            finalDataUrl = c.toDataURL('image/png');
          }
        }

        const curDoc = docRef.current;
        if (!curDoc) return;
        const curPageIdx = activePageIndexRef.current;
        const page = curDoc.pages[curPageIdx] ?? curDoc.pages[0];
        if (!page) return;

        const targetW = Math.min(440, page.width * 0.65, Math.max(180, natW));
        const targetH = Math.round(targetW * (natH / natW));
        const x = Math.max(24, Math.round((page.width - targetW) / 2));
        const y = Math.max(48, Math.round((page.height - targetH) / 3));

        const imgAnn: ImageAnnotation = {
          id: uid('img'),
          kind: 'image',
          pageIndex: page.index,
          x,
          y,
          w: targetW,
          h: targetH,
          dataUrl: finalDataUrl,
          color: '#0F172A',
          width: 1,
          createdAt: Date.now(),
        };

        handleCommitAnnotation(imgAnn);
        setInteractionMode('write');
        setTool('select');
        setSelectedAnnotationIds([imgAnn.id]);
        showToast('Immagine inserita: trascinala o usa i vertici per ridimensionarla.');
      };
      img.src = rawDataUrl;
    },
    [handleCommitAnnotation, showToast]
  );

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        insertImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Global Ctrl+V clipboard image paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              insertImageDataUrl(reader.result);
            }
          };
          reader.readAsDataURL(blob);
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [insertImageDataUrl]);

  const handleEditLatex = useCallback((ann: LatexAnnotation) => {
    setLatexModalState({ open: true, editingAnn: ann });
  }, []);

  // Save new or edited LaTeX formula
  const handleSaveLatex = (data: {
    latex: string;
    color: string;
    fontSize: number;
    boxW: number;
    boxH: number;
  }) => {
    const editing = latexModalState.editingAnn;
    if (editing) {
      const updated: LatexAnnotation = {
        ...editing,
        latex: data.latex,
        color: data.color,
        fontSize: data.fontSize,
        boxW: data.boxW,
        boxH: data.boxH,
      };
      handleUpdateAnnotations([updated], true);
      setLatexModalState({ open: false, editingAnn: null });
      setInteractionMode('write');
      setTool('select');
      setSelectedAnnotationIds([updated.id]);
      showToast('Formula LaTeX aggiornata.');
      return;
    }

    if (!doc) return;
    const page = doc.pages[activePageIndex] ?? doc.pages[0];
    if (!page) return;
    const x = Math.max(24, Math.round((page.width - data.boxW) / 2));
    const y = Math.max(56, Math.round(page.height * 0.3));
    const newAnn: LatexAnnotation = {
      id: uid('latex'),
      kind: 'latex',
      pageIndex: page.index,
      x,
      y,
      boxW: data.boxW,
      boxH: data.boxH,
      fontSize: data.fontSize,
      latex: data.latex,
      color: data.color,
      width: 1,
      createdAt: Date.now(),
    };
    handleCommitAnnotation(newAnn);
    setLatexModalState({ open: false, editingAnn: null });
    setInteractionMode('write');
    setTool('select');
    setSelectedAnnotationIds([newAnn.id]);
    showToast('Formula LaTeX inserita (doppio clic per modificarla).');
  };

  // Toggle Projection Mode (Fullscreen + clean canvas)
  const toggleProjectionMode = useCallback(() => {
    setIsProjectionMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isProjectionMode) {
        // User pressed native browser Escape out of fullscreen
        setIsProjectionMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isProjectionMode]);

  // Vector PDF Export (saves to the same file on subsequent exports when supported)
  const handleExportVectorPdf = async (forceNewFile = false) => {
    if (!doc) return;
    setIsExporting(true);
    try {
      const defaultFileName = `${doc.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_vettoriale.pdf`;

      const ensureWritePermission = async (handle: ExportFileHandle) => {
        if (handle.queryPermission) {
          let perm = await handle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted' && handle.requestPermission) {
            perm = await handle.requestPermission({ mode: 'readwrite' });
          }
          if (perm !== 'granted') {
            throw new Error('Permesso scrittura negato');
          }
        }
      };

      const writeBlobToHandle = async (handle: ExportFileHandle, blob: Blob) => {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      };

      let targetHandle: ExportFileHandle | null = null;
      let isUpdate = false;

      // 1) Subsequent export: reuse existing file handle if still permitted
      if (!forceNewFile && exportFileHandleRef.current) {
        try {
          await ensureWritePermission(exportFileHandleRef.current);
          targetHandle = exportFileHandleRef.current;
          isUpdate = true;
        } catch (err) {
          console.warn('Permesso sul file precedente non valido:', err);
          exportFileHandleRef.current = null;
          setSavedExportFileName(null);
          void clearExportHandle(doc.id);
        }
      }

      // 2) First export (or "Salva con nome"): open native picker immediately while user gesture is active
      if (!targetHandle) {
        const pickerWin = window as unknown as {
          showSaveFilePicker?: (opts: {
            suggestedName?: string;
            types?: Array<{ description: string; accept: Record<string, string[]> }>;
          }) => Promise<ExportFileHandle>;
        };

        if (typeof pickerWin.showSaveFilePicker === 'function') {
          try {
            const handle = await pickerWin.showSaveFilePicker({
              suggestedName: savedExportFileName || defaultFileName,
              types: [
                {
                  description: 'Documento PDF',
                  accept: { 'application/pdf': ['.pdf'] },
                },
              ],
            });
            await ensureWritePermission(handle);
            targetHandle = handle;
          } catch (err) {
            const domErr = err as { name?: string };
            if (domErr?.name === 'AbortError') {
              return; // User cancelled save dialog
            }
            // SecurityError (e.g. inside iframe) or unsupported context -> fall back to download
          }
        }
      }

      const pdfBytes = await exportVectorPdf(doc);
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });

      if (targetHandle) {
        try {
          await writeBlobToHandle(targetHandle, blob);
          exportFileHandleRef.current = targetHandle;
          setSavedExportFileName(targetHandle.name);
          void saveExportHandle(doc.id, targetHandle);
          showToast(
            isUpdate
              ? `PDF aggiornato sullo stesso file: "${targetHandle.name}".`
              : `PDF salvato in "${targetHandle.name}". Le prossime esportazioni aggiorneranno questo file.`
          );
          return;
        } catch (err) {
          const errName = (err as { name?: string })?.name;
          console.warn('Scrittura su file fallita:', err);
          if (errName === 'NoModificationAllowedError' || errName === 'InvalidStateError') {
            showToast('Il file PDF è aperto o bloccato in un altro programma: chiudilo e riprova, oppure usa "Salva con nome".');
            return;
          }
          exportFileHandleRef.current = null;
          setSavedExportFileName(null);
          void clearExportHandle(doc.id);
        }
      }

      // 3) Standard browser download fallback (Safari, Firefox, or preview iframe)
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultFileName;
      a.click();
      URL.revokeObjectURL(url);
      showToast('PDF vettoriale esportato con successo.');
    } catch (err) {
      console.error('Export PDF error:', err);
      showToast('Errore durante l’esportazione del PDF vettoriale.');
    } finally {
      setIsExporting(false);
    }
  };

  // Viewport Pan in Navigate Mode (plus Ctrl+Wheel Zoom)
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactionMode !== 'navigate') return;
    if ((e.target as HTMLElement).closest?.('button, input, select, textarea, a')) return;
    if (e.pointerType === 'touch') return; // Native touch scrolling & pinch-zoom handle touch!
    const el = viewportRef.current;
    if (!el) return;
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const el = viewportRef.current;
    if (!pan || !pan.active || !el) return;
    el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
    el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
  };

  const handleViewportPointerUp = () => {
    if (panStateRef.current) panStateRef.current.active = false;
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.max(0.35, Math.min(3, Number((z + delta).toFixed(2)))));
    }
  };

  const scrollToPage = useCallback((index: number) => {
    const curDoc = docRef.current;
    if (!curDoc) return;
    const clamped = Math.max(0, Math.min(curDoc.pages.length - 1, index));
    setActivePageIndex(clamped);
    const el = viewportRef.current?.querySelector(`[data-page-index="${clamped}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Lazy cached PDF + Bookmark + LaTeX Text Search
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!doc || !searchOpen || q.length < 2) {
      setSearchMatches([]);
      setSearchCurrentIdx(0);
      setIsSearchingPdf(false);
      return;
    }

    let cancelled = false;
    setIsSearchingPdf(true);

    const timer = window.setTimeout(async () => {
      const results: { pageIndex: number; count: number; snippet: string }[] = [];
      if (pdfTextCacheRef.current.docId !== doc.id) {
        pdfTextCacheRef.current = { docId: doc.id, pages: new Map() };
      }
      const cache = pdfTextCacheRef.current.pages;

      for (const page of doc.pages) {
        if (cancelled) return;
        let combinedText = '';

        if (page.template === 'pdf' && page.pdfPageNumber && pdfDocProxy) {
          let cached = cache.get(page.pdfPageNumber);
          if (cached === undefined) {
            try {
              const pdfPage = await pdfDocProxy.getPage(page.pdfPageNumber);
              const content = await pdfPage.getTextContent();
              cached = content.items
                .map((item) => ('str' in item ? item.str : ''))
                .join(' ')
                .replace(/\s+/g, ' ');
              cache.set(page.pdfPageNumber, cached);
            } catch {
              cached = '';
            }
          }
          combinedText += cached;
        }

        if (page.bookmarkTitle) {
          combinedText += ` ${page.bookmarkTitle}`;
        }

        const pageLatex = doc.annotations
          .filter((a): a is LatexAnnotation => a.pageIndex === page.index && a.kind === 'latex')
          .map((a) => a.latex)
          .join(' ');
        if (pageLatex) {
          combinedText += ` ${pageLatex}`;
        }

        const lower = combinedText.toLowerCase();
        const firstIdx = lower.indexOf(q);
        if (firstIdx !== -1) {
          let count = 0;
          let pos = firstIdx;
          while (pos !== -1) {
            count++;
            pos = lower.indexOf(q, pos + q.length);
          }
          const start = Math.max(0, firstIdx - 28);
          const end = Math.min(combinedText.length, firstIdx + q.length + 40);
          const snippet = `${start > 0 ? '…' : ''}${combinedText.slice(start, end).trim()}${end < combinedText.length ? '…' : ''}`;
          results.push({ pageIndex: page.index, count, snippet });
        }
      }

      if (!cancelled) {
        setSearchMatches(results);
        setSearchCurrentIdx(0);
        setIsSearchingPdf(false);
        if (results.length > 0) {
          scrollToPage(results[0].pageIndex);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, searchOpen, doc, pdfDocProxy, scrollToPage]);

  const jumpToSearchMatch = (direction: 1 | -1) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (searchCurrentIdx + direction + searchMatches.length) % searchMatches.length;
    setSearchCurrentIdx(nextIdx);
    scrollToPage(searchMatches[nextIdx].pageIndex);
  };

  const handleViewportScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const vp = viewportRef.current;
      if (!vp) return;
      const pageEls = vp.querySelectorAll<HTMLElement>('[data-page-index]');
      const vpTop = vp.getBoundingClientRect().top + vp.clientHeight * 0.3;
      let closestIdx = 0;
      let bestDist = Infinity;
      pageEls.forEach((el) => {
        const idx = Number(el.dataset.pageIndex ?? 0);
        const rect = el.getBoundingClientRect();
        const d = vpTop < rect.top ? rect.top - vpTop : vpTop > rect.bottom ? vpTop - rect.bottom : 0;
        if (d < bestDist) {
          bestDist = d;
          closestIdx = idx;
        }
      });
      setActivePageIndex((prev) => (prev === closestIdx ? prev : closestIdx));
    });
  }, []);

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, AnnotationItem[]>();
    if (!doc) return map;
    for (const ann of doc.annotations) {
      const list = map.get(ann.pageIndex);
      if (list) list.push(ann);
      else map.set(ann.pageIndex, [ann]);
    }
    return map;
  }, [doc]);

  const handleStylusDetected = useCallback(() => {
    if (palmRejectionEnabled && !stylusOnlyMode) {
      setStylusOnlyMode(true);
      showToast('Pennino rilevato: attivo blocco tocco dita (Solo Stilo).');
    }
  }, [palmRejectionEnabled, stylusOnlyMode, showToast]);

  const deleteSelectedAnnotations = () => {
    if (!doc || selectedAnnotationIds.length === 0) return;
    const delSet = new Set(selectedAnnotationIds);
    pushUndoState(doc.annotations);
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            annotations: prev.annotations.filter((a) => !delSet.has(a.id)),
            updatedAt: Date.now(),
          }
        : prev
    );

    setSelectedAnnotationIds([]);
    setLastRecognizedShape(null);
  };

  const selectedCount = selectedAnnotationIds.length;
  const activePage = doc ? doc.pages[activePageIndex] ?? doc.pages[0] : undefined;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#F4F6F9] text-slate-900">
      {saveError && <div role="alert" className="bg-red-700 text-white p-2 text-sm">{saveErrorQuota ? 'Spazio del browser esaurito: il lavoro non viene più salvato. Esporta subito il progetto .leopen.' : 'Salvataggio locale non riuscito. Esporta subito il progetto .leopen.'} <button className="underline" onClick={() => doc && void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}>Esporta progetto</button></div>}
      {!saveError && storageHealth.ratio !== null && storageHealth.ratio >= QUOTA_WARN_RATIO && <div role="alert" className="bg-amber-200 p-2 text-sm text-slate-900">Spazio del browser quasi esaurito ({Math.round(storageHealth.ratio * 100)}%). Esporta i progetti importanti ed elimina gli archivi che non servono. <button className="underline" onClick={() => setFileBackupOpen(true)}>Dettagli</button></div>}
      {doc && backup.stale && <div role="status" className="flex flex-wrap items-center gap-3 bg-amber-100 p-2 text-sm text-slate-900">Nessuna copia su file negli ultimi 30 minuti. {backup.folderName ? <button className="underline" onClick={() => void backup.backupNow()}>Salva copia ora</button> : backup.supported ? <button className="underline" onClick={() => setFileBackupOpen(true)}>Scegli una cartella di backup</button> : null}<button className="underline" onClick={() => void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}>Esporta .leopen</button><button className="underline" onClick={backup.dismissReminder}>Più tardi</button></div>}
      {!doc && recoveryNote && <div role="alert" className="flex items-center gap-3 bg-amber-100 p-2 text-sm text-slate-900">{recoveryNote}<button className="underline" onClick={() => setRecoveryNote(null)}>Chiudi</button></div>}
      {!doc && recovery && <div className="bg-amber-100 p-2 text-sm">Ultimo lavoro recuperabile: {recovery.title} <button className="underline" onClick={() => {setDoc(recovery); setRecovery(null); setActivePageIndex(0);}}>Riprendi</button> <button className="underline ml-3" onClick={() => setRecovery(null)}>Ignora</button></div>}
      {importStatus && <div role="status" className="flex items-center gap-3 bg-amber-100 px-3 py-2 text-sm text-slate-900">{importStatus}{!importBusy && <button onClick={() => setImportStatus(null)} className="underline">Chiudi</button>}</div>}
      {!isProjectionMode && <div className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 bg-white px-3 py-1"><button disabled={importBusy} onClick={() => projectInputRef.current?.click()} className="rounded border px-3 py-1 text-sm">Apri progetto .leopen</button><button disabled={!doc || importBusy} onClick={() => doc && void exportTracked(doc).catch(error => setImportStatus(String(error)))} className="rounded border px-3 py-1 text-sm disabled:opacity-40">Salva progetto .leopen</button><button onClick={() => setFileBackupOpen(true)} title="Backup su file e spazio del browser" className="inline-flex items-center gap-1 rounded border px-3 py-1 text-sm"><span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${backup.status === 'ready' || backup.status === 'working' ? 'bg-emerald-500' : backup.status === 'needs-permission' || backup.status === 'error' ? 'bg-amber-500' : 'bg-slate-300'}`} />Backup su file</button>{doc && <span role="status" className={`self-center text-xs ${activeSaveStatus === 'error' ? 'text-red-700' : 'text-slate-600'}`}>{activeSaveStatus === 'saving' ? 'Salvataggio…' : activeSaveStatus === 'error' ? 'Salvataggio non riuscito' : activeSavedAt ? `Sessione salvata · ${new Date(activeSavedAt).toLocaleTimeString('it-IT')}` : 'Sessione locale'}</span>}{doc && activeSaveStatus === 'error' && <button className="rounded border px-2 text-xs" onClick={() => setRetrySave(n => n+1)}>Riprova</button>}</div>}
      <input ref={projectInputRef} type="file" accept=".leopen" onChange={handlePdfFileUpload} className="hidden" />
      {/* Hidden PDF & Image File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handlePdfFileUpload}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileUpload}
        className="hidden"
      />

      {/* Top Navigation Bar — Clean, Non-Overflowing on Every Screen (Hidden in Projection Mode) */}
      {!isProjectionMode && (
        <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-slate-200 bg-white px-3 py-2 lg:h-11 lg:flex-nowrap lg:px-4 lg:py-0">
          {/* Zone 1: Brand Logo + Exact Title (acts as Home return when a document is open) */}
          {doc ? (
            <button
              type="button"
              onClick={handleCloseDocument}
              title="Chiudi documento e torna alla schermata iniziale"
              className="flex min-w-0 flex-1 lg:flex-initial items-center gap-2 text-left hover:opacity-80 transition-opacity"
            >
              <img
                src={leoPenBrand}
                alt="Leo Pen - Lavagna PDF"
                className="h-7 w-7 shrink-0 rounded-lg object-cover shadow-sm"
              />
              <span className="font-display truncate text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-slate-900">
                Leo Pen - Lavagna PDF
              </span>
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 lg:flex-initial items-center gap-2">
              <img
                src={leoPenBrand}
                alt="Leo Pen - Lavagna PDF"
                className="h-7 w-7 shrink-0 rounded-lg object-cover shadow-sm"
              />
              <span className="font-display truncate text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-slate-900">
                Leo Pen - Lavagna PDF
              </span>
            </div>
          )}

          {/* Mobile & Tablet Menu Button */}
          <button
            type="button"
            onClick={() => {
              setWritingOptionsOpen(false);
              setMobileMenuOpen((v) => !v);
            }}
            aria-label="Apri menu"
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors lg:hidden ${
              mobileMenuOpen
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>Menu</span>
          </button>

          {/* Mobile & Tablet Primary File Bar */}
          <div className="flex w-full items-center gap-1.5 lg:hidden">
            {(
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 active:bg-slate-100 whitespace-nowrap"
                >
                  <FileUp className="h-3.5 w-3.5 text-blue-700" />
                  <span>Carica PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 active:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nuovo</span>
                </button>
              </>
            )}
            {doc ? (
              <>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportVectorPdf(false)}
                  className="flex items-center justify-center rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white active:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {isExporting ? 'Esporto...' : savedExportFileName ? 'Aggiorna PDF' : 'Esporta PDF'}
                </button>
                {savedExportFileName && (
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportVectorPdf(true)}
                    title="Salva con nome su un nuovo file PDF"
                    aria-label="Salva con nome su un nuovo file PDF"
                    className="flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 active:bg-slate-50 disabled:opacity-60 shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setBackupModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 active:bg-slate-50 whitespace-nowrap"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>Archivio</span>
              </button>
            )}
          </div>

          {/* Zone 2: Desktop Single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-4 text-xs font-medium text-slate-600">
            {(
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Carica PDF
                </button>
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(true)}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Nuovo Foglio
                </button>
              </>
            )}
            {doc && (
              <>
                <button
                  type="button"
                  onClick={() => setThumbnailsSidebarOpen((v) => !v)}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Miniature
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((v) => {
                      const next = !v;
                      if (next) window.setTimeout(() => searchInputRef.current?.focus(), 20);
                      return next;
                    });
                  }}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Cerca
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              title="Archivio privato sul dispositivo e cronologia versioni"
            >
              Archivio
            </button>
            <a
              href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
              download="Manuale_Leo_Pen.pdf"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              title="Scarica il manuale d’uso in formato PDF"
            >
              Manuale
            </a>
          </nav>

          {/* Zone 3: Desktop Home/Close + Projection + Install + Export */}
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            {doc && (
              <>
                <button
                  type="button"
                  onClick={handleCloseDocument}
                  title="Chiudi documento e torna alla Home"
                  className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Home</span>
                </button>
                <button
                  type="button"
                  onClick={toggleProjectionMode}
                  title="Modalità Proiezione a schermo intero pulito"
                  className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Proiezione</span>
                </button>
              </>
            )}
            <PWAInstallButton onShowGuide={() => setInstallGuideOpen(true)} />
            {doc ? (
              <>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportVectorPdf(false)}
                  title={
                    savedExportFileName
                      ? `Salva le modifiche direttamente su "${savedExportFileName}"`
                      : 'Esporta PDF vettoriale'
                  }
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {isExporting
                    ? 'Esporto...'
                    : savedExportFileName
                      ? `Aggiorna PDF (${savedExportFileName.length > 14 ? `${savedExportFileName.slice(0, 12)}…` : savedExportFileName})`
                      : 'Esporta PDF'}
                </button>
                {savedExportFileName && (
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportVectorPdf(true)}
                    title="Salva con nome su un nuovo file PDF"
                    aria-label="Salva con nome su un nuovo file PDF"
                    className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPrivacyModalOpen(true)}
                className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Privacy</span>
              </button>
            )}
          </div>

          {/* Mobile & Tablet Dropdown Menu Drawer */}
          {mobileMenuOpen && (
            <div className="absolute left-0 right-0 top-full z-50 border-b border-slate-200 bg-white p-3 shadow-xl lg:hidden">
              <div className="grid grid-cols-2 gap-2 text-xs">
                {doc && (
                  <button
                    type="button"
                    onClick={handleCloseDocument}
                    className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-900"
                  >
                    <Home className="h-3.5 w-3.5 text-blue-700" />
                    <span>Chiudi documento e torna alla Home</span>
                  </button>
                )}
                {(
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800"
                    >
                      <FileUp className="h-3.5 w-3.5 text-blue-700" />
                      <span>Carica PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setGenerateModalOpen(true);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800"
                    >
                      <Grid className="h-3.5 w-3.5 text-slate-700" />
                      <span>Genera Foglio</span>
                    </button>
                  </>
                )}
                {doc && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setThumbnailsModalOpen(true);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Griglia Miniature</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setSearchOpen(true);
                        window.setTimeout(() => searchInputRef.current?.focus(), 40);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>Cerca nel PDF</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setBackupModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Archivio Locale</span>
                </button>
                {doc && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setZoom(computeFitZoom());
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>Adatta Pagina</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        toggleProjectionMode();
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Schermo Intero</span>
                    </button>
                  </>
                )}
                <PWAInstallButton
                  variant="menu"
                  onAction={() => setMobileMenuOpen(false)}
                  onShowGuide={() => setInstallGuideOpen(true)}
                />
                <a
                  href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
                  download="Manuale_Leo_Pen.pdf"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <BookOpen className="h-3.5 w-3.5 text-blue-700" />
                  <span>Manuale PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPrivacyModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Privacy &amp; GDPR</span>
                </button>
              </div>
            </div>
          )}
        </header>
      )}

      {/* Primary Workspace Toolbar — Organized, Responsive Wrapping, Never Overflows */}
      {!isProjectionMode && doc && (
        <div className="relative z-20 shrink-0 border-b border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:px-4">
            {/* Left Group: Mode Switch + Drawing Tools + Insert */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                <div
                  role="group"
                  aria-label="Modalità interazione schermo"
                  className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5"
                >
                  <button
                    type="button"
                    title="Modalità Scrittura"
                    onClick={() => setInteractionMode('write')}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      interactionMode === 'write'
                        ? 'bg-blue-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>Scrivi</span>
                  </button>
                  <button
                    type="button"
                    title="Modalità Scorrimento e Zoom"
                    onClick={() => {
                      setInteractionMode('navigate');
                      setSelectedAnnotationIds([]);
                    }}
                    className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      interactionMode === 'navigate'
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Hand className="h-3.5 w-3.5" />
                    <span>Scorri</span>
                  </button>
                </div>
              )}

              {(
                <>
                  <div className="hidden sm:block h-5 w-px bg-slate-200" />

                  {/* Core 5 Tools */}
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Penna"
                      aria-label="Penna"
                      onClick={() => {
                        setInteractionMode('write');
                        setTool('pen');
                      }}
                      className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tool === 'pen' && interactionMode === 'write'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <PenTool className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Penna</span>
                    </button>

                    <button
                      type="button"
                      title="Evidenziatore pastello"
                      aria-label="Evidenziatore"
                      onClick={() => {
                        setInteractionMode('write');
                        setTool('highlighter');
                      }}
                      className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tool === 'highlighter' && interactionMode === 'write'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Highlighter className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Evid.</span>
                    </button>

                    <button
                      type="button"
                      title="Puntatore Laser temporaneo"
                      aria-label="Laser"
                      onClick={() => {
                        setInteractionMode('write');
                        setTool('laser');
                      }}
                      className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tool === 'laser' && interactionMode === 'write'
                          ? 'bg-red-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Laser</span>
                    </button>

                    <button
                      type="button"
                      title="Gomma"
                      aria-label="Gomma"
                      onClick={() => {
                        setInteractionMode('write');
                        setTool('eraser');
                      }}
                      className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tool === 'eraser' && interactionMode === 'write'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Gomma</span>
                    </button>

                    <button
                      type="button"
                      title="Lazo libero per selezionare e spostare"
                      aria-label="Lazo"
                      onClick={() => {
                        setInteractionMode('write');
                        setTool('select');
                      }}
                      className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tool === 'select' && interactionMode === 'write'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Lasso className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Lazo</span>
                    </button>
                  </div>

                  <div className="hidden md:block h-5 w-px bg-slate-200" />

                  {/* Insert Formula & Image */}
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Inserisci formula LaTeX"
                      aria-label="Formula LaTeX"
                      onClick={() => setLatexModalState({ open: true, editingAnn: null })}
                      className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                    >
                      <Sigma className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Formula</span>
                    </button>

                    <button
                      type="button"
                      title="Inserisci immagine"
                      aria-label="Immagine"
                      onClick={() => imageInputRef.current?.click()}
                      className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">Immagine</span>
                    </button>
                  </div>

                  {interactionMode === 'write' && selectedCount > 0 && (
                    <button
                      type="button"
                      onClick={deleteSelectedAnnotations}
                      className="flex h-7 items-center gap-1 rounded border border-red-200 bg-red-50 px-2 text-[11px] font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Elimina ({selectedCount})</span>
                    </button>
                  )}
                </>
              )}
                  <button
                    type="button"
                    onClick={() => setInsertAfterIndex(activePageIndex)}
                    title="Scegli posizione e tipo del nuovo foglio"
                    className="flex items-center gap-1 rounded border border-slate-200 bg-blue-50 h-7 px-2 text-[11px] font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Inserisci pagina</span>
                  </button>
            </div>

            {/* Right Group: Undo/Redo, Zoom, Smart Options Popover, Panels */}
            <div className="flex items-center gap-1">
              {(
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={handleUndo}
                    title="Annulla (Ctrl+Z)"
                    aria-label="Annulla"
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={redoStack.length === 0}
                    onClick={handleRedo}
                    title="Ripristina (Ctrl+Shift+Z)"
                    aria-label="Ripristina"
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex h-7 items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
                  className="rounded p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  aria-label="Riduci zoom"
                >
                  <ZoomOut className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-1 font-mono text-[11px] font-medium text-slate-700 tabular-nums"
                  title="Ripristina zoom 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
                  className="rounded p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  aria-label="Aumenta zoom"
                >
                  <ZoomIn className="h-3 w-3" />
                </button>
              </div>

              {(
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setWritingOptionsOpen((v) => !v);
                  }}
                  title="Opzioni scrittura (Forme automatiche, Rifiuto palmo, Scarabocchio)"
                  className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    writingOptionsOpen
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Opzioni</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setThumbnailsSidebarOpen((v) => {
                    const next = !v;
                    if (next && window.innerWidth < 1024) setSidebarOpen(false);
                    return next;
                  });
                }}
                className={`flex h-7 w-7 items-center justify-center rounded border transition-colors ${
                  thumbnailsSidebarOpen
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                title="Miniature pagine"
                aria-label="Miniature"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSidebarOpen((s) => {
                    const next = !s;
                    if (next && window.innerWidth < 1024) setThumbnailsSidebarOpen(false);
                    return next;
                  });
                }}
                className={`flex h-7 w-7 items-center justify-center rounded border transition-colors ${
                  sidebarOpen
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                title={sidebarOpen ? 'Nascondi Pannello Documento' : 'Mostra Pannello Documento'}
                aria-label="Pannello Documento"
              >
                {sidebarOpen ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Slim Contextual Sub-Bar (Only options relevant to the currently active tool) */}
          {interactionMode === 'write' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-2.5 py-1 sm:px-4">
              {tool === 'pen' && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {PEN_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setPenColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`h-4 w-4 rounded-full transition-transform ${
                          penColor === c.hex ? 'ring-2 ring-blue-600 ring-offset-1 scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                    {PEN_WIDTHS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setPenWidth(w)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                          penWidth === w ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'highlighter' && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {PASTEL_HIGHLIGHTERS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setHighlighterColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`h-4 w-4 rounded-full border border-slate-300 transition-transform ${
                          highlighterColor === c.hex
                            ? 'ring-2 ring-blue-600 ring-offset-1 scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                    {HIGHLIGHTER_WIDTHS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setHighlighterWidth(w)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                          highlighterWidth === w ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'eraser' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setEraserMode('partial')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                        eraserMode === 'partial'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Parziale
                    </button>
                    <button
                      type="button"
                      onClick={() => setEraserMode('scribble')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                        eraserMode === 'scribble'
                          ? 'bg-red-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Scarabocchio
                    </button>
                  </div>
                  {eraserMode === 'partial' && (
                    <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                      {[8, 14, 24].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setEraserRadius(r)}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                            eraserRadius === r ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tool === 'select' && (
                <span className="text-[11px] text-slate-600">
                  Traccia liberamente attorno a tratti o formule per spostarli (oppure tocca un elemento)
                </span>
              )}

              {tool === 'laser' && (
                <span className="text-[11px] font-medium text-red-700">
                  Puntatore laser rosso · svanisce dopo 1,8s
                </span>
              )}

              <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500">
                <button
                  type="button"
                  onClick={() => setZoom(computeFitZoom())}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100"
                >
                  Adatta larghezza
                </button>
                <button type="button" onClick={() => setZoom(computePageZoom())} className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100">Pagina intera</button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((v) => {
                      const next = !v;
                      if (next) window.setTimeout(() => searchInputRef.current?.focus(), 20);
                      return next;
                    });
                  }}
                  className={`flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
                    searchOpen
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Search className="h-3 w-3" />
                  <span>Cerca</span>
                </button>
              </div>
            </div>
          )}

          {/* Smart Writing Options Popover */}
          {writingOptionsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setWritingOptionsOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-2.5 sm:right-4 top-full z-40 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-slate-900">
                    Opzioni di Scrittura
                  </span>
                  <button
                    type="button"
                    onClick={() => setWritingOptionsOpen(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Chiudi opzioni"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShapeRecognitionEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      shapeRecognitionEnabled
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Shapes className="h-3.5 w-3.5" />
                      Forme Geometriche Auto
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {shapeRecognitionEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScribbleAutoEraseEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      scribbleAutoEraseEnabled
                        ? 'border-slate-800 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Sparkles className="h-3.5 w-3.5" />
                      Scarabocchio Cancella
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {scribbleAutoEraseEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPalmRejectionEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      palmRejectionEnabled
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Rifiuto Palmo
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {palmRejectionEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {palmRejectionEnabled && (
                    <button
                      type="button"
                      onClick={() => setStylusOnlyMode((v) => !v)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        stylusOnlyMode
                          ? 'border-amber-600 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">Solo Stilo (blocca dita)</span>
                      <span className="text-[10px] font-semibold uppercase">
                        {stylusOnlyMode ? 'SOLO STILO' : 'STILO+DITO'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Search Bar Strip (Ctrl+F) */}
      {!isProjectionMode && doc && searchOpen && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 sm:px-4 py-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToSearchMatch(e.shiftKey ? -1 : 1);
                }
              }}
              placeholder="Cerca parola nel PDF, nei segnalibri o nelle formule..."
              className="min-w-[160px] flex-1 sm:flex-initial sm:w-80 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            {searchQuery.trim().length >= 2 && (
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                {isSearchingPdf
                  ? 'Ricerca...'
                  : searchMatches.length > 0
                    ? `${searchCurrentIdx + 1} / ${searchMatches.length} pagine (Pag. ${searchMatches[searchCurrentIdx].pageIndex + 1})`
                    : 'Nessun risultato'}
              </span>
            )}
            {searchMatches.length > 0 && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => jumpToSearchMatch(-1)}
                  title="Risultato precedente"
                  className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToSearchMatch(1)}
                  title="Risultato successivo"
                  className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            {searchMatches[searchCurrentIdx]?.snippet && (
              <span className="hidden lg:inline max-w-md truncate text-[11px] text-slate-500">
                {searchMatches[searchCurrentIdx].snippet}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              aria-label="Chiudi ricerca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Startup Home Screen OR Main Split Stage */}
      {doc ? (
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Mobile Backdrop for Slide-Over Panels */}
        {!isProjectionMode && (thumbnailsSidebarOpen || sidebarOpen) && (
          <div
            onClick={() => {
              setThumbnailsSidebarOpen(false);
              setSidebarOpen(false);
            }}
            className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
            aria-hidden="true"
          />
        )}

        {/* Left Page Thumbnails Rail (Drawer on Mobile/Tablet, Docked on Desktop) */}
        {!isProjectionMode && thumbnailsSidebarOpen && (
          <aside className="fixed inset-y-0 left-0 z-40 flex w-60 lg:static lg:z-auto lg:w-52 shrink-0 flex-col border-r border-slate-200 bg-white overflow-y-auto shadow-2xl lg:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-3">
              <h2 className="font-display text-xs font-semibold text-slate-900">
                Miniature ({doc.pages.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1024) setThumbnailsSidebarOpen(false);
                    setThumbnailsModalOpen(true);
                  }}
                  className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Espandi
                </button>
                <button
                  type="button"
                  onClick={() => setThumbnailsSidebarOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
                  aria-label="Chiudi miniature"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <SidebarThumbnailsList
                pages={doc.pages}
                pdfDocProxy={pdfDocProxy}
                annotations={doc.annotations}
                activePageIndex={activePageIndex}
                canEditPages={true}
                onSelectPage={(idx) => {
                  scrollToPage(idx);
                  if (window.innerWidth < 1024) setThumbnailsSidebarOpen(false);
                }}
                onToggleBookmark={handleOpenBookmarkEditor}
                onDeletePage={handleDeletePage}
              />
            </div>
          </aside>
        )}

        {/* Center PDF & Whiteboard Viewport */}
        <div
          ref={viewportRef}
          onScroll={handleViewportScroll}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onWheel={handleWheelZoom}
          style={{
            touchAction: interactionMode === 'navigate' ? 'pan-x pan-y pinch-zoom' : 'auto',
          }}
          className={`relative flex-1 overflow-auto px-2.5 py-3 sm:px-6 sm:py-6 ${
            isProjectionMode ? 'bg-slate-950/95 pt-16' : ''
          } ${
            interactionMode === 'navigate' ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {/* Floating Projection Toolbar (only in Projection Mode) */}
          {isProjectionMode && (
            <div className="fixed left-1/2 top-3 z-40 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl border border-slate-700/80 bg-slate-900/95 px-2.5 py-1.5 text-white shadow-2xl backdrop-blur-sm">
              {(
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('write');
                      setTool('pen');
                    }}
                    title="Penna"
                    className={`rounded-md p-1.5 transition-colors ${
                      tool === 'pen' && interactionMode === 'write' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('write');
                      setTool('highlighter');
                    }}
                    title="Evidenziatore"
                    className={`rounded-md p-1.5 transition-colors ${
                      tool === 'highlighter' && interactionMode === 'write' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Highlighter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('write');
                      setTool('laser');
                    }}
                    title="Puntatore Laser"
                    className={`rounded-md p-1.5 transition-colors ${
                      tool === 'laser' && interactionMode === 'write' ? 'bg-red-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('write');
                      setTool('eraser');
                    }}
                    title="Gomma"
                    className={`rounded-md p-1.5 transition-colors ${
                      tool === 'eraser' && interactionMode === 'write' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('write');
                      setTool('select');
                    }}
                    title="Seleziona"
                    className={`rounded-md p-1.5 transition-colors ${
                      tool === 'select' && interactionMode === 'write' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Lasso className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={handleUndo}
                    title="Annulla (Ctrl+Z)"
                    className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <div className="mx-1 h-4 w-px bg-slate-700" />
                  <button
                    type="button"
                    onClick={() => setInsertAfterIndex(activePageIndex)}
                    title="Scegli posizione e tipo del nuovo foglio"
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Inserisci pagina</span>
                  </button>
                  <div className="mx-1 h-4 w-px bg-slate-700" />
                </>
              )}
              <button
                type="button"
                disabled={activePageIndex <= 0}
                onClick={() => scrollToPage(activePageIndex - 1)}
                title="Pagina precedente"
                className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 font-mono text-[11px] text-slate-200 tabular-nums whitespace-nowrap">
                {activePageIndex + 1} / {doc.pages.length}
              </span>
              <button
                type="button"
                disabled={activePageIndex >= doc.pages.length - 1}
                onClick={() => scrollToPage(activePageIndex + 1)}
                title="Pagina successiva"
                className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <div className="mx-1 h-4 w-px bg-slate-700" />
              <button
                type="button"
                onClick={toggleProjectionMode}
                title="Esci dalla modalità proiezione (Esc)"
                className="flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 whitespace-nowrap"
              >
                <Minimize2 className="h-3 w-3" />
                <span>Esci</span>
              </button>
            </div>
          )}

          {/* Document Info & Active Page Quick Actions Line */}
          {!isProjectionMode && (
            <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800">{doc.title}</span>
                <span aria-hidden="true">·</span>
                <span>{doc.courseName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Pag. {activePageIndex + 1}/{doc.pages.length}
                </span>
              </div>
              {(
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenBookmarkEditor(activePageIndex)}
                    className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      activePage?.bookmarkTitle
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Bookmark className="h-3 w-3" fill={activePage?.bookmarkTitle ? 'currentColor' : 'none'} />
                    <span>{activePage?.bookmarkTitle ? activePage.bookmarkTitle : 'Segnalibro'}</span>
                  </button>

                </div>
              )}
            </div>
          )}

          {/* Pages Stack */}
          <div className="flex w-max min-w-full flex-col items-center gap-6 pb-20">
            {doc.pages.map((page) => (
              <PdfPageCanvas
                key={`${doc.id}_${page.index}`}
                page={page}
                pdfDocProxy={pdfDocProxy}
                docTitle={doc.title}
                courseName={doc.courseName}
                isFirstGeneratedPage={!doc.pdfBlob && !doc.pdfBase64 && page.index === 0}
                zoom={zoom}
                interactionMode={interactionMode}
                tool={tool}
                penColor={penColor}
                penWidth={penWidth}
                highlighterColor={highlighterColor}
                highlighterWidth={highlighterWidth}
                eraserMode={eraserMode}
                eraserRadius={eraserRadius}
                shapeRecognitionEnabled={shapeRecognitionEnabled}
                scribbleAutoEraseEnabled={scribbleAutoEraseEnabled}
                palmRejectionEnabled={palmRejectionEnabled}
                stylusOnlyMode={stylusOnlyMode}
                annotations={annotationsByPage.get(page.index) ?? EMPTY_ANNOTATIONS}
                selectedAnnotationIds={selectedAnnotationIds}
                onSelectAnnotations={setSelectedAnnotationIds}
                onCommitAnnotation={handleCommitAnnotation}
                onUpdateAnnotations={handleUpdateAnnotations}
                onBatchReplace={handleBatchReplace}
                onEditLatex={handleEditLatex}
                onStylusDetected={handleStylusDetected}
              />
            ))}

          </div>
        </div>

        {/* Bottom-Center Recognized Shape Quick Action / Toast */}
        {(lastRecognizedShape || toastMsg) && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex w-[calc(100%-24px)] max-w-md sm:w-auto sm:max-w-none -translate-x-1/2 flex-col items-center gap-2">
            {lastRecognizedShape && selectedAnnotationIds.includes(lastRecognizedShape.id) && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
                <span>
                  Forma: <strong>{lastRecognizedShape.label}</strong>
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
                <span className="hidden sm:inline text-slate-300">Trascina le maniglie per ridimensionare</span>
                <button
                  type="button"
                  onClick={handleRevertRecognizedShape}
                  className="flex items-center gap-1 rounded bg-white/15 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/25 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Mantieni tratto libero</span>
                </button>
              </div>
            )}
            {toastMsg && (
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-center text-xs font-medium text-slate-800 shadow-md">
                {toastMsg}
              </div>
            )}
          </div>
        )}

        {/* Right Compact Context Deck (Slide-Over Drawer on Mobile/Tablet, Docked on Desktop) */}
        {!isProjectionMode && sidebarOpen && (
          <aside className="fixed inset-y-0 right-0 z-40 flex w-72 sm:w-80 lg:static lg:z-auto shrink-0 flex-col border-l border-slate-200 bg-white overflow-y-auto shadow-2xl lg:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 lg:hidden">
              <span className="font-display text-xs font-semibold text-slate-900">
                Pannello Documento
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Chiudi pannello"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* 1. Automatic Private Local Archive Status */}
            <div className="border-b border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Salvataggio Locale Privato
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                  {archiveStatus === 'saving'
                    ? 'Salvataggio...'
                    : archiveStatus === 'offline'
                      ? 'Errore salvataggio'
                      : lastBackupAt
                        ? new Date(lastBackupAt).toLocaleTimeString('it-IT', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })
                        : 'Attivo'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>Salvato solo su questo dispositivo con cronologia versioni.</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button className="rounded border p-2 text-xs" onClick={() => void exportTracked(doc).catch(() => showToast('Esportazione progetto non riuscita'))}>Esporta .leopen</button>
                <button className="rounded border p-2 text-xs" onClick={() => projectInputRef.current?.click()}>Importa .leopen</button>
                <button
                  type="button"
                  onClick={() => saveToArchive(doc, true).then(ok => { if (ok) showToast('Versione salvata nell’archivio locale.'); })}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Salva Versione
                </button>
                <button
                  type="button"
                  onClick={() => setBackupModalOpen(true)}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Archivio
                </button>
              </div>
            </div>

            {/* 3. Document Page List Summary */}
            <div className="flex-1 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Riepilogo Documento
                </h2>
                {(
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline md:hidden"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Carica PDF</span>
                  </button>
                )}
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Pagine totali</span>
                  <span className="font-mono tabular-nums text-slate-800">{doc.pages.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Segnalibri</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {doc.pages.filter((p) => Boolean(p.bookmarkTitle)).length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Annotazioni totali</span>
                  <span className="font-mono tabular-nums text-slate-800">{doc.annotations.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Forme geometriche</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {doc.annotations.filter(isShapeAnnotation).length}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <a
                  href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
                  download="Manuale_Leo_Pen.pdf"
                  className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700 hover:text-blue-900 hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Manuale d’Uso (PDF)</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPrivacyModalOpen(true)}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Informativa Privacy &amp; GDPR</span>
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <WelcomeHomeScreen
            onPickPdf={() => fileInputRef.current?.click()}
            onDropPdfFile={(file) => {
              void loadPdfFile(file);
            }}
            onCreateNew={() => setGenerateModalOpen(true)}
            onOpenDocument={(loadedDoc) => {
              setUndoStack([]);
              setRedoStack([]);
              setSelectedAnnotationIds([]);
              setLastRecognizedShape(null);
              setActivePageIndex(0);
              setDoc(loadedDoc);
              if (window.innerWidth < 860) {
                setZoom(computeFitZoom());
              }
              showToast(`Aperto "${loadedDoc.title}".`);
            }}
            onOpenArchive={() => setBackupModalOpen(true)}
            onOpenPrivacy={() => setPrivacyModalOpen(true)}
            onOpenInstallGuide={() => setInstallGuideOpen(true)}
            isInstallVisible={!isInstalled}
            refreshSignal={homeRefreshSignal}
            onTriggerInstall={async () => {
              if (isInstallable) {
                const res = await triggerPwaInstall();
                if (res === 'accepted' || res === 'dismissed') return;
              }
              setInstallGuideOpen(true);
            }}
          />
          {toastMsg && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2">
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-center text-xs font-medium text-slate-800 shadow-md">
                {toastMsg}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {doc && insertAfterIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={() => setInsertAfterIndex(null)}>
          <form role="dialog" aria-modal="true" aria-label="Inserisci pagina" className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); handleInsertPageAfter(insertAfterIndex); setInsertAfterIndex(null); }}>
            <h3 className="text-base font-semibold">Inserisci pagina</h3>
            <label className="block text-sm">Posizione
              <select autoFocus className="mt-1 block w-full rounded border border-slate-300 bg-white p-2" value={insertAfterIndex} onChange={e => setInsertAfterIndex(Number(e.target.value))}>
                <option value={-1}>Prima della prima pagina</option>
                {doc.pages.map((p, i) => <option key={i} value={i}>Dopo pagina {i + 1}{i === doc.pages.length - 1 ? ' (fine documento)' : ''}</option>)}
              </select>
            </label>
            <label className="block text-sm">Tipo di foglio
              <select className="mt-1 block w-full rounded border border-slate-300 bg-white p-2" value={addPageTemplate} onChange={e => setAddPageTemplate(e.target.value as PageTemplate)}>
                <option value="grid5mm">Quadretti 5 mm</option>
                <option value="cartesian">Piano cartesiano</option>
                <option value="millimeter">Carta millimetrata</option>
                <option value="lined">Rigato con margine</option>
                <option value="blank">Foglio bianco</option>
              </select>
            </label>
            <p className="text-xs text-slate-500">Il foglio mantiene le dimensioni della pagina di riferimento.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded border border-slate-300 px-3 py-2 text-sm" onClick={() => setInsertAfterIndex(null)}>Annulla</button>
              <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">Inserisci</button>
            </div>
          </form>
        </div>
      )}
      <GeneratePdfModal
        isOpen={generateModalOpen}
        onClose={() => setGenerateModalOpen(false)}
        onGenerate={handleGenerateDocument}
      />

      {doc && (
        <PageThumbnailsGridModal
          isOpen={thumbnailsModalOpen}
          onClose={() => setThumbnailsModalOpen(false)}
          pages={doc.pages}
          pdfDocProxy={pdfDocProxy}
          annotations={doc.annotations}
          activePageIndex={activePageIndex}
          canEditPages={true}
          onSelectPage={scrollToPage}
          onToggleBookmark={handleOpenBookmarkEditor}
          onDeletePage={handleDeletePage}
        />
      )}

      {doc && (
        <InsertLatexModal
          isOpen={latexModalState.open}
          initialLatex={latexModalState.editingAnn?.latex}
          initialColor={latexModalState.editingAnn?.color ?? penColor}
          initialFontSize={latexModalState.editingAnn?.fontSize ?? 20}
          isEditing={Boolean(latexModalState.editingAnn)}
          onClose={() => setLatexModalState({ open: false, editingAnn: null })}
          onSave={handleSaveLatex}
        />
      )}

      {/* Bookmark Title Popover / Modal */}
      {doc && bookmarkModalState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Segnalibro Pagina {bookmarkModalState.pageIndex + 1}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookmarkModalState(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveBookmark(bookmarkModalState.pageIndex, bookmarkModalState.title || `Pagina ${bookmarkModalState.pageIndex + 1}`);
              }}
              className="space-y-3"
            >
              <input
                type="text"
                autoFocus
                value={bookmarkModalState.title}
                onChange={(e) =>
                  setBookmarkModalState((prev) => (prev ? { ...prev, title: e.target.value } : null))
                }
                placeholder="Es. Teorema di Rolle, Esercizio 4..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {['Teorema', 'Definizione', 'Dimostrazione', 'Esercizio', 'Ripasso'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setBookmarkModalState((prev) => (prev ? { ...prev, title: preset } : null))
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2">
                {bookmarkModalState.hasExisting ? (
                  <button
                    type="button"
                    onClick={() => handleSaveBookmark(bookmarkModalState.pageIndex, undefined)}
                    className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    Rimuovi
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookmarkModalState(null)}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Salva
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <LocalArchiveModal
        isOpen={backupModalOpen}
        onClose={() => {
          setBackupModalOpen(false);
          setHomeRefreshSignal((s) => s + 1);
        }}
        currentDocId={doc?.id ?? ''}
        onLoadDocument={(loadedDoc) => {
          setUndoStack([]);
          setRedoStack([]);
          setSelectedAnnotationIds([]);
          setLastRecognizedShape(null);
          setActivePageIndex(0);
          setMobileMenuOpen(false);
          setDoc(loadedDoc);
          if (window.innerWidth < 860) {
            setZoom(computeFitZoom());
          }
          showToast(`Caricato "${loadedDoc.title}" dall’archivio locale.`);
        }}
        onForceSaveNow={doc ? async () => { await saveToArchive(doc, true); } : undefined}
      />

      <BackupModal
        isOpen={fileBackupOpen}
        onClose={() => setFileBackupOpen(false)}
        backup={backup}
        storage={storageHealth}
        canExport={Boolean(doc)}
        onExportNow={() => doc && void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}
      />
      <PrivacyModal
        isOpen={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />

      <PWAInstallGuideModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
