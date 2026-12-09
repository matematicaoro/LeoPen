import {describe, expect, it} from 'vitest';
import {fitInto, mostVisiblePage, visibleRegion} from '../src/utils/pasteView';
import {clampDragDelta} from '../src/utils/geometry';

const viewport = {left: 0, top: 100, right: 700, bottom: 700}; // 600 px di altezza visibile
const rect = (top: number, bottom: number) => ({left: 50, top, right: 650, bottom});

describe('pagina di cui si vede di più', () => {
  it('sceglie la pagina che occupa più spazio nella finestra', () => {
    // pagina 0 finisce a y 250 (150 visibili), pagina 1 va da 270 a 1000 (430 visibili)
    expect(mostVisiblePage(viewport, [{index: 0, rect: rect(-500, 250)}, {index: 1, rect: rect(270, 1000)}])).toBe(1);
    expect(mostVisiblePage(viewport, [{index: 0, rect: rect(-500, 600)}, {index: 1, rect: rect(620, 1500)}])).toBe(0);
  });

  it('a parità vince la prima; se non se ne vede nessuna, nulla', () => {
    expect(mostVisiblePage(viewport, [{index: 4, rect: rect(100, 300)}, {index: 5, rect: rect(500, 700)}])).toBe(4);
    expect(mostVisiblePage(viewport, [{index: 0, rect: rect(900, 1500)}])).toBeNull();
    expect(mostVisiblePage(viewport, [])).toBeNull();
  });
});

describe('parte visibile di una pagina', () => {
  it('è in unità di pagina, non in pixel', () => {
    // pagina alta 1000 px a scala 0,5 (500 unità di larghezza per 600 px), con il bordo alto 400 px sopra la finestra
    const r = visibleRegion(viewport, {left: 50, top: -300, right: 650, bottom: 700}, 1.2)!;
    expect(r.minY).toBeCloseTo(400 / 1.2, 5);
    expect(r.maxY).toBeCloseTo(1000 / 1.2, 5);
    expect(r.minX).toBeCloseTo(0, 5);
    expect(r.maxX).toBeCloseTo(600 / 1.2, 5);
  });

  it('senza sovrapposizione non c\'è nulla da mostrare', () => {
    expect(visibleRegion(viewport, rect(800, 1400), 1)).toBeNull();
    expect(visibleRegion(viewport, rect(0, 90), 1)).toBeNull();
    expect(visibleRegion(viewport, rect(200, 300), 0)).toBeNull();
  });
});

describe('inserire un segmento in una zona', () => {
  it('lo sposta il meno possibile, o lo centra se non ci sta', () => {
    expect(fitInto(50, 40, 0, 200)).toBe(50);
    expect(fitInto(-30, 40, 0, 200)).toBe(0);
    expect(fitInto(190, 40, 0, 200)).toBe(160);
    expect(fitInto(10, 300, 100, 200)).toBe(0);
  });
});

describe('spostamento dentro la pagina', () => {
  const bounds = {minX: 100, minY: 200, maxX: 160, maxY: 240};
  it('lascia passare uno spostamento che resta dentro', () => {
    expect(clampDragDelta(bounds, 30, -50, 600, 800)).toEqual({dx: 30, dy: -50});
  });
  it('ferma l\'elemento sul bordo della pagina, ai quattro lati', () => {
    expect(clampDragDelta(bounds, 900, 0, 600, 800).dx).toBe(440); // 600 - 160
    expect(clampDragDelta(bounds, -900, 0, 600, 800).dx).toBe(-100);
    expect(clampDragDelta(bounds, 0, 5000, 600, 800).dy).toBe(560); // 800 - 240
    expect(clampDragDelta(bounds, 0, -5000, 600, 800).dy).toBe(-200);
  });
  it('un insieme più grande della pagina si muove solo dentro il suo ingombro', () => {
    const r = clampDragDelta({minX: -20, minY: 0, maxX: 700, maxY: 100}, 500, 0, 600, 800);
    expect(r.dx).toBe(20);
  });
});
