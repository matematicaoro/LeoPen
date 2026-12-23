import { SCRIBBLE_ERASER_RADIUS } from '../appConstants';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useKatex } from '../utils/katexLoader';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  AnnotationItem,
  EraserMode,
  ImageAnnotation,
  InteractionMode,
  LatexAnnotation,
  LessonPage,
  Point,
  StrokeAnnotation,
  ToolType,
} from '../types/lesson';
import {
  detectScribbleGesture,
  erasePartialAnnotation,
  hitTestAnnotation,
  isAnnotationSelectedByLasso,
  isHighlighterAnnotation,
  isPointInPolygon,
  isShapeAnnotation,
  pathLength,
  pointsToPressureSvgPath,
  pointsToSmoothSvgPath,
  recognizeGeometricShape,
  scaleAnnotationInBox,
  translateAnnotation,
  uid,
} from '../utils/geometry';
import { HighlighterShapeSvg } from './HighlighterShapeSvg';
import { useLiveCanvas } from '../hooks/page/useLiveCanvas';
import { usePageInteraction } from '../hooks/page/usePageInteraction';
import { PageTemplateBackground } from './PageTemplateBackground';
import { SelectionHandlesLayer } from './SelectionHandlesLayer';
import { cursorForTool } from '../utils/penCursor';
import type { PdfPageCanvasProps } from './canvasTypes';


export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(({
  page,
  pdfDocProxy,
  docTitle,
  courseName,
  isFirstGeneratedPage,
  zoom,
  interactionMode,
  tool,
  penColor,
  penWidth,
  highlighterColor,
  highlighterWidth,
  eraserMode,
  eraserRadius,
  shapeRecognitionEnabled,
  shapePauseRequired,
  scribbleAutoEraseEnabled,
  palmRejectionEnabled,
  stylusOnlyMode,
  annotations,
  selectedAnnotationIds,
  onSelectAnnotations,
  onCommitAnnotation,
  onUpdateAnnotations,
  onBatchReplace,
  onEditLatex,
  onStylusDetected,
}) => {
  const katex = useKatex();
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isDrawingRef = useRef(false);

  const [isNearViewport, setIsNearViewport] = useState<boolean>(page.index < 3);
  const [debouncedZoom, setDebouncedZoom] = useState<number>(zoom);

  const canWrite = interactionMode === 'write';

  const { liveCanvasRef, laserTrailsRef, clearLiveCanvas, startLaserRenderLoop, drawLivePreview } = useLiveCanvas({
    pageWidth: page.width,
    pageHeight: page.height,
    tool,
    penColor,
    penWidth,
    highlighterColor,
    highlighterWidth,
    eraserMode,
    eraserRadius,
    isDrawingRef,
  });

  const {
    toPageCoords,
    handlePointerDown,
    handlePointerMove,
    finishInteraction,
    handleDoubleClick,
    startHandleDrag,
    clearHoveredEraser,
    hoveredEraserPt,
    scribbleDeleteIds,
    lassoPreviewPts,
    activeLassoPts,
  } = usePageInteraction({
    page,
    canWrite,
    containerRef,
    isDrawingRef,
    laserTrailsRef,
    clearLiveCanvas,
    startLaserRenderLoop,
    drawLivePreview,
    tool,
    penColor,
    penWidth,
    highlighterColor,
    highlighterWidth,
    eraserMode,
    eraserRadius,
    shapeRecognitionEnabled,
    shapePauseRequired,
    scribbleAutoEraseEnabled,
    palmRejectionEnabled,
    stylusOnlyMode,
    annotations,
    selectedAnnotationIds,
    onSelectAnnotations,
    onCommitAnnotation,
    onUpdateAnnotations,
    onBatchReplace,
    onEditLatex,
    onStylusDetected,
  });

  // Debounce zoom slightly so rapid wheel/pinch zoom doesn't flood PDF.js renders
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedZoom(zoom), 100);
    return () => window.clearTimeout(timer);
  }, [zoom]);

  // Lazy visibility observer so off-screen pages free canvas RAM and skip heavy DOM work during fast scrolling
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsNearViewport(entry.isIntersecting);
        }
      },
      { rootMargin: '350px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render underlying PDF page via pdfjs-dist only when near viewport; release backing bitmap when far off-screen
  useEffect(() => {
    if (page.template !== 'pdf' || !pdfDocProxy || !page.pdfPageNumber) return;
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;

    if (!isNearViewport) {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0;
        canvas.height = 0;
      }
      const liveCanvas = liveCanvasRef.current;
      if (liveCanvas && !isDrawingRef.current && (liveCanvas.width !== 0 || liveCanvas.height !== 0)) {
        liveCanvas.width = 0;
        liveCanvas.height = 0;
      }
      return;
    }

    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const timer = window.setTimeout(() => {
      (async () => {
        try {
          const pdfPage = await pdfDocProxy.getPage(page.pdfPageNumber!);
          if (cancelled) return;

          const baseViewport = pdfPage.getViewport({ scale: 1 });
          const fitScale = page.width / baseViewport.width;
          const dpr = Math.max(1.5, window.devicePixelRatio || 1);
          // Supersampling with a bounded bitmap (about 48 MB maximum per PDF page).
          const logicalHeight = baseViewport.height * fitScale;
          const effectiveScale = Math.min(
            debouncedZoom * dpr,
            Math.sqrt(12_000_000 / (page.width * logicalHeight)),
            8192 / Math.max(page.width, logicalHeight)
          );
          const renderScale = fitScale * effectiveScale;
          const viewport = pdfPage.getViewport({ scale: renderScale });

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          renderTask = pdfPage.render({
            canvasContext: ctx,
            viewport,
            canvas,
          }) as unknown as { cancel: () => void; promise: Promise<void> };

          await renderTask.promise;
        } catch (error) {
          if (!cancelled && (error as Error)?.name !== 'RenderingCancelledException') console.error('Leo Pen: rendering PDF', error);
        }
      })();
    }, page.index < 3 ? 0 : 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (renderTask && typeof renderTask.cancel === 'function') {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDocProxy, page.template, page.index, page.pdfPageNumber, page.width, debouncedZoom, isNearViewport]);




  const highlighters = annotations.filter(isHighlighterAnnotation);
  const foregroundAnns = annotations.filter((a) => !isHighlighterAnnotation(a));
  const imageAnns = annotations.filter((a): a is ImageAnnotation => a.kind === 'image');
  const latexAnns = annotations.filter((a): a is LatexAnnotation => a.kind === 'latex');

  const selectedAnns = annotations.filter((a) => selectedAnnotationIds.includes(a.id));
  const selectedAnn = selectedAnns.length === 1 ? selectedAnns[0] : null;


  return (
    <div
      ref={containerRef}
      data-page-index={page.index}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={finishInteraction}
      onDoubleClick={handleDoubleClick}
      onPointerLeave={clearHoveredEraser}
      style={{
        width: `${page.width * zoom}px`,
        height: `${page.height * zoom}px`,
        minWidth: `${page.width * zoom}px`,
        minHeight: `${page.height * zoom}px`,
        maxWidth: `${page.width * zoom}px`,
        maxHeight: `${page.height * zoom}px`,
        touchAction: canWrite ? 'none' : 'pan-x pan-y pinch-zoom',
        ...(canWrite ? { cursor: cursorForTool(tool, penColor, highlighterColor) } : {}),
      }}
      className={`relative mx-auto shrink-0 select-none bg-white shadow-sm ring-1 ring-slate-200 transition-shadow ${
        canWrite ? '' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* Underlying PDF Raster Canvas */}
      {page.template === 'pdf' && (
        <canvas
          ref={pdfCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}

      {/* Underlying Math Paper Template */}
      {isNearViewport && <PageTemplateBackground page={page} />}

      {/* Header on Page 1 of Generated Docs */}
      {isFirstGeneratedPage && (
        <div className="pointer-events-none absolute top-5 left-8 right-8 flex items-baseline justify-between border-b border-slate-200/80 pb-2">
          <div>
            <p className="font-display text-sm font-semibold text-slate-800">{docTitle}</p>
            <p className="text-[11px] text-slate-500">{courseName}</p>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">Pag. {page.index + 1}</span>
        </div>
      )}

      {/* Bookmark Ribbon Tag (when page is bookmarked) */}
      {page.bookmarkTitle && (
        <div className="pointer-events-none absolute right-4 top-3 z-10 flex items-center gap-1 rounded border border-amber-300 bg-amber-50/95 px-2 py-0.5 text-[10px] font-semibold text-amber-900 shadow-xs">
          <span>★</span>
          <span>{page.bookmarkTitle}</span>
        </div>
      )}

      {/* Inserted Images & KaTeX LaTeX Formulas HTML Layer */}
      {isNearViewport && (imageAnns.length > 0 || latexAnns.length > 0) && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {imageAnns.map((imgAnn) => (
            <img
              key={imgAnn.id}
              src={imgAnn.dataUrl}
              alt=""
              draggable={false}
              className="pointer-events-none absolute select-none object-fill"
              style={{
                left: `${imgAnn.x * zoom}px`,
                top: `${imgAnn.y * zoom}px`,
                width: `${imgAnn.w * zoom}px`,
                height: `${imgAnn.h * zoom}px`,
                opacity: scribbleDeleteIds.has(imgAnn.id) ? 0.45 : 1,
              }}
            />
          ))}
          {latexAnns.map((lx) => (
            <div
              key={lx.id}
              className="pointer-events-none absolute flex items-center justify-center overflow-visible"
              style={{
                left: `${lx.x * zoom}px`,
                top: `${lx.y * zoom}px`,
                width: `${lx.boxW * zoom}px`,
                height: `${lx.boxH * zoom}px`,
                color: scribbleDeleteIds.has(lx.id) ? '#DC2626' : lx.color,
                fontSize: `${lx.fontSize * zoom}px`,
                lineHeight: 1.25,
                opacity: scribbleDeleteIds.has(lx.id) ? 0.45 : 1,
              }}
              dangerouslySetInnerHTML={{
                __html: !katex ? '' : katex.renderToString(lx.latex, {
                trust: false,
                maxExpand: 1000,
                maxSize: 20,
                  displayMode: true,
                  throwOnError: false,
                  strict: false,
                }),
              }}
            />
          ))}
        </div>
      )}

      {/* Committed Vector SVG Annotations Layer */}
      {isNearViewport && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
        {/* Pastel Highlighters Layer (Multiply blend underneath ink) */}
        <g style={{ mixBlendMode: 'multiply' }}>
          {highlighters.map((hl) => {
            const marked = scribbleDeleteIds.has(hl.id);
            if (hl.kind === 'stroke') {
              return (
                <path
                  key={hl.id}
                  d={pointsToSmoothSvgPath(hl.points)}
                  fill="none"
                  stroke={marked ? '#FCA5A5' : hl.color}
                  strokeWidth={hl.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={marked ? 0.8 : 0.45}
                />
              );
            }
            if (hl.kind === 'latex' || hl.kind === 'image') return null;
            return (
              <HighlighterShapeSvg key={hl.id} ann={hl} color={marked ? '#FCA5A5' : undefined} opacity={marked ? 0.8 : 0.45} />
            );
          })}
        </g>

        {/* Foreground Ink & Recognized Geometric Shapes */}
        {foregroundAnns.map((ann) => {
          const isMarkedDelete = scribbleDeleteIds.has(ann.id);
          const strokeCol = isMarkedDelete ? '#DC2626' : ann.color;
          const strokeOpacity = isMarkedDelete ? 0.45 : 1;

          if (ann.kind === 'latex' || ann.kind === 'image') {
            return null;
          }

          if (ann.kind === 'stroke') {
            return (
              <path
                key={ann.id}
                d={pointsToPressureSvgPath(ann.points, ann.width)}
                fill={strokeCol}
                opacity={strokeOpacity}
              />
            );
          }

          if (ann.kind === 'line') {
            return (
              <line
                key={ann.id}
                x1={ann.x1}
                y1={ann.y1}
                x2={ann.x2}
                y2={ann.y2}
                stroke={strokeCol}
                strokeWidth={ann.width}
                strokeLinecap="round"
                opacity={strokeOpacity}
              />
            );
          }

          if (ann.kind === 'circle') {
            return (
              <circle
                key={ann.id}
                cx={ann.cx}
                cy={ann.cy}
                r={ann.r}
                fill="none"
                stroke={strokeCol}
                strokeWidth={ann.width}
                opacity={strokeOpacity}
              />
            );
          }

          if (ann.kind === 'rect') {
            const rotDeg = (ann.rotation * 180) / Math.PI;
            return (
              <rect
                key={ann.id}
                x={ann.cx - ann.w / 2}
                y={ann.cy - ann.h / 2}
                width={ann.w}
                height={ann.h}
                transform={`rotate(${rotDeg} ${ann.cx} ${ann.cy})`}
                fill="none"
                stroke={strokeCol}
                strokeWidth={ann.width}
                strokeLinejoin="round"
                opacity={strokeOpacity}
              />
            );
          }

          // Ellipse
          const rotDeg = (ann.rotation * 180) / Math.PI;
          return (
            <ellipse
              key={ann.id}
              cx={ann.cx}
              cy={ann.cy}
              rx={ann.rx}
              ry={ann.ry}
              transform={`rotate(${rotDeg} ${ann.cx} ${ann.cy})`}
              fill="none"
              stroke={strokeCol}
              strokeWidth={ann.width}
              opacity={strokeOpacity}
            />
          );
        })}
        </svg>
      )}

      {/* Live Ink & Laser Preview Canvas */}
      <canvas
        ref={liveCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Live Freehand Dashed Lasso Preview (Open path — never pinned back to starting point) */}
      {canWrite && lassoPreviewPts && lassoPreviewPts.length > 1 && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <path
            d={pointsToSmoothSvgPath(lassoPreviewPts)}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth={1.75}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Interactive Selection & Geometric Resize Handles Layer (Strictly follows actual shape / lasso, never a rectangle box) */}
      {canWrite && selectedAnns.length > 0 && (
        <SelectionHandlesLayer
          page={page}
          selectedAnns={selectedAnns}
          selectedAnn={selectedAnn}
          activeLassoPts={activeLassoPts}
          startHandleDrag={startHandleDrag}
          toPageCoords={toPageCoords}
          onEditLatex={onEditLatex}
        />
      )}

      {/* Eraser Cursor Ring */}
      {canWrite && tool === 'eraser' && hoveredEraserPt && (
        <div
          className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border ${
            eraserMode === 'scribble'
              ? 'border-red-500 bg-red-500/10'
              : 'border-slate-500 bg-white/40'
          }`}
          style={{
            left: `${hoveredEraserPt.x * zoom}px`,
            top: `${hoveredEraserPt.y * zoom}px`,
            width: `${(eraserMode === 'scribble' ? SCRIBBLE_ERASER_RADIUS : eraserRadius) * 2 * zoom}px`,
            height: `${(eraserMode === 'scribble' ? SCRIBBLE_ERASER_RADIUS : eraserRadius) * 2 * zoom}px`,
          }}
        />
      )}

      {/* Subtle page footer label */}
      <div className="pointer-events-none absolute bottom-2.5 right-4 font-mono text-[10px] text-slate-400 tabular-nums">
        {page.index + 1}
      </div>

      {/* Indicator badge inside shape selection is clean; unused isShapeAnnotation kept for callers */}
      {selectedAnn && isShapeAnnotation(selectedAnn) ? null : null}
    </div>
  );
});
