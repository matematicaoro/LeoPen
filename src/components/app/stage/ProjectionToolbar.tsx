import { PenTool, Highlighter, Eraser, Lasso, Undo2, Plus, ChevronRight, ChevronLeft, Crosshair, Minimize2 } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Barra mobile degli strumenti in modalità proiezione. */
export function ProjectionToolbar({ c }: { c: AppController }) {
  const {
    activePageIndex,
    doc,
    handleUndo,
    interactionMode,
    isProjectionMode,
    scrollToPage,
    setInsertAfterIndex,
    setInteractionMode,
    setTool,
    toggleProjectionMode,
    tool,
    undoStack,
  } = c;
  // Mostrato da MainStage solo quando c'è un documento aperto.
  if (!doc) return null;
  return (
    <>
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
    </>
  );
}
