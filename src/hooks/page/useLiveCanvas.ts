import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { EraserMode, Point, ToolType } from '../../types/lesson';
import { SCRIBBLE_ERASER_RADIUS } from '../../appConstants';
import { pointsToPressureSvgPath } from '../../utils/geometry';

interface LiveCanvasOptions {
  pageWidth: number;
  pageHeight: number;
  tool: ToolType;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  eraserMode: EraserMode;
  eraserRadius: number;
  /** Vero mentre l'utente sta tracciando: il canvas dal vivo non va liberato. */
  isDrawingRef: MutableRefObject<boolean>;
}

/** Canvas sopra la pagina: anteprima del tratto in corso e scia del laser. Libera la memoria quando non serve. */
export function useLiveCanvas({
  pageWidth,
  pageHeight,
  tool,
  penColor,
  penWidth,
  highlighterColor,
  highlighterWidth,
  eraserMode,
  eraserRadius,
  isDrawingRef,
}: LiveCanvasOptions) {
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const laserTrailsRef = useRef<{ pts: { x: number; y: number; t: number }[] }[]>([]);
  const laserRafRef = useRef<number | null>(null);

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
          const targetW = Math.round(pageWidth * dpr);
          const targetH = Math.round(pageHeight * dpr);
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
  }, [pageWidth, pageHeight, clearLiveCanvas]);

  const drawLivePreview = useCallback(
    (pts: Point[]) => {
      const canvas = liveCanvasRef.current;
      if (!canvas || pts.length === 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(pageWidth * dpr);
      const targetH = Math.round(pageHeight * dpr);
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
        ctx.lineWidth = (eraserMode === 'scribble' ? SCRIBBLE_ERASER_RADIUS : eraserRadius) * 2;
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
    [pageWidth, pageHeight, tool, eraserMode, eraserRadius, highlighterColor, highlighterWidth, penColor, penWidth]
  );

  return { liveCanvasRef, laserTrailsRef, clearLiveCanvas, startLaserRenderLoop, drawLivePreview };
}
