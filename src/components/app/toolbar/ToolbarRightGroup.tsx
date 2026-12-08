import { Undo2, Redo2, ZoomIn, ZoomOut, LayoutGrid, ChevronRight, ChevronLeft, SlidersHorizontal } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Annulla/ripeti, zoom, opzioni intelligenti e pannelli. */
export function ToolbarRightGroup({ c }: { c: AppController }) {
  const {
    handleRedo,
    handleUndo,
    redoStack,
    setMobileMenuOpen,
    setSidebarOpen,
    setThumbnailsSidebarOpen,
    setWritingOptionsOpen,
    setZoom,
    sidebarOpen,
    thumbnailsSidebarOpen,
    undoStack,
    writingOptionsOpen,
    zoom,
  } = c;
  return (
    <>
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
    </>
  );
}
