import { useCallback, useMemo } from 'react';
import type { AnnotationItem } from '../../types/lesson';
import type { AppStateApi } from './useAppState';
import type { AnnotationEditingApi } from './useAnnotationEditing';

/** Pagina attiva, selezione, rilevamento stilo e valori derivati. */
export function useWorkspaceDerived(deps: AppStateApi & AnnotationEditingApi) {
  const {
    activePageIndex,
    doc,
    palmRejectionEnabled,
    pushUndoState,
    scrollRafRef,
    selectedAnnotationIds,
    setActivePageIndex,
    setDoc,
    setLastRecognizedShape,
    setSelectedAnnotationIds,
    setStylusOnlyMode,
    showToast,
    stylusOnlyMode,
    viewportRef,
  } = deps;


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

  return {
    activePage,
    annotationsByPage,
    deleteSelectedAnnotations,
    handleStylusDetected,
    handleViewportScroll,
    selectedCount,
  };
}

export type WorkspaceDerivedApi = ReturnType<typeof useWorkspaceDerived>;
