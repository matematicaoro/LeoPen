import React, { useCallback } from 'react';
import type { AppStateApi } from './useAppState';

/** Spostamento e zoom nell'area di lavoro, scorrimento alle pagine. */
export function useViewportNavigation(deps: AppStateApi) {
  const {
    docRef,
    interactionMode,
    panStateRef,
    setActivePageIndex,
    setZoom,
    viewportRef,
  } = deps;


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
    if (e.buttons === 0) {
      // il «sollevato» si è perso (per esempio si è aperta la barra di Windows)
      pan.active = false;
      return;
    }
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

  return {
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleWheelZoom,
    scrollToPage,
  };
}

export type ViewportNavigationApi = ReturnType<typeof useViewportNavigation>;
