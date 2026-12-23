import getStroke from 'perfect-freehand';
import type {
  AnnotationItem,
  CircleShapeAnnotation,
  EllipseShapeAnnotation,
  LineShapeAnnotation,
  Point,
  RectShapeAnnotation,
  StrokeAnnotation,
} from '../types/lesson';

export function uid(prefix = 'ann'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i - 1], points[i]);
  }
  return len;
}

export function getBoundingBox(points: Point[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function pointToSegmentDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function resamplePoints(points: Point[], step = 4): Point[] {
  if (points.length <= 1) return points;
  const out: Point[] = [points[0]];
  let accum = 0;
  let prev = points[0];
  for (let i = 1; i < points.length; i++) {
    const curr = points[i];
    let d = dist(prev, curr);
    while (accum + d >= step && d > 0.0001) {
      const remain = step - accum;
      const ratio = remain / d;
      const nx = prev.x + (curr.x - prev.x) * ratio;
      const ny = prev.y + (curr.y - prev.y) * ratio;
      const np: Point = { x: nx, y: ny, p: curr.p };
      out.push(np);
      prev = np;
      d = dist(prev, curr);
      accum = 0;
    }
    accum += d;
    prev = curr;
  }
  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > 0.5) {
    out.push(last);
  }
  return out;
}

/** Lunghezza minima, in unità di pagina, perché una linea diventi una retta. */
export const MIN_SHAPE_LENGTH = 60;
/** Dimensioni minime di un cerchio, un'ellisse o un rettangolo: più piccoli sono lettere o cifre (o, 0, O). */
export const MIN_CLOSED_SHAPE_DIAG = 58;
export const MIN_CLOSED_SHAPE_SIDE = 24;
/** Con «Forme solo dopo una pausa»: quanto deve restare fermo il pennino prima di staccarsi, in millisecondi. */
export const SHAPE_PAUSE_MS = 450;

export type RecognizedShapeResult =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rotation: number }
  | { kind: 'rect'; cx: number; cy: number; w: number; h: number; rotation: number };

export function recognizeGeometricShape(rawPoints: Point[]): RecognizedShapeResult | null {
  if (rawPoints.length < 4) return null;
  const totalLen = pathLength(rawPoints);
  if (totalLen < MIN_SHAPE_LENGTH) return null;

  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const endToEnd = dist(first, last);
  const bbox = getBoundingBox(rawPoints);
  const bboxDiag = Math.hypot(bbox.width, bbox.height);

  // 1. Line detection: abbastanza lunga e davvero dritta (le lettere e i simboli a mano libera, come T, ∫ o ⇒, restano tratti)
  if (endToEnd >= MIN_SHAPE_LENGTH * 0.9 && endToEnd / totalLen > 0.9) {
    let maxDev = 0;
    for (const p of rawPoints) {
      const d = pointToSegmentDist(p, first, last);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(4, totalLen * 0.045)) {
      let x1 = first.x;
      let y1 = first.y;
      let x2 = last.x;
      let y2 = last.y;

      // Gentle snap to horizontal / vertical within 3.5 degrees
      const angleRad = Math.atan2(y2 - y1, x2 - x1);
      const angleDeg = (angleRad * 180) / Math.PI;
      const absDeg = Math.abs(angleDeg);
      if (absDeg < 3.5 || Math.abs(absDeg - 180) < 3.5) {
        const avgY = (y1 + y2) / 2;
        y1 = avgY;
        y2 = avgY;
      } else if (Math.abs(absDeg - 90) < 3.5) {
        const avgX = (x1 + x2) / 2;
        x1 = avgX;
        x2 = avgX;
      }

      return { kind: 'line', x1, y1, x2, y2 };
    }
  }

  // 2. Closed curve check (circle or ellipse)
  const samples = resamplePoints(rawPoints, Math.max(1, Math.min(4, totalLen / 80)));
  if (samples.length < 10 || bboxDiag < MIN_CLOSED_SHAPE_DIAG || Math.min(bbox.width, bbox.height) < MIN_CLOSED_SHAPE_SIDE) return null;

  // Arc-length weighted centroid (resampling gives uniform spacing)
  let cx = 0;
  let cy = 0;
  for (const p of samples) {
    cx += p.x;
    cy += p.y;
  }
  cx /= samples.length;
  cy /= samples.length;

  // Check angular sweep around centroid
  let totalAngle = 0;
  for (let i = 1; i < samples.length; i++) {
    const a1 = Math.atan2(samples[i - 1].y - cy, samples[i - 1].x - cx);
    const a2 = Math.atan2(samples[i].y - cy, samples[i].x - cx);
    let da = a2 - a1;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    totalAngle += da;
  }

  const isNearClosed = endToEnd <= Math.max(46, bboxDiag * 0.42);
  const hasFullSweep = Math.abs(totalAngle) >= Math.PI * 1.62;
  if (!isNearClosed && !hasFullSweep) return null;

  // Check Shoelace polygon enclosed area once for both rectangle and ellipse classification
  let signedArea2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    signedArea2 += a.x * b.y - b.x * a.y;
  }
  const polyArea = Math.abs(signedArea2) / 2;

  // 2a. Rectangle / Square detection across orientations in [-45°, +45°] + PCA theta
  const evalRectFit = (ang: number) => {
    const c = Math.cos(-ang);
    const s = Math.sin(-ang);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    const us: number[] = [];
    const vs: number[] = [];
    for (const p of samples) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const u = dx * c - dy * s;
      const v = dx * s + dy * c;
      us.push(u);
      vs.push(v);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const w = maxU - minU;
    const h = maxV - minV;
    if (w < 12 || h < 12) return null;
    const halfW = w / 2;
    const halfH = h / 2;
    const uCenter = (minU + maxU) / 2;
    const vCenter = (minV + maxV) / 2;
    const areaRatio = polyArea / (w * h);

    const boxErrs: number[] = [];
    const cornerHit = [false, false, false, false];
    let sideL = 0;
    let sideR = 0;
    let sideT = 0;
    let sideB = 0;

    for (let i = 0; i < us.length; i++) {
      const uNorm = (us[i] - uCenter) / halfW;
      const vNorm = (vs[i] - vCenter) / halfH;
      const cheb = Math.max(Math.abs(uNorm), Math.abs(vNorm));
      boxErrs.push(Math.abs(cheb - 1));
      if (uNorm * uNorm + vNorm * vNorm > 1.3 && Math.abs(uNorm) > 0.7 && Math.abs(vNorm) > 0.7) {
        const qIdx = (uNorm >= 0 ? 0 : 1) + (vNorm >= 0 ? 0 : 2);
        cornerHit[qIdx] = true;
      }
      if (uNorm < -0.8) sideL++;
      if (uNorm > 0.8) sideR++;
      if (vNorm < -0.8) sideT++;
      if (vNorm > 0.8) sideB++;
    }

    boxErrs.sort((a, b) => a - b);
    const meanBoxErr = boxErrs.reduce((acc, v) => acc + v, 0) / boxErrs.length;
    const p90BoxErr = boxErrs[Math.min(boxErrs.length - 1, Math.floor(boxErrs.length * 0.9))];
    const cornerQuadrants = cornerHit.filter(Boolean).length;
    const allSidesPresent = sideL >= 2 && sideR >= 2 && sideT >= 2 && sideB >= 2;
    return {
      ang,
      w,
      h,
      uCenter,
      vCenter,
      areaRatio,
      meanBoxErr,
      p90BoxErr,
      cornerQuadrants,
      allSidesPresent,
    };
  };

  const candidateAngles: number[] = [0];
  for (let deg = -45; deg <= 45; deg += 2) {
    if (deg !== 0) candidateAngles.push((deg * Math.PI) / 180);
  }
  let bestRect = evalRectFit(0);
  for (const ang of candidateAngles) {
    const res = evalRectFit(ang);
    if (!res) continue;
    if (!bestRect || res.meanBoxErr < bestRect.meanBoxErr - (ang === 0 ? -0.008 : 0.006)) {
      bestRect = res;
    }
  }

  if (bestRect) {
    const rectPerim = 2 * (bestRect.w + bestRect.h);
    const isRectArea = bestRect.areaRatio >= 0.80 && bestRect.areaRatio <= 1.05;
    const isRectBoundary = bestRect.meanBoxErr <= 0.15 && bestRect.p90BoxErr <= 0.30;
    const isRectCorners =
      bestRect.cornerQuadrants >= 3 ||
      (bestRect.cornerQuadrants >= 2 && bestRect.areaRatio >= 0.84 && bestRect.meanBoxErr <= 0.12);
    const isRectPerim = totalLen >= rectPerim * 0.78 && totalLen <= rectPerim * 1.34;

    if (endToEnd <= Math.max(12, bboxDiag * 0.25) && bestRect.allSidesPresent && isRectArea && isRectBoundary && isRectCorners && isRectPerim) {
      let rectRot = bestRect.ang;
      const deg = (rectRot * 180) / Math.PI;
      if (Math.abs(deg) < 4) rectRot = 0;

      // Re-evaluate extents cleanly at snapped angle if snapped to 0
      const snappedEval = rectRot !== bestRect.ang ? evalRectFit(rectRot) ?? bestRect : bestRect;
      const cosA = Math.cos(rectRot);
      const sinA = Math.sin(rectRot);
      const rectCx = cx + snappedEval.uCenter * cosA - snappedEval.vCenter * sinA;
      const rectCy = cy + snappedEval.uCenter * sinA + snappedEval.vCenter * cosA;
      return {
        kind: 'rect',
        cx: rectCx,
        cy: rectCy,
        w: snappedEval.w,
        h: snappedEval.h,
        rotation: rectRot,
      };
    }
  }

  // 2x2 Covariance PCA to extract orientation and principal radii
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of samples) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  sxx /= samples.length;
  syy /= samples.length;
  sxy /= samples.length;

  const trace = sxx + syy;
  const detTerm = Math.sqrt(Math.max(0, (sxx - syy) * (sxx - syy) + 4 * sxy * sxy));
  const lambda1 = (trace + detTerm) / 2;
  const lambda2 = (trace - detTerm) / 2;

  if (lambda2 <= 8) return null;

  // For a uniform ellipse boundary, E[u^2] ~ rx^2 / 2, E[v^2] ~ ry^2 / 2
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const cosT = Math.cos(-theta);
  const sinT = Math.sin(-theta);

  const minU = Math.min(...samples.map((p) => (p.x - cx) * cosT - (p.y - cy) * sinT));
  const maxU = Math.max(...samples.map((p) => (p.x - cx) * cosT - (p.y - cy) * sinT));
  const minV = Math.min(...samples.map((p) => (p.x - cx) * sinT + (p.y - cy) * cosT));
  const maxV = Math.max(...samples.map((p) => (p.x - cx) * sinT + (p.y - cy) * cosT));
  const halfW = (maxU - minU) / 2;
  const halfH = (maxV - minV) / 2;
  if (halfW < 10 || halfH < 10) return null;

  let sumU2 = 0;
  let sumV2 = 0;
  for (const p of samples) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const u = dx * cosT - dy * sinT;
    const v = dx * sinT + dy * cosT;
    sumU2 += u * u;
    sumV2 += v * v;
  }
  const rmsRx = Math.sqrt((2 * sumU2) / samples.length);
  const rmsRy = Math.sqrt((2 * sumV2) / samples.length);

  // Blend RMS and oriented half-extents
  const rx = rmsRx * 0.78 + halfW * 0.22;
  const ry = rmsRy * 0.78 + halfH * 0.22;
  if (rx < 10 || ry < 10) return null;

  // 2b. Circle / Ellipse validation
  const orientedBoxArea = (maxU - minU) * (maxV - minV);
  const areaRatio = orientedBoxArea > 0 ? polyArea / orientedBoxArea : 0;
  if (areaRatio > 0.855 || areaRatio < 0.66) {
    return null;
  }

  // Reject rectangles / rounded boxes via corner occupancy in normalized PCA box coordinates:
  // On an ellipse, u_norm^2 + v_norm^2 ~ 1.0. At rectangle corners, u_norm^2 + v_norm^2 ~ 2.0.
  const uCenter = (minU + maxU) / 2;
  const vCenter = (minV + maxV) / 2;
  const cornerHit = [false, false, false, false];
  const radialErrors: number[] = [];

  for (const p of samples) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const u = dx * cosT - dy * sinT;
    const v = dx * sinT + dy * cosT;

    const uNorm = (u - uCenter) / halfW;
    const vNorm = (v - vCenter) / halfH;
    if (uNorm * uNorm + vNorm * vNorm > 1.32 && Math.abs(uNorm) > 0.72 && Math.abs(vNorm) > 0.72) {
      const qIdx = (uNorm >= 0 ? 0 : 1) + (vNorm >= 0 ? 0 : 2);
      cornerHit[qIdx] = true;
    }

    const normR = Math.sqrt((u / rx) * (u / rx) + (v / ry) * (v / ry));
    radialErrors.push(Math.abs(normR - 1));
  }

  const cornerQuadrants = cornerHit.filter(Boolean).length;
  if (cornerQuadrants >= 2) {
    return null;
  }

  radialErrors.sort((a, b) => a - b);
  const meanRadialErr = radialErrors.reduce((acc, v) => acc + v, 0) / radialErrors.length;
  const p90RadialErr = radialErrors[Math.min(radialErrors.length - 1, Math.floor(radialErrors.length * 0.9))];
  const maxRadialErr = radialErrors[radialErrors.length - 1];

  // Tighter validation against smooth ellipse boundary
  if (meanRadialErr > 0.105 || p90RadialErr > 0.185 || maxRadialErr > 0.27) {
    return null;
  }

  // Check perimeter consistency (ellipse Ramanujan approx)
  const h = Math.pow(rx - ry, 2) / Math.pow(rx + ry, 2);
  const approxPerim = Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  if (totalLen < approxPerim * 0.75 || totalLen > approxPerim * 1.38) {
    return null;
  }

  const aspect = Math.max(rx, ry) / Math.min(rx, ry);
  if (aspect < 1.2) {
    return {
      kind: 'circle',
      cx,
      cy,
      r: (rx + ry) / 2,
    };
  }

  // Snap near-axis-aligned ellipses within 7 degrees
  let snappedTheta = theta;
  const deg = (theta * 180) / Math.PI;
  if (Math.abs(deg) < 7) snappedTheta = 0;
  else if (Math.abs(Math.abs(deg) - 90) < 7) snappedTheta = deg > 0 ? Math.PI / 2 : -Math.PI / 2;

  return {
    kind: 'ellipse',
    cx,
    cy,
    rx,
    ry,
    rotation: snappedTheta,
  };
}

/** Passate (andata o ritorno) lungo un asse, ognuna lunga almeno `minSwing`. */
function countSweeps(values: number[], minSwing: number): number {
  if (values.length < 2) return 0;
  let dir = 0;
  let pivot = values[0];
  let cur = values[0];
  let sweeps = 0;
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (dir === 0) {
      if (Math.abs(v - pivot) >= minSwing) {
        dir = v > pivot ? 1 : -1;
        cur = v;
        sweeps = 1;
      }
    } else if (dir > 0) {
      if (v > cur) cur = v;
      else if (cur - v >= minSwing) {
        dir = -1;
        pivot = cur;
        cur = v;
        sweeps++;
      }
    } else {
      if (v < cur) cur = v;
      else if (v - cur >= minSwing) {
        dir = 1;
        pivot = cur;
        cur = v;
        sweeps++;
      }
    }
  }
  return sweeps;
}

/** Passate minime perché un tratto sia uno scarabocchio di cancellazione. */
export const MIN_SCRIBBLE_SWEEPS = 5;
/** Quanto può avanzare lo scarabocchio, per ogni passata, rispetto alla lunghezza della passata. */
export const MAX_SCRIBBLE_DRIFT = 0.12;

/**
 * Uno scarabocchio per cancellare va avanti e indietro, molte volte, sullo stesso punto: ogni passata è lunga
 * quasi quanto tutto lo scarabocchio e quasi non avanza. Il corsivo veloce, invece, avanza di parecchio a ogni
 * lettera e le sue oscillazioni sono piccole rispetto all'altezza della parola.
 */
export function detectScribbleGesture(rawPoints: Point[]): boolean {
  if (rawPoints.length < 12) return false;
  const bbox = getBoundingBox(rawPoints);
  const diag = Math.hypot(bbox.width, bbox.height);
  if (diag < 18 || diag > 340) return false;

  const len = pathLength(rawPoints);
  if (len < diag * 3) return false;

  const sampled = resamplePoints(rawPoints, 5);
  if (sampled.length < 10) return false;

  // Si prova su otto direzioni: lo scarabocchio può essere orizzontale, verticale o inclinato.
  for (let k = 0; k < 8; k++) {
    const ang = (k * Math.PI) / 8;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const along = sampled.map((p) => p.x * c + p.y * s);
    const across = sampled.map((p) => -p.x * s + p.y * c);
    const extent = Math.max(...along) - Math.min(...along);
    if (extent < 18) continue;
    const sweeps = countSweeps(along, extent * 0.5);
    if (sweeps < MIN_SCRIBBLE_SWEEPS) continue;
    const drift = Math.max(...across) - Math.min(...across);
    if (drift / sweeps <= extent * MAX_SCRIBBLE_DRIFT) return true;
  }
  return false;
}

/** Lunghezza di ogni passata (andata o ritorno) lungo un asse; contano solo quelle di almeno `minSwing`. */
function sweepLengths(values: number[], minSwing: number): number[] {
  const out: number[] = [];
  let lo = values[0];
  let hi = values[0];
  let start = values[0];
  let dir = 0;
  for (const v of values) {
    if (dir === 0) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
      if (hi - lo >= minSwing) {
        dir = v === hi ? 1 : -1;
        start = dir > 0 ? lo : hi;
      }
    } else if (dir > 0) {
      if (v > hi) hi = v;
      else if (hi - v >= minSwing) {
        out.push(hi - start);
        start = hi;
        lo = v;
        dir = -1;
      }
    } else {
      if (v < lo) lo = v;
      else if (v - lo >= minSwing) {
        out.push(start - lo);
        start = lo;
        hi = v;
        dir = 1;
      }
    }
  }
  if (dir !== 0) out.push(dir > 0 ? hi - start : start - lo);
  return out;
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Proiezioni e passate di un tratto lungo ognuna delle otto direzioni di prova. */
function scribbleDirections(points: Point[]) {
  const sampled = resamplePoints(points, 3);
  return Array.from({ length: 8 }, (_, k) => {
    const c = Math.cos((k * Math.PI) / 8);
    const s = Math.sin((k * Math.PI) / 8);
    const box = getBoundingBox(sampled.map((p) => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c })));
    const sweeps = sweepLengths(sampled.map((p) => p.x * c + p.y * s), Math.max(7, box.width * 0.2));
    return { c, s, box, count: sweeps.length, length: sweeps.length ? median(sweeps) : 0 };
  });
}

/** Quota in cui il tratto gira sempre dalla stessa parte: vicino a 1 per i cerchi ripassati, a 0 per lo zig-zag. */
function windingRatio(points: Point[]): number {
  const p = resamplePoints(points, 4);
  let net = 0;
  let total = 0;
  for (let i = 2; i < p.length; i++) {
    const a = Math.atan2(p[i - 1].y - p[i - 2].y, p[i - 1].x - p[i - 2].x);
    const b = Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x);
    const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    net += d;
    total += Math.abs(d);
  }
  return total > 0 ? Math.abs(net) / total : 0;
}

/**
 * Scarabocchio meno regolare, riconosciuto solo se sotto c'è davvero qualcosa da cancellare (l'evidenziatore non
 * conta: ci si scrive sopra). Due casi: poche passate raccolte sopra un tratto, oppure uno zig-zag che avanza e
 * ricopre gran parte di ciò che è scritto. Il bordo di una figura tratteggiata all'interno non basta: si guarda
 * solo la parte centrale dello scarabocchio.
 */
export function detectScribbleOverInk(rawPoints: Point[], annotations: AnnotationItem[]): boolean {
  if (rawPoints.length < 8) return false;
  const box = getBoundingBox(rawPoints);
  if (pathLength(rawPoints) < Math.hypot(box.width, box.height) * 2.5) return false;

  const ink = annotations.flatMap((ann) => {
    if (ann.kind === 'latex' || ann.kind === 'image' || isHighlighterAnnotation(ann)) return [];
    const pts =
      ann.kind === 'stroke'
        ? resamplePoints(ann.points, 2)
        : ann.kind === 'line'
          ? resamplePoints([{ x: ann.x1, y: ann.y1 }, { x: ann.x2, y: ann.y2 }], 2)
          : samplePerimeter(ann);
    const near = pts.some((p) => p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY);
    return near ? [{ pts, stroke: ann.kind === 'stroke' }] : [];
  });
  if (ink.length === 0) return false;
  const winding = windingRatio(rawPoints);

  return scribbleDirections(rawPoints).some(({ c, s, box: b, count, length }) => {
    if (count < 4 || length < 10) return false;
    const compact = b.height <= length * 0.6 && b.width <= length * 2.5 && (count >= 6 || winding < 0.5);
    const drift = b.height / count;
    const covering = (count >= 5 && drift <= length * 0.2) || (count >= 6 && drift <= length * 0.45);
    if (!compact && !covering) return false;

    const midX = (b.minX + b.maxX) / 2;
    const midY = (b.minY + b.maxY) / 2;
    const inside = (p: Point, share: number) =>
      Math.abs(p.x * c + p.y * s - midX) <= (b.width / 2) * share &&
      Math.abs(-p.x * s + p.y * c - midY) <= Math.max(6, (b.height / 2) * share);

    return ink.some(({ pts, stroke }) => {
      if (compact) {
        const hits = pts.filter((p) => inside(p, 0.65)).length;
        if (hits >= 4 || hits === pts.length) return true;
      }
      return covering && stroke && pts.length >= 4 && pts.filter((p) => inside(p, 0.8)).length >= pts.length * 0.55;
    });
  });
}

/** Quanto cancella attorno a sé uno scarabocchio: poco se è piccolo, così non porta via i segni vicini. */
export function scribbleEraseRadius(points: Point[]): number {
  const length = Math.max(0, ...scribbleDirections(points).filter((d) => d.count >= 4).map((d) => d.length));
  return Math.min(14, Math.max(5, length * 0.28));
}

/** Toglie i pezzetti di tratto rimasti dopo uno scarabocchio, troppo corti per essere voluti. */
export function dropCrumbs(pieces: AnnotationItem[]): AnnotationItem[] {
  return pieces.filter((a) => a.kind !== 'stroke' || pathLength(a.points) >= 8);
}

export function doesAnnotationIntersectPolyline(
  ann: AnnotationItem,
  poly: Point[],
  padding = 8
): boolean {
  if (poly.length === 0) return false;
  const polyBox = getBoundingBox(poly);

  const checkPt = (px: number, py: number, extraPad: number) => {
    const p: Point = { x: px, y: py };
    if (poly.length === 1) {
      return dist(p, poly[0]) <= extraPad;
    }
    for (let i = 1; i < poly.length; i++) {
      if (pointToSegmentDist(p, poly[i - 1], poly[i]) <= extraPad) {
        return true;
      }
    }
    return false;
  };

  if (ann.kind === 'stroke') {
    const strokeBox = getBoundingBox(ann.points);
    const tol = padding + ann.width / 2;
    if (
      strokeBox.maxX + tol < polyBox.minX ||
      strokeBox.minX - tol > polyBox.maxX ||
      strokeBox.maxY + tol < polyBox.minY ||
      strokeBox.minY - tol > polyBox.maxY
    ) {
      return false;
    }
    for (const pt of ann.points) {
      if (checkPt(pt.x, pt.y, tol)) return true;
    }
    return false;
  }

  if (ann.kind === 'line') {
    const steps = Math.max(8, Math.ceil(Math.hypot(ann.x2 - ann.x1, ann.y2 - ann.y1) / 8));
    const tol = padding + ann.width / 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = ann.x1 + (ann.x2 - ann.x1) * t;
      const y = ann.y1 + (ann.y2 - ann.y1) * t;
      if (checkPt(x, y, tol)) return true;
    }
    return false;
  }

  if (ann.kind === 'circle') {
    const tol = padding + ann.width / 2;
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      if (checkPt(ann.cx + ann.r * Math.cos(a), ann.cy + ann.r * Math.sin(a), tol)) {
        return true;
      }
    }
    return false;
  }

  if (ann.kind === 'rect') {
    const tol = padding + ann.width / 2;
    const corners = getRectCorners(ann);
    for (let s = 0; s < 4; s++) {
      const a = corners[s];
      const b = corners[(s + 1) % 4];
      const steps = Math.max(6, Math.ceil(dist(a, b) / 8));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (checkPt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, tol)) return true;
      }
    }
    return false;
  }

  if (ann.kind === 'latex') {
    for (const pt of [
      { x: ann.x, y: ann.y },
      { x: ann.x + ann.boxW, y: ann.y },
      { x: ann.x + ann.boxW, y: ann.y + ann.boxH },
      { x: ann.x, y: ann.y + ann.boxH },
      { x: ann.x + ann.boxW / 2, y: ann.y + ann.boxH / 2 },
    ]) {
      if (checkPt(pt.x, pt.y, padding)) return true;
    }
    return false;
  }

  if (ann.kind === 'image') {
    for (const pt of [
      { x: ann.x, y: ann.y },
      { x: ann.x + ann.w, y: ann.y },
      { x: ann.x + ann.w, y: ann.y + ann.h },
      { x: ann.x, y: ann.y + ann.h },
      { x: ann.x + ann.w / 2, y: ann.y + ann.h / 2 },
    ]) {
      if (checkPt(pt.x, pt.y, padding)) return true;
    }
    return false;
  }

  // Ellipse
  const tol = padding + ann.width / 2;
  const steps = 40;
  const cosR = Math.cos(ann.rotation);
  const sinR = Math.sin(ann.rotation);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lx = ann.rx * Math.cos(a);
    const ly = ann.ry * Math.sin(a);
    const gx = ann.cx + lx * cosR - ly * sinR;
    const gy = ann.cy + lx * sinR + ly * cosR;
    if (checkPt(gx, gy, tol)) return true;
  }
  return false;
}

export function erasePartialStroke(
  stroke: StrokeAnnotation,
  eraserPoints: Point[],
  eraserRadius: number
): { modified: boolean; pieces: StrokeAnnotation[] } {
  if (eraserPoints.length === 0 || stroke.points.length === 0) {
    return { modified: false, pieces: [stroke] };
  }

  const effectiveRadius = eraserRadius + (stroke.isHighlighter ? stroke.width * 0.35 : stroke.width * 0.25);
  const eBox = getBoundingBox(eraserPoints);
  const sBox = getBoundingBox(stroke.points);

  if (
    sBox.maxX + effectiveRadius < eBox.minX ||
    sBox.minX - effectiveRadius > eBox.maxX ||
    sBox.maxY + effectiveRadius < eBox.minY ||
    sBox.minY - effectiveRadius > eBox.maxY
  ) {
    return { modified: false, pieces: [stroke] };
  }

  // Con una gomma fine servono punti più fitti, altrimenti il taglio risulta più largo della gomma.
  const dense = resamplePoints(stroke.points, eraserRadius < 6 ? 1.5 : 3);
  const isPointErased = (pt: Point) => {
    if (eraserPoints.length === 1) {
      return dist(pt, eraserPoints[0]) <= effectiveRadius;
    }
    for (let i = 1; i < eraserPoints.length; i++) {
      if (pointToSegmentDist(pt, eraserPoints[i - 1], eraserPoints[i]) <= effectiveRadius) {
        return true;
      }
    }
    return false;
  };

  let anyErased = false;
  const groups: Point[][] = [];
  let current: Point[] = [];

  for (const pt of dense) {
    if (isPointErased(pt)) {
      anyErased = true;
      if (current.length >= 2) {
        groups.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    groups.push(current);
  }

  if (!anyErased) {
    return { modified: false, pieces: [stroke] };
  }

  const pieces: StrokeAnnotation[] = groups.map((pts, index) => ({
    ...stroke,
    id: index === 0 && groups.length === 1 ? stroke.id : uid('stroke'),
    points: pts,
  }));

  return { modified: true, pieces };
}

/** Punti lungo il contorno di un cerchio, un'ellisse o un rettangolo. */
function samplePerimeter(ann: CircleShapeAnnotation | EllipseShapeAnnotation | RectShapeAnnotation): Point[] {
  const perimeterPts: Point[] = [];
  if (ann.kind === 'circle') {
    const steps = Math.max(36, Math.ceil((2 * Math.PI * ann.r) / 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      perimeterPts.push({ x: ann.cx + ann.r * Math.cos(a), y: ann.cy + ann.r * Math.sin(a) });
    }
  } else if (ann.kind === 'rect') {
    const corners = getRectCorners(ann);
    for (let s = 0; s < 4; s++) {
      const a = corners[s];
      const b = corners[(s + 1) % 4];
      const segLen = dist(a, b);
      const steps = Math.max(6, Math.ceil(segLen / 4));
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        perimeterPts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
  } else {
    const approxPerim = Math.PI * (ann.rx + ann.ry);
    const steps = Math.max(40, Math.ceil(approxPerim / 4));
    const cosR = Math.cos(ann.rotation);
    const sinR = Math.sin(ann.rotation);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const lx = ann.rx * Math.cos(a);
      const ly = ann.ry * Math.sin(a);
      perimeterPts.push({
        x: ann.cx + lx * cosR - ly * sinR,
        y: ann.cy + lx * sinR + ly * cosR,
      });
    }
  }
  return perimeterPts;
}

export function erasePartialAnnotation(
  ann: AnnotationItem,
  eraserPoints: Point[],
  eraserRadius: number
): { modified: boolean; replacements: AnnotationItem[] } {
  if (eraserPoints.length === 0) {
    return { modified: false, replacements: [ann] };
  }

  if (ann.kind === 'stroke') {
    const res = erasePartialStroke(ann, eraserPoints, eraserRadius);
    return { modified: res.modified, replacements: res.pieces };
  }

  if (ann.kind === 'latex' || ann.kind === 'image') {
    return { modified: false, replacements: [ann] };
  }

  const effectiveRadius = eraserRadius + ann.width * 0.35;
  const isPointErased = (pt: Point) => {
    if (eraserPoints.length === 1) {
      return dist(pt, eraserPoints[0]) <= effectiveRadius;
    }
    for (let i = 1; i < eraserPoints.length; i++) {
      if (pointToSegmentDist(pt, eraserPoints[i - 1], eraserPoints[i]) <= effectiveRadius) {
        return true;
      }
    }
    return false;
  };

  if (ann.kind === 'line') {
    const totalLen = Math.hypot(ann.x2 - ann.x1, ann.y2 - ann.y1);
    const steps = Math.max(8, Math.ceil(totalLen / 3));
    let anyErased = false;
    const segments: Point[][] = [];
    let curr: Point[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt: Point = {
        x: ann.x1 + (ann.x2 - ann.x1) * t,
        y: ann.y1 + (ann.y2 - ann.y1) * t,
      };
      if (isPointErased(pt)) {
        anyErased = true;
        if (curr.length >= 2) segments.push(curr);
        curr = [];
      } else {
        curr.push(pt);
      }
    }
    if (curr.length >= 2) segments.push(curr);

    if (!anyErased) return { modified: false, replacements: [ann] };

    const replacements: LineShapeAnnotation[] = segments
      .filter((seg) => dist(seg[0], seg[seg.length - 1]) >= 6)
      .map((seg, idx) => ({
        ...ann,
        id: idx === 0 && segments.length === 1 ? ann.id : uid('shape'),
        x1: seg[0].x,
        y1: seg[0].y,
        x2: seg[seg.length - 1].x,
        y2: seg[seg.length - 1].y,
        originalPoints: undefined,
      }));

    return { modified: true, replacements };
  }

  // Circle, Ellipse, or Rect: preserve untouched arc/edge segments if partially scribbled
  const perimeterPts = samplePerimeter(ann);

  const keptFlags = perimeterPts.map((pt) => !isPointErased(pt));
  const erasedCount = keptFlags.filter((k) => !k).length;
  if (erasedCount === 0) {
    return { modified: false, replacements: [ann] };
  }
  // If almost the entire shape was scribbled over, remove cleanly
  if (erasedCount >= perimeterPts.length * 0.85) {
    return { modified: true, replacements: [] };
  }

  // Group contiguous kept perimeter arcs (handling wrap-around across index 0)
  const firstErasedIdx = keptFlags.findIndex((k) => !k);
  const rotatedPts = [
    ...perimeterPts.slice(firstErasedIdx),
    ...perimeterPts.slice(0, firstErasedIdx),
  ];
  const rotatedKept = [
    ...keptFlags.slice(firstErasedIdx),
    ...keptFlags.slice(0, firstErasedIdx),
  ];

  const arcGroups: Point[][] = [];
  let currentArc: Point[] = [];
  for (let i = 0; i < rotatedPts.length; i++) {
    if (rotatedKept[i]) {
      currentArc.push(rotatedPts[i]);
    } else {
      if (currentArc.length >= 3) arcGroups.push(currentArc);
      currentArc = [];
    }
  }
  if (currentArc.length >= 3) arcGroups.push(currentArc);

  const replacements: StrokeAnnotation[] = arcGroups.map((pts) => ({
    id: uid('stroke'),
    kind: 'stroke',
    pageIndex: ann.pageIndex,
    points: pts,
    color: ann.color,
    width: ann.width,
    isHighlighter: ann.highlighter === true,
    createdAt: ann.createdAt,
  }));

  return { modified: true, replacements };
}


export function hitTestAnnotation(ann: AnnotationItem, x: number, y: number, tolerance = 12): boolean {
  const pt: Point = { x, y };
  if (ann.kind === 'line') {
    return pointToSegmentDist(pt, { x: ann.x1, y: ann.y1 }, { x: ann.x2, y: ann.y2 }) <= tolerance + ann.width / 2;
  }
  if (ann.kind === 'circle') {
    const dCenter = Math.hypot(x - ann.cx, y - ann.cy);
    return dCenter <= ann.r + tolerance + ann.width / 2;
  }
  if (ann.kind === 'ellipse') {
    const dx = x - ann.cx;
    const dy = y - ann.cy;
    const cosR = Math.cos(-ann.rotation);
    const sinR = Math.sin(-ann.rotation);
    const lx = dx * cosR - dy * sinR;
    const ly = dx * sinR + dy * cosR;
    const norm = Math.sqrt((lx / Math.max(1, ann.rx)) ** 2 + (ly / Math.max(1, ann.ry)) ** 2);
    const avgR = Math.max(1, (ann.rx + ann.ry) / 2);
    return norm <= 1 + (tolerance + ann.width / 2) / avgR;
  }
  if (ann.kind === 'rect') {
    const dx = x - ann.cx;
    const dy = y - ann.cy;
    const cosR = Math.cos(-ann.rotation);
    const sinR = Math.sin(-ann.rotation);
    const lx = Math.abs(dx * cosR - dy * sinR);
    const ly = Math.abs(dx * sinR + dy * cosR);
    const pad = tolerance + ann.width / 2;
    return lx <= ann.w / 2 + pad && ly <= ann.h / 2 + pad;
  }
  if (ann.kind === 'latex') {
    const pad = tolerance;
    return (
      x >= ann.x - pad &&
      x <= ann.x + ann.boxW + pad &&
      y >= ann.y - pad &&
      y <= ann.y + ann.boxH + pad
    );
  }
  if (ann.kind === 'image') {
    const pad = tolerance;
    return (
      x >= ann.x - pad &&
      x <= ann.x + ann.w + pad &&
      y >= ann.y - pad &&
      y <= ann.y + ann.h + pad
    );
  }
  // Stroke (also check inside closed stroke bbox if stroke is nearly closed)
  for (let i = 0; i < ann.points.length; i++) {
    if (i === 0) {
      if (dist(pt, ann.points[0]) <= tolerance + ann.width / 2) return true;
    } else {
      if (pointToSegmentDist(pt, ann.points[i - 1], ann.points[i]) <= tolerance + ann.width / 2) {
        return true;
      }
    }
  }
  if (ann.points.length >= 6 && dist(ann.points[0], ann.points[ann.points.length - 1]) < 60) {
    if (isPointInPolygon(pt, ann.points)) return true;
  }
  return false;
}

export function isPointInPolygon(pt: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getAnnotationSamplePoints(ann: AnnotationItem): Point[] {
  if (ann.kind === 'line') {
    const pts: Point[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push({ x: ann.x1 + (ann.x2 - ann.x1) * t, y: ann.y1 + (ann.y2 - ann.y1) * t });
    }
    return pts;
  }
  if (ann.kind === 'circle') {
    const pts: Point[] = [{ x: ann.cx, y: ann.cy }];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push({ x: ann.cx + ann.r * Math.cos(a), y: ann.cy + ann.r * Math.sin(a) });
    }
    return pts;
  }
  if (ann.kind === 'ellipse') {
    const pts: Point[] = [{ x: ann.cx, y: ann.cy }];
    const cosR = Math.cos(ann.rotation);
    const sinR = Math.sin(ann.rotation);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const lx = ann.rx * Math.cos(a);
      const ly = ann.ry * Math.sin(a);
      pts.push({ x: ann.cx + lx * cosR - ly * sinR, y: ann.cy + lx * sinR + ly * cosR });
    }
    return pts;
  }
  if (ann.kind === 'rect') {
    const pts: Point[] = [{ x: ann.cx, y: ann.cy }];
    const corners = getRectCorners(ann);
    for (let s = 0; s < 4; s++) {
      const a = corners[s];
      const b = corners[(s + 1) % 4];
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return pts;
  }
  if (ann.kind === 'latex') {
    return [
      { x: ann.x, y: ann.y },
      { x: ann.x + ann.boxW, y: ann.y },
      { x: ann.x + ann.boxW, y: ann.y + ann.boxH },
      { x: ann.x, y: ann.y + ann.boxH },
      { x: ann.x + ann.boxW / 2, y: ann.y + ann.boxH / 2 },
    ];
  }
  if (ann.kind === 'image') {
    return [
      { x: ann.x, y: ann.y },
      { x: ann.x + ann.w, y: ann.y },
      { x: ann.x + ann.w, y: ann.y + ann.h },
      { x: ann.x, y: ann.y + ann.h },
      { x: ann.x + ann.w / 2, y: ann.y + ann.h / 2 },
    ];
  }
  return ann.points;
}

export function isAnnotationSelectedByLasso(ann: AnnotationItem, lassoPts: Point[]): boolean {
  if (lassoPts.length < 3) return false;
  const lassoBox = getBoundingBox(lassoPts);
  const annBox = getAnnotationBounds(ann);
  if (
    annBox.maxX < lassoBox.minX ||
    annBox.minX > lassoBox.maxX ||
    annBox.maxY < lassoBox.minY ||
    annBox.minY > lassoBox.maxY
  ) {
    return false;
  }
  const samples = getAnnotationSamplePoints(ann);
  if (samples.length === 0) return false;
  let insideCount = 0;
  for (const pt of samples) {
    if (isPointInPolygon(pt, lassoPts)) {
      insideCount++;
    }
  }
  if (insideCount === 0) {
    return false;
  }
  if (ann.kind === 'stroke') {
    return insideCount >= Math.max(1, Math.ceil(samples.length * 0.3));
  }
  return insideCount >= Math.max(1, Math.ceil(samples.length * 0.45));
}

export function getAnnotationBounds(ann: AnnotationItem) {
  if (ann.kind === 'line') {
    const minX = Math.min(ann.x1, ann.x2);
    const maxX = Math.max(ann.x1, ann.x2);
    const minY = Math.min(ann.y1, ann.y2);
    const maxY = Math.max(ann.y1, ann.y2);
    return { minX, minY, maxX, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  if (ann.kind === 'circle') {
    return {
      minX: ann.cx - ann.r,
      minY: ann.cy - ann.r,
      maxX: ann.cx + ann.r,
      maxY: ann.cy + ann.r,
      cx: ann.cx,
      cy: ann.cy,
    };
  }
  if (ann.kind === 'ellipse') {
    const cosR = Math.cos(ann.rotation);
    const sinR = Math.sin(ann.rotation);
    const ux = Math.hypot(ann.rx * cosR, ann.ry * sinR);
    const uy = Math.hypot(ann.rx * sinR, ann.ry * cosR);
    return {
      minX: ann.cx - ux,
      minY: ann.cy - uy,
      maxX: ann.cx + ux,
      maxY: ann.cy + uy,
      cx: ann.cx,
      cy: ann.cy,
    };
  }
  if (ann.kind === 'rect') {
    const cosR = Math.cos(ann.rotation);
    const sinR = Math.sin(ann.rotation);
    const hw = ann.w / 2;
    const hh = ann.h / 2;
    const ux = Math.abs(hw * cosR) + Math.abs(hh * sinR);
    const uy = Math.abs(hw * sinR) + Math.abs(hh * cosR);
    return {
      minX: ann.cx - ux,
      minY: ann.cy - uy,
      maxX: ann.cx + ux,
      maxY: ann.cy + uy,
      cx: ann.cx,
      cy: ann.cy,
    };
  }
  if (ann.kind === 'latex') {
    return {
      minX: ann.x,
      minY: ann.y,
      maxX: ann.x + ann.boxW,
      maxY: ann.y + ann.boxH,
      cx: ann.x + ann.boxW / 2,
      cy: ann.y + ann.boxH / 2,
    };
  }
  if (ann.kind === 'image') {
    return {
      minX: ann.x,
      minY: ann.y,
      maxX: ann.x + ann.w,
      maxY: ann.y + ann.h,
      cx: ann.x + ann.w / 2,
      cy: ann.y + ann.h / 2,
    };
  }
  const box = getBoundingBox(ann.points);
  return {
    minX: box.minX,
    minY: box.minY,
    maxX: box.maxX,
    maxY: box.maxY,
    cx: (box.minX + box.maxX) / 2,
    cy: (box.minY + box.maxY) / 2,
  };
}

/**
 * Limita uno spostamento perché l'insieme di elementi con questi limiti resti dentro la pagina.
 * Se l'insieme è più grande della pagina su un asse, lì lo spostamento è lasciato libero entro l'ingombro.
 */
export function clampDragDelta(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  dx: number,
  dy: number,
  pageWidth: number,
  pageHeight: number
): { dx: number; dy: number } {
  const clampAxis = (d: number, min: number, max: number, size: number) => {
    const lo = -min;
    const hi = size - max;
    return Math.max(Math.min(lo, hi), Math.min(d, Math.max(lo, hi)));
  };
  return {
    dx: clampAxis(dx, bounds.minX, bounds.maxX, pageWidth),
    dy: clampAxis(dy, bounds.minY, bounds.maxY, pageHeight),
  };
}

export function getCombinedBounds(items: AnnotationItem[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    const b = getAnnotationBounds(item);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function scaleAnnotationInBox(
  ann: AnnotationItem,
  oldBox: { minX: number; minY: number; maxX: number; maxY: number },
  newBox: { minX: number; minY: number; maxX: number; maxY: number }
): AnnotationItem {
  const oldW = Math.max(4, oldBox.maxX - oldBox.minX);
  const oldH = Math.max(4, oldBox.maxY - oldBox.minY);
  const newW = Math.max(8, newBox.maxX - newBox.minX);
  const newH = Math.max(8, newBox.maxY - newBox.minY);
  const sx = newW / oldW;
  const sy = newH / oldH;
  const mapX = (x: number) => newBox.minX + (x - oldBox.minX) * sx;
  const mapY = (y: number) => newBox.minY + (y - oldBox.minY) * sy;

  const mapOriginal = <T extends { originalPoints?: Point[] }>(a: T): T =>
    a.originalPoints ? { ...a, originalPoints: a.originalPoints.map((p) => ({ ...p, x: mapX(p.x), y: mapY(p.y) })) } : a;

  if (ann.kind === 'line') {
    return mapOriginal({
      ...ann,
      x1: mapX(ann.x1),
      y1: mapY(ann.y1),
      x2: mapX(ann.x2),
      y2: mapY(ann.y2),
    });
  }
  if (ann.kind === 'circle') {
    const avgS = (sx + sy) / 2;
    return mapOriginal({
      ...ann,
      cx: mapX(ann.cx),
      cy: mapY(ann.cy),
      r: Math.max(6, ann.r * avgS),
    });
  }
  if (ann.kind === 'ellipse') {
    return mapOriginal({
      ...ann,
      cx: mapX(ann.cx),
      cy: mapY(ann.cy),
      rx: Math.max(6, ann.rx * sx),
      ry: Math.max(6, ann.ry * sy),
    });
  }
  if (ann.kind === 'rect') {
    return mapOriginal({
      ...ann,
      cx: mapX(ann.cx),
      cy: mapY(ann.cy),
      w: Math.max(12, ann.w * sx),
      h: Math.max(12, ann.h * sy),
    });
  }
  if (ann.kind === 'latex') {
    const avgS = (sx + sy) / 2;
    return {
      ...ann,
      x: mapX(ann.x),
      y: mapY(ann.y),
      boxW: Math.max(24, ann.boxW * avgS),
      boxH: Math.max(18, ann.boxH * avgS),
      fontSize: Math.max(10, Math.min(72, ann.fontSize * avgS)),
    };
  }
  if (ann.kind === 'image') {
    return {
      ...ann,
      x: mapX(ann.x),
      y: mapY(ann.y),
      w: Math.max(24, ann.w * sx),
      h: Math.max(24, ann.h * sy),
    };
  }
  return {
    ...ann,
    points: ann.points.map((p) => ({ ...p, x: mapX(p.x), y: mapY(p.y) })),
  };
}

export function getPressureOutlinePoints(points: Point[], width: number): number[][] {
  if (points.length === 0) return [];
  const hasRealPressure = points.some(
    (pt) => pt.p !== undefined && pt.p > 0.01 && Math.abs(pt.p - 0.5) > 0.03
  );
  const input = points.map((pt) => [pt.x, pt.y, pt.p ?? 0.5]);
  return getStroke(input, {
    size: hasRealPressure ? width * 1.45 : width * 1.25,
    thinning: hasRealPressure ? 0.45 : 0.24,
    smoothing: 0.5,
    streamline: 0.44,
    simulatePressure: !hasRealPressure,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: hasRealPressure ? 0 : Math.min(6, width * 1.5) },
  });
}

export function outlineToSvgPath(outline: number[][]): string {
  if (outline.length === 0) return '';
  if (outline.length === 1) {
    const [x, y] = outline[0];
    return `M ${x.toFixed(2)} ${y.toFixed(2)} Z`;
  }
  const d: string[] = [];
  const [x0, y0] = outline[0];
  const [x1, y1] = outline[1];
  d.push(`M ${x0.toFixed(2)} ${y0.toFixed(2)}`);
  d.push(`Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${((x0 + x1) / 2).toFixed(2)} ${((y0 + y1) / 2).toFixed(2)}`);
  for (let i = 1; i < outline.length; i++) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[(i + 1) % outline.length];
    d.push(`Q ${ax.toFixed(2)} ${ay.toFixed(2)} ${((ax + bx) / 2).toFixed(2)} ${((ay + by) / 2).toFixed(2)}`);
  }
  d.push('Z');
  return d.join(' ');
}

export function pointsToPressureSvgPath(points: Point[], width: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const r = Math.max(0.75, width * 0.55);
    const cx = points[0].x;
    const cy = points[0].y;
    return `M ${(cx - r).toFixed(2)} ${cy.toFixed(2)} a ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(r * 2).toFixed(2)} 0 a ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-r * 2).toFixed(2)} 0 Z`;
  }
  return outlineToSvgPath(getPressureOutlinePoints(points, width));
}

export function pointsToSmoothSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${(points[0].x + 0.1).toFixed(2)} ${(points[0].y + 0.1).toFixed(2)}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

function shiftOriginalPoints<T extends { originalPoints?: Point[] }>(ann: T, dx: number, dy: number): T {
  if (!ann.originalPoints) return ann;
  return { ...ann, originalPoints: ann.originalPoints.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
}

/** Sposta un elemento. Per le forme riconosciute sposta anche il tratto libero originale, così «Mantieni tratto libero» resta al suo posto. */
export function translateAnnotation(ann: AnnotationItem, dx: number, dy: number): AnnotationItem {
  if (ann.kind === 'line') {
    return shiftOriginalPoints({ ...ann, x1: ann.x1 + dx, y1: ann.y1 + dy, x2: ann.x2 + dx, y2: ann.y2 + dy }, dx, dy);
  }
  if (ann.kind === 'circle') {
    return shiftOriginalPoints({ ...ann, cx: ann.cx + dx, cy: ann.cy + dy }, dx, dy);
  }
  if (ann.kind === 'ellipse' || ann.kind === 'rect') {
    return shiftOriginalPoints({ ...ann, cx: ann.cx + dx, cy: ann.cy + dy }, dx, dy);
  }
  if (ann.kind === 'latex' || ann.kind === 'image') {
    return { ...ann, x: ann.x + dx, y: ann.y + dy };
  }
  return {
    ...ann,
    points: ann.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
  };
}

export function computeConvexHull(points: Point[]): Point[] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

export function expandPolygon(points: Point[], pad: number): Point[] {
  if (points.length === 0 || pad === 0) return points;
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= points.length;
  cy /= points.length;
  return points.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return p;
    return { x: p.x + (dx / len) * pad, y: p.y + (dy / len) * pad };
  });
}

export function getRectCorners(rect: Pick<RectShapeAnnotation, 'cx' | 'cy' | 'w' | 'h' | 'rotation'>): Point[] {
  const hw = rect.w / 2;
  const hh = rect.h / 2;
  const cosR = Math.cos(rect.rotation);
  const sinR = Math.sin(rect.rotation);
  const local: [number, number][] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => ({
    x: rect.cx + lx * cosR - ly * sinR,
    y: rect.cy + lx * sinR + ly * cosR,
  }));
}

/** Vero per i tratti a mano libera con l'evidenziatore e per le forme riconosciute tracciate con l'evidenziatore. */
export function isHighlighterAnnotation(ann: AnnotationItem): boolean {
  if (ann.kind === 'stroke') return ann.isHighlighter;
  if (ann.kind === 'latex' || ann.kind === 'image') return false;
  return ann.highlighter === true;
}

export function isShapeAnnotation(
  ann: AnnotationItem
): ann is LineShapeAnnotation | CircleShapeAnnotation | EllipseShapeAnnotation | RectShapeAnnotation {
  return (
    ann.kind === 'line' ||
    ann.kind === 'circle' ||
    ann.kind === 'ellipse' ||
    ann.kind === 'rect'
  );
}

