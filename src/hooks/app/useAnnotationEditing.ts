import { useCallback, useEffect, useRef } from 'react';
import type { AnnotationItem } from '../../types/lesson';
import { isShapeAnnotation, uid } from '../../utils/geometry';
import { useSelectionClipboard } from '../useSelectionClipboard';
import { mostVisiblePage, visibleRegion } from '../../utils/pasteView';
import type { AppStateApi } from './useAppState';

/** Annulla/ripeti, scorciatoie, aggiunta e modifica di tratti e forme, copia e incolla. */
export function useAnnotationEditing(deps: AppStateApi) {
  const {
    activePageIndex,
    doc,
    docRef,
    isProjectionMode,
    lastRecognizedShape,
    redoStack,
    searchInputRef,
    searchOpen,
    selectedAnnotationIds,
    viewportRef,
    setDoc,
    setInteractionMode,
    setIsProjectionMode,
    setLastRecognizedShape,
    setRedoStack,
    setSearchOpen,
    setSelectedAnnotationIds,
    setTool,
    setUndoStack,
    showToast,
    undoStack,
  } = deps;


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
        if (selectedAnnotationIds.length > 0) {
          setSelectedAnnotationIds([]);
          setLastRecognizedShape(null);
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
        // La forma non viene selezionata: si continua a scrivere. L'avviso offre «Modifica» per avere le maniglie.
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
            isHighlighter: ann.highlighter === true,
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

  /** La pagina di cui si vede di più e quanta se ne vede: gli elementi incollati compaiono dove si sta guardando. */
  const getPasteView = useCallback(() => {
    const vp = viewportRef.current;
    const current = docRef.current;
    if (!vp || !current) return null;
    const vr = vp.getBoundingClientRect();
    const viewport = { left: vr.left, top: vr.top, right: vr.right, bottom: vr.bottom };
    const pages = Array.from(vp.querySelectorAll<HTMLElement>('[data-page-index]')).map((el) => {
      const r = el.getBoundingClientRect();
      return { index: Number(el.dataset.pageIndex ?? 0), rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
    });
    const index = mostVisiblePage(viewport, pages);
    const entry = pages.find((p) => p.index === index);
    const page = index === null ? undefined : current.pages[index];
    if (index === null || !entry || !page) return null;
    const visible = visibleRegion(viewport, entry.rect, (entry.rect.right - entry.rect.left) / page.width);
    return visible ? { pageIndex: index, visible } : null;
  }, []);

  const selectionClipboard = useSelectionClipboard({
    doc,
    selectedIds: selectedAnnotationIds,
    activePageIndex,
    onReplace: handleBatchReplace,
    onSelect: setSelectedAnnotationIds,
    notify: showToast,
    onPasted: () => {
      setInteractionMode('write');
      setTool('select');
    },
    getPasteView,
  });

  /** Toglie la selezione (e l'avviso della forma riconosciuta) senza modificare nulla. */
  const clearSelection = () => {
    setSelectedAnnotationIds([]);
    setLastRecognizedShape(null);
  };

  const handleEditRecognizedShape = () => {
    if (lastRecognizedShape) setSelectedAnnotationIds([lastRecognizedShape.id]);
  };

  const handleRevertRecognizedShape = () => {
    if (!lastRecognizedShape) return;
    // La forma può essere stata spostata o ridimensionata: il tratto libero segue la sua posizione attuale.
    const current = docRef.current?.annotations.find((a) => a.id === lastRecognizedShape.id);
    const points =
      current && isShapeAnnotation(current) && current.originalPoints
        ? current.originalPoints
        : lastRecognizedShape.originalStroke.points;
    handleBatchReplace(
      [lastRecognizedShape.id],
      [{ ...lastRecognizedShape.originalStroke, points }],
      'Tratto originale ripristinato'
    );
    setLastRecognizedShape(null);
    setSelectedAnnotationIds([]);
  };

  return {
    clearSelection,
    handleBatchReplace,
    handleCommitAnnotation,
    handleEditRecognizedShape,
    handleRedo,
    handleRevertRecognizedShape,
    handleUndo,
    handleUpdateAnnotations,
    pushUndoState,
    selectionClipboard,
  };
}

export type AnnotationEditingApi = ReturnType<typeof useAnnotationEditing>;
