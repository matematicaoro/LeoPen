import { useCallback, useEffect } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { base64ToUint8Array, PAGE_WIDTH } from '../../utils/pdfVector';
import { loadExportHandle } from '../../utils/exportHandleStore';
import type { AppStateApi } from './useAppState';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** Zoom, metadati della pagina, caricamento del PDF con PDF.js. */
export function useViewerSetup(deps: AppStateApi) {
  const {
    activePageIndex,
    doc,
    exportFileHandleRef,
    pdfTextCacheRef,
    setPdfDocProxy,
    setSavedExportFileName,
    setSearchCurrentIdx,
    setSearchMatches,
    setZoom,
    showToast,
    viewportRef,
  } = deps;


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

  return {
    computeFitZoom,
    computePageZoom,
  };
}

export type ViewerSetupApi = ReturnType<typeof useViewerSetup>;
