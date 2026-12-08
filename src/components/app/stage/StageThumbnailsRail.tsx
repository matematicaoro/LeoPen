import { X } from 'lucide-react';
import { SidebarThumbnailsList } from '../../PageThumbnails';
import type { AppController } from '../../../hooks/useAppController';

/** Barra delle miniature a sinistra (a cassetto su schermi piccoli). */
export function StageThumbnailsRail({ c }: { c: AppController }) {
  const {
    activePageIndex,
    doc,
    handleDeletePage,
    handleOpenBookmarkEditor,
    isProjectionMode,
    pdfDocProxy,
    scrollToPage,
    setSidebarOpen,
    setThumbnailsModalOpen,
    setThumbnailsSidebarOpen,
    sidebarOpen,
    thumbnailsSidebarOpen,
  } = c;
  // Mostrato da MainStage solo quando c'è un documento aperto.
  if (!doc) return null;
  return (
    <>
      {/* Mobile Backdrop for Slide-Over Panels */}
        {!isProjectionMode && (thumbnailsSidebarOpen || sidebarOpen) && (
          <div
            onClick={() => {
              setThumbnailsSidebarOpen(false);
              setSidebarOpen(false);
            }}
            className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
            aria-hidden="true"
          />
        )}

        {/* Left Page Thumbnails Rail (Drawer on Mobile/Tablet, Docked on Desktop) */}
        {!isProjectionMode && thumbnailsSidebarOpen && (
          <aside className="fixed inset-y-0 left-0 z-40 flex w-60 lg:static lg:z-auto lg:w-52 shrink-0 flex-col border-r border-slate-200 bg-white overflow-y-auto shadow-2xl lg:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-3">
              <h2 className="font-display text-xs font-semibold text-slate-900">
                Miniature ({doc.pages.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1024) setThumbnailsSidebarOpen(false);
                    setThumbnailsModalOpen(true);
                  }}
                  className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Espandi
                </button>
                <button
                  type="button"
                  onClick={() => setThumbnailsSidebarOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
                  aria-label="Chiudi miniature"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <SidebarThumbnailsList
                pages={doc.pages}
                pdfDocProxy={pdfDocProxy}
                annotations={doc.annotations}
                activePageIndex={activePageIndex}
                canEditPages={true}
                onSelectPage={(idx) => {
                  scrollToPage(idx);
                  if (window.innerWidth < 1024) setThumbnailsSidebarOpen(false);
                }}
                onToggleBookmark={handleOpenBookmarkEditor}
                onDeletePage={handleDeletePage}
              />
            </div>
          </aside>
        )}
    </>
  );
}
