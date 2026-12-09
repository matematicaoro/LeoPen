import {describe, expect, it} from 'vitest';
import {
  CLIP_TEXT_PREFIX,
  PASTE_STEP,
  clipText,
  copySelection,
  pasteSelection,
  tokenFromClipText,
} from '../src/utils/selectionClipboard';
import {getAnnotationBounds} from '../src/utils/geometry';
import type {AnnotationItem} from '../src/types/lesson';
import {PNG} from './fixtures';

const base = {pageIndex: 0, color: '#000', width: 2, createdAt: 1};
const stroke: AnnotationItem = {...base, id: 's1', kind: 'stroke', isHighlighter: false, points: [{x: 100, y: 100, p: 0.5}, {x: 160, y: 140}]};
const line: AnnotationItem = {...base, id: 'l1', kind: 'line', x1: 200, y1: 100, x2: 260, y2: 100, originalPoints: [{x: 200, y: 100}, {x: 260, y: 101}]};
const image: AnnotationItem = {...base, id: 'i1', kind: 'image', x: 300, y: 300, w: 100, h: 50, dataUrl: PNG};
const other: AnnotationItem = {...base, id: 'o1', kind: 'stroke', isHighlighter: false, points: [{x: 5, y: 5}, {x: 9, y: 9}]};
const doc = [other, stroke, line, image];
const page = {pageIndex: 1, width: 794, height: 1123};

describe('copia della selezione', () => {
  it('copia solo gli elementi scelti, nell\'ordine del documento', () => {
    const clip = copySelection(doc, ['i1', 's1'])!;
    expect(clip.items.map(i => i.id)).toEqual(['s1', 'i1']);
    expect(clip.sourcePageIndex).toBe(0);
    expect(clip.bounds.minX).toBe(100);
    expect(clip.bounds.maxX).toBe(400);
  });

  it('non fa nulla senza selezione o con identificativi sconosciuti', () => {
    expect(copySelection(doc, [])).toBeNull();
    expect(copySelection(doc, ['inesistente'])).toBeNull();
  });

  it('la copia non cambia se l\'originale viene modificato dopo', () => {
    const mutable = structuredClone(stroke) as typeof stroke & {points: {x: number; y: number}[]};
    const clip = copySelection([mutable], ['s1'])!;
    mutable.points[0].x = 999;
    expect((clip.items[0] as typeof stroke).points[0].x).toBe(100);
  });

  it('il testo negli appunti di sistema si riconosce e non si confonde con altro testo', () => {
    const clip = copySelection(doc, ['s1'])!;
    expect(tokenFromClipText(clipText(clip))).toBe(clip.token);
    expect(tokenFromClipText('testo qualsiasi')).toBeNull();
    expect(tokenFromClipText(CLIP_TEXT_PREFIX)).toBeNull();
  });
});

describe('incolla su un\'altra pagina', () => {
  const clip = copySelection(doc, ['s1', 'l1', 'i1'])!;

  it('crea nuovi elementi sulla pagina di destinazione, stessa posizione', () => {
    const pasted = pasteSelection(clip, page);
    expect(pasted).toHaveLength(3);
    expect(pasted.every(p => p.pageIndex === 1)).toBe(true);
    expect(new Set([...pasted.map(p => p.id), 's1', 'l1', 'i1']).size).toBe(6);
    expect(getAnnotationBounds(pasted[0]).minX).toBe(100);
    expect((pasted[2] as typeof image).x).toBe(300);
  });

  it('conserva le immagini, i tratti e i punti originali delle forme', () => {
    const [s, l, i] = pasteSelection(clip, page, 1);
    expect((i as typeof image).dataUrl).toBe(PNG);
    expect((s as typeof stroke).points[0]).toEqual({x: 100 + PASTE_STEP, y: 100 + PASTE_STEP, p: 0.5});
    expect((l as {originalPoints?: {x: number; y: number}[]}).originalPoints![0]).toEqual({x: 200 + PASTE_STEP, y: 100 + PASTE_STEP});
  });

  it('non modifica gli appunti: si può incollare più volte', () => {
    const first = pasteSelection(clip, page);
    const second = pasteSelection(clip, page);
    expect(first[0].id).not.toBe(second[0].id);
    expect(clip.items[0].id).toBe('s1');
    expect((clip.items[0] as typeof stroke).points[0].x).toBe(100);
  });

  it('gli incolli ripetuti si spostano in diagonale', () => {
    const a = pasteSelection(clip, page, 0)[0] as typeof stroke;
    const b = pasteSelection(clip, page, 1)[0] as typeof stroke;
    const c = pasteSelection(clip, page, 2)[0] as typeof stroke;
    expect(b.points[0].x - a.points[0].x).toBe(PASTE_STEP);
    expect(c.points[0].y - b.points[0].y).toBe(PASTE_STEP);
  });
});

describe('incolla sulla stessa pagina e ai bordi', () => {
  it('sulla pagina di origine la copia è già spostata, per non coprire l\'originale', () => {
    const clip = copySelection(doc, ['s1'])!;
    const pasted = pasteSelection(clip, {pageIndex: 0, width: 794, height: 1123}) as AnnotationItem[];
    expect((pasted[0] as typeof stroke).points[0].x).toBe(100 + PASTE_STEP);
  });

  it('l\'insieme resta dentro la pagina, anche se la pagina è più piccola', () => {
    const clip = copySelection(doc, ['s1', 'l1', 'i1'])!; // larghezza 300 (da x=100 a x=400)
    const pasted = pasteSelection(clip, {pageIndex: 1, width: 350, height: 400}, 0);
    const xs = pasted.flatMap(p => [getAnnotationBounds(p).minX, getAnnotationBounds(p).maxX]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(350);
  });

  it('un contenuto più grande della pagina si allinea all\'angolo in alto a sinistra', () => {
    const clip = copySelection(doc, ['s1', 'i1'])!;
    const pasted = pasteSelection(clip, {pageIndex: 1, width: 200, height: 200}, 0);
    expect(Math.min(...pasted.map(p => getAnnotationBounds(p).minX))).toBe(0);
    expect(Math.min(...pasted.map(p => getAnnotationBounds(p).minY))).toBe(0);
  });
});

describe('incolla dove si sta guardando', () => {
  const clip = () => copySelection(doc, ['l1'])!; // retta da x 200 a 260, y 100
  const boundsOf = (items: AnnotationItem[]) => {
    const b = items.map(getAnnotationBounds);
    return {
      minX: Math.min(...b.map(x => x.minX)), maxX: Math.max(...b.map(x => x.maxX)),
      minY: Math.min(...b.map(x => x.minY)), maxY: Math.max(...b.map(x => x.maxY)),
    };
  };

  it('su un\'altra pagina resta nella stessa posizione se quella parte si vede', () => {
    const items = pasteSelection(clip(), {...page, visible: {minX: 0, minY: 0, maxX: 794, maxY: 600}});
    expect(boundsOf(items).minX).toBeCloseTo(boundsOf(clip().items).minX, 5);
    expect(boundsOf(items).minY).toBeCloseTo(boundsOf(clip().items).minY, 5);
  });

  it('se la posizione dell\'originale non si vede, le copie salgono nella parte visibile', () => {
    // di quella pagina si vede solo il fondo: da y 800 a 1100
    const items = pasteSelection(clip(), {...page, visible: {minX: 0, minY: 800, maxX: 794, maxY: 1100}});
    const b = boundsOf(items);
    expect(b.minY).toBeGreaterThanOrEqual(800);
    expect(b.maxY).toBeLessThanOrEqual(1100);
    expect(b.minX).toBeCloseTo(boundsOf(clip().items).minX, 5); // in orizzontale non si muove
  });

  it('se si vede solo una striscia più piccola dell\'elemento, lo si centra', () => {
    const big: AnnotationItem = {...base, id: 'b', kind: 'image', x: 100, y: 50, w: 400, h: 300, dataUrl: PNG};
    const c = copySelection([big], ['b'])!;
    const items = pasteSelection(c, {...page, visible: {minX: 0, minY: 500, maxX: 794, maxY: 600}});
    const b = boundsOf(items);
    expect((b.minY + b.maxY) / 2).toBeCloseTo(550, 0);
  });

  it('sulla pagina di origine le copie restano in diagonale ma dentro la parte visibile', () => {
    const items = pasteSelection(clip(), {pageIndex: 0, width: 794, height: 1123, visible: {minX: 0, minY: 0, maxX: 794, maxY: 600}});
    const b = boundsOf(items);
    const orig = boundsOf(clip().items);
    expect(b.minX).toBeCloseTo(orig.minX + PASTE_STEP, 5);
    expect(b.minY).toBeCloseTo(orig.minY + PASTE_STEP, 5);
    expect(b.maxY).toBeLessThanOrEqual(600);
  });

  it('senza sapere cosa si vede, il comportamento è quello di prima', () => {
    const items = pasteSelection(clip(), page);
    expect(boundsOf(items).minX).toBeCloseTo(boundsOf(clip().items).minX, 5);
  });

  it('non esce mai dalla pagina, nemmeno se la parte visibile la supera', () => {
    const items = pasteSelection(clip(), {pageIndex: 3, width: 300, height: 200, visible: {minX: -500, minY: -500, maxX: 5000, maxY: 5000}});
    const b = boundsOf(items);
    expect(b.minX).toBeGreaterThanOrEqual(0);
    expect(b.maxX).toBeLessThanOrEqual(300);
    expect(b.maxY).toBeLessThanOrEqual(200);
  });
});
