import {describe, expect, it} from 'vitest';
import {buildProjectBlob, importProject} from '../src/utils/projectFile';
import type {LessonDocument} from '../src/types/lesson';

const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

function makeDoc(overrides: Partial<LessonDocument> = {}): LessonDocument {
  return {
    id: 'doc-1',
    title: 'Lezione di prova',
    courseName: 'Matematica',
    createdAt: 1,
    updatedAt: 2,
    pdfBase64: null,
    pdfBlob: new Blob([pdfBytes], {type: 'application/pdf'}),
    pages: [{index: 0, width: 794, height: 1123, template: 'pdf', pdfPageNumber: 1}],
    annotations: [{
      id: 'a1', kind: 'stroke', pageIndex: 0, color: '#000', width: 2, createdAt: 3,
      isHighlighter: false, points: [{x: 1, y: 2, p: 0.5}, {x: 3, y: 4}],
    }],
    ...overrides,
  };
}

describe('formato .leopen', () => {
  it('esporta e reimporta annotazioni e PDF senza perdite', async () => {
    const original = makeDoc();
    const imported = await importProject(buildProjectBlob(original));
    expect(imported.title).toBe(original.title);
    expect(imported.annotations).toEqual(original.annotations);
    expect(imported.id).not.toBe(original.id);
    expect(new Uint8Array(await imported.pdfBlob!.arrayBuffer())).toEqual(pdfBytes);
  });

  it('rifiuta un file con intestazione errata', async () => {
    await expect(importProject(new Blob(['non e un progetto']))).rejects.toThrow();
  });

  it('rifiuta annotazioni che puntano a una pagina inesistente', async () => {
    const doc = makeDoc();
    doc.annotations[0].pageIndex = 5;
    await expect(importProject(buildProjectBlob(doc))).rejects.toThrow('Contenuto non valido');
  });

  it('rifiuta un progetto con pagine PDF ma senza PDF', async () => {
    const doc = makeDoc({pdfBlob: undefined});
    await expect(importProject(buildProjectBlob(doc))).rejects.toThrow('PDF mancante');
  });

  it('rifiuta un\'immagine con indirizzo non valido', async () => {
    const doc = makeDoc();
    (doc.annotations as unknown[]).push({id: 'i1', kind: 'image', pageIndex: 0, color: '#000', width: 1, createdAt: 1, x: 0, y: 0, w: 5, h: 5, dataUrl: 'http://esempio.it/x.png'});
    await expect(importProject(buildProjectBlob(doc))).rejects.toThrow('immagine non valida');
  });

  it('rifiuta un tratto con coordinate non numeriche', async () => {
    const doc = makeDoc();
    (doc.annotations[0] as {points: unknown[]}).points = [{x: 1, y: 'a'}];
    await expect(importProject(buildProjectBlob(doc))).rejects.toThrow('Contenuto non valido');
  });

  it('rifiuta un file troncato', async () => {
    const blob = buildProjectBlob(makeDoc());
    await expect(importProject(blob.slice(0, 20))).rejects.toThrow();
  });
});
