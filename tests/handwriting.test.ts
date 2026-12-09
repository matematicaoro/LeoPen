import {describe, expect, it} from 'vitest';
import {
  MAX_SCRIBBLE_DRIFT,
  MIN_CLOSED_SHAPE_DIAG,
  MIN_SCRIBBLE_SWEEPS,
  MIN_SHAPE_LENGTH,
  SHAPE_PAUSE_MS,
  detectScribbleGesture,
  recognizeGeometricShape,
} from '../src/utils/geometry';
import {
  arches, arrow, capitalO, cursive, decayingScribble, digitZero, ellipse, implies, integral, line, rectangle, scribble, triangle, word,
} from './strokeFixtures';

const kind = (pts: Parameters<typeof recognizeGeometricShape>[0]) => recognizeGeometricShape(pts)?.kind ?? null;

describe('riconoscimento delle forme: le forme vere sì', () => {
  it('rette di varie lunghezze e inclinazioni, anche un po\'curve', () => {
    expect(kind(line(100, 300, 260, 303, 2))).toBe('line');
    expect(kind(line(100, 100, 190, 180, 3))).toBe('line');
    expect(kind(line(100, 100, 103, 200, 2))).toBe('line');
    expect(kind(line(100, 100, 170, 102, 1))).toBe('line');
    expect(kind(line(100, 100, 220, 110, 5))).toBe('line');
    expect(kind(line(100, 100, 300, 130, 6))).toBe('line');
  });

  it('cerchi, ellissi, rettangoli e quadrati di dimensione normale', () => {
    expect(kind(ellipse(40, 40))).toBe('circle');
    expect(kind(ellipse(22, 22))).toBe('circle');
    expect(kind(ellipse(50, 30, 0.3))).toBe('ellipse');
    expect(kind(rectangle(120, 70))).toBe('rect');
    expect(kind(rectangle(60, 60))).toBe('rect');
  });
});

describe('riconoscimento delle forme: lettere e simboli a mano libera no', () => {
  it('le barre corte di T, =, + restano tratti', () => {
    expect(kind(line(100, 100, 140, 101, 1))).toBeNull(); // barra della T
    expect(kind(line(120, 101, 121, 146, 1))).toBeNull(); // gambo della T
    expect(kind(line(100, 100, 130, 100, 0.5))).toBeNull(); // un segno =
  });

  it('l\'integrale, anche alto, resta un tratto', () => {
    expect(kind(integral(70))).toBeNull();
    expect(kind(integral(45))).toBeNull();
  });

  it('le frecce e l\'implicazione disegnate senza staccare la penna restano tratti', () => {
    expect(kind(arrow())).toBeNull();
    expect(kind(implies())).toBeNull();
  });

  it('la cifra 0, la O maiuscola e un triangolino restano tratti', () => {
    expect(kind(digitZero())).toBeNull();
    expect(kind(capitalO())).toBeNull();
    expect(kind(triangle())).toBeNull();
  });

  it('il corsivo veloce e le file di archi non diventano forme', () => {
    expect(kind(cursive(6, 14, 6, 16))).toBeNull();
    expect(kind(cursive(10, 10, 7, 14))).toBeNull();
    expect(kind(arches(5, 10, 14))).toBeNull();
    expect(kind(word([6, 6, 18, 18, 6], 11))).toBeNull();
  });

  it('le soglie di dimensione sono quelle attese', () => {
    expect(MIN_SHAPE_LENGTH).toBeGreaterThanOrEqual(50);
    expect(MIN_CLOSED_SHAPE_DIAG).toBeGreaterThan(Math.hypot(36, 40)); // una O maiuscola scritta grande
    expect(SHAPE_PAUSE_MS).toBeGreaterThan(200);
  });
});

describe('cancellazione a scarabocchio', () => {
  it('uno scarabocchio vero cancella: orizzontale, stretto, largo, inclinato, denso, con passate che si accorciano', () => {
    expect(detectScribbleGesture(scribble(6, 100, 10))).toBe(true);
    expect(detectScribbleGesture(scribble(8, 60, 14))).toBe(true);
    expect(detectScribbleGesture(scribble(5, 300, 15))).toBe(true);
    expect(detectScribbleGesture(scribble(7, 90, 14, Math.PI / 4))).toBe(true);
    expect(detectScribbleGesture(scribble(10, 30, 6))).toBe(true);
    expect(detectScribbleGesture(decayingScribble())).toBe(true);
  });

  it('il corsivo veloce non cancella', () => {
    expect(detectScribbleGesture(cursive(6, 14, 6, 16))).toBe(false);
    expect(detectScribbleGesture(cursive(10, 10, 7, 14))).toBe(false);
    expect(detectScribbleGesture(cursive(8, 8, 8, 12))).toBe(false);
    expect(detectScribbleGesture(arches(5, 10, 14))).toBe(false);
    expect(detectScribbleGesture(arches(6, 12, 20))).toBe(false);
    expect(detectScribbleGesture(word([6, 6, 18, 18, 6], 11))).toBe(false);
    expect(detectScribbleGesture(word([16, 6, 6, 14, 6, 16, 16, 6, 6, 6], 10))).toBe(false);
    expect(detectScribbleGesture(word([18, 18, 18, 18, 18, 18], 8))).toBe(false);
  });

  it('una lettera, una riga o un simbolo non cancellano', () => {
    expect(detectScribbleGesture(integral(70))).toBe(false);
    expect(detectScribbleGesture(line(100, 100, 260, 103, 2))).toBe(false);
    expect(detectScribbleGesture(ellipse(40, 40))).toBe(false);
  });

  it('servono almeno cinque passate quasi sullo stesso punto', () => {
    expect(MIN_SCRIBBLE_SWEEPS).toBeGreaterThanOrEqual(5);
    expect(MAX_SCRIBBLE_DRIFT).toBeLessThanOrEqual(0.15);
    expect(detectScribbleGesture(scribble(3, 100, 10))).toBe(false);
  });
});
