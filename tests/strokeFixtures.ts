import type {Point} from '../src/types/lesson';

/**
 * Tratti simulati per provare il riconoscimento delle forme e dello scarabocchio.
 * Sono sempre gli stessi (generatore casuale con seme fisso). Le misure sono in unità di pagina:
 * una lettera scritta a mano è alta circa 15-40, una cifra circa 20-30.
 */
type P = Point;

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
};

/** Riempie una spezzata di punti ogni `step` unità, con un leggero tremolio. */
export const dens = (poly: P[], step = 3, jit = 0.25): P[] => {
  const out: P[] = [];
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1];
    const b = poly[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(d / step));
    for (let k = 0; k < n; k++) {
      out.push({x: a.x + ((b.x - a.x) * k) / n + rnd() * jit * 2, y: a.y + ((b.y - a.y) * k) / n + rnd() * jit * 2});
    }
  }
  out.push(poly[poly.length - 1]);
  return out;
};

const par = (f: (t: number) => P, n = 60): P[] => Array.from({length: n + 1}, (_, i) => f(i / n));

/** Linea da (x1,y1) a (x2,y2), con un leggero arco di ampiezza `bow`. */
export const line = (x1: number, y1: number, x2: number, y2: number, bow = 0): P[] =>
  dens(par((t) => ({x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t + Math.sin(Math.PI * t) * bow}), 40));

/** Curva chiusa a mano: ellisse (o cerchio) con un po' di ondulazione e un piccolo spazio tra inizio e fine. */
export const ellipse = (rx: number, ry: number, rot = 0, wobble = 0.04, gap = 0.06): P[] =>
  par((t) => {
    const a = t * Math.PI * 2 * (1 - gap) + 0.5;
    const r = 1 + Math.sin(a * 3) * wobble;
    const x = Math.cos(a) * rx * r;
    const y = Math.sin(a) * ry * r;
    return {x: 300 + x * Math.cos(rot) - y * Math.sin(rot), y: 300 + x * Math.sin(rot) + y * Math.cos(rot)};
  }, 70);

export const rectangle = (w: number, h: number): P[] =>
  dens([{x: 100, y: 100}, {x: 100 + w, y: 102}, {x: 100 + w + 2, y: 100 + h}, {x: 98, y: 98 + h}, {x: 101, y: 96}], 4);

/** ∫ di altezza `h`: un'unica S allungata con i due ganci. */
export const integral = (h: number): P[] =>
  par(
    (t) => ({
      x: 200 + 12 * (t - 0.5) - 9 * Math.pow(Math.max(0, 1 - t / 0.18), 2) + 9 * Math.pow(Math.max(0, (t - 0.82) / 0.18), 2),
      y: 100 + h * (1 - t),
    }),
    40
  );

/** → disegnato senza staccare la penna. */
export const arrow = (): P[] => dens([{x: 100, y: 100}, {x: 160, y: 100}, {x: 150, y: 91}, {x: 160, y: 100}, {x: 150, y: 109}], 3);

/** ⇒ disegnato senza staccare la penna. */
export const implies = (): P[] =>
  dens([{x: 100, y: 94}, {x: 150, y: 94}, {x: 100, y: 106}, {x: 152, y: 106}, {x: 142, y: 112}, {x: 152, y: 106}, {x: 142, y: 98}], 3);

/** Cifra 0 (20×32) e lettera O maiuscola (36×40). */
export const digitZero = (): P[] => ellipse(10, 16, 0, 0.03, 0.04);
export const capitalO = (): P[] => ellipse(18, 20, 0, 0.05, 0.05);

export const triangle = (): P[] => dens([{x: 100, y: 150}, {x: 125, y: 100}, {x: 150, y: 150}, {x: 100, y: 150}], 3);

/** Scarabocchio: `passes` passate di larghezza `w`, che avanzano di `drift` in tutto; `ang` lo inclina. */
export const scribble = (passes: number, w: number, drift: number, ang = 0): P[] => {
  const pts: P[] = [];
  for (let i = 0; i <= passes; i++) pts.push({x: i % 2 ? w : 0, y: (drift * i) / passes});
  return dens(pts, 4, 1.2).map((p) => ({x: 200 + p.x * Math.cos(ang) - p.y * Math.sin(ang), y: 200 + p.x * Math.sin(ang) + p.y * Math.cos(ang)}));
};

/** Scarabocchio le cui passate si accorciano a ogni giro, come quando si va di fretta. */
export const decayingScribble = (): P[] => {
  const pts: P[] = [];
  let a = 90;
  for (let i = 0; i < 8; i++) {
    pts.push({x: 200 + (i % 2 ? a : 0), y: 200 + i * 2});
    a *= 0.85;
  }
  return dens(pts, 4, 0.5);
};

/** Corsivo veloce: una fila di anelli con `loops` giri, ognuno largo `adv` e alto `ry`. */
export const cursive = (loops: number, adv: number, rx: number, ry: number): P[] =>
  par((t) => {
    const a = t * loops * 2 * Math.PI;
    return {x: 100 + (adv * a) / (2 * Math.PI) + rx * Math.sin(a), y: 200 + ry * Math.cos(a)};
  }, loops * 14);

/** «mmmm»: una fila di archi. */
export const arches = (n: number, adv: number, amp: number): P[] =>
  par((t) => ({x: 100 + adv * n * t, y: 200 - amp * Math.abs(Math.sin(Math.PI * n * t))}), n * 16);

/** Una parola in corsivo: ogni lettera ha la sua altezza (`amps`), le lettere alte fanno gli anelli. */
export const word = (amps: number[], adv: number): P[] => {
  const pts: P[] = [];
  let x = 100;
  for (const a of amps) {
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      pts.push({x: x + adv * t + 4 * Math.sin(t * 2 * Math.PI), y: 200 - a * Math.sin(t * Math.PI) * (1 + 0.5 * Math.sin(t * 2 * Math.PI))});
    }
    x += adv;
  }
  return pts;
};
