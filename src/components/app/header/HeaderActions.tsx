import { ShieldCheck, FilePlus2, Maximize2, Home } from 'lucide-react';
import { PWAInstallButton } from '../../PWAInstallButton';
import type { AppController } from '../../../hooks/useAppController';

/** Home, proiezione, installazione ed esportazione su schermi larghi. */
export function HeaderActions({ c }: { c: AppController }) {
  const {
    doc,
    handleCloseDocument,
    handleExportVectorPdf,
    isExporting,
    savedExportFileName,
    setInstallGuideOpen,
    setPrivacyModalOpen,
    toggleProjectionMode,
  } = c;
  return (
    <>
      {/* Zone 3: Desktop Home/Close + Projection + Install + Export */}
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            {doc && (
              <>
                <button
                  type="button"
                  onClick={handleCloseDocument}
                  title="Chiudi documento e torna alla Home"
                  className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Home</span>
                </button>
                <button
                  type="button"
                  onClick={toggleProjectionMode}
                  title="Modalità Proiezione a schermo intero pulito"
                  className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Proiezione</span>
                </button>
              </>
            )}
            <PWAInstallButton onShowGuide={() => setInstallGuideOpen(true)} />
            {doc ? (
              <>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExportVectorPdf(false)}
                  title={
                    savedExportFileName
                      ? `Salva le modifiche direttamente su "${savedExportFileName}"`
                      : 'Esporta PDF vettoriale'
                  }
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {isExporting
                    ? 'Esporto...'
                    : savedExportFileName
                      ? `Aggiorna PDF (${savedExportFileName.length > 14 ? `${savedExportFileName.slice(0, 12)}…` : savedExportFileName})`
                      : 'Esporta PDF'}
                </button>
                {savedExportFileName && (
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportVectorPdf(true)}
                    title="Salva con nome su un nuovo file PDF"
                    aria-label="Salva con nome su un nuovo file PDF"
                    className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPrivacyModalOpen(true)}
                className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Privacy</span>
              </button>
            )}
          </div>
    </>
  );
}
