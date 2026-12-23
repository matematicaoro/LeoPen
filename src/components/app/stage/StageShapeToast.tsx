import { useEffect, useRef } from 'react';
import { Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Dopo quanto l'avviso della forma riconosciuta sparisce da solo, se non lo si usa. */
const SHAPE_NOTICE_MS = 4000;

/** Avviso in basso: forma riconosciuta e messaggi brevi. */
export function StageShapeToast({ c }: { c: AppController }) {
  const {
    clearSelection,
    doc,
    handleEditRecognizedShape,
    handleRevertRecognizedShape,
    lastRecognizedShape,
    selectedAnnotationIds,
    setLastRecognizedShape,
    toastMsg,
  } = c;
  const shapeId = lastRecognizedShape?.id;
  const editing = !!shapeId && selectedAnnotationIds.includes(shapeId);
  const visible = !!shapeId && !!doc?.annotations.some((a) => a.id === shapeId);

  // Senza «Modifica» l'avviso se ne va da solo; finita la modifica (tocco a vuoto, Esc) sparisce subito.
  const editedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!shapeId) return;
    if (editing) {
      editedIdRef.current = shapeId;
      return;
    }
    if (editedIdRef.current === shapeId) {
      setLastRecognizedShape(null);
      return;
    }
    const timer = window.setTimeout(() => setLastRecognizedShape(null), SHAPE_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [shapeId, editing, setLastRecognizedShape]);

  return (
    <>
      {/* Bottom-Center Recognized Shape Quick Action / Toast */}
        {(lastRecognizedShape || toastMsg) && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex w-[calc(100%-24px)] max-w-md sm:w-auto sm:max-w-none -translate-x-1/2 flex-col items-center gap-2">
            {lastRecognizedShape && visible && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
                <span>
                  Forma: <strong>{lastRecognizedShape.label}</strong>
                </span>
                {editing ? (
                  <span className="hidden sm:inline text-slate-300">Trascina le maniglie per ridimensionare</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleEditRecognizedShape}
                    title="Mostra le maniglie per spostare o ridimensionare la forma"
                    className="flex items-center gap-1 rounded bg-white/15 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/25 whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>Modifica</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRevertRecognizedShape}
                  className="flex items-center gap-1 rounded bg-white/15 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/25 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Mantieni tratto libero</span>
                </button>
                {editing && <button
                  type="button"
                  onClick={clearSelection}
                  title="Deseleziona la forma (Esc)"
                  className="flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                >
                  <Check className="h-3 w-3" />
                  <span>Fatto</span>
                </button>}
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
