import { Plus, HardDrive, FileUp, FilePlus2, X, Menu } from 'lucide-react';
import type { AppController } from '../../../hooks/useAppController';

/** Pulsante menu e barra dei file su telefono e tablet. */
export function HeaderMobileBar({ c }: { c: AppController }) {
  const {
    doc,
    fileInputRef,
    handleExportVectorPdf,
    isExporting,
    mobileMenuOpen,
    savedExportFileName,
    setBackupModalOpen,
    setGenerateModalOpen,
    setMobileMenuOpen,
    setWritingOptionsOpen,
  } = c;
  return (
    <>
      {/* Mobile & Tablet Menu Button */}
          <button
            type="button"
            onClick={() => {
              setWritingOptionsOpen(false);
              setMobileMenuOpen((v) => !v);
            }}
            aria-label="Apri menu"
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors lg:hidden ${
              mobileMenuOpen
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>Menu</span>
          </button>

          {/* Mobile & Tablet Primary File Bar */}
          <div className="flex w-full items-center gap-1.5 lg:hidden">
            {(
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 active:bg-slate-100 whitespace-nowrap"
                >
                  <FileUp className="h-3.5 w-3.5 text-blue-700" />
                  <span>Carica PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGenerateModalOpen(true)}
                  className="flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 active:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nuovo</span>
                </button>
              </>
            )}
            {doc ? (
              <>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportVectorPdf(false)}
                  className="flex items-center justify-center rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white active:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {isExporting ? 'Esporto...' : savedExportFileName ? 'Aggiorna PDF' : 'Esporta PDF'}
                </button>
                {savedExportFileName && (
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportVectorPdf(true)}
                    title="Salva con nome su un nuovo file PDF"
                    aria-label="Salva con nome su un nuovo file PDF"
                    className="flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 active:bg-slate-50 disabled:opacity-60 shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setBackupModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 active:bg-slate-50 whitespace-nowrap"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>Archivio</span>
              </button>
            )}
          </div>
    </>
  );
}
