import React, { useEffect, useRef, useState, useCallback } from 'react';
import katex from 'katex';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  AnnotationItem,
  CircleShapeAnnotation,
  EllipseShapeAnnotation,
  EraserMode,
  ImageAnnotation,
  InteractionMode,
  LatexAnnotation,
  LessonPage,
  LineShapeAnnotation,
  Point,
  RectShapeAnnotation,
  StrokeAnnotation,
  ToolType,
} from '../types/lesson';
import {
  computeConvexHull,
  detectScribbleGesture,
  erasePartialAnnotation,
  expandPolygon,
  getAnnotationBounds,
  getCombinedBounds,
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

interface PdfPageCanvasProps {
  page: LessonPage;
  pdfDocProxy: PDFDocumentProxy | null;
  docTitle: string;
  courseName: string;
  isFirstGeneratedPage: boolean;
  zoom: number;
  interactionMode: InteractionMode;
  tool: ToolType;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  eraserMode: EraserMode;
  eraserRadius: number;
  shapeRecognitionEnabled: boolean;
  scribbleAutoEraseEnabled: boolean;
  palmRejectionEnabled: boolean;
  stylusOnlyMode: boolean;
  annotations: AnnotationItem[];
  selectedAnnotationIds: string[];
  onSelectAnnotations: (ids: string[]) => void;
  onCommitAnnotation: (ann: AnnotationItem, autoRecognizedLabel?: string) => void;
  onUpdateAnnotations: (updatedItems: AnnotationItem[], commitHistory?: boolean) => void;
  onBatchReplace: (removeIds: string[], addItems: AnnotationItem[], feedbackMsg?: string) => void;
  onEditLatex?: (ann: LatexAnnotation) => void;
  onStylusDetected?: () => void;
}

type BoxResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type DragHandleState =
  | {
      kind: 'move_group';
      startX: number;
      startY: number;
      initialItems: AnnotationItem[];
      initialLasso: Point[] | null;
    }
  | {
      kind: 'scale_group';
      handle: BoxResizeHandle;
      initialBox: { minX: number; minY: number; maxX: number; maxY: number };
      initialItems: AnnotationItem[];
      initialLasso: Point[] | null;
    }
  | { kind: 'line_p1' | 'line_p2'; initial: LineShapeAnnotation }
  | { kind: 'circle_r'; initial: CircleShapeAnnotation }
  | { kind: 'ellipse_rx' | 'ellipse_ry' | 'ellipse_corner' | 'ellipse_rotate'; initial: EllipseShapeAnnotation }
  | { kind: 'rect_w' | 'rect_h' | 'rect_corner' | 'rect_rotate'; initial: RectShapeAnnotation };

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
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isDrawingRef = useRef(false);
  const isLaserDownRef = useRef(false);
  const isLassoSelectingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointersSetRef = useRef<Set<number>>(new Set());
  const rawPointsRef = useRef<Point[]>([]);
  const laserTrailsRef = useRef<{ pts: { x: number; y: number; t: number }[] }[]>([]);
  const laserRafRef = useRef<number | null>(null);
  const dragHandleRef = useRef<DragHandleState | null>(null);
  const lastDragPreviewRef = useRef<AnnotationItem[] | null>(null);

  const [hoveredEraserPt, setHoveredEraserPt] = useState<Point | null>(null);
  const [scribbleDeleteIds, setScribbleDeleteIds] = useState<Set<string>>(new Set());
  const [lassoPreviewPts, setLassoPreviewPts] = useState<Point[] | null>(null);
  const [activeLassoPts, setActiveLassoPts] = useState<Point[] | null>(null);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(page.index < 3);
  const [debouncedZoom, setDebouncedZoom] = useState<number>(zoom);

  const canWrite = interactionMode === 'write';

  useEffect(() => {
    if (selectedAnnotationIds.length === 0 || tool !== 'select' || !canWrite) {
      setActiveLassoPts(null);
    }
  }, [selectedAnnotationIds.length, tool, canWrite]);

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

  const toPageCoords = useCallback(
    (clientX: number, clientY: number): Point => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * page.width,
        y: ((clientY - rect.top) / rect.height) * page.height,
      };
    },
    [page.width, page.height]
  );

  const clearLiveCanvas = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    // Release GPU/RAM backing buffer immediately when idle so 170+ pages don't hold ~14MB each
    if (canvas.width !== 0 || canvas.height !== 0) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (laserRafRef.current !== null) {
        window.cancelAnimationFrame(laserRafRef.current);
        laserRafRef.current = null;
      }
    };
  }, []);

  const startLaserRenderLoop = useCallback(() => {
    if (laserRafRef.current !== null) return;
    const LASER_TTL_MS = 1800;

    const tick = () => {
      const now = performance.now();
      laserTrailsRef.current = laserTrailsRef.current
        .map((trail) => ({
          pts: trail.pts.filter((pt) => now - pt.t < LASER_TTL_MS),
        }))
        .filter((trail) => trail.pts.length > 0);

      if (laserTrailsRef.current.length === 0) {
        laserRafRef.current = null;
        if (!isDrawingRef.current) {
          clearLiveCanvas();
        }
        return;
      }

      const canvas = liveCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.round(page.width * dpr);
          const targetH = Math.round(page.height * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          for (const trail of laserTrailsRef.current) {
            const pts = trail.pts;
            if (pts.length === 1) {
              const alpha = Math.max(0, 1 - (now - pts[0].t) / LASER_TTL_MS);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.shadowColor = 'rgba(239, 68, 68, 0.9)';
              ctx.shadowBlur = 12;
              ctx.fillStyle = '#EF4444';
              ctx.beginPath();
              ctx.arc(pts[0].x, pts[0].y, 5.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FEE2E2';
              ctx.beginPath();
              ctx.arc(pts[0].x, pts[0].y, 2.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              continue;
            }

            for (let i = 1; i < pts.length; i++) {
              const a = pts[i - 1];
              const b = pts[i];
              const age = now - b.t;
              const alpha = Math.max(0, 1 - age / LASER_TTL_MS);
              ctx.save();
              ctx.globalAlpha = alpha * 0.88;
              ctx.shadowColor = 'rgba(239, 68, 68, 0.85)';
              ctx.shadowBlur = 10;
              ctx.strokeStyle = '#EF4444';
              ctx.lineWidth = Math.max(1.8, 5.5 * alpha);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();

              ctx.shadowBlur = 0;
              ctx.strokeStyle = '#FCA5A5';
              ctx.lineWidth = Math.max(0.8, 2.1 * alpha);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
              ctx.restore();
            }

            const tip = pts[pts.length - 1];
            const tipAlpha = Math.max(0, 1 - (now - tip.t) / LASER_TTL_MS);
            if (tipAlpha > 0.35) {
              ctx.save();
              ctx.globalAlpha = tipAlpha;
              ctx.shadowColor = 'rgba(239, 68, 68, 0.95)';
              ctx.shadowBlur = 12;
              ctx.fillStyle = '#DC2626';
              ctx.beginPath();
              ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(tip.x, tip.y, 1.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        }
      }

      laserRafRef.current = window.requestAnimationFrame(tick);
    };

    laserRafRef.current = window.requestAnimationFrame(tick);
  }, [page.width, page.height, clearLiveCanvas]);

  const drawLivePreview = useCallback(
    (pts: Point[]) => {
      const canvas = liveCanvasRef.current;
      if (!canvas || pts.length === 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(page.width * dpr);
      const targetH = Math.round(page.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(dpr, dpr);

      if (tool === 'pen') {
        const pressurePath = pointsToPressureSvgPath(pts, penWidth);
        if (pressurePath) {
          ctx.fillStyle = penColor;
          ctx.fill(new Path2D(pressurePath));
        }
        ctx.restore();
        return;
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (tool === 'eraser') {
        ctx.strokeStyle =
          eraserMode === 'scribble' ? 'rgba(220, 38, 38, 0.32)' : 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = eraserMode === 'scribble' ? 24 : eraserRadius * 2;
      } else {
        ctx.strokeStyle = highlighterColor;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = highlighterWidth;
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
      }
      ctx.stroke();
      ctx.restore();
    },
    [page.width, page.height, tool, eraserMode, eraserRadius, highlighterColor, highlighterWidth, penColor, penWidth]
  );

  const isPalmOrBlockedTouch = (e: React.PointerEvent): boolean => {
    if (!palmRejectionEnabled) return false;
    if (e.pointerType === 'pen') {
      onStylusDetected?.();
      return false;
    }
    if (e.pointerType === 'touch') {
      if (stylusOnlyMode) return true;
      if (e.width > 22 || e.height > 22) return true;
    }
    return false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canWrite) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (isPalmOrBlockedTouch(e)) return;
    if (activePointerIdRef.current !== null) return;
    activePointersSetRef.current.add(e.pointerId);

    const pt = toPageCoords(e.clientX, e.clientY);

    if (tool === 'select') {
      const selectedOnPage = annotations.filter((a) => selectedAnnotationIds.includes(a.id));
      const hitActiveSelection =
        selectedOnPage.length > 0 &&
        ((activeLassoPts && activeLassoPts.length >= 3 && isPointInPolygon(pt, activeLassoPts)) ||
          selectedOnPage.some((a) => hitTestAnnotation(a, pt.x, pt.y, 12)));

      if (hitActiveSelection) {
        dragHandleRef.current = {
          kind: 'move_group',
          startX: pt.x,
          startY: pt.y,
          initialItems: selectedOnPage,
          initialLasso: activeLassoPts,
        };
        lastDragPreviewRef.current = selectedOnPage;
        activePointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // Always start freeform dashed lasso selection when dragging (tap fallback runs on pointerUp)
      setActiveLassoPts(null);
      onSelectAnnotations([]);
      isLassoSelectingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      rawPointsRef.current = [pt];
      setLassoPreviewPts([pt]);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'laser') {
      onSelectAnnotations([]);
      isLaserDownRef.current = true;
      activePointerIdRef.current = e.pointerId;
      laserTrailsRef.current.push({ pts: [{ x: pt.x, y: pt.y, t: performance.now() }] });
      e.currentTarget.setPointerCapture(e.pointerId);
      startLaserRenderLoop();
      return;
    }

    // Start drawing / highlighting / erasing
    onSelectAnnotations([]);
    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    rawPointsRef.current = [{ ...pt, p: e.pressure && e.pressure > 0 ? e.pressure : 0.5 }];
    e.currentTarget.setPointerCapture(e.pointerId);
    drawLivePreview(rawPointsRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canWrite) return;
    const pt = toPageCoords(e.clientX, e.clientY);

    if (tool === 'eraser') {
      setHoveredEraserPt(pt);
    } else if (hoveredEraserPt) {
      setHoveredEraserPt(null);
    }

    // Handle active shape/annotation drag or handle resize
    if (dragHandleRef.current && activePointerIdRef.current === e.pointerId) {
      const drag = dragHandleRef.current;
      let updatedItems: AnnotationItem[] = [];

      if (drag.kind === 'move_group') {
        const dx = pt.x - drag.startX;
        const dy = pt.y - drag.startY;
        updatedItems = drag.initialItems.map((item) => translateAnnotation(item, dx, dy));
        if (drag.initialLasso) {
          setActiveLassoPts(drag.initialLasso.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })));
        }
      } else if (drag.kind === 'scale_group') {
        const b = { ...drag.initialBox };
        const minSpan = 16;
        if (drag.handle.includes('w')) b.minX = Math.min(b.maxX - minSpan, pt.x);
        if (drag.handle.includes('e')) b.maxX = Math.max(b.minX + minSpan, pt.x);
        if (drag.handle.includes('n')) b.minY = Math.min(b.maxY - minSpan, pt.y);
        if (drag.handle.includes('s')) b.maxY = Math.max(b.minY + minSpan, pt.y);
        updatedItems = drag.initialItems.map((item) => scaleAnnotationInBox(item, drag.initialBox, b));
        if (drag.initialLasso) {
          const oldW = Math.max(4, drag.initialBox.maxX - drag.initialBox.minX);
          const oldH = Math.max(4, drag.initialBox.maxY - drag.initialBox.minY);
          const sx = Math.max(8, b.maxX - b.minX) / oldW;
          const sy = Math.max(8, b.maxY - b.minY) / oldH;
          setActiveLassoPts(
            drag.initialLasso.map((p) => ({
              ...p,
              x: b.minX + (p.x - drag.initialBox.minX) * sx,
              y: b.minY + (p.y - drag.initialBox.minY) * sy,
            }))
          );
        }
      } else if (drag.kind === 'line_p1') {
        updatedItems = [{ ...drag.initial, x1: pt.x, y1: pt.y }];
      } else if (drag.kind === 'line_p2') {
        updatedItems = [{ ...drag.initial, x2: pt.x, y2: pt.y }];
      } else if (drag.kind === 'circle_r') {
        const newR = Math.max(8, Math.hypot(pt.x - drag.initial.cx, pt.y - drag.initial.cy));
        updatedItems = [{ ...drag.initial, r: newR }];
      } else if (drag.kind === 'ellipse_rx' || drag.kind === 'ellipse_ry' || drag.kind === 'ellipse_corner') {
        const dx = pt.x - drag.initial.cx;
        const dy = pt.y - drag.initial.cy;
        const cosR = Math.cos(-drag.initial.rotation);
        const sinR = Math.sin(-drag.initial.rotation);
        const lx = Math.abs(dx * cosR - dy * sinR);
        const ly = Math.abs(dx * sinR + dy * cosR);
        if (drag.kind === 'ellipse_rx') {
          updatedItems = [{ ...drag.initial, rx: Math.max(10, lx) }];
        } else if (drag.kind === 'ellipse_ry') {
          updatedItems = [{ ...drag.initial, ry: Math.max(10, ly) }];
        } else {
          updatedItems = [{ ...drag.initial, rx: Math.max(10, lx), ry: Math.max(10, ly) }];
        }
      } else if (drag.kind === 'ellipse_rotate') {
        const angle = Math.atan2(pt.y - drag.initial.cy, pt.x - drag.initial.cx) + Math.PI / 2;
        updatedItems = [{ ...drag.initial, rotation: angle }];
      } else if (drag.kind === 'rect_w' || drag.kind === 'rect_h' || drag.kind === 'rect_corner') {
        const dx = pt.x - drag.initial.cx;
        const dy = pt.y - drag.initial.cy;
        const cosR = Math.cos(-drag.initial.rotation);
        const sinR = Math.sin(-drag.initial.rotation);
        const lx = Math.abs(dx * cosR - dy * sinR);
        const ly = Math.abs(dx * sinR + dy * cosR);
        if (drag.kind === 'rect_w') {
          updatedItems = [{ ...drag.initial, w: Math.max(16, lx * 2) }];
        } else if (drag.kind === 'rect_h') {
          updatedItems = [{ ...drag.initial, h: Math.max(16, ly * 2) }];
        } else {
          updatedItems = [{ ...drag.initial, w: Math.max(16, lx * 2), h: Math.max(16, ly * 2) }];
        }
      } else if (drag.kind === 'rect_rotate') {
        const angle = Math.atan2(pt.y - drag.initial.cy, pt.x - drag.initial.cx) + Math.PI / 2;
        updatedItems = [{ ...drag.initial, rotation: angle }];
      }

      lastDragPreviewRef.current = updatedItems;
      onUpdateAnnotations(updatedItems, false);
      return;
    }

    if (isLassoSelectingRef.current && activePointerIdRef.current === e.pointerId) {
      const pts = rawPointsRef.current;
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2) {
        pts.push(pt);
        setLassoPreviewPts([...pts]);
      }
      return;
    }

    if (isLaserDownRef.current && activePointerIdRef.current === e.pointerId) {
      const trails = laserTrailsRef.current;
      const currentTrail = trails[trails.length - 1];
      const prev = currentTrail?.pts[currentTrail.pts.length - 1];
      if (currentTrail && (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5)) {
        currentTrail.pts.push({ x: pt.x, y: pt.y, t: performance.now() });
      }
      return;
    }

    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;

    const pts = rawPointsRef.current;
    const events = e.nativeEvent.getCoalescedEvents?.() || [];
    let changed = false;
    for (const sample of events.length ? events : [e.nativeEvent]) {
      const p = toPageCoords(sample.clientX, sample.clientY);
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(p.x-prev.x,p.y-prev.y)>=1.5) {
        pts.push({...p,p:sample.pressure>0?sample.pressure:0.5}); changed=true;
      }
    }
    if (changed) drawLivePreview(pts);
  };

  const finishInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersSetRef.current.delete(e.pointerId);

    if (isLaserDownRef.current && activePointerIdRef.current === e.pointerId) {
      isLaserDownRef.current = false;
      activePointerIdRef.current = null;
      return;
    }

    if (dragHandleRef.current && activePointerIdRef.current === e.pointerId) {
      if (lastDragPreviewRef.current) {
        onUpdateAnnotations(lastDragPreviewRef.current, true);
      }
      dragHandleRef.current = null;
      lastDragPreviewRef.current = null;
      activePointerIdRef.current = null;
      return;
    }

    if (isLassoSelectingRef.current && activePointerIdRef.current === e.pointerId) {
      isLassoSelectingRef.current = false;
      activePointerIdRef.current = null;
      const lassoPts = rawPointsRef.current;
      rawPointsRef.current = [];
      setLassoPreviewPts(null);

      if (lassoPts.length >= 3 && pathLength(lassoPts) >= 12) {
        const matched = annotations
          .filter((ann) => isAnnotationSelectedByLasso(ann, lassoPts))
          .map((a) => a.id);
        if (matched.length > 0) {
          setActiveLassoPts(lassoPts);
          onSelectAnnotations(matched);
        } else {
          setActiveLassoPts(null);
          onSelectAnnotations([]);
        }
      } else if (lassoPts.length > 0) {
        // Single tap without dragging selects topmost hit item (useful for formulas/images/shapes)
        const tapPt = lassoPts[0];
        let hit: AnnotationItem | null = null;
        for (let i = annotations.length - 1; i >= 0; i--) {
          if (hitTestAnnotation(annotations[i], tapPt.x, tapPt.y, 12)) {
            hit = annotations[i];
            break;
          }
        }
        setActiveLassoPts(null);
        onSelectAnnotations(hit ? [hit.id] : []);
      } else {
        setActiveLassoPts(null);
        onSelectAnnotations([]);
      }
      return;
    }

    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;

    const pts = rawPointsRef.current;
    rawPointsRef.current = [];
    clearLiveCanvas();
    setScribbleDeleteIds(new Set());

    if (pts.length === 0) return;

    // 1. Eraser tool (partial or scribble: both erase only the touched/scribbled portion)
    if (tool === 'eraser') {
      const radius = eraserMode === 'scribble' ? 14 : eraserRadius;
      const removeIds: string[] = [];
      const addItems: AnnotationItem[] = [];
      for (const ann of annotations) {
        const res = erasePartialAnnotation(ann, pts, radius);
        if (res.modified) {
          removeIds.push(ann.id);
          addItems.push(...res.replacements);
        }
      }
      if (removeIds.length > 0) {
        onBatchReplace(
          removeIds,
          addItems,
          eraserMode === 'scribble' ? 'Parte scarabocchiata cancellata' : undefined
        );
      }
      return;
    }

    // 2. Pen with automatic scribble-to-erase detection (erases only the scribbled portion)
    if (tool === 'pen' && scribbleAutoEraseEnabled && detectScribbleGesture(pts)) {
      const removeIds: string[] = [];
      const addItems: AnnotationItem[] = [];
      for (const ann of annotations) {
        const res = erasePartialAnnotation(ann, pts, 14);
        if (res.modified) {
          removeIds.push(ann.id);
          addItems.push(...res.replacements);
        }
      }
      if (removeIds.length > 0) {
        onBatchReplace(removeIds, addItems, 'Parte scarabocchiata cancellata');
        return;
      }
    }

    // 3. Pen or highlighter with Geometric Shape Recognition (Lines, Circles, Ellipses, Rectangles)
    if ((tool === 'pen' || tool === 'highlighter') && shapeRecognitionEnabled) {
      const recognized = recognizeGeometricShape(pts);
      if (recognized) {
        const marker = tool === 'highlighter';
        const base = {
          id: uid('shape'),
          pageIndex: page.index,
          color: marker ? highlighterColor : penColor,
          width: marker ? highlighterWidth : penWidth,
          createdAt: Date.now(),
          originalPoints: pts,
          ...(marker ? { highlighter: true } : {}),
        };
        if (recognized.kind === 'line') {
          onCommitAnnotation(
            { ...base, kind: 'line', x1: recognized.x1, y1: recognized.y1, x2: recognized.x2, y2: recognized.y2 },
            'Retta'
          );
          return;
        }
        if (recognized.kind === 'circle') {
          onCommitAnnotation(
            { ...base, kind: 'circle', cx: recognized.cx, cy: recognized.cy, r: recognized.r },
            'Cerchio'
          );
          return;
        }
        if (recognized.kind === 'ellipse') {
          onCommitAnnotation(
            {
              ...base,
              kind: 'ellipse',
              cx: recognized.cx,
              cy: recognized.cy,
              rx: recognized.rx,
              ry: recognized.ry,
              rotation: recognized.rotation,
            },
            'Ellisse'
          );
          return;
        }
        if (recognized.kind === 'rect') {
          onCommitAnnotation(
            {
              ...base,
              kind: 'rect',
              cx: recognized.cx,
              cy: recognized.cy,
              w: recognized.w,
              h: recognized.h,
              rotation: recognized.rotation,
            },
            'Rettangolo'
          );
          return;
        }
      }
    }

    // 4. Standard Freehand Pen or Pastel Highlighter Stroke
    const strokeAnn: StrokeAnnotation = {
      id: uid(tool === 'highlighter' ? 'hl' : 'stroke'),
      kind: 'stroke',
      pageIndex: page.index,
      points: pts,
      color: tool === 'highlighter' ? highlighterColor : penColor,
      width: tool === 'highlighter' ? highlighterWidth : penWidth,
      isHighlighter: tool === 'highlighter',
      createdAt: Date.now(),
    };
    onCommitAnnotation(strokeAnn);
  };

  const startHandleDrag = (
    e: React.PointerEvent,
    handleState: DragHandleState
  ) => {
    e.stopPropagation();
    if (!canWrite) return;
    dragHandleRef.current = handleState;
    lastDragPreviewRef.current =
      handleState.kind === 'move_group' || handleState.kind === 'scale_group'
        ? handleState.initialItems
        : [handleState.initial];
    activePointerIdRef.current = e.pointerId;
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const highlighters = annotations.filter(isHighlighterAnnotation);
  const foregroundAnns = annotations.filter((a) => !isHighlighterAnnotation(a));
  const imageAnns = annotations.filter((a): a is ImageAnnotation => a.kind === 'image');
  const latexAnns = annotations.filter((a): a is LatexAnnotation => a.kind === 'latex');

  const selectedAnns = annotations.filter((a) => selectedAnnotationIds.includes(a.id));
  const selectedAnn = selectedAnns.length === 1 ? selectedAnns[0] : null;

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canWrite || tool !== 'select' || !onEditLatex) return;
    const pt = toPageCoords(e.clientX, e.clientY);
    for (let i = latexAnns.length - 1; i >= 0; i--) {
      if (hitTestAnnotation(latexAnns[i], pt.x, pt.y, 12)) {
        onEditLatex(latexAnns[i]);
        return;
      }
    }
  };

  const renderTemplateSvg = () => {
    if (page.template === 'pdf' || page.template === 'blank') return null;

    if (page.template === 'lined') {
      const lines: number[] = [];
      for (let y = 84; y < page.height - 40; y += 28) lines.push(y);
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <line x1={72} y1={0} x2={72} y2={page.height} stroke="#F5B7B1" strokeWidth={1.1} />
          {lines.map((y) => (
            <line key={y} x1={0} y1={y} x2={page.width} y2={y} stroke="#DCE3EE" strokeWidth={0.8} />
          ))}
        </svg>
      );
    }

    if (page.template === 'grid5mm') {
      const step = page.width / 42; // 210mm A4 / 5mm = 42 quadretti esatti (18.9px)
      const patternId = `grid5mm_${page.index}`;
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <defs>
            <pattern id={patternId} width={step} height={step} patternUnits="userSpaceOnUse">
              <path
                d={`M ${step} 0 L 0 0 0 ${step}`}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth={0.75}
              />
            </pattern>
          </defs>
          <rect width={page.width} height={page.height} fill={`url(#${patternId})`} />
        </svg>
      );
    }

    if (page.template === 'millimeter') {
      const step1mm = page.width / 210; // 1 mm (~3.78px)
      const step5mm = step1mm * 5;
      const step10mm = step1mm * 10;
      const p1 = `mm1_${page.index}`;
      const p5 = `mm5_${page.index}`;
      const p10 = `mm10_${page.index}`;
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <defs>
            <pattern id={p1} width={step1mm} height={step1mm} patternUnits="userSpaceOnUse">
              <path d={`M ${step1mm} 0 L 0 0 0 ${step1mm}`} fill="none" stroke="#EDF2F7" strokeWidth={0.45} />
            </pattern>
            <pattern id={p5} width={step5mm} height={step5mm} patternUnits="userSpaceOnUse">
              <path d={`M ${step5mm} 0 L 0 0 0 ${step5mm}`} fill="none" stroke="#D5DFEB" strokeWidth={0.65} />
            </pattern>
            <pattern id={p10} width={step10mm} height={step10mm} patternUnits="userSpaceOnUse">
              <path d={`M ${step10mm} 0 L 0 0 0 ${step10mm}`} fill="none" stroke="#B6C4D6" strokeWidth={0.95} />
            </pattern>
          </defs>
          <rect width={page.width} height={page.height} fill={`url(#${p1})`} />
          <rect width={page.width} height={page.height} fill={`url(#${p5})`} />
          <rect width={page.width} height={page.height} fill={`url(#${p10})`} />
        </svg>
      );
    }

    if (page.template === 'cartesian') {
      const cx = page.width / 2;
      const cy = page.height / 2;
      const patternId = `cart_${page.index}`;
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <defs>
            <pattern id={patternId} width={20} height={20} patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E8EEF6" strokeWidth={0.75} />
            </pattern>
          </defs>
          <rect width={page.width} height={page.height} fill={`url(#${patternId})`} />
          {/* X axis */}
          <line x1={28} y1={cy} x2={page.width - 28} y2={cy} stroke="#475569" strokeWidth={1.5} />
          <polygon points={`${page.width - 24},${cy} ${page.width - 34},${cy - 4} ${page.width - 34},${cy + 4}`} fill="#475569" />
          <text x={page.width - 36} y={cy - 10} fontSize={13} fill="#475569" fontStyle="italic" fontFamily="serif">x</text>
          {/* Y axis */}
          <line x1={cx} y1={page.height - 28} x2={cx} y2={28} stroke="#475569" strokeWidth={1.5} />
          <polygon points={`${cx},24 ${cx - 4},34 ${cx + 4},34`} fill="#475569" />
          <text x={cx + 10} y={36} fontSize={13} fill="#475569" fontStyle="italic" fontFamily="serif">y</text>
          <text x={cx - 14} y={cy + 15} fontSize={12} fill="#64748B" fontStyle="italic" fontFamily="serif">O</text>
        </svg>
      );
    }

    return null;
  };

  return (
    <div
      ref={containerRef}
      data-page-index={page.index}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={finishInteraction}
      onDoubleClick={handleDoubleClick}
      onPointerLeave={() => setHoveredEraserPt(null)}
      style={{
        width: `${page.width * zoom}px`,
        height: `${page.height * zoom}px`,
        minWidth: `${page.width * zoom}px`,
        minHeight: `${page.height * zoom}px`,
        maxWidth: `${page.width * zoom}px`,
        maxHeight: `${page.height * zoom}px`,
        touchAction: canWrite ? 'none' : 'pan-x pan-y pinch-zoom',
      }}
      className={`relative mx-auto shrink-0 select-none bg-white shadow-sm ring-1 ring-slate-200 transition-shadow ${
        canWrite
          ? tool === 'select'
            ? 'cursor-default'
            : 'cursor-crosshair'
          : 'cursor-grab active:cursor-grabbing'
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
      {isNearViewport && renderTemplateSvg()}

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
                __html: katex.renderToString(lx.latex, {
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
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          {/* Single Line Selection */}
          {selectedAnn && selectedAnn.kind === 'line' && !activeLassoPts && (() => {
            const mx = (selectedAnn.x1 + selectedAnn.x2) / 2;
            const my = (selectedAnn.y1 + selectedAnn.y2) / 2;
            const lenPx = Math.round(Math.hypot(selectedAnn.x2 - selectedAnn.x1, selectedAnn.y2 - selectedAnn.y1));
            const angleDeg = (((Math.atan2(selectedAnn.y2 - selectedAnn.y1, selectedAnn.x2 - selectedAnn.x1) * 180) / Math.PI) % 360).toFixed(1);
            return (
              <g>
                <line
                  x1={selectedAnn.x1}
                  y1={selectedAnn.y1}
                  x2={selectedAnn.x2}
                  y2={selectedAnn.y2}
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
                {/* Center move handle */}
                <circle
                  cx={mx}
                  cy={my}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) =>
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: mx,
                      startY: my,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    })
                  }
                />
                {/* Endpoint 1 */}
                <circle
                  cx={selectedAnn.x1}
                  cy={selectedAnn.y1}
                  r={7}
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) =>
                    startHandleDrag(e, { kind: 'line_p1', initial: selectedAnn })
                  }
                />
                {/* Endpoint 2 */}
                <circle
                  cx={selectedAnn.x2}
                  cy={selectedAnn.y2}
                  r={7}
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) =>
                    startHandleDrag(e, { kind: 'line_p2', initial: selectedAnn })
                  }
                />
                <g transform={`translate(${mx}, ${Math.min(selectedAnn.y1, selectedAnn.y2) - 16})`}>
                  <rect x={-52} y={-12} width={104} height={20} rx={4} fill="#0F172A" opacity={0.86} />
                  <text
                    x={0}
                    y={2}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    L:{lenPx} · {angleDeg}°
                  </text>
                </g>
              </g>
            );
          })()}

          {/* Single Circle Selection (Dashed circle contour — NO rectangle!) */}
          {selectedAnn && selectedAnn.kind === 'circle' && !activeLassoPts && (() => {
            const { cx, cy, r } = selectedAnn;
            const cardinalPts = [
              { x: cx + r, y: cy, cursor: 'ew-resize' },
              { x: cx - r, y: cy, cursor: 'ew-resize' },
              { x: cx, y: cy + r, cursor: 'ns-resize' },
              { x: cx, y: cy - r, cursor: 'ns-resize' },
            ];
            return (
              <g>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 5}
                  fill="rgba(29, 78, 216, 0.04)"
                  stroke="#1D4ED8"
                  strokeWidth={1.6}
                  strokeDasharray="6 4"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {/* Move handle at center */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) =>
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: cx,
                      startY: cy,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    })
                  }
                />
                {cardinalPts.map((hp, i) => (
                  <circle
                    key={i}
                    cx={hp.x}
                    cy={hp.y}
                    r={5.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    style={{ cursor: hp.cursor }}
                    className="pointer-events-auto"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'circle_r', initial: selectedAnn })
                    }
                  />
                ))}
                <g transform={`translate(${cx}, ${cy - r - 18})`}>
                  <rect x={-38} y={-12} width={76} height={20} rx={4} fill="#0F172A" opacity={0.86} />
                  <text
                    x={0}
                    y={2}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    r = {Math.round(r)} px
                  </text>
                </g>
              </g>
            );
          })()}

          {/* Single Ellipse Selection (Dashed ellipse contour — NO rectangle!) */}
          {selectedAnn && selectedAnn.kind === 'ellipse' && !activeLassoPts && (() => {
            const { cx, cy, rx, ry, rotation } = selectedAnn;
            const rotDeg = (rotation * 180) / Math.PI;
            return (
              <g transform={`rotate(${rotDeg} ${cx} ${cy})`}>
                <ellipse
                  cx={cx}
                  cy={cy}
                  rx={rx + 5}
                  ry={ry + 5}
                  fill="rgba(29, 78, 216, 0.04)"
                  stroke="#1D4ED8"
                  strokeWidth={1.6}
                  strokeDasharray="6 4"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {/* Rotation stem */}
                <line x1={cx} y1={cy - ry - 5} x2={cx} y2={cy - ry - 24} stroke="#1D4ED8" strokeWidth={1.5} strokeDasharray="3 3" />
                <circle
                  cx={cx}
                  cy={cy - ry - 26}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) =>
                    startHandleDrag(e, { kind: 'ellipse_rotate', initial: selectedAnn })
                  }
                />
                {/* Center move handle */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {/* Horizontal rx handles */}
                {[cx - rx, cx + rx].map((hx, idx) => (
                  <circle
                    key={`rx_${idx}`}
                    cx={hx}
                    cy={cy}
                    r={5.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    className="pointer-events-auto cursor-ew-resize"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'ellipse_rx', initial: selectedAnn })
                    }
                  />
                ))}
                {/* Vertical ry handles */}
                {[cy - ry, cy + ry].map((hy, idx) => (
                  <circle
                    key={`ry_${idx}`}
                    cx={cx}
                    cy={hy}
                    r={5.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    className="pointer-events-auto cursor-ns-resize"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'ellipse_ry', initial: selectedAnn })
                    }
                  />
                ))}
                <g transform={`translate(${cx}, ${cy + ry + 18})`}>
                  <rect x={-48} y={-10} width={96} height={19} rx={4} fill="#0F172A" opacity={0.86} />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    a:{Math.round(rx)} · b:{Math.round(ry)}
                  </text>
                </g>
              </g>
            );
          })()}

          {/* Single Rectangle Selection */}
          {selectedAnn && selectedAnn.kind === 'rect' && !activeLassoPts && (() => {
            const { cx, cy, w, h, rotation } = selectedAnn;
            const rotDeg = (rotation * 180) / Math.PI;
            const hw = w / 2;
            const hh = h / 2;
            return (
              <g transform={`rotate(${rotDeg} ${cx} ${cy})`}>
                <rect
                  x={cx - hw - 4}
                  y={cy - hh - 4}
                  width={w + 8}
                  height={h + 8}
                  fill="rgba(29, 78, 216, 0.04)"
                  stroke="#1D4ED8"
                  strokeWidth={1.6}
                  strokeDasharray="6 4"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {/* Rotation stem */}
                <line x1={cx} y1={cy - hh - 4} x2={cx} y2={cy - hh - 23} stroke="#1D4ED8" strokeWidth={1.5} strokeDasharray="3 3" />
                <circle
                  cx={cx}
                  cy={cy - hh - 25}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-grab"
                  onPointerDown={(e) =>
                    startHandleDrag(e, { kind: 'rect_rotate', initial: selectedAnn })
                  }
                />
                {/* Center move handle */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={6}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {/* Edge width handles */}
                {[cx - hw, cx + hw].map((hx, idx) => (
                  <circle
                    key={`rw_${idx}`}
                    cx={hx}
                    cy={cy}
                    r={5.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    className="pointer-events-auto cursor-ew-resize"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'rect_w', initial: selectedAnn })
                    }
                  />
                ))}
                {/* Edge height handles */}
                {[cy - hh, cy + hh].map((hy, idx) => (
                  <circle
                    key={`rh_${idx}`}
                    cx={cx}
                    cy={hy}
                    r={5.5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    className="pointer-events-auto cursor-ns-resize"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'rect_h', initial: selectedAnn })
                    }
                  />
                ))}
                {/* Corner handles */}
                {[
                  { x: cx - hw, y: cy - hh },
                  { x: cx + hw, y: cy - hh },
                  { x: cx - hw, y: cy + hh },
                  { x: cx + hw, y: cy + hh },
                ].map((cp, idx) => (
                  <circle
                    key={`rc_${idx}`}
                    cx={cp.x}
                    cy={cp.y}
                    r={5}
                    fill="#FFFFFF"
                    stroke="#1D4ED8"
                    strokeWidth={2}
                    className="pointer-events-auto cursor-nwse-resize"
                    onPointerDown={(e) =>
                      startHandleDrag(e, { kind: 'rect_corner', initial: selectedAnn })
                    }
                  />
                ))}
                <g transform={`translate(${cx}, ${cy + hh + 18})`}>
                  <rect x={-48} y={-10} width={96} height={19} rx={4} fill="#0F172A" opacity={0.86} />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {Math.round(w)} × {Math.round(h)}
                  </text>
                </g>
              </g>
            );
          })()}

          {/* Single LaTeX or Image Selection */}
          {selectedAnn && (selectedAnn.kind === 'latex' || selectedAnn.kind === 'image') && !activeLassoPts && (() => {
            const box = getAnnotationBounds(selectedAnn);
            const w = box.maxX - box.minX;
            const h = box.maxY - box.minY;
            const corners: { id: BoxResizeHandle; x: number; y: number; cursor: string }[] = [
              { id: 'nw', x: box.minX - 4, y: box.minY - 4, cursor: 'nwse-resize' },
              { id: 'ne', x: box.maxX + 4, y: box.minY - 4, cursor: 'nesw-resize' },
              { id: 'se', x: box.maxX + 4, y: box.maxY + 4, cursor: 'nwse-resize' },
              { id: 'sw', x: box.minX - 4, y: box.maxY + 4, cursor: 'nesw-resize' },
            ];
            return (
              <g>
                <rect
                  x={box.minX - 4}
                  y={box.minY - 4}
                  width={w + 8}
                  height={h + 8}
                  fill="rgba(29, 78, 216, 0.04)"
                  stroke="#1D4ED8"
                  strokeWidth={1.6}
                  strokeDasharray="6 4"
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(e) => {
                    const p = toPageCoords(e.clientX, e.clientY);
                    startHandleDrag(e, {
                      kind: 'move_group',
                      startX: p.x,
                      startY: p.y,
                      initialItems: [selectedAnn],
                      initialLasso: null,
                    });
                  }}
                />
                {corners.map((hp) => (
                  <circle
                    key={hp.id}
                    cx={hp.x}
                    cy={hp.y}
                    r={5.5}
                    fill="#FFFFFF"
                    stroke="#1D4ED8"
                    strokeWidth={2}
                    style={{ cursor: hp.cursor }}
                    className="pointer-events-auto"
                    onPointerDown={(e) =>
                      startHandleDrag(e, {
                        kind: 'scale_group',
                        handle: hp.id,
                        initialBox: box,
                        initialItems: [selectedAnn],
                        initialLasso: null,
                      })
                    }
                  />
                ))}
                {selectedAnn.kind === 'latex' && onEditLatex && (
                  <g
                    transform={`translate(${box.cx}, ${Math.max(20, box.minY - 18)})`}
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditLatex(selectedAnn);
                    }}
                  >
                    <rect x={-52} y={-11} width={104} height={21} rx={4} fill="#1D4ED8" />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={600}
                    >
                      Modifica LaTeX
                    </text>
                  </g>
                )}
              </g>
            );
          })()}

          {/* Any Freehand Stroke OR Lasso Selection: Preserves freeform dashed lasso OR true stroke convex hull/contour (NO rectangle!) */}
          {(activeLassoPts || selectedAnns.length > 1 || (selectedAnn && selectedAnn.kind === 'stroke')) && (() => {
            const box = getCombinedBounds(selectedAnns);
            const mx = (box.minX + box.maxX) / 2;
            const my = (box.minY + box.maxY) / 2;
            const pad = 6;
            const hullPts =
              !activeLassoPts && selectedAnn && selectedAnn.kind === 'stroke'
                ? expandPolygon(computeConvexHull(selectedAnn.points), 7)
                : null;

            const cardinalHandles: { id: BoxResizeHandle; x: number; y: number; cursor: string }[] = [
              { id: 'n', x: mx, y: box.minY - pad, cursor: 'ns-resize' },
              { id: 'e', x: box.maxX + pad, y: my, cursor: 'ew-resize' },
              { id: 's', x: mx, y: box.maxY + pad, cursor: 'ns-resize' },
              { id: 'w', x: box.minX - pad, y: my, cursor: 'ew-resize' },
            ];

            return (
              <g>
                {/* Dashed highlight directly on every selected item's actual shape */}
                {selectedAnns.map((item) => {
                  if (item.kind === 'stroke') {
                    return (
                      <path
                        key={`sel_${item.id}`}
                        d={pointsToSmoothSvgPath(item.points)}
                        fill="none"
                        stroke="#1D4ED8"
                        strokeWidth={item.width + 6}
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.35}
                      />
                    );
                  }
                  if (item.kind === 'line') {
                    return (
                      <line
                        key={`sel_${item.id}`}
                        x1={item.x1}
                        y1={item.y1}
                        x2={item.x2}
                        y2={item.y2}
                        stroke="#1D4ED8"
                        strokeWidth={item.width + 5}
                        strokeDasharray="6 4"
                        opacity={0.45}
                      />
                    );
                  }
                  if (item.kind === 'circle') {
                    return (
                      <circle
                        key={`sel_${item.id}`}
                        cx={item.cx}
                        cy={item.cy}
                        r={item.r + 4}
                        fill="none"
                        stroke="#1D4ED8"
                        strokeWidth={1.6}
                        strokeDasharray="6 4"
                      />
                    );
                  }
                  if (item.kind === 'rect') {
                    return (
                      <rect
                        key={`sel_${item.id}`}
                        x={item.cx - item.w / 2 - 4}
                        y={item.cy - item.h / 2 - 4}
                        width={item.w + 8}
                        height={item.h + 8}
                        transform={`rotate(${(item.rotation * 180) / Math.PI} ${item.cx} ${item.cy})`}
                        fill="none"
                        stroke="#1D4ED8"
                        strokeWidth={1.6}
                        strokeDasharray="6 4"
                      />
                    );
                  }
                  if (item.kind === 'latex') {
                    return (
                      <rect
                        key={`sel_${item.id}`}
                        x={item.x - 4}
                        y={item.y - 4}
                        width={item.boxW + 8}
                        height={item.boxH + 8}
                        fill="none"
                        stroke="#1D4ED8"
                        strokeWidth={1.6}
                        strokeDasharray="6 4"
                      />
                    );
                  }
                  if (item.kind === 'image') {
                    return (
                      <rect
                        key={`sel_${item.id}`}
                        x={item.x - 4}
                        y={item.y - 4}
                        width={item.w + 8}
                        height={item.h + 8}
                        fill="none"
                        stroke="#1D4ED8"
                        strokeWidth={1.6}
                        strokeDasharray="6 4"
                      />
                    );
                  }
                  return (
                    <ellipse
                      key={`sel_${item.id}`}
                      cx={item.cx}
                      cy={item.cy}
                      rx={item.rx + 4}
                      ry={item.ry + 4}
                      transform={`rotate(${(item.rotation * 180) / Math.PI} ${item.cx} ${item.cy})`}
                      fill="none"
                      stroke="#1D4ED8"
                      strokeWidth={1.6}
                      strokeDasharray="6 4"
                    />
                  );
                })}

                {/* Freeform dashed lasso contour OR convex hull contour (never a rectangle!) */}
                {activeLassoPts && activeLassoPts.length >= 3 ? (
                  <path
                    d={`${pointsToSmoothSvgPath(activeLassoPts)} Z`}
                    fill="rgba(29, 78, 216, 0.06)"
                    stroke="#1D4ED8"
                    strokeWidth={1.7}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-auto cursor-move"
                    onPointerDown={(e) => {
                      const p = toPageCoords(e.clientX, e.clientY);
                      startHandleDrag(e, {
                        kind: 'move_group',
                        startX: p.x,
                        startY: p.y,
                        initialItems: selectedAnns,
                        initialLasso: activeLassoPts,
                      });
                    }}
                  />
                ) : hullPts && hullPts.length >= 3 ? (
                  <polygon
                    points={hullPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    fill="rgba(29, 78, 216, 0.05)"
                    stroke="#1D4ED8"
                    strokeWidth={1.5}
                    strokeDasharray="6 4"
                    strokeLinejoin="round"
                    className="pointer-events-auto cursor-move"
                    onPointerDown={(e) => {
                      const p = toPageCoords(e.clientX, e.clientY);
                      startHandleDrag(e, {
                        kind: 'move_group',
                        startX: p.x,
                        startY: p.y,
                        initialItems: selectedAnns,
                        initialLasso: null,
                      });
                    }}
                  />
                ) : null}

                {/* Subtle circular scale handles at cardinal extrema (no rectangular frame!) */}
                {cardinalHandles.map((h) => (
                  <circle
                    key={h.id}
                    cx={h.x}
                    cy={h.y}
                    r={5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth={1.75}
                    style={{ cursor: h.cursor }}
                    className="pointer-events-auto"
                    onPointerDown={(e) =>
                      startHandleDrag(e, {
                        kind: 'scale_group',
                        handle: h.id,
                        initialBox: box,
                        initialItems: selectedAnns,
                        initialLasso: activeLassoPts,
                      })
                    }
                  />
                ))}
              </g>
            );
          })()}
        </svg>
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
            width: `${(eraserMode === 'scribble' ? 18 : eraserRadius * 2) * zoom}px`,
            height: `${(eraserMode === 'scribble' ? 18 : eraserRadius * 2) * zoom}px`,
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
