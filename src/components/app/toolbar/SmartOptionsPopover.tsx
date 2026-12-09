import { Shapes, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Finestra delle opzioni di scrittura intelligente. */
export function SmartOptionsPopover({ c }: { c: AppController }) {
  const {
    palmRejectionEnabled,
    scribbleAutoEraseEnabled,
    setPalmRejectionEnabled,
    setScribbleAutoEraseEnabled,
    setShapePauseRequired,
    setShapeRecognitionEnabled,
    setStylusOnlyMode,
    setWritingOptionsOpen,
    shapePauseRequired,
    shapeRecognitionEnabled,
    stylusOnlyMode,
    writingOptionsOpen,
  } = c;
  return (
    <>
      {/* Smart Writing Options Popover */}
          {writingOptionsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setWritingOptionsOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-2.5 sm:right-4 top-full z-40 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-slate-900">
                    Opzioni di Scrittura
                  </span>
                  <button
                    type="button"
                    onClick={() => setWritingOptionsOpen(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Chiudi opzioni"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShapeRecognitionEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      shapeRecognitionEnabled
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Shapes className="h-3.5 w-3.5" />
                      Forme Geometriche Auto
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {shapeRecognitionEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {shapeRecognitionEnabled && (
                    <button
                      type="button"
                      onClick={() => setShapePauseRequired((v) => !v)}
                      title="Se attivo, la forma viene riconosciuta solo se tieni fermo il pennino circa mezzo secondo prima di sollevarlo: lettere e simboli restano sempre a mano libera"
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        shapePauseRequired
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">Forme solo dopo una pausa</span>
                      <span className="text-[10px] font-semibold uppercase">
                        {shapePauseRequired ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setScribbleAutoEraseEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      scribbleAutoEraseEnabled
                        ? 'border-slate-800 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Sparkles className="h-3.5 w-3.5" />
                      Scarabocchio Cancella
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {scribbleAutoEraseEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPalmRejectionEnabled((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      palmRejectionEnabled
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Rifiuto Palmo
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {palmRejectionEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {palmRejectionEnabled && (
                    <button
                      type="button"
                      onClick={() => setStylusOnlyMode((v) => !v)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        stylusOnlyMode
                          ? 'border-amber-600 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">Solo Stilo (blocca dita)</span>
                      <span className="text-[10px] font-semibold uppercase">
                        {stylusOnlyMode ? 'SOLO STILO' : 'STILO+DITO'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
    </>
  );
}
