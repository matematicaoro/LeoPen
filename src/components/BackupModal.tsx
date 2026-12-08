import React from 'react';
import { FolderOpen, HardDrive, X } from 'lucide-react';
import type { AutoBackupApi } from '../hooks/useAutoBackup';
import { QUOTA_WARN_RATIO, formatBytes, type StorageHealth } from '../utils/storageHealth';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  backup: AutoBackupApi;
  storage: StorageHealth;
  onExportNow: () => void;
  canExport: boolean;
}

const STATUS_TEXT: Record<AutoBackupApi['status'], string> = {
  unsupported: 'Non disponibile in questo browser',
  off: 'Non attivo',
  ready: 'Attivo',
  'needs-permission': 'Serve riconfermare il permesso',
  working: 'Salvataggio in corso…',
  error: 'Ultimo backup non riuscito',
};

export const BackupModal: React.FC<Props> = ({ isOpen, onClose, backup, storage, onExportNow, canExport }) => {
  if (!isOpen) return null;
  const pct = storage.ratio === null ? null : Math.round(storage.ratio * 100);
  const full = storage.ratio !== null && storage.ratio >= QUOTA_WARN_RATIO;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div role="dialog" aria-label="Backup e spazio" className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-slate-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">Backup su file e spazio</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Chiudi" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-slate-600">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Backup automatico in una cartella</h3>
            <p>
              Il browser può cancellare i dati del sito. Una copia <strong>.leopen</strong> in una cartella del computer li mette al sicuro:
              viene aggiornata ogni 5 minuti, e il progetto resta apribile con «Apri progetto .leopen». Si tengono due copie a rotazione.
            </p>
            {!backup.supported ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                Questo browser non permette di scrivere in una cartella. Usa Edge o Chrome sul computer, oppure salva a mano con «Salva progetto .leopen».
              </p>
            ) : (
              <>
                <p>
                  Stato: <strong>{STATUS_TEXT[backup.status]}</strong>
                  {backup.folderName && <> · cartella <strong>{backup.folderName}</strong></>}
                </p>
                {backup.lastAt && (
                  <p>Ultima copia: {new Date(backup.lastAt).toLocaleTimeString('it-IT')}{backup.lastFile ? ` · ${backup.lastFile}` : ''}</p>
                )}
                {backup.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-900">{backup.error}</p>}
                <div className="flex flex-wrap gap-2">
                  {!backup.folderName ? (
                    <button type="button" onClick={() => void backup.chooseFolder()} className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-2 text-white">
                      <FolderOpen className="h-3.5 w-3.5" /> Scegli cartella
                    </button>
                  ) : (
                    <>
                      <button type="button" disabled={!canExport} onClick={() => void backup.backupNow()} className="rounded-md bg-slate-900 px-3 py-2 text-white disabled:opacity-40">
                        {backup.status === 'needs-permission' ? 'Riattiva e salva ora' : 'Salva copia ora'}
                      </button>
                      <button type="button" onClick={() => void backup.chooseFolder()} className="rounded-md border border-slate-300 px-3 py-2">Cambia cartella</button>
                      <button type="button" onClick={() => void backup.disable()} className="rounded-md border border-slate-300 px-3 py-2">Disattiva</button>
                    </>
                  )}
                </div>
              </>
            )}
            <button type="button" disabled={!canExport} onClick={onExportNow} className="rounded-md border border-slate-300 px-3 py-2 disabled:opacity-40">
              Salva progetto .leopen (download)
            </button>
          </section>

          <section className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">Spazio del browser</h3>
            {pct === null ? (
              <p>Lo spazio disponibile non è misurabile in questo browser.</p>
            ) : (
              <>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                  <div className={`h-full ${full ? 'bg-red-600' : 'bg-emerald-600'}`} style={{ width: `${Math.max(1, pct)}%` }} />
                </div>
                <p>
                  Usato {formatBytes(storage.usage ?? 0)} su {formatBytes(storage.quota ?? 0)} ({pct}%).
                  {full && <strong className="text-red-700"> Spazio quasi esaurito: esporta i progetti importanti ed elimina archivi dal pannello Archivio.</strong>}
                </p>
              </>
            )}
            <p>
              Protezione dalla cancellazione automatica:{' '}
              <strong>
                {storage.persisted === null ? 'non verificabile' : storage.persisted ? 'concessa dal browser' : 'non concessa (il browser potrebbe cancellare i dati se manca spazio)'}
              </strong>
              {storage.persisted === false && '. Installando l’app (PWA) il permesso viene di solito concesso.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
