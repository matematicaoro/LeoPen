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

  describe('immagini come dati binari (LEOPEN02)', () => {
    // PNG 1x1 e un secondo, diverso, in JPEG minimale
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
    const img = (id: string, dataUrl: string, x = 0) =>
      ({id, kind: 'image', pageIndex: 0, color: '#000', width: 1, createdAt: 1, x, y: 0, w: 5, h: 5, dataUrl}) as const;

    async function headerOf(blob: Blob) {
      return new TextDecoder().decode(await blob.slice(0, 8).arrayBuffer());
    }

    it('scrive le immagini in binario, una sola volta ciascuna, e le restituisce identiche', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG, 0), img('i2', PNG, 10), img('i3', JPG, 20));
      const blob = buildProjectBlob(doc);
      expect(await headerOf(blob)).toBe('LEOPEN02');

      const imported = await importProject(blob);
      const images = imported.annotations.filter((a) => a.kind === 'image') as Array<{id: string; dataUrl: string; x: number}>;
      expect(images.map((a) => [a.id, a.dataUrl, a.x])).toEqual([['i1', PNG, 0], ['i2', PNG, 10], ['i3', JPG, 20]]);
      expect(imported.annotations.some((a) => 'fileImage' in a || 'imageTable' in a)).toBe(false);
      expect((imported as unknown as {imageTable?: unknown}).imageTable).toBeUndefined();

      // il file non contiene più il testo base64 delle immagini
      const text = await blob.text();
      expect(text).not.toContain('iVBORw0KGgo');
    });

    it('un\'immagine grande usata tre volte occupa lo spazio di una sola', async () => {
      const big = 'data:image/png;base64,' + btoa('x'.repeat(30_000));
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('a', big, 0), img('b', big, 10), img('c', big, 20));
      const blob = buildProjectBlob(doc);
      // 30 000 byte di immagine + piccolo resto; senza deduplicazione sarebbero oltre 90 000
      expect(blob.size).toBeGreaterThan(30_000);
      expect(blob.size).toBeLessThan(33_000);
      const imported = await importProject(blob);
      expect(imported.annotations.filter((a) => a.kind === 'image').map((a) => (a as {dataUrl: string}).dataUrl)).toEqual([big, big, big]);
    });

    it('legge ancora i file della versione precedente (LEOPEN01) con le immagini in base64', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG));
      const json = new TextEncoder().encode(JSON.stringify({...doc, pdfBlob: undefined, pdfBase64: null, formatVersion: 1}));
      const header = new Uint8Array(12);
      header.set(new TextEncoder().encode('LEOPEN01'));
      new DataView(header.buffer).setUint32(8, json.length);
      const legacy = new Blob([header, json, new Blob([pdfBytes])]);

      const imported = await importProject(legacy);
      expect((imported.annotations.find((a) => a.kind === 'image') as {dataUrl: string}).dataUrl).toBe(PNG);
      expect(new Uint8Array(await imported.pdfBlob!.arrayBuffer())).toEqual(pdfBytes);
    });

    it('rifiuta un file con le immagini troncate', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG));
      const blob = buildProjectBlob(doc);
      await expect(importProject(blob.slice(0, blob.size - 5))).rejects.toThrow('danneggiato');
    });

    it('rifiuta un file con byte in più dopo le immagini', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG));
      const blob = buildProjectBlob(doc);
      await expect(importProject(new Blob([blob, new Uint8Array(3) as unknown as BlobPart]))).rejects.toThrow('danneggiato');
    });

    it('rifiuta un rimando a un\'immagine che non esiste nella tabella', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG));
      const good = buildProjectBlob(doc);
      const text = await good.text();
      expect(text).toContain('"fileImage":0');
      const bad = new Blob([(await replaceInJson(good, '"fileImage":0', '"fileImage":7')) as unknown as BlobPart]);
      await expect(importProject(bad)).rejects.toThrow('immagine mancante');
    });

    it('rifiuta una tabella con un tipo di file che non è un\'immagine', async () => {
      const doc = makeDoc();
      (doc.annotations as unknown[]).push(img('i1', PNG));
      const good = buildProjectBlob(doc);
      const bad = new Blob([(await replaceInJson(good, '"type":"image/png"', '"type":"text/html"')) as unknown as BlobPart]);
      await expect(importProject(bad)).rejects.toThrow('tabella immagini');
    });

    function dataBytes(url: string): Uint8Array {
      return Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
    }

    /** Sostituisce un testo dentro il JSON mantenendo la stessa lunghezza (riempie con spazi) e il resto del file. */
    async function replaceInJson(blob: Blob, from: string, to: string): Promise<Uint8Array> {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const jsonLen = new DataView(bytes.buffer).getUint32(8);
      const json = new TextDecoder().decode(bytes.subarray(16, 16 + jsonLen));
      expect(json).toContain(from);
      let replaced = json.replace(from, to);
      if (replaced.length < json.length) replaced += ' '.repeat(json.length - replaced.length);
      if (replaced.length > json.length) {
        // JSON più lungo: va riscritta l'intestazione
        const newJson = new TextEncoder().encode(replaced);
        const out = new Uint8Array(bytes.length - jsonLen + newJson.length);
        out.set(bytes.subarray(0, 16));
        new DataView(out.buffer).setUint32(8, newJson.length);
        out.set(newJson, 16);
        out.set(bytes.subarray(16 + jsonLen), 16 + newJson.length);
        return out;
      }
      bytes.set(new TextEncoder().encode(replaced), 16);
      return bytes;
    }
  });
});
