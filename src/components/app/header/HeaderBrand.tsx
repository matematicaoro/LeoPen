import leoPenBrand from '../../../assets/leo125-icon.png';
import type { AppController } from '../../../hooks/useAppController';

/** Logo e titolo: con un documento aperto riporta alla schermata iniziale. */
export function HeaderBrand({ c }: { c: AppController }) {
  const {
    doc,
    handleCloseDocument,
  } = c;
  return (
    <>
      {/* Zone 1: Brand Logo + Exact Title (acts as Home return when a document is open) */}
          {doc ? (
            <button
              type="button"
              onClick={handleCloseDocument}
              title="Chiudi documento e torna alla schermata iniziale"
              className="flex min-w-0 flex-1 lg:flex-initial items-center gap-2 text-left hover:opacity-80 transition-opacity"
            >
              <img
                src={leoPenBrand}
                alt="Leo Pen - Lavagna PDF"
                className="h-7 w-7 shrink-0 rounded-lg object-cover shadow-sm"
              />
              <span className="font-display truncate text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-slate-900">
                Leo Pen - Lavagna PDF
              </span>
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 lg:flex-initial items-center gap-2">
              <img
                src={leoPenBrand}
                alt="Leo Pen - Lavagna PDF"
                className="h-7 w-7 shrink-0 rounded-lg object-cover shadow-sm"
              />
              <span className="font-display truncate text-[13px] sm:text-sm lg:text-base font-bold tracking-tight text-slate-900">
                Leo Pen - Lavagna PDF
              </span>
            </div>
          )}
    </>
  );
}
