import { Search } from 'lucide-react';
import { HIGHLIGHTER_WIDTHS, PASTEL_HIGHLIGHTERS, PEN_COLORS, PEN_WIDTHS } from '../../../appConstants';
import type { AppController } from '../../../hooks/useAppController';

/** Barra contestuale con le opzioni dello strumento attivo. */
export function ToolbarSubBar({ c }: { c: AppController }) {
  const {
    computeFitZoom,
    computePageZoom,
    eraserMode,
    eraserRadius,
    highlighterColor,
    highlighterWidth,
    interactionMode,
    penColor,
    penWidth,
    searchInputRef,
    searchOpen,
    setEraserMode,
    setEraserRadius,
    setHighlighterColor,
    setHighlighterWidth,
    setPenColor,
    setPenWidth,
    setSearchOpen,
    setZoom,
    tool,
  } = c;
  return (
    <>
      {/* Slim Contextual Sub-Bar (Only options relevant to the currently active tool) */}
          {interactionMode === 'write' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-2.5 py-1 sm:px-4">
              {tool === 'pen' && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {PEN_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setPenColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`h-4 w-4 rounded-full transition-transform ${
                          penColor === c.hex ? 'ring-2 ring-blue-600 ring-offset-1 scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                    {PEN_WIDTHS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setPenWidth(w)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                          penWidth === w ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'highlighter' && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {PASTEL_HIGHLIGHTERS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setHighlighterColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`h-4 w-4 rounded-full border border-slate-300 transition-transform ${
                          highlighterColor === c.hex
                            ? 'ring-2 ring-blue-600 ring-offset-1 scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                    {HIGHLIGHTER_WIDTHS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setHighlighterWidth(w)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                          highlighterWidth === w ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tool === 'eraser' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setEraserMode('partial')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                        eraserMode === 'partial'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Parziale
                    </button>
                    <button
                      type="button"
                      onClick={() => setEraserMode('scribble')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                        eraserMode === 'scribble'
                          ? 'bg-red-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Scarabocchio
                    </button>
                  </div>
                  {eraserMode === 'partial' && (
                    <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white p-0.5">
                      {[8, 14, 24].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setEraserRadius(r)}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                            eraserRadius === r ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tool === 'select' && (
                <span className="text-[11px] text-slate-600">
                  Traccia liberamente attorno a tratti o formule per spostarli (oppure tocca un elemento)
                </span>
              )}

              {tool === 'laser' && (
                <span className="text-[11px] font-medium text-red-700">
                  Puntatore laser rosso · svanisce dopo 1,8s
                </span>
              )}

              <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500">
                <button
                  type="button"
                  onClick={() => setZoom(computeFitZoom())}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100"
                >
                  Adatta larghezza
                </button>
                <button type="button" onClick={() => setZoom(computePageZoom())} className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-100">Pagina intera</button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((v) => {
                      const next = !v;
                      if (next) window.setTimeout(() => searchInputRef.current?.focus(), 20);
                      return next;
                    });
                  }}
                  className={`flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
                    searchOpen
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Search className="h-3 w-3" />
                  <span>Cerca</span>
                </button>
              </div>
            </div>
          )}
    </>
  );
}
