import { useEffect } from 'react';
import type { LatexAnnotation } from '../../types/lesson';
import type { AppStateApi } from './useAppState';
import type { ViewportNavigationApi } from './useViewportNavigation';

/** Ricerca di testo nel PDF, nei segnalibri e nelle formule. */
export function useDocumentSearch(deps: AppStateApi & ViewportNavigationApi) {
  const {
    doc,
    pdfDocProxy,
    pdfTextCacheRef,
    scrollToPage,
    searchCurrentIdx,
    searchMatches,
    searchOpen,
    searchQuery,
    setIsSearchingPdf,
    setSearchCurrentIdx,
    setSearchMatches,
  } = deps;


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

  return {
    jumpToSearchMatch,
  };
}

export type DocumentSearchApi = ReturnType<typeof useDocumentSearch>;
