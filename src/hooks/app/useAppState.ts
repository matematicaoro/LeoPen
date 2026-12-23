import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { AnnotationItem, EraserMode, InteractionMode, LatexAnnotation, LessonDocument, PageTemplate, StrokeAnnotation, ToolType } from '../../types/lesson';
import { PAGE_WIDTH } from '../../utils/pageBasics';
import { type ExportFileHandle } from '../../utils/exportHandleStore';
import { useStorageHealth } from '../useStorageHealth';
import { useAutoBackup } from '../useAutoBackup';
import { usePWAInstall } from '../usePWAInstall';
import { loadStylusOnly, saveStylusOnly } from '../../utils/stylusPreference';
import { DEFAULT_ERASER_RADIUS, DEFAULT_PEN_WIDTH, PASTEL_HIGHLIGHTERS, PEN_COLORS } from '../../appConstants';


/** Stato di base: documento, strumenti, pannelli, riferimenti. */
export function useAppState() {


  const [doc, setDoc] = useState<LessonDocument | null>(null);
  const { health: storageHealth } = useStorageHealth();
  const [fileBackupOpen, setFileBackupOpen] = useState(false);
  const [homeRefreshSignal, setHomeRefreshSignal] = useState(0);
  const { isInstallable, isInstalled, install: triggerPwaInstall } = usePWAInstall();
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('write');
  const [tool, setTool] = useState<ToolType>('pen');

  // Pen & Highlighter Settings
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState(DEFAULT_PEN_WIDTH);
  const [highlighterColor, setHighlighterColor] = useState(PASTEL_HIGHLIGHTERS[0].hex);
  const [highlighterWidth, setHighlighterWidth] = useState(22);

  // Eraser Settings
  const [eraserMode, setEraserMode] = useState<EraserMode>('partial');
  const [eraserRadius, setEraserRadius] = useState(DEFAULT_ERASER_RADIUS);

  // Smart Assistance & Palm Rejection
  const [shapeRecognitionEnabled, setShapeRecognitionEnabled] = useState(true);
  const [shapePauseRequired, setShapePauseRequired] = useState(false);
  const [scribbleAutoEraseEnabled, setScribbleAutoEraseEnabled] = useState(true);
  const [palmRejectionEnabled, setPalmRejectionEnabled] = useState(true);
  const [stylusOnlyMode, setStylusOnlyMode] = useState(loadStylusOnly);
  useEffect(() => saveStylusOnly(stylusOnlyMode), [stylusOnlyMode]);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<AnnotationItem[][]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationItem[][]>([]);

  // Selection & Auto-Recognized Shape Revert Banner
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>([]);
  const [lastRecognizedShape, setLastRecognizedShape] = useState<{
    id: string;
    label: string;
    originalStroke: StrokeAnnotation;
  } | null>(null);

  // Viewport & PDF State
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    if (window.innerWidth >= 860) return 1;
    return Math.max(0.35, Math.min(1, Number(((window.innerWidth - 20) / PAGE_WIDTH).toFixed(2))));
  });
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [pdfDocProxy, setPdfDocProxy] = useState<PDFDocumentProxy | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [savedExportFileName, setSavedExportFileName] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [thumbnailsSidebarOpen, setThumbnailsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [writingOptionsOpen, setWritingOptionsOpen] = useState(false);

  // Modals & Punto 1/2 Overlays
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [thumbnailsModalOpen, setThumbnailsModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [addPageTemplate, setAddPageTemplate] = useState<PageTemplate>('grid5mm');
  const [insertAfterIndex, setInsertAfterIndex] = useState<number | null>(null);
  const [latexModalState, setLatexModalState] = useState<{
    open: boolean;
    editingAnn: LatexAnnotation | null;
  }>({ open: false, editingAnn: null });
  const [bookmarkModalState, setBookmarkModalState] = useState<{
    pageIndex: number;
    title: string;
    hasExisting: boolean;
  } | null>(null);
  const [isProjectionMode, setIsProjectionMode] = useState(false);

  // PDF Text Search State
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<{ pageIndex: number; count: number; snippet: string }[]>([]);
  const [searchCurrentIdx, setSearchCurrentIdx] = useState(0);
  const [isSearchingPdf, setIsSearchingPdf] = useState(false);

  // Private Local Archive & Optional Live Session Status
  const [archiveStatus, setArchiveStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);

  const docRef = useRef(doc);
  docRef.current = doc;
  const backup = useAutoBackup(docRef, doc);
  const activePageIndexRef = useRef(activePageIndex);
  activePageIndexRef.current = activePageIndex;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pdfTextCacheRef = useRef<{ docId: string; pages: Map<number, string> }>({
    docId: '',
    pages: new Map(),
  });
  const exportFileHandleRef = useRef<ExportFileHandle | null>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  return {
    activePageIndex,
    activePageIndexRef,
    addPageTemplate,
    archiveStatus,
    backup,
    backupModalOpen,
    bookmarkModalState,
    doc,
    docRef,
    eraserMode,
    eraserRadius,
    exportFileHandleRef,
    fileBackupOpen,
    fileInputRef,
    generateModalOpen,
    highlighterColor,
    highlighterWidth,
    homeRefreshSignal,
    imageInputRef,
    importBusy,
    importStatus,
    insertAfterIndex,
    installGuideOpen,
    interactionMode,
    isExporting,
    isInstallable,
    isInstalled,
    isProjectionMode,
    isSearchingPdf,
    lastBackupAt,
    lastRecognizedShape,
    latexModalState,
    mobileMenuOpen,
    palmRejectionEnabled,
    panStateRef,
    pdfDocProxy,
    pdfTextCacheRef,
    penColor,
    penWidth,
    privacyModalOpen,
    projectInputRef,
    redoStack,
    savedExportFileName,
    scribbleAutoEraseEnabled,
    scrollRafRef,
    searchCurrentIdx,
    searchInputRef,
    searchMatches,
    searchOpen,
    searchQuery,
    selectedAnnotationIds,
    setActivePageIndex,
    setAddPageTemplate,
    setArchiveStatus,
    setBackupModalOpen,
    setBookmarkModalState,
    setDoc,
    setEraserMode,
    setEraserRadius,
    setFileBackupOpen,
    setGenerateModalOpen,
    setHighlighterColor,
    setHighlighterWidth,
    setHomeRefreshSignal,
    setImportBusy,
    setImportStatus,
    setInsertAfterIndex,
    setInstallGuideOpen,
    setInteractionMode,
    setIsExporting,
    setIsProjectionMode,
    setIsSearchingPdf,
    setLastBackupAt,
    setLastRecognizedShape,
    setLatexModalState,
    setMobileMenuOpen,
    setPalmRejectionEnabled,
    setPdfDocProxy,
    setPenColor,
    setPenWidth,
    setPrivacyModalOpen,
    setRedoStack,
    setSavedExportFileName,
    setScribbleAutoEraseEnabled,
    setSearchCurrentIdx,
    setSearchMatches,
    setSearchOpen,
    setSearchQuery,
    setSelectedAnnotationIds,
    setShapeRecognitionEnabled,
    setShapePauseRequired,
    setSidebarOpen,
    setStylusOnlyMode,
    setThumbnailsModalOpen,
    setThumbnailsSidebarOpen,
    setTool,
    setUndoStack,
    setWritingOptionsOpen,
    setZoom,
    shapeRecognitionEnabled,
    shapePauseRequired,
    showToast,
    sidebarOpen,
    storageHealth,
    stylusOnlyMode,
    thumbnailsModalOpen,
    thumbnailsSidebarOpen,
    toastMsg,
    tool,
    triggerPwaInstall,
    undoStack,
    viewportRef,
    writingOptionsOpen,
    zoom,
  };
}

export type AppStateApi = ReturnType<typeof useAppState>;
