
import type { AppController } from '../../../hooks/useAppController';

/** Collegamenti di navigazione su schermi larghi. */
export function HeaderNav({ c }: { c: AppController }) {
  const {
    doc,
    fileInputRef,
    searchInputRef,
    setBackupModalOpen,
    setGenerateModalOpen,
    setSearchOpen,
    setThumbnailsSidebarOpen,
  } = c;
  return (
    <>
      {/* Zone 2: Desktop Single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-4 text-xs font-medium text-slate-600">
            {(
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Carica PDF
                </button>
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(true)}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Nuovo Foglio
                </button>
              </>
            )}
            {doc && (
              <>
                <button
                  type="button"
                  onClick={() => setThumbnailsSidebarOpen((v) => !v)}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Miniature
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((v) => {
                      const next = !v;
                      if (next) window.setTimeout(() => searchInputRef.current?.focus(), 20);
                      return next;
                    });
                  }}
                  className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Cerca
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              title="Archivio privato sul dispositivo e cronologia versioni"
            >
              Archivio
            </button>
            <a
              href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
              download="Manuale_Leo_Pen.pdf"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              title="Scarica il manuale d’uso in formato PDF"
            >
              Manuale
            </a>
          </nav>
    </>
  );
}
