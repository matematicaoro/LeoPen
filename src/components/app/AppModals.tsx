import { Bookmark, X } from 'lucide-react';
import type { PageTemplate } from '../../types/lesson';
import { BackupModal } from '../BackupModal';
import { GeneratePdfModal } from '../GeneratePdfModal';
import { LocalArchiveModal } from '../LocalArchiveModal';
import { PageThumbnailsGridModal } from '../PageThumbnails';
import { OfflineIndicator, PWAInstallGuideModal } from '../PWAInstallButton';
import { PrivacyModal } from '../PrivacyModal';
import { InsertLatexModal } from '../InsertLatexModal';
import type { AppController } from '../../hooks/useAppController';

/** Parte dell'interfaccia di Leo Pen: legge dal controller solo ciò che usa. */
export function AppModals({ c }: { c: AppController }) {
  const {
    activePageIndex,
    addPageTemplate,
    backup,
    backupModalOpen,
    bookmarkModalState,
    computeFitZoom,
    doc,
    exportTracked,
    fileBackupOpen,
    generateModalOpen,
    handleDeletePage,
    handleGenerateDocument,
    handleInsertPageAfter,
    handleOpenBookmarkEditor,
    handleSaveBookmark,
    handleSaveLatex,
    insertAfterIndex,
    installGuideOpen,
    latexModalState,
    pdfDocProxy,
    penColor,
    privacyModalOpen,
    saveToArchive,
    scrollToPage,
    setActivePageIndex,
    setAddPageTemplate,
    setBackupModalOpen,
    setBookmarkModalState,
    setDoc,
    setFileBackupOpen,
    setGenerateModalOpen,
    setHomeRefreshSignal,
    setInsertAfterIndex,
    setInstallGuideOpen,
    setLastRecognizedShape,
    setLatexModalState,
    setMobileMenuOpen,
    setPrivacyModalOpen,
    setRedoStack,
    setSelectedAnnotationIds,
    setThumbnailsModalOpen,
    setUndoStack,
    setZoom,
    showToast,
    storageHealth,
    thumbnailsModalOpen,
  } = c;
  return (
    <>
      {/* Modals */}
      {doc && insertAfterIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={() => setInsertAfterIndex(null)}>
          <form role="dialog" aria-modal="true" aria-label="Inserisci pagina" className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); handleInsertPageAfter(insertAfterIndex); setInsertAfterIndex(null); }}>
            <h3 className="text-base font-semibold">Inserisci pagina</h3>
            <label className="block text-sm">Posizione
              <select autoFocus className="mt-1 block w-full rounded border border-slate-300 bg-white p-2" value={insertAfterIndex} onChange={e => setInsertAfterIndex(Number(e.target.value))}>
                <option value={-1}>Prima della prima pagina</option>
                {doc.pages.map((p, i) => <option key={i} value={i}>Dopo pagina {i + 1}{i === doc.pages.length - 1 ? ' (fine documento)' : ''}</option>)}
              </select>
            </label>
            <label className="block text-sm">Tipo di foglio
              <select className="mt-1 block w-full rounded border border-slate-300 bg-white p-2" value={addPageTemplate} onChange={e => setAddPageTemplate(e.target.value as PageTemplate)}>
                <option value="grid5mm">Quadretti 5 mm</option>
                <option value="cartesian">Piano cartesiano</option>
                <option value="millimeter">Carta millimetrata</option>
                <option value="lined">Rigato con margine</option>
                <option value="blank">Foglio bianco</option>
              </select>
            </label>
            <p className="text-xs text-slate-500">Il foglio mantiene le dimensioni della pagina di riferimento.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded border border-slate-300 px-3 py-2 text-sm" onClick={() => setInsertAfterIndex(null)}>Annulla</button>
              <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">Inserisci</button>
            </div>
          </form>
        </div>
      )}
      <GeneratePdfModal
        isOpen={generateModalOpen}
        onClose={() => setGenerateModalOpen(false)}
        onGenerate={handleGenerateDocument}
      />

      {doc && (
        <PageThumbnailsGridModal
          isOpen={thumbnailsModalOpen}
          onClose={() => setThumbnailsModalOpen(false)}
          pages={doc.pages}
          pdfDocProxy={pdfDocProxy}
          annotations={doc.annotations}
          activePageIndex={activePageIndex}
          canEditPages={true}
          onSelectPage={scrollToPage}
          onToggleBookmark={handleOpenBookmarkEditor}
          onDeletePage={handleDeletePage}
        />
      )}

      {doc && (
        <InsertLatexModal
          isOpen={latexModalState.open}
          initialLatex={latexModalState.editingAnn?.latex}
          initialColor={latexModalState.editingAnn?.color ?? penColor}
          initialFontSize={latexModalState.editingAnn?.fontSize ?? 20}
          isEditing={Boolean(latexModalState.editingAnn)}
          onClose={() => setLatexModalState({ open: false, editingAnn: null })}
          onSave={handleSaveLatex}
        />
      )}

      {/* Bookmark Title Popover / Modal */}
      {doc && bookmarkModalState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Segnalibro Pagina {bookmarkModalState.pageIndex + 1}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookmarkModalState(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveBookmark(bookmarkModalState.pageIndex, bookmarkModalState.title || `Pagina ${bookmarkModalState.pageIndex + 1}`);
              }}
              className="space-y-3"
            >
              <input
                type="text"
                autoFocus
                value={bookmarkModalState.title}
                onChange={(e) =>
                  setBookmarkModalState((prev) => (prev ? { ...prev, title: e.target.value } : null))
                }
                placeholder="Es. Teorema di Rolle, Esercizio 4..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {['Teorema', 'Definizione', 'Dimostrazione', 'Esercizio', 'Ripasso'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setBookmarkModalState((prev) => (prev ? { ...prev, title: preset } : null))
                    }
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2">
                {bookmarkModalState.hasExisting ? (
                  <button
                    type="button"
                    onClick={() => handleSaveBookmark(bookmarkModalState.pageIndex, undefined)}
                    className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    Rimuovi
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookmarkModalState(null)}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Salva
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <LocalArchiveModal
        isOpen={backupModalOpen}
        onClose={() => {
          setBackupModalOpen(false);
          setHomeRefreshSignal((s) => s + 1);
        }}
        currentDocId={doc?.id ?? ''}
        onLoadDocument={(loadedDoc) => {
          setUndoStack([]);
          setRedoStack([]);
          setSelectedAnnotationIds([]);
          setLastRecognizedShape(null);
          setActivePageIndex(0);
          setMobileMenuOpen(false);
          setDoc(loadedDoc);
          if (window.innerWidth < 860) {
            setZoom(computeFitZoom());
          }
          showToast(`Caricato "${loadedDoc.title}" dall’archivio locale.`);
        }}
        onForceSaveNow={doc ? async () => { await saveToArchive(doc, true); } : undefined}
      />

      <BackupModal
        isOpen={fileBackupOpen}
        onClose={() => setFileBackupOpen(false)}
        backup={backup}
        storage={storageHealth}
        canExport={Boolean(doc)}
        onExportNow={() => doc && void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}
      />
      <PrivacyModal
        isOpen={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />

      <PWAInstallGuideModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
      />

      <OfflineIndicator />
    </>
  );
}
