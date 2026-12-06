import React, { useEffect, useState } from 'react';
import { X, HardDrive, RotateCcw, Trash2, History, FolderOpen } from 'lucide-react';
import type { LocalArchiveSummary, LocalSnapshotMeta, LessonDocument } from '../types/lesson';
import {
  deleteArchiveBackupLocal,
  getArchiveBackupLocal,
  getArchiveSnapshotLocal,
  listArchiveBackupsLocal,
} from '../utils/localDocStore';

interface LocalArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDocId: string;
  onLoadDocument: (doc: LessonDocument) => void;
  onForceSaveNow?: () => Promise<void>;
}

export const LocalArchiveModal: React.FC<LocalArchiveModalProps> = ({
  isOpen,
  onClose,
  currentDocId,
  onLoadDocument,
  onForceSaveNow,
}) => {
  const [backups, setBackups] = useState<LocalArchiveSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<LocalSnapshotMeta[]>([]);

  const fetchBackups = async () => {
    setLoading(true);
    try {
      const list = await listArchiveBackupsLocal();
      setBackups(list);
    } catch {
      setBackups([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchBackups();
      setSelectedId(null);
      setSnapshots([]);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInspect = async (id: string) => {
    if (selectedId === id) {
      setSelectedId(null);
      setSnapshots([]);
      return;
    }
    setSelectedId(id);
    try {
      const data = await getArchiveBackupLocal(id);
      setSnapshots(data?.snapshots || []);
    } catch {
      setSnapshots([]);
    }
  };

  const handleOpenBackup = async (id: string) => {
    const data = await getArchiveBackupLocal(id);
    if (!data?.document) return;
    onLoadDocument(data.document);
    onClose();
  };

  const handleRestoreSnapshot = async (docId: string, snapshotId: string) => {
    const doc = await getArchiveSnapshotLocal(docId, snapshotId);
    if (!doc) return;
    onLoadDocument(doc);
    onClose();
  };

  const handleDelete = async (id: string) => {
    await deleteArchiveBackupLocal(id);
    await fetchBackups();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-2.5 sm:p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2 min-w-0">
            <HardDrive className="h-4 w-4 shrink-0 text-blue-700" />
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
              Archivio Privato sul Dispositivo
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {currentDocId && onForceSaveNow && (
              <button
                type="button"
                onClick={async () => {
                  await onForceSaveNow();
                  await fetchBackups();
                }}
                className="rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Salva Versione Ora
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
          <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            I documenti e la cronologia delle versioni sono salvati privatamente solo su questo dispositivo e non sono visibili ad altri utenti o dispositivi.
          </p>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Caricamento archivio locale...</p>
          ) : backups.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nessun documento salvato in archivio. Le modifiche vengono salvate automaticamente sul tuo dispositivo.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {backups.map((b) => {
                const isCurrent = b.id === currentDocId;
                const isExpanded = selectedId === b.id;
                return (
                  <div key={b.id} className="p-3 sm:p-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {b.title} {isCurrent ? '· Corrente' : ''}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{b.courseName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{b.pageCount} pag.</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{b.annotationCount} tratti</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(b.updatedAt).toLocaleString('it-IT', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleInspect(b.id)}
                          className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>Versioni ({b.snapshotCount})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBackup(b.id)}
                          className="flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Apri</span>
                        </button>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleDelete(b.id)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Elimina documento dall'archivio"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && snapshots.length > 0 && (
                      <div className="mt-3 border-t border-slate-100 pt-2.5 space-y-1.5">
                        {snapshots.map((s) => (
                          <div
                            key={s.snapshotId}
                            className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 text-slate-600 font-mono tabular-nums">
                              <span>
                                {new Date(s.savedAt).toLocaleString('it-IT', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                })}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{s.annotationCount} annotazioni</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRestoreSnapshot(b.id, s.snapshotId)}
                              className="flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Ripristina</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
