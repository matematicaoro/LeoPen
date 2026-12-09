import { Check, RotateCcw } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Avviso in basso: forma riconosciuta e messaggi brevi. */
export function StageShapeToast({ c }: { c: AppController }) {
  const {
    clearSelection,
    handleRevertRecognizedShape,
    lastRecognizedShape,
    selectedAnnotationIds,
    toastMsg,
  } = c;
  return (
    <>
      {/* Bottom-Center Recognized Shape Quick Action / Toast */}
        {(lastRecognizedShape || toastMsg) && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex w-[calc(100%-24px)] max-w-md sm:w-auto sm:max-w-none -translate-x-1/2 flex-col items-center gap-2">
            {lastRecognizedShape && selectedAnnotationIds.includes(lastRecognizedShape.id) && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
                <span>
                  Forma: <strong>{lastRecognizedShape.label}</strong>
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
                <span className="hidden sm:inline text-slate-300">Trascina le maniglie per ridimensionare</span>
                <button
                  type="button"
                  onClick={handleRevertRecognizedShape}
                  className="flex items-center gap-1 rounded bg-white/15 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/25 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Mantieni tratto libero</span>
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  title="Deseleziona la forma (Esc)"
                  className="flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                >
                  <Check className="h-3 w-3" />
                  <span>Fatto</span>
                </button>
              </div>
            )}
            {toastMsg && (
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-center text-xs font-medium text-slate-800 shadow-md">
                {toastMsg}
              </div>
            )}
          </div>
        )}
    </>
  );
}
