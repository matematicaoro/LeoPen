import {describe, expect, it} from 'vitest';
import {detectScribbleGesture, recognizeGeometricShape} from '../src/utils/geometry';

const circle = (n = 60, r = 100) =>
  Array.from({length: n + 1}, (_, i) => ({x: 300 + r * Math.cos((2 * Math.PI * i) / n), y: 300 + r * Math.sin((2 * Math.PI * i) / n)}));

describe('riconoscimento forme', () => {
  it('riconosce una linea retta', () => {
    const pts = Array.from({length: 40}, (_, i) => ({x: 10 + i * 5, y: 50 + i * 0.1}));
    expect(recognizeGeometricShape(pts)?.kind).toBe('line');
  });

  it('riconosce un cerchio chiuso', () => {
    const result = recognizeGeometricShape(circle());
    expect(['circle', 'ellipse']).toContain(result?.kind);
  });

  it('non trasforma in forma un punto isolato', () => {
    expect(recognizeGeometricShape([{x: 1, y: 1}])).toBeNull();
  });

  it('riconosce lo scarabocchio di cancellazione', () => {
    const zig = Array.from({length: 40}, (_, i) => ({x: 100 + (i % 2 ? 60 : 0), y: 100 + i * 3}));
    expect(detectScribbleGesture(zig)).toBe(true);
  });
});

import {erasePartialAnnotation, isHighlighterAnnotation, scaleAnnotationInBox, translateAnnotation} from '../src/utils/geometry';
import type {AnnotationItem} from '../src/types/lesson';

describe('riconoscimento delle forme con l\'evidenziatore', () => {
  const wavyLine = (wobble: number) =>
    Array.from({length: 40}, (_, i) => ({x: 100 + i * 8, y: 300 + Math.sin(i / 3) * wobble + i * 0.05}));

  it('una sottolineatura ondulata diventa una retta', () => {
    expect(recognizeGeometricShape(wavyLine(2))?.kind).toBe('line');
    expect(recognizeGeometricShape(wavyLine(5))?.kind).toBe('line');
  });

  it('un cerchio e un rettangolo attorno a una parola vengono riconosciuti', () => {
    expect(recognizeGeometricShape(circle())?.kind).toBe('circle');
    const rect = [
      ...Array.from({length: 20}, (_, i) => ({x: 100 + i * 10, y: 100})),
      ...Array.from({length: 12}, (_, i) => ({x: 290, y: 100 + i * 10})),
      ...Array.from({length: 20}, (_, i) => ({x: 290 - i * 10, y: 210})),
      ...Array.from({length: 12}, (_, i) => ({x: 100, y: 210 - i * 10})),
      {x: 100, y: 100},
    ];
    expect(recognizeGeometricShape(rect)?.kind).toBe('rect');
  });

  it('il riempimento avanti e indietro resta un tratto libero', () => {
    const fill: {x: number; y: number}[] = [];
    for (let r = 0; r < 6; r++) for (let i = 0; i < 25; i++) fill.push({x: 100 + (r % 2 ? 24 - i : i) * 8, y: 300 + r * 12});
    expect(recognizeGeometricShape(fill)).toBeNull();
    const backAndForth = [
      ...Array.from({length: 25}, (_, i) => ({x: 100 + i * 8, y: 300})),
      ...Array.from({length: 25}, (_, i) => ({x: 100 + (24 - i) * 8, y: 303})),
    ];
    expect(recognizeGeometricShape(backAndForth)).toBeNull();
  });
});

describe('forme evidenziate', () => {
  const base = {id: 'h1', pageIndex: 0, color: '#FDE68A', width: 14, createdAt: 1};
  const hlLine: AnnotationItem = {...base, kind: 'line', x1: 0, y1: 0, x2: 200, y2: 0, highlighter: true};
  const penLine: AnnotationItem = {...base, id: 'p1', kind: 'line', x1: 0, y1: 0, x2: 200, y2: 0};

  it('distingue forme e tratti evidenziatore dall\'inchiostro', () => {
    expect(isHighlighterAnnotation(hlLine)).toBe(true);
    expect(isHighlighterAnnotation(penLine)).toBe(false);
    expect(isHighlighterAnnotation({id: 's', kind: 'stroke', pageIndex: 0, color: '#000', width: 2, createdAt: 1, isHighlighter: true, points: [{x: 0, y: 0}]})).toBe(true);
    expect(isHighlighterAnnotation({id: 'i', kind: 'image', pageIndex: 0, color: '#000', width: 1, createdAt: 1, x: 0, y: 0, w: 1, h: 1, dataUrl: 'data:image/png;base64,AA'})).toBe(false);
  });

  it('cancellando una parte di una retta evidenziata restano rette evidenziate', () => {
    const result = erasePartialAnnotation(hlLine, [{x: 100, y: 0}, {x: 101, y: 0}], 10);
    expect(result.modified).toBe(true);
    expect(result.replacements).toHaveLength(2);
    expect(result.replacements.every(r => r.kind === 'line' && r.highlighter === true)).toBe(true);
    const ink = erasePartialAnnotation(penLine, [{x: 100, y: 0}, {x: 101, y: 0}], 10);
    expect(ink.replacements.every(r => r.kind === 'line' && !r.highlighter)).toBe(true);
  });

  it('cancellando una parte di un cerchio evidenziato restano tratti evidenziatore', () => {
    const hlCircle: AnnotationItem = {...base, id: 'hc', kind: 'circle', cx: 0, cy: 0, r: 80, highlighter: true};
    const inkCircle: AnnotationItem = {...base, id: 'ic', kind: 'circle', cx: 0, cy: 0, r: 80};
    const hit = [{x: 80, y: 0}, {x: 80, y: 1}];
    const marker = erasePartialAnnotation(hlCircle, hit, 10);
    expect(marker.modified).toBe(true);
    expect(marker.replacements.length).toBeGreaterThan(0);
    expect(marker.replacements.every(r => r.kind === 'stroke' && r.isHighlighter)).toBe(true);
    const ink = erasePartialAnnotation(inkCircle, hit, 10);
    expect(ink.replacements.every(r => r.kind === 'stroke' && !r.isHighlighter)).toBe(true);
  });
});

describe('forme riconosciute: il tratto originale segue la forma', () => {
  const orig = [{x: 10, y: 10}, {x: 50, y: 12}, {x: 90, y: 10}];
  const line = {
    id: 'l1', kind: 'line' as const, pageIndex: 0, color: '#000', width: 2, createdAt: 1,
    x1: 10, y1: 10, x2: 90, y2: 10, originalPoints: orig,
  };

  it('spostando la forma si sposta anche il tratto originale', () => {
    const moved = translateAnnotation(line, 30, -5);
    if (moved.kind !== 'line') throw new Error('tipo inatteso');
    expect([moved.x1, moved.y1]).toEqual([40, 5]);
    expect(moved.originalPoints).toEqual([{x: 40, y: 5}, {x: 80, y: 7}, {x: 120, y: 5}]);
    // l'originale non viene modificato
    expect(line.originalPoints).toEqual(orig);
  });

  it('ridimensionando la forma si scala anche il tratto originale', () => {
    const box = {minX: 10, minY: 0, maxX: 90, maxY: 20};
    const scaled = scaleAnnotationInBox(line, box, {minX: 20, minY: 0, maxX: 180, maxY: 20});
    if (scaled.kind !== 'line') throw new Error('tipo inatteso');
    expect(scaled.x2).toBeCloseTo(180);
    expect(scaled.originalPoints?.[0].x).toBeCloseTo(20);
    expect(scaled.originalPoints?.[2].x).toBeCloseTo(180);
  });

  it('i tratti liberi e le forme senza tratto originale non cambiano struttura', () => {
    const circle = {id: 'c1', kind: 'circle' as const, pageIndex: 0, color: '#000', width: 2, createdAt: 1, cx: 5, cy: 5, r: 4};
    const moved = translateAnnotation(circle, 1, 1);
    expect('originalPoints' in moved).toBe(false);
  });
});
