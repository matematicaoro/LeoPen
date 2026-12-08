import { ZoomIn, ShieldCheck, HardDrive, LayoutGrid, FileUp, Grid, Search, Maximize2, BookOpen, Home } from 'lucide-react';
import { PWAInstallButton } from '../../PWAInstallButton';
import type { AppController } from '../../../hooks/useAppController';

/** Menu a tendina su telefono e tablet. */
export function HeaderMobileDrawer({ c }: { c: AppController }) {
  const {
    computeFitZoom,
    doc,
    fileInputRef,
    handleCloseDocument,
    mobileMenuOpen,
    searchInputRef,
    setBackupModalOpen,
    setGenerateModalOpen,
    setInstallGuideOpen,
    setMobileMenuOpen,
    setPrivacyModalOpen,
    setSearchOpen,
    setThumbnailsModalOpen,
    setZoom,
    toggleProjectionMode,
  } = c;
  return (
    <>
      {/* Mobile & Tablet Dropdown Menu Drawer */}
          {mobileMenuOpen && (
            <div className="absolute left-0 right-0 top-full z-50 border-b border-slate-200 bg-white p-3 shadow-xl lg:hidden">
              <div className="grid grid-cols-2 gap-2 text-xs">
                {doc && (
                  <button
                    type="button"
                    onClick={handleCloseDocument}
                    className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-900"
                  >
                    <Home className="h-3.5 w-3.5 text-blue-700" />
                    <span>Chiudi documento e torna alla Home</span>
                  </button>
                )}
                {(
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800"
                    >
                      <FileUp className="h-3.5 w-3.5 text-blue-700" />
                      <span>Carica PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setGenerateModalOpen(true);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800"
                    >
                      <Grid className="h-3.5 w-3.5 text-slate-700" />
                      <span>Genera Foglio</span>
                    </button>
                  </>
                )}
                {doc && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setThumbnailsModalOpen(true);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Griglia Miniature</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setSearchOpen(true);
                        window.setTimeout(() => searchInputRef.current?.focus(), 40);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>Cerca nel PDF</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setBackupModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Archivio Locale</span>
                </button>
                {doc && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setZoom(computeFitZoom());
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>Adatta Pagina</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        toggleProjectionMode();
                      }}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Schermo Intero</span>
                    </button>
                  </>
                )}
                <PWAInstallButton
                  variant="menu"
                  onAction={() => setMobileMenuOpen(false)}
                  onShowGuide={() => setInstallGuideOpen(true)}
                />
                <a
                  href={`${import.meta.env.BASE_URL}Manuale_Leo_Pen.pdf`}
                  download="Manuale_Leo_Pen.pdf"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <BookOpen className="h-3.5 w-3.5 text-blue-700" />
                  <span>Manuale PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPrivacyModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Privacy &amp; GDPR</span>
                </button>
              </div>
            </div>
          )}
    </>
  );
}
