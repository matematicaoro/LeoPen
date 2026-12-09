import {describe, expect, it} from 'vitest';
import {PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream} from 'pdf-lib';
import {createGeneratedLessonDocument, exportVectorPdf} from '../src/utils/pdfVector';
import type {AnnotationItem} from '../src/types/lesson';

const base = {pageIndex: 0, color: '#FDE68A', width: 14, createdAt: 1};
const shapes = (highlighter: boolean): AnnotationItem[] => {
  const h = highlighter ? {highlighter: true} : {};
  return [
    {...base, id: 'l', kind: 'line', x1: 50, y1: 100, x2: 300, y2: 100, ...h},
    {...base, id: 'c', kind: 'circle', cx: 200, cy: 300, r: 60, ...h},
    {...base, id: 'e', kind: 'ellipse', cx: 400, cy: 300, rx: 80, ry: 40, rotation: 0.3, ...h},
    {...base, id: 'r', kind: 'rect', cx: 300, cy: 500, w: 200, h: 80, rotation: 0, ...h},
  ];
};

async function inspect(annotations: AnnotationItem[]) {
  const doc = createGeneratedLessonDocument({title: 'T', courseName: 'C', pageCount: 1, template: 'blank'});
  doc.annotations = annotations;
  const loaded = await PDFDocument.load(await exportVectorPdf(doc));
  const page = loaded.getPage(0);
  const ctx = loaded.context;

  // trasparenze realmente usate dalla pagina: ExtGState con opacità 0.42
  const gs = page.node.Resources()!.lookup(PDFName.of('ExtGState'), PDFDict);
  const translucent = gs.keys().filter((k) => {
    const d = gs.lookup(k, PDFDict);
    const ca = d.get(PDFName.of('ca')) ?? d.get(PDFName.of('CA'));
    return ca instanceof PDFNumber && Math.abs(ca.asNumber() - 0.42) < 1e-6;
  }).map(String);

  // operatori del contenuto della pagina
  const contents = page.node.Contents();
  const refs = contents && 'asArray' in contents ? (contents as unknown as {asArray(): unknown[]}).asArray() : [];
  let text = '';
  for (const item of refs) {
    const stream = item instanceof PDFRef ? ctx.lookup(item) : item;
    if (stream instanceof PDFRawStream) text += Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1') + '\n';
  }
  return {translucent, text};
}

describe('esportazione PDF delle forme evidenziate', () => {
  const own = (keys: string[]) => keys.filter((k) => k !== '/GS_HL_40');

  for (const [index, name] of [[0, 'retta'], [1, 'cerchio'], [2, 'ellisse']] as const) {
    it(`forma «${name}»: evidenziata è trasparente nel PDF, in inchiostro è opaca`, async () => {
      const marker = await inspect([shapes(true)[index]]);
      expect(own(marker.translucent).length).toBeGreaterThanOrEqual(1);
      const ink = await inspect([shapes(false)[index]]);
      expect(own(ink.translucent)).toHaveLength(0);
    });
  }

  it('rettangolo evidenziato: applica lo stato grafico dell\'evidenziatore; in inchiostro no', async () => {
    expect((await inspect([shapes(true)[3]])).text).toContain('/GS_HL_40 gs');
    expect((await inspect([shapes(false)[3]])).text).not.toContain('/GS_HL_40 gs');
  });
});
