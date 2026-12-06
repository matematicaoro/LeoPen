import leoPenBrand from '../assets/leo-pen-brand.png';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  FileUp,
  FolderOpen,
  Grid,
  HardDrive,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { LocalArchiveSummary, LessonDocument } from '../types/lesson';
import {
  deleteArchiveBackupLocal,
  getArchiveBackupLocal,
  listArchiveBackupsLocal,
} from '../utils/localDocStore';

interface WelcomeHomeScreenProps {
  onPickPdf: () => void;
  onDropPdfFile: (file: File) => void;
  onCreateNew: () => void;
  onOpenDocument: (doc: LessonDocument) => void;
  onOpenArchive: () => void;
  onOpenPrivacy: () => void;
  onOpenInstallGuide: () => void;
  isInstallVisible: boolean;
  onTriggerInstall: () => void;
  refreshSignal?: number;
}

export const WelcomeHomeScreen: React.FC<WelcomeHomeScreenProps> = ({
  onPickPdf,
  onDropPdfFile,
  onCreateNew,
  onOpenDocument,
  onOpenArchive,
  onOpenPrivacy,
  onOpenInstallGuide,
  isInstallVisible,
  onTriggerInstall,
  refreshSignal = 0,
}) => {
  const [recentDocs, setRecentDocs] = useState<LocalArchiveSummary[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const refreshRecent = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const list = await listArchiveBackupsLocal();
      setRecentDocs(list.slice(0, 8));
    } catch {
      setRecentDocs([]);
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    void refreshRecent();
  }, [refreshRecent, refreshSignal]);

  const handleOpenRecent = async (id: string) => {
    const rec = await getArchiveBackupLocal(id);
    if (rec?.document) {
      onOpenDocument(rec.document);
    }
  };

  const handleDeleteRecent = async (id: string) => {
    await deleteArchiveBackupLocal(id);
    await refreshRecent();
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') || file.name.toLowerCase().endsWith('.leopen'))) {
      onDropPdfFile(file);
    }
  };

  return (
    <main
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex-1 overflow-y-auto px-4 py-8 sm:px-8 sm:py-12 transition-colors ${
        isDraggingFile ? 'bg-slate-200/70' : 'bg-[#F4F6F9]'
      }`}
    >
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-4 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-slate-400 bg-white/90 backdrop-blur-[1px]">
          <div className="text-center">
            <FileUp className="mx-auto h-9 w-9 text-slate-700" />
            <p className="mt-2 font-display text-base font-semibold text-slate-900">
              Rilascia qui il file PDF per aprirlo
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-4xl space-y-10">
        {/* Hero / Startup Prompt */}
        <section className="space-y-6">
          <div className="flex items-start gap-4">
            <img
              src={leoPenBrand}
              alt="Logo Leo Pen"
              className="h-12 w-12 shrink-0 rounded-xl object-cover shadow-sm sm:h-14 sm:w-14"
            />
            <div className="min-w-0">
              
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
                Scegli un PDF dal tuo dispositivo oppure crea un nuovo quaderno vuoto.
              </p>
              <span className="text-[10px] text-slate-500">Versione {__APP_VERSION__}</span>
            </div>
          </div>

          {/* Two Primary Entry Actions */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={onPickPdf}
              className="group flex min-h-[124px] flex-col items-start justify-between rounded-xl border border-[#C6D6E6] bg-[#EDF3F8] p-5 text-left text-slate-900 shadow-sm transition-colors hover:border-[#9EB9D4] hover:bg-[#E3ECF4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B547E]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#B8CCE0] bg-white/80">
                  <FileUp className="h-5 w-5 text-[#2B547E]" />
                </span>
                <span className="text-xs font-medium text-[#3A5A7B] whitespace-nowrap">
                  o trascina qui il file
                </span>
              </div>
              <div className="mt-4">
                <div className="font-display text-base font-semibold text-slate-900">
                  Carica PDF o progetto .leopen
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  Apri dispense, verifiche o schede di esercizi su cui scrivere e inserire formule.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onCreateNew}
              className="group flex min-h-[124px] flex-col items-start justify-between rounded-xl border border-[#E5D4B3] bg-[#FAF4E6] p-5 text-left text-slate-900 shadow-sm transition-colors hover:border-[#D2B98A] hover:bg-[#F4EBD4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C621B]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DEC99E] bg-white/80">
                  <Grid className="h-5 w-5 text-[#8C621B]" />
                </span>
              </div>
              <div className="mt-4">
                <div className="font-display text-base font-semibold text-slate-900">
                  Nuovo Foglio o Quaderno
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  Quadretti 5 mm, piano cartesiano, carta millimetrata, rigato con margine o foglio bianco.
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Recent Private Documents on this Device */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Documenti recenti su questo dispositivo
              </h2>
              <p className="text-xs text-slate-500">
                Salvati privatamente in questo browser: clicca Apri per riprendere un lavoro precedente.
              </p>
            </div>
            {recentDocs.length > 0 && (
              <button
                type="button"
                onClick={onOpenArchive}
                className="flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>Vedi archivio</span>
              </button>
            )}
          </div>

          {loadingRecent ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
              Caricamento documenti recenti...
            </div>
          ) : recentDocs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-xs text-slate-500">
              Nessun documento recente salvato su questo dispositivo. I PDF che apri o i quaderni che crei compariranno qui.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {recentDocs.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{item.courseName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.pageCount} pag.</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.annotationCount} annotazioni</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(item.updatedAt).toLocaleString('it-IT', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenRecent(item.id)}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Apri</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecent(item.id)}
                      title="Rimuovi documento dall'archivio locale"
                      aria-label={`Elimina ${item.title}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quiet Utility Footer Links */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-5">
            <a
              href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
              download="Manuale_Leo_Pen.pdf"
              className="flex items-center gap-1.5 font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Scarica Manuale PDF</span>
            </a>
            {isInstallVisible && (
              <button
                type="button"
                onClick={onTriggerInstall}
                className="flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 hover:underline whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-blue-700" />
                <span>Installa Offline (PWA)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
            >
              Guida Installazione
            </button>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Privacy e File Personali</span>
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
};
