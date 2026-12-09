import { ShieldCheck, HardDrive, FileUp, X, BookOpen } from 'lucide-react';
import { isShapeAnnotation } from '../../../utils/geometry';
import type { AppController } from '../../../hooks/useAppController';

/** Pannello laterale destro: archivio, riepilogo documento, elenco pagine. */
export function StageSidebar({ c }: { c: AppController }) {
  const {
    archiveStatus,
    doc,
    exportTracked,
    fileInputRef,
    isProjectionMode,
    lastBackupAt,
    projectInputRef,
    saveToArchive,
    setBackupModalOpen,
    setPrivacyModalOpen,
    setSidebarOpen,
    showToast,
    sidebarOpen,
  } = c;
  // Mostrato da MainStage solo quando c'è un documento aperto.
  if (!doc) return null;
  return (
    <>
      {/* Right Compact Context Deck (Slide-Over Drawer on Mobile/Tablet, Docked on Desktop) */}
        {!isProjectionMode && sidebarOpen && (
          <aside className="fixed inset-y-0 right-0 z-40 flex w-72 sm:w-80 lg:static lg:z-auto shrink-0 flex-col border-l border-slate-200 bg-white overflow-y-auto shadow-2xl lg:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 lg:hidden">
              <span className="font-display text-xs font-semibold text-slate-900">
                Pannello Documento
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Chiudi pannello"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* 1. Automatic Private Local Archive Status */}
            <div className="border-b border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Salvataggio Locale Privato
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                  {archiveStatus === 'saving'
                    ? 'Salvataggio...'
                    : archiveStatus === 'offline'
                      ? 'Errore salvataggio'
                      : lastBackupAt
                        ? new Date(lastBackupAt).toLocaleTimeString('it-IT', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })
                        : 'Attivo'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>Salvato solo su questo dispositivo con cronologia versioni.</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button className="rounded border p-2 text-xs" onClick={() => void exportTracked(doc).catch(() => showToast('Esportazione progetto non riuscita'))}>Esporta .leopen</button>
                <button className="rounded border p-2 text-xs" onClick={() => projectInputRef.current?.click()}>Importa .leopen</button>
                <button
                  type="button"
                  onClick={() => saveToArchive(doc, true).then(ok => { if (ok) showToast('Versione salvata nell’archivio locale.'); })}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Salva Versione
                </button>
                <button
                  type="button"
                  onClick={() => setBackupModalOpen(true)}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Archivio
                </button>
              </div>
            </div>

            {/* 3. Document Page List Summary */}
            <div className="flex-1 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Riepilogo Documento
                </h2>
                {(
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline md:hidden"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Carica PDF</span>
                  </button>
                )}
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Pagine totali</span>
                  <span className="font-mono tabular-nums text-slate-800">{doc.pages.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Segnalibri</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {doc.pages.filter((p) => Boolean(p.bookmarkTitle)).length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Annotazioni totali</span>
                  <span className="font-mono tabular-nums text-slate-800">{doc.annotations.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Forme geometriche</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {doc.annotations.filter(isShapeAnnotation).length}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <a
                  href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
                  download="Manuale_Leo_Pen.pdf"
                  className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700 hover:text-blue-900 hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Manuale d’Uso (PDF)</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPrivacyModalOpen(true)}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Informativa Privacy &amp; GDPR</span>
                </button>
              </div>
            </div>
          </aside>
        )}
    </>
  );
}
