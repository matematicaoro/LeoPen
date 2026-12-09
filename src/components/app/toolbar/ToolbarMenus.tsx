import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen, ChevronDown, FilePlus2, FileUp, FolderOpen, Grid, HardDrive, Home, LayoutGrid, Maximize2, PanelRight,
  Save, Search, ShieldCheck, SlidersHorizontal, ZoomIn, ZoomOut, Files, FileText,
} from 'lucide-react';
import { PWAInstallButton } from '../../PWAInstallButton';
import type { AppController } from '../../../hooks/useAppController';

type MenuId = 'pages' | 'file';
interface Anchor { left: number; top: number }

const TRIGGER = 'flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap transition-colors';
const ITEM = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent';

function Item({ icon, children, ...rest }: { icon: ReactNode; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={ITEM}>
      <span className="text-blue-700">{icon}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

/** Menu «Pagine», «Opzioni» e «File»: raccolgono ciò che prima era sparso in intestazione e barre. */
export function ToolbarMenus({ c }: { c: AppController }) {
  const {
    activePageIndex, backup, computeFitZoom, computePageZoom, doc, exportTracked, fileInputRef, handleCloseDocument,
    handleExportVectorPdf, importBusy, isExporting, projectInputRef, savedExportFileName, searchInputRef,
    setBackupModalOpen, setFileBackupOpen, setGenerateModalOpen, setImportStatus, setInsertAfterIndex, setInstallGuideOpen,
    setMobileMenuOpen, setPrivacyModalOpen, setSearchOpen, setSidebarOpen, setThumbnailsSidebarOpen, setWritingOptionsOpen,
    setZoom, sidebarOpen, thumbnailsSidebarOpen, toggleProjectionMode, writingOptionsOpen, zoom,
  } = c;
  const [open, setOpen] = useState<MenuId | null>(null);
  const [anchor, setAnchor] = useState<Anchor>({ left: 8, top: 56 });

  const toggle = (id: MenuId) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (open === id) { setOpen(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const width = 300;
    setAnchor({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: r.bottom + 4 });
    setWritingOptionsOpen(false);
    setMobileMenuOpen(false);
    setOpen(id);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const run = (fn: () => void) => () => { setOpen(null); fn(); };
  if (!doc) return null;

  return (
    <>
      <button
        type="button"
        aria-expanded={open === 'pages'}
        onClick={toggle('pages')}
        title="Pagine, zoom e ricerca"
        className={`${TRIGGER} ${open === 'pages' ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
      >
        <Files className="h-4 w-4" />
        <span className="hidden lg:inline">Pagine</span>
        <ChevronDown className="h-3 w-3" />
      </button>

      <button
        type="button"
        aria-expanded={writingOptionsOpen}
        onClick={() => { setOpen(null); setMobileMenuOpen(false); setWritingOptionsOpen((v) => !v); }}
        title="Opzioni scrittura (Forme automatiche, Rifiuto palmo, Scarabocchio)"
        className={`${TRIGGER} ${writingOptionsOpen ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
      >
        <SlidersHorizontal className="h-4 w-4" />
        <span className="hidden lg:inline">Opzioni</span>
        <ChevronDown className="h-3 w-3" />
      </button>

      <button
        type="button"
        aria-expanded={open === 'file'}
        onClick={toggle('file')}
        title="File, archivio e altro"
        className={`${TRIGGER} ${open === 'file' ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
      >
        <FileText className="h-4 w-4" />
        <span className="hidden lg:inline">File</span>
        <ChevronDown className="h-3 w-3" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(null)} aria-hidden="true" />
          <div
            role="group"
            aria-label={open === 'pages' ? 'Menu Pagine' : 'Menu File'}
            style={{ left: anchor.left, top: anchor.top }}
            className="fixed z-40 max-h-[70dvh] w-[300px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            {open === 'pages' && (
              <>
                <Item icon={<LayoutGrid className="h-4 w-4" />} aria-pressed={thumbnailsSidebarOpen} onClick={() => setThumbnailsSidebarOpen((v) => { const next = !v; if (next && window.innerWidth < 1024) setSidebarOpen(false); return next; })}>
                  {thumbnailsSidebarOpen ? 'Nascondi miniature' : 'Mostra miniature'}
                </Item>
                <Item icon={<PanelRight className="h-4 w-4" />} aria-pressed={sidebarOpen} onClick={() => setSidebarOpen((s) => { const next = !s; if (next && window.innerWidth < 1024) setThumbnailsSidebarOpen(false); return next; })}>
                  {sidebarOpen ? 'Nascondi pannello documento' : 'Mostra pannello documento'}
                </Item>
                <Item icon={<Grid className="h-4 w-4" />} title="Scegli posizione e tipo del nuovo foglio" onClick={run(() => setInsertAfterIndex(activePageIndex))}>
                  Inserisci pagina
                </Item>
                <Item icon={<Search className="h-4 w-4" />} onClick={run(() => { setSearchOpen(true); window.setTimeout(() => searchInputRef.current?.focus(), 40); })}>
                  Cerca nel PDF
                </Item>
                <div className="my-1 border-t border-slate-100" />
                <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="text-sm font-medium text-slate-800">Zoom</span>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="Riduci zoom" onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50"><ZoomOut className="h-4 w-4" /></button>
                    <button type="button" title="Ripristina zoom 100%" onClick={() => setZoom(1)} className="h-9 min-w-14 rounded-lg px-2 font-mono text-sm tabular-nums hover:bg-slate-100">{Math.round(zoom * 100)}%</button>
                    <button type="button" aria-label="Aumenta zoom" onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50"><ZoomIn className="h-4 w-4" /></button>
                  </div>
                </div>
                <Item icon={<ZoomIn className="h-4 w-4" />} onClick={run(() => setZoom(computeFitZoom()))}>Adatta larghezza</Item>
                <Item icon={<Maximize2 className="h-4 w-4" />} onClick={run(() => setZoom(computePageZoom()))}>Pagina intera</Item>
              </>
            )}

            {open === 'file' && (
              <>
                <Item icon={<FileUp className="h-4 w-4" />} onClick={run(() => fileInputRef.current?.click())}>Carica PDF</Item>
                <Item icon={<Grid className="h-4 w-4" />} onClick={run(() => setGenerateModalOpen(true))}>Nuovo foglio</Item>
                <div className="my-1 border-t border-slate-100" />
                <Item icon={<FolderOpen className="h-4 w-4" />} disabled={importBusy} onClick={run(() => projectInputRef.current?.click())}>Apri progetto .leopen</Item>
                <Item icon={<Save className="h-4 w-4" />} disabled={importBusy} onClick={run(() => void exportTracked(doc).catch((error) => setImportStatus(String(error))))}>Salva progetto .leopen</Item>
                <Item
                  icon={<HardDrive className="h-4 w-4" />}
                  title="Backup su file e spazio del browser"
                  onClick={run(() => setFileBackupOpen(true))}
                >
                  <span className="flex items-center gap-2">
                    Backup su file
                    <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${backup.status === 'ready' || backup.status === 'working' ? 'bg-emerald-500' : backup.status === 'needs-permission' || backup.status === 'error' ? 'bg-amber-500' : 'bg-slate-300'}`} />
                  </span>
                </Item>
                <Item icon={<HardDrive className="h-4 w-4" />} title="Archivio privato sul dispositivo e cronologia versioni" onClick={run(() => setBackupModalOpen(true))}>Archivio locale</Item>
                <Item icon={<Save className="h-4 w-4" />} disabled={isExporting} title="Crea il PDF con le annotazioni" onClick={run(() => handleExportVectorPdf(false))}>
                  Scarica PDF annotato
                </Item>
                {savedExportFileName && (
                  <Item icon={<FilePlus2 className="h-4 w-4" />} disabled={isExporting} aria-label="Salva con nome su un nuovo file PDF" title="Salva con nome su un nuovo file PDF" onClick={run(() => handleExportVectorPdf(true))}>
                    Salva PDF con nome…
                  </Item>
                )}
                <div className="my-1 border-t border-slate-100" />
                <Item icon={<Maximize2 className="h-4 w-4" />} title="Modalità Proiezione a schermo intero pulito" onClick={run(toggleProjectionMode)}>Proiezione</Item>
                <Item icon={<Home className="h-4 w-4" />} title="Chiudi documento e torna alla Home" onClick={run(handleCloseDocument)}>Chiudi e torna alla Home</Item>
                <div className="my-1 border-t border-slate-100" />
                <div className="[&>button]:w-full [&>button]:rounded-lg [&>button]:border-0 [&>button]:px-3 [&>button]:py-2.5 [&>button]:text-sm [&>button]:hover:bg-slate-100">
                  <PWAInstallButton variant="menu" onAction={() => setOpen(null)} onShowGuide={() => setInstallGuideOpen(true)} />
                </div>
                <a
                  href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
                  download="Manuale_Leo_Pen.pdf"
                  onClick={() => setOpen(null)}
                  className={ITEM}
                  title="Scarica il manuale d’uso in formato PDF"
                >
                  <span className="text-blue-700"><BookOpen className="h-4 w-4" /></span>
                  <span>Manuale PDF</span>
                </a>
                <Item icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />} onClick={run(() => setPrivacyModalOpen(true))}>Privacy e GDPR</Item>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** Il pulsante principale: esporta o aggiorna il PDF. */
export function ExportButton({ c }: { c: AppController }) {
  const { doc, handleExportVectorPdf, isExporting, savedExportFileName } = c;
  if (!doc) return null;
  return (
    <button
      type="button"
      disabled={isExporting}
      onClick={() => handleExportVectorPdf(false)}
      title={savedExportFileName ? `Salva le modifiche direttamente su "${savedExportFileName}"` : 'Esporta PDF vettoriale'}
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
    >
      <Save className="h-4 w-4" />
      <span>
        {isExporting
          ? 'Esporto...'
          : savedExportFileName
            ? `Aggiorna PDF (${savedExportFileName.length > 14 ? `${savedExportFileName.slice(0, 12)}…` : savedExportFileName})`
            : 'Esporta PDF'}
      </span>
    </button>
  );
}
