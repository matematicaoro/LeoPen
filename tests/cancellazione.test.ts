import {describe, expect, it} from 'vitest';
import {DEFAULT_ERASER_RADIUS} from '../src/appConstants';
import type {AnnotationItem, Point, StrokeAnnotation} from '../src/types/lesson';
import {detectScribbleGesture, detectScribbleOverInk, erasePartialStroke, scribbleEraseRadius} from '../src/utils/geometry';
import {arches, cursive, dens, ellipse, line, rectangle, word} from './strokeFixtures';

const ink = (points: Point[], extra: Partial<StrokeAnnotation> = {}): StrokeAnnotation => ({
  id: 'a', kind: 'stroke', pageIndex: 0, points, color: '#000', width: 1.2, isHighlighter: false, createdAt: 0, ...extra,
});
/** Zig-zag verticale: `n` passate alte `h` che avanzano di `step`, centrate su (cx, cy). */
const zig = (cx: number, cy: number, n: number, h: number, step: number): Point[] =>
  dens(Array.from({length: n + 1}, (_, i) => ({x: cx - (n * step) / 2 + i * step, y: cy + (i % 2 ? h / 2 : -h / 2)})), 3, 0.5);
const flat = (cx: number, cy: number, widths: number[], step: number): Point[] =>
  dens(widths.map((w, i) => ({x: cx + (i % 2 ? w / 2 : -w / 2), y: cy + i * step})), 3, 0.5);

const aWord = () => ink(word([8, 8, 18, 8, 8, 18, 8], 12)); // x 100-184, y 180-200
const onWord = (pts: Point[]) => detectScribbleOverInk(pts, [aWord()]);

describe('scarabocchio sopra qualcosa di scritto', () => {
  it('zig-zag che avanza e ricopre la parola: prima non cancellava', () => {
    const s = zig(142, 190, 12, 34, 9);
    expect(detectScribbleGesture(s)).toBe(false);
    expect(onWord(s)).toBe(true);
  });
  it('quattro passate raccolte, e passate irregolari con la prima molto più lunga', () => {
    const four = flat(142, 186, [80, 80, 80, 80, 80], 3);
    expect(detectScribbleGesture(four)).toBe(false);
    expect(onWord(four)).toBe(true);
    const uneven = flat(142, 184, [150, 60, 50, 62, 55, 58, 50], 2);
    expect(onWord(uneven)).toBe(true);
  });
  it('su un foglio vuoto, o lontano dai tratti, lo stesso gesto resta scrittura', () => {
    const s = zig(142, 190, 12, 34, 9);
    expect(detectScribbleOverInk(s, [])).toBe(false);
    expect(onWord(s.map((p) => ({...p, y: p.y + 200})))).toBe(false);
  });
  it('scrivere sopra una riga, una retta o un\'evidenziazione non cancella', () => {
    const row = ink(line(60, 190, 400, 191, 1));
    const straight: AnnotationItem = {id: 'l', kind: 'line', pageIndex: 0, x1: 60, y1: 190, x2: 400, y2: 190, color: '#000', width: 1, createdAt: 0};
    const hl = ink(line(60, 190, 400, 191, 1), {isHighlighter: true, width: 22});
    for (const s of [cursive(6, 14, 6, 16), cursive(10, 10, 7, 14), arches(5, 10, 14), arches(6, 12, 20), word([6, 6, 18, 18, 6], 11), word([18, 18, 18, 18, 18, 18], 8)]) {
      expect(detectScribbleOverInk(s, [row, straight, hl])).toBe(false);
    }
  });
  it('tratteggiare l\'interno di un cerchio o di un rettangolo non ne cancella il bordo', () => {
    expect(detectScribbleOverInk(zig(300, 300, 9, 70, 8), [ink(ellipse(45, 45))])).toBe(false);
    const r = rectangle(120, 70); // x 100-220, y 100-170
    expect(detectScribbleOverInk(zig(160, 135, 11, 66, 10), [ink(r)])).toBe(false);
  });
  it('cerchiare due volte una parola non la cancella', () => {
    const loop = ellipse(55, 22, 0, 0.02, 0).map((p) => ({x: p.x - 158, y: p.y - 110}));
    expect(onWord([...loop, ...loop])).toBe(false);
  });
  it('uno scarabocchio piccolo cancella poco attorno, uno grande come prima', () => {
    expect(scribbleEraseRadius(flat(100, 100, Array(7).fill(18), 1))).toBeLessThan(7);
    expect(scribbleEraseRadius(flat(100, 100, Array(7).fill(100), 2))).toBe(14);
  });
});

describe('gomma fine', () => {
  it('con il raggio di partenza toglie un pezzetto e lascia il resto della lettera', () => {
    const res = erasePartialStroke(ink(line(100, 100, 130, 100, 0)), [{x: 115, y: 100}], DEFAULT_ERASER_RADIUS);
    expect(res.pieces).toHaveLength(2);
    const gap = res.pieces[1].points[0].x - res.pieces[0].points.at(-1)!.x;
    expect(gap).toBeGreaterThan(7);
    expect(gap).toBeLessThan(13);
  });
  it('un segno a 6 unità di distanza non viene toccato', () => {
    expect(erasePartialStroke(ink(line(100, 106, 130, 106, 0)), [{x: 115, y: 100}], DEFAULT_ERASER_RADIUS).modified).toBe(false);
  });
});
