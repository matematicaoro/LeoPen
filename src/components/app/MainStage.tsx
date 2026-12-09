import { Bookmark } from 'lucide-react';
import { PdfPageCanvas } from '../PdfPageCanvas';
import { WelcomeHomeScreen } from '../WelcomeHomeScreen';
import { EMPTY_ANNOTATIONS } from '../../appConstants';
import { StageSidebar } from './stage/StageSidebar';
import { StageShapeToast } from './stage/StageShapeToast';
import { ProjectionToolbar } from './stage/ProjectionToolbar';
import { StageThumbnailsRail } from './stage/StageThumbnailsRail';
import type { AppController } from '../../hooks/useAppController';

/** Area principale: miniature, pagine, pannello laterale oppure schermata iniziale. */
export function MainStage({ c }: { c: AppController }) {
  const {
    activePage,
    activePageIndex,
    annotationsByPage,
    computeFitZoom,
    doc,
    eraserMode,
    eraserRadius,
    fileInputRef,
    handleBatchReplace,
    handleCommitAnnotation,
    handleEditLatex,
    handleOpenBookmarkEditor,
    handleStylusDetected,
    handleUpdateAnnotations,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleViewportScroll,
    handleWheelZoom,
    highlighterColor,
    highlighterWidth,
    homeRefreshSignal,
    interactionMode,
    isInstallable,
    isInstalled,
    isProjectionMode,
    loadPdfFile,
    palmRejectionEnabled,
    pdfDocProxy,
    penColor,
    penWidth,
    scribbleAutoEraseEnabled,
    selectedAnnotationIds,
    setActivePageIndex,
    setBackupModalOpen,
    setDoc,
    setGenerateModalOpen,
    setInstallGuideOpen,
    setLastRecognizedShape,
    setPrivacyModalOpen,
    setRedoStack,
    setSelectedAnnotationIds,
    setUndoStack,
    setZoom,
    shapeRecognitionEnabled,
    shapePauseRequired,
    showToast,
    stylusOnlyMode,
    toastMsg,
    tool,
    triggerPwaInstall,
    viewportRef,
    zoom,
  } = c;
  return (
    <>
      {/* Startup Home Screen OR Main Split Stage */}
      {doc ? (
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <StageThumbnailsRail c={c} />

        {/* Center PDF & Whiteboard Viewport */}
        <div
          ref={viewportRef}
          onScroll={handleViewportScroll}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onWheel={handleWheelZoom}
          style={{
            touchAction: interactionMode === 'navigate' ? 'pan-x pan-y pinch-zoom' : 'auto',
          }}
          className={`relative flex-1 overflow-auto px-2.5 py-3 sm:px-6 sm:py-6 ${
            isProjectionMode ? 'bg-slate-950/95 pt-16' : ''
          } ${
            interactionMode === 'navigate' ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          <ProjectionToolbar c={c} />

          {/* Document Info & Active Page Quick Actions Line */}
          {!isProjectionMode && (
            <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800">{doc.title}</span>
                <span aria-hidden="true">·</span>
                <span>{doc.courseName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Pag. {activePageIndex + 1}/{doc.pages.length}
                </span>
              </div>
              {(
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenBookmarkEditor(activePageIndex)}
                    className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      activePage?.bookmarkTitle
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Bookmark className="h-3 w-3" fill={activePage?.bookmarkTitle ? 'currentColor' : 'none'} />
                    <span>{activePage?.bookmarkTitle ? activePage.bookmarkTitle : 'Segnalibro'}</span>
                  </button>

                </div>
              )}
            </div>
          )}

          {/* Pages Stack */}
          <div className="flex w-max min-w-full flex-col items-center gap-6 pb-20">
            {doc.pages.map((page) => (
              <PdfPageCanvas
                key={`${doc.id}_${page.index}`}
                page={page}
                pdfDocProxy={pdfDocProxy}
                docTitle={doc.title}
                courseName={doc.courseName}
                isFirstGeneratedPage={!doc.pdfBlob && !doc.pdfBase64 && page.index === 0}
                zoom={zoom}
                interactionMode={interactionMode}
                tool={tool}
                penColor={penColor}
                penWidth={penWidth}
                highlighterColor={highlighterColor}
                highlighterWidth={highlighterWidth}
                eraserMode={eraserMode}
                eraserRadius={eraserRadius}
                shapeRecognitionEnabled={shapeRecognitionEnabled}
                shapePauseRequired={shapePauseRequired}
                scribbleAutoEraseEnabled={scribbleAutoEraseEnabled}
                palmRejectionEnabled={palmRejectionEnabled}
                stylusOnlyMode={stylusOnlyMode}
                annotations={annotationsByPage.get(page.index) ?? EMPTY_ANNOTATIONS}
                selectedAnnotationIds={selectedAnnotationIds}
                onSelectAnnotations={setSelectedAnnotationIds}
                onCommitAnnotation={handleCommitAnnotation}
                onUpdateAnnotations={handleUpdateAnnotations}
                onBatchReplace={handleBatchReplace}
                onEditLatex={handleEditLatex}
                onStylusDetected={handleStylusDetected}
              />
            ))}

          </div>
        </div>

        <StageShapeToast c={c} />

        <StageSidebar c={c} />
      </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <WelcomeHomeScreen
            onPickPdf={() => fileInputRef.current?.click()}
            onDropPdfFile={(file) => {
              void loadPdfFile(file);
            }}
            onCreateNew={() => setGenerateModalOpen(true)}
            onOpenDocument={(loadedDoc) => {
              setUndoStack([]);
              setRedoStack([]);
              setSelectedAnnotationIds([]);
              setLastRecognizedShape(null);
              setActivePageIndex(0);
              setDoc(loadedDoc);
              if (window.innerWidth < 860) {
                setZoom(computeFitZoom());
              }
              showToast(`Aperto "${loadedDoc.title}".`);
            }}
            onOpenArchive={() => setBackupModalOpen(true)}
            onOpenPrivacy={() => setPrivacyModalOpen(true)}
            onOpenInstallGuide={() => setInstallGuideOpen(true)}
            isInstallVisible={!isInstalled}
            refreshSignal={homeRefreshSignal}
            onTriggerInstall={async () => {
              if (isInstallable) {
                const res = await triggerPwaInstall();
                if (res === 'accepted' || res === 'dismissed') return;
              }
              setInstallGuideOpen(true);
            }}
          />
          {toastMsg && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2">
              <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-center text-xs font-medium text-slate-800 shadow-md">
                {toastMsg}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
