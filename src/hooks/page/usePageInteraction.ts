import React, { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { AnnotationItem, LatexAnnotation, Point, StrokeAnnotation } from '../../types/lesson';
import {
  clampDragDelta,
  detectScribbleGesture,
  detectScribbleOverInk,
  dropCrumbs,
  erasePartialAnnotation,
  getCombinedBounds,
  hitTestAnnotation,
  isAnnotationSelectedByLasso,
  isPointInPolygon,
  pathLength,
  recognizeGeometricShape,
  SHAPE_PAUSE_MS,
  scaleAnnotationInBox,
  scribbleEraseRadius,
  translateAnnotation,
  uid,
} from '../../utils/geometry';
import type { DragHandleState, PdfPageCanvasProps } from '../../components/canvasTypes';
import { SCRIBBLE_ERASER_RADIUS } from '../../appConstants';
import { installPenProximity, isPenNear, onPenSeen } from '../../utils/penProximity';

type InteractionProps = Pick<
  PdfPageCanvasProps,
  | 'page'
  | 'tool'
  | 'penColor'
  | 'penWidth'
  | 'highlighterColor'
  | 'highlighterWidth'
  | 'eraserMode'
  | 'eraserRadius'
  | 'shapeRecognitionEnabled'
  | 'shapePauseRequired'
  | 'scribbleAutoEraseEnabled'
  | 'palmRejectionEnabled'
  | 'stylusOnlyMode'
  | 'annotations'
  | 'selectedAnnotationIds'
  | 'onSelectAnnotations'
  | 'onCommitAnnotation'
  | 'onUpdateAnnotations'
  | 'onBatchReplace'
  | 'onEditLatex'
  | 'onStylusDetected'
>;

interface InteractionOptions extends InteractionProps {
  canWrite: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  isDrawingRef: MutableRefObject<boolean>;
  laserTrailsRef: MutableRefObject<{ pts: { x: number; y: number; t: number }[] }[]>;
  clearLiveCanvas: () => void;
  startLaserRenderLoop: () => void;
  drawLivePreview: (pts: Point[]) => void;
}

/** Un contatto più largo di così è il palmo, non un dito. */
const PALM_CONTACT_PX = 22;
/** Segni lasciati da un tocco: se subito dopo arriva la penna per la prima volta, erano del polso e si tolgono. */
const PALM_MARK_MS = 1500;
/** Dopo che la finestra perde il fuoco, quanto si aspetta un altro movimento prima di dare il contatto per perso. */
const LOST_POINTER_MS = 400;
let recentTouchMarks: { id: string; at: number }[] = [];

/**
 * Gestione di penna, dito e mouse su una pagina: disegno, gomma, laser, lazo, trascinamento delle maniglie.
 * Il codice è lo stesso che prima stava dentro PdfPageCanvas; qui ha stato e riferimenti propri.
 */
export function usePageInteraction({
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
}: InteractionOptions) {
  const penSeenRef = useRef<() => void>(() => {});
  useEffect(() => {
    installPenProximity();
    return onPenSeen(() => penSeenRef.current());
  }, []);

  // Se si apre la barra delle applicazioni il «sollevato» può non arrivare: senza questo il contatto resterebbe
  // in corso per sempre. Se invece la penna sta ancora scrivendo, il tratto continua.
  const settleRef = useRef<() => void>(() => {});
  const lastActiveEventRef = useRef(0);
  useEffect(() => {
    let timer = 0;
    const check = () => {
      if (activePointerIdRef.current === null) return;
      const idle = performance.now() - lastActiveEventRef.current;
      if (idle >= LOST_POINTER_MS) settleRef.current();
      else timer = window.setTimeout(check, LOST_POINTER_MS - idle + 10);
    };
    const onInterrupted = () => {
      window.clearTimeout(timer);
      lastActiveEventRef.current = performance.now();
      check();
    };
    window.addEventListener('blur', onInterrupted);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('blur', onInterrupted);
    };
  }, []);
  useEffect(() => {
    if (!canWrite) settleRef.current();
  }, [canWrite]);

  const isLaserDownRef = useRef(false);
  const isLassoSelectingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef('');
  const activePointersSetRef = useRef<Set<number>>(new Set());
  const rawPointsRef = useRef<Point[]>([]);
  const dragHandleRef = useRef<DragHandleState | null>(null);
  const lastDragPreviewRef = useRef<AnnotationItem[] | null>(null);

  // Il tocco che arriva con qualcosa di selezionato serve solo a deselezionare: se non si muove non lascia un punto.
  const dismissTapRef = useRef(false);
  // Istante dell'ultimo movimento vero del tratto in corso: serve a sapere se il pennino si è fermato prima di staccarsi.
  const lastMoveAtRef = useRef(0);
  const [hoveredEraserPt, setHoveredEraserPt] = useState<Point | null>(null);
  const [scribbleDeleteIds, setScribbleDeleteIds] = useState<Set<string>>(new Set());
  const [lassoPreviewPts, setLassoPreviewPts] = useState<Point[] | null>(null);
  const [activeLassoPts, setActiveLassoPts] = useState<Point[] | null>(null);

  useEffect(() => {
    if (selectedAnnotationIds.length === 0 || tool !== 'select' || !canWrite) {
      setActiveLassoPts(null);
    }
  }, [selectedAnnotationIds.length, tool, canWrite]);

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

  const isPalmOrBlockedTouch = (e: React.PointerEvent): boolean => {
    if (!palmRejectionEnabled) return false;
    if (e.pointerType === 'pen') {
      if (!stylusOnlyMode) {
        const since = performance.now() - PALM_MARK_MS;
        const marks = recentTouchMarks.filter((m) => m.at >= since).map((m) => m.id);
        recentTouchMarks = [];
        if (marks.length > 0) onBatchReplace(marks, []);
      }
      onStylusDetected?.();
      return false;
    }
    if (e.pointerType === 'touch') {
      if (stylusOnlyMode) return true;
      if (e.width > PALM_CONTACT_PX || e.height > PALM_CONTACT_PX) return true;
      // polso appoggiato mentre si scrive con la penna: tocco ignorato anche se il contatto sembra piccolo
      if (isPenNear()) return true;
    }
    return false;
  };

  /** Butta via l'interazione in corso senza lasciare traccia sulla pagina. */
  const abortInteraction = () => {
    const drag = dragHandleRef.current;
    if (drag && lastDragPreviewRef.current) {
      const initial = drag.kind === 'move_group' || drag.kind === 'scale_group' ? drag.initialItems : [drag.initial];
      if (lastDragPreviewRef.current.some((item, i) => item !== initial[i])) onUpdateAnnotations(initial, true);
      if ('initialLasso' in drag) setActiveLassoPts(drag.initialLasso);
    }
    if (isLaserDownRef.current) laserTrailsRef.current.pop();
    dragHandleRef.current = null;
    lastDragPreviewRef.current = null;
    isLaserDownRef.current = false;
    isLassoSelectingRef.current = false;
    isDrawingRef.current = false;
    dismissTapRef.current = false;
    activePointerIdRef.current = null;
    rawPointsRef.current = [];
    setLassoPreviewPts(null);
    setHoveredEraserPt(null);
    clearLiveCanvas();
  };

  // La penna ha la precedenza: se il polso ha toccato per primo, il suo tratto si annulla e la penna può scrivere.
  penSeenRef.current = () => {
    if (palmRejectionEnabled && activePointerIdRef.current !== null && activePointerTypeRef.current === 'touch') {
      abortInteraction();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canWrite) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (isPalmOrBlockedTouch(e)) return;
    // Penna e mouse sono uno solo: se ricominciano, il contatto precedente era rimasto in sospeso.
    if (activePointerIdRef.current !== null && activePointerTypeRef.current === e.pointerType && e.pointerType !== 'touch') {
      settleInteraction();
    }
    if (activePointerIdRef.current !== null) return;
    activePointersSetRef.current.add(e.pointerId);
    activePointerTypeRef.current = e.pointerType;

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
    dismissTapRef.current = selectedAnnotationIds.length > 0;
    lastMoveAtRef.current = performance.now();
    onSelectAnnotations([]);
    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    rawPointsRef.current = [{ ...pt, p: e.pressure && e.pressure > 0 ? e.pressure : 0.5 }];
    e.currentTarget.setPointerCapture(e.pointerId);
    drawLivePreview(rawPointsRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canWrite) return;
    if (e.pointerType === 'touch') {
      // un tocco escluso non muove nemmeno il cerchietto della gomma
      if (activePointerIdRef.current !== e.pointerId) return;
      // il palmo spesso comincia come un contatto piccolo e si allarga appoggiandosi
      if (palmRejectionEnabled && (e.width > PALM_CONTACT_PX || e.height > PALM_CONTACT_PX)) {
        abortInteraction();
        return;
      }
    }
    if (activePointerIdRef.current === e.pointerId) {
      if (e.buttons === 0) settleInteraction();
      else lastActiveEventRef.current = performance.now();
    }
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
      // Le maniglie non escono dalla pagina.
      const q = { x: Math.max(0, Math.min(page.width, pt.x)), y: Math.max(0, Math.min(page.height, pt.y)) };

      if (drag.kind === 'move_group') {
        // Lo spostamento resta dentro la pagina: un elemento non passa su un'altra pagina (per quello c'è Taglia e Incolla).
        const { dx, dy } = clampDragDelta(getCombinedBounds(drag.initialItems), pt.x - drag.startX, pt.y - drag.startY, page.width, page.height);
        updatedItems = drag.initialItems.map((item) => translateAnnotation(item, dx, dy));
        if (drag.initialLasso) {
          setActiveLassoPts(drag.initialLasso.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })));
        }
      } else if (drag.kind === 'scale_group') {
        const b = { ...drag.initialBox };
        const minSpan = 16;
        if (drag.handle.includes('w')) b.minX = Math.min(b.maxX - minSpan, q.x);
        if (drag.handle.includes('e')) b.maxX = Math.max(b.minX + minSpan, q.x);
        if (drag.handle.includes('n')) b.minY = Math.min(b.maxY - minSpan, q.y);
        if (drag.handle.includes('s')) b.maxY = Math.max(b.minY + minSpan, q.y);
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
        updatedItems = [{ ...drag.initial, x1: q.x, y1: q.y }];
      } else if (drag.kind === 'line_p2') {
        updatedItems = [{ ...drag.initial, x2: q.x, y2: q.y }];
      } else if (drag.kind === 'circle_r') {
        const newR = Math.max(8, Math.hypot(q.x - drag.initial.cx, q.y - drag.initial.cy));
        updatedItems = [{ ...drag.initial, r: newR }];
      } else if (drag.kind === 'ellipse_rx' || drag.kind === 'ellipse_ry' || drag.kind === 'ellipse_corner') {
        const dx = q.x - drag.initial.cx;
        const dy = q.y - drag.initial.cy;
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
        const angle = Math.atan2(q.y - drag.initial.cy, q.x - drag.initial.cx) + Math.PI / 2;
        updatedItems = [{ ...drag.initial, rotation: angle }];
      } else if (drag.kind === 'rect_w' || drag.kind === 'rect_h' || drag.kind === 'rect_corner') {
        const dx = q.x - drag.initial.cx;
        const dy = q.y - drag.initial.cy;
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
        const angle = Math.atan2(q.y - drag.initial.cy, q.x - drag.initial.cx) + Math.PI / 2;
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
    if (changed) {
      lastMoveAtRef.current = performance.now();
      drawLivePreview(pts);
    }
  };

  const finishInteraction = (e: Pick<React.PointerEvent, 'type' | 'pointerId' | 'pointerType'>) => {
    activePointersSetRef.current.delete(e.pointerId);

    // Il sistema annulla un tocco quando capisce che era il palmo: non va salvato come tratto.
    if (e.type === 'pointercancel' && e.pointerType === 'touch') {
      if (activePointerIdRef.current === e.pointerId) abortInteraction();
      return;
    }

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

    const pausedMs = performance.now() - lastMoveAtRef.current;
    const dismissOnly = dismissTapRef.current;
    dismissTapRef.current = false;
    if (pts.length === 0) return;
    if (dismissOnly && pathLength(pts) < 6) return;
    const commit = (ann: AnnotationItem, label?: string) => {
      if (e.pointerType === 'touch') {
        const now = performance.now();
        recentTouchMarks = [...recentTouchMarks.filter((m) => now - m.at < PALM_MARK_MS), { id: ann.id, at: now }];
      }
      onCommitAnnotation(ann, label);
    };

    // 1. Eraser tool (partial or scribble: both erase only the touched/scribbled portion)
    if (tool === 'eraser') {
      const radius = eraserMode === 'scribble' ? SCRIBBLE_ERASER_RADIUS : eraserRadius;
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
    if (tool === 'pen' && scribbleAutoEraseEnabled && (detectScribbleGesture(pts) || detectScribbleOverInk(pts, annotations))) {
      const radius = scribbleEraseRadius(pts);
      const removeIds: string[] = [];
      const addItems: AnnotationItem[] = [];
      for (const ann of annotations) {
        const res = erasePartialAnnotation(ann, pts, radius);
        if (res.modified) {
          removeIds.push(ann.id);
          addItems.push(...dropCrumbs(res.replacements));
        }
      }
      if (removeIds.length > 0) {
        onBatchReplace(removeIds, addItems, 'Parte scarabocchiata cancellata');
        return;
      }
    }

    // 3. Pen or highlighter with Geometric Shape Recognition (Lines, Circles, Ellipses, Rectangles)
    if ((tool === 'pen' || tool === 'highlighter') && shapeRecognitionEnabled && (!shapePauseRequired || pausedMs >= SHAPE_PAUSE_MS)) {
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
          commit(
            { ...base, kind: 'line', x1: recognized.x1, y1: recognized.y1, x2: recognized.x2, y2: recognized.y2 },
            'Retta'
          );
          return;
        }
        if (recognized.kind === 'circle') {
          commit(
            { ...base, kind: 'circle', cx: recognized.cx, cy: recognized.cy, r: recognized.r },
            'Cerchio'
          );
          return;
        }
        if (recognized.kind === 'ellipse') {
          commit(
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
          commit(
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
    commit(strokeAnn);
  };

  /** Chiude un contatto di cui si è perso il «sollevato»: la penna conserva il tratto fatto, il dito no. */
  const settleInteraction = () => {
    const pointerId = activePointerIdRef.current;
    if (pointerId === null) return;
    if (activePointerTypeRef.current === 'touch') abortInteraction();
    else finishInteraction({ type: 'pointerup', pointerId, pointerType: activePointerTypeRef.current as React.PointerEvent['pointerType'] });
    if (containerRef.current?.hasPointerCapture(pointerId)) containerRef.current.releasePointerCapture(pointerId);
  };
  settleRef.current = settleInteraction;

  const startHandleDrag = (
    e: React.PointerEvent,
    handleState: DragHandleState
  ) => {
    e.stopPropagation();
    if (!canWrite) return;
    if (isPalmOrBlockedTouch(e) || activePointerIdRef.current !== null) return;
    activePointerTypeRef.current = e.pointerType;
    dragHandleRef.current = handleState;
    lastDragPreviewRef.current =
      handleState.kind === 'move_group' || handleState.kind === 'scale_group'
        ? handleState.initialItems
        : [handleState.initial];
    activePointerIdRef.current = e.pointerId;
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canWrite || tool !== 'select' || !onEditLatex) return;
    const pt = toPageCoords(e.clientX, e.clientY);
    const latexAnns = annotations.filter((a): a is LatexAnnotation => a.kind === 'latex');
    for (let i = latexAnns.length - 1; i >= 0; i--) {
      if (hitTestAnnotation(latexAnns[i], pt.x, pt.y, 12)) {
        onEditLatex(latexAnns[i]);
        return;
      }
    }
  };

  return {
    toPageCoords,
    handlePointerDown,
    handlePointerMove,
    finishInteraction,
    handleDoubleClick,
    startHandleDrag,
    clearHoveredEraser: () => setHoveredEraserPt(null),
    hoveredEraserPt,
    scribbleDeleteIds,
    lassoPreviewPts,
    activeLassoPts,
  };
}
