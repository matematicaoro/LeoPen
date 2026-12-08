import { PenTool, Highlighter, Eraser, Lasso, Hand, Plus, Trash2, Copy, Scissors, ClipboardPaste, Crosshair, Sigma, ImagePlus } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Modalità, strumenti di scrittura, formule e immagini. */
export function ToolbarLeftGroup({ c }: { c: AppController }) {
  const {
    activePageIndex,
    deleteSelectedAnnotations,
    imageInputRef,
    interactionMode,
    selectedCount,
    selectionClipboard,
    setInsertAfterIndex,
    setInteractionMode,
    setLatexModalState,
    setSelectedAnnotationIds,
    setTool,
    tool,
  } = c;
  return (
    <>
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

                  {interactionMode === 'write' && (selectedCount > 0 || selectionClipboard.hasClip) && (
                    <div className="flex items-center gap-0.5" role="group" aria-label="Copia e incolla selezione">
                      {selectedCount > 0 && (
                        <>
                          <button
                            type="button"
                            title="Copia la selezione (Ctrl+C)"
                            onClick={selectionClipboard.copyFromUi}
                            className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copia</span>
                          </button>
                          <button
                            type="button"
                            title="Taglia la selezione (Ctrl+X)"
                            onClick={selectionClipboard.cutFromUi}
                            className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Scissors className="h-3.5 w-3.5" />
                            <span>Taglia</span>
                          </button>
                        </>
                      )}
                      {selectionClipboard.hasClip && (
                        <button
                          type="button"
                          title="Incolla sulla pagina attiva (Ctrl+V)"
                          onClick={() => { selectionClipboard.pasteFromUi(); }}
                          className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" />
                          <span>Incolla</span>
                        </button>
                      )}
                    </div>
                  )}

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
    </>
  );
}
