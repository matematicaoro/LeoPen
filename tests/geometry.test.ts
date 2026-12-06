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
