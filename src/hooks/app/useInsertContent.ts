import React, { useCallback, useEffect } from 'react';
import type { ImageAnnotation, LatexAnnotation } from '../../types/lesson';
import { uid } from '../../utils/geometry';
import type { AppStateApi } from './useAppState';
import type { AnnotationEditingApi } from './useAnnotationEditing';

/** Inserimento di immagini e formule. */
export function useInsertContent(deps: AppStateApi & AnnotationEditingApi) {
  const {
    activePageIndex,
    activePageIndexRef,
    doc,
    docRef,
    handleCommitAnnotation,
    handleUpdateAnnotations,
    latexModalState,
    setInteractionMode,
    setLatexModalState,
    setSelectedAnnotationIds,
    setTool,
    showToast,
  } = deps;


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

  return {
    handleEditLatex,
    handleImageFileUpload,
    handleSaveLatex,
  };
}

export type InsertContentApi = ReturnType<typeof useInsertContent>;
