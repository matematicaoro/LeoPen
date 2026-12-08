import { Search, ChevronUp, ChevronDown, X } from 'lucide-react';
import type { AppController } from '../../hooks/useAppController';

/** Parte dell'interfaccia di Leo Pen: legge dal controller solo ciò che usa. */
export function SearchBar({ c }: { c: AppController }) {
  const {
    doc,
    isProjectionMode,
    isSearchingPdf,
    jumpToSearchMatch,
    searchCurrentIdx,
    searchInputRef,
    searchMatches,
    searchOpen,
    searchQuery,
    setSearchOpen,
    setSearchQuery,
  } = c;
  return (
    <>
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
    </>
  );
}
