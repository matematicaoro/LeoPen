import {describe, expect, it} from 'vitest';
import {annotationProblem, documentShapeProblem, sanitizeDocument} from '../src/utils/docValidation';

const stroke = (over: Record<string, unknown> = {}) => ({
  id: 's1', kind: 'stroke', pageIndex: 0, color: '#000', width: 2, createdAt: 1,
  isHighlighter: false, points: [{x: 1, y: 2, p: 0.5}, {x: 3, y: 4}], ...over,
});
const baseDoc = (annotations: unknown[]) => ({
  id: 'd1', title: 'T', courseName: 'C', createdAt: 1, updatedAt: 1, pdfBase64: null,
  pages: [{index: 0, width: 794, height: 1123, template: 'blank'}], annotations,
});

describe('annotationProblem', () => {
  it('accetta annotazioni valide di ogni tipo', () => {
    const ok = [
      stroke(),
      {id: 'l', kind: 'line', pageIndex: 0, color: '#000', width: 2, x1: 0, y1: 0, x2: 5, y2: 5},
      {id: 'c', kind: 'circle', pageIndex: 0, color: '#000', width: 2, cx: 1, cy: 1, r: 4},
      {id: 'e', kind: 'ellipse', pageIndex: 0, color: '#000', width: 2, cx: 1, cy: 1, rx: 4, ry: 2, rotation: 0.3},
      {id: 'r', kind: 'rect', pageIndex: 0, color: '#000', width: 2, cx: 1, cy: 1, w: 4, h: 2, rotation: 0},
      {id: 'x', kind: 'latex', pageIndex: 0, color: '#000', width: 1, x: 0, y: 0, boxW: 10, boxH: 10, fontSize: 20, latex: 'x^2'},
      {id: 'i', kind: 'image', pageIndex: 0, color: '#000', width: 1, x: 0, y: 0, w: 10, h: 10, dataUrl: 'data:image/png;base64,AAAA'},
    ];
    for (const a of ok) expect(annotationProblem(a, 1)).toBeNull();
  });

  it('rifiuta dati danneggiati', () => {
    expect(annotationProblem(null, 1)).not.toBeNull();
    expect(annotationProblem(stroke({pageIndex: 3}), 1)).toBe('pagina inesistente');
    expect(annotationProblem(stroke({pageIndex: '0'}), 1)).toBe('pagina inesistente');
    expect(annotationProblem(stroke({pageIndex: 0.5}), 1)).toBe('pagina inesistente');
    expect(annotationProblem(stroke({points: []}), 1)).not.toBeNull();
    expect(annotationProblem(stroke({points: [{x: 1, y: null}]}), 1)).not.toBeNull();
    expect(annotationProblem(stroke({width: -1}), 1)).toBe('spessore non valido');
    expect(annotationProblem(stroke({kind: 'altro'}), 1)).toBe('tipo sconosciuto');
    expect(annotationProblem({id: 'i', kind: 'image', pageIndex: 0, color: '#000', width: 1, x: 0, y: 0, w: 1, h: 1, dataUrl: 'javascript:alert(1)'}, 1)).toBe('immagine non valida');
  });
});

describe('documentShapeProblem', () => {
  it('accetta un documento valido e rifiuta pagine errate', () => {
    expect(documentShapeProblem(baseDoc([]))).toBeNull();
    expect(documentShapeProblem({...baseDoc([]), pages: []})).toBe('pagine mancanti');
    expect(documentShapeProblem({...baseDoc([]), pages: [{index: 1, width: 1, height: 1, template: 'blank'}]})).toContain('pagina 1');
    expect(documentShapeProblem({...baseDoc([]), pages: [{index: 0, width: 1, height: 1, template: 'strano'}]})).toContain('modello');
  });
});

describe('sanitizeDocument', () => {
  it('scarta solo le annotazioni danneggiate', () => {
    const r = sanitizeDocument(baseDoc([stroke(), stroke({id: 'rotto', points: 'x'}), stroke({id: 's3'})]));
    expect(r.dropped).toBe(1);
    expect(r.document?.annotations.map(a => a.id)).toEqual(['s1', 's3']);
  });

  it('segnala come non recuperabile un documento senza pagine', () => {
    const r = sanitizeDocument({...baseDoc([]), pages: undefined});
    expect(r.document).toBeNull();
    expect(r.problem).toBeTruthy();
  });

  it('non recupera un documento senza identificativo', () => {
    expect(sanitizeDocument({...baseDoc([]), id: undefined}).document).toBeNull();
  });
});
