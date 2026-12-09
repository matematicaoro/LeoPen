import type { AnnotationItem, LessonDocument } from '../types/lesson';
import { base64ToUint8Array } from './pageBasics';
import { documentShapeProblem, firstAnnotationProblem } from './docValidation';
import { blobToDataUrl, dataUrlToBlob } from './imageStore';

/**
 * File .leopen, contenitore binario.
 *
 * Versione 2 (`LEOPEN02`), quella scritta ora:
 *   8 byte  intestazione `LEOPEN02`
 *   4 byte  lunghezza del JSON (big endian)
 *   4 byte  lunghezza del PDF originale
 *   JSON    documento senza PDF e senza immagini; ogni immagine rimanda a `fileImage` (posizione nella tabella `imageTable`)
 *   PDF     byte del PDF originale
 *   immagini  i byte delle immagini, una dopo l'altra, nell'ordine della tabella. Un'immagine usata più volte è scritta una volta sola.
 *
 * Versione 1 (`LEOPEN01`), ancora leggibile: intestazione di 12 byte (8 + lunghezza JSON), JSON con le immagini in base64, PDF.
 */
export const PROJECT_FORMAT_VERSION = 2;

const MAGIC_V1 = 'LEOPEN01';
const MAGIC_V2 = 'LEOPEN02';
const HEADER_V1 = 12;
const HEADER_V2 = 16;
const MAX_JSON_BYTES = 100_000_000;
const MAX_IMAGES = 20_000;
const IMAGE_TYPE = /^image\/[a-z0-9][a-z0-9.+-]*$/i;

interface ImageTableEntry {
  type: string;
  size: number;
}

/** Restituisce il Blob di un'immagine `data:image/...;base64,...`, oppure null se l'indirizzo non è di quel tipo. */
function imageBlobFromDataUrl(dataUrl: unknown): Blob | null {
  if (typeof dataUrl !== 'string' || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(dataUrl)) return null;
  try {
    const blob = dataUrlToBlob(dataUrl);
    return blob.size > 0 && IMAGE_TYPE.test(blob.type) ? blob : null;
  } catch {
    return null;
  }
}

export function buildProjectBlob(doc: LessonDocument): Blob {
  const pdf =
    doc.pdfBlob ??
    (doc.pdfBase64
      ? new Blob([base64ToUint8Array(doc.pdfBase64) as unknown as BlobPart], { type: 'application/pdf' })
      : new Blob());

  const imageBlobs: Blob[] = [];
  const imageTable: ImageTableEntry[] = [];
  const indexByDataUrl = new Map<string, number>();

  const annotations = doc.annotations.map((ann): AnnotationItem => {
    if (ann.kind !== 'image') return ann;
    let index = indexByDataUrl.get(ann.dataUrl);
    if (index === undefined) {
      const blob = imageBlobFromDataUrl(ann.dataUrl);
      // un indirizzo che non è un'immagine valida resta nel JSON: l'importazione lo rifiuterà
      if (!blob) return ann;
      index = imageBlobs.length;
      imageBlobs.push(blob);
      imageTable.push({ type: blob.type, size: blob.size });
      indexByDataUrl.set(ann.dataUrl, index);
    }
    const { dataUrl: _inline, imageRef: _ref, ...rest } = ann;
    void _inline;
    void _ref;
    return { ...rest, dataUrl: '', fileImage: index } as unknown as AnnotationItem;
  });

  const json = new TextEncoder().encode(
    JSON.stringify({
      ...doc,
      annotations,
      pdfBlob: undefined,
      pdfBase64: null,
      formatVersion: PROJECT_FORMAT_VERSION,
      imageTable,
    })
  );
  const header = new Uint8Array(HEADER_V2);
  header.set(new TextEncoder().encode(MAGIC_V2));
  const view = new DataView(header.buffer);
  view.setUint32(8, json.length);
  view.setUint32(12, pdf.size);
  return new Blob([header, json, pdf, ...imageBlobs], { type: 'application/octet-stream' });
}

export async function exportProject(doc: LessonDocument) {
  const blob = buildProjectBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (doc.title.replace(/[\\/:*?"<>|]/g, '_') || 'lezione') + '.leopen';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function hasPdfSignature(pdf: Blob): Promise<boolean> {
  return pdf.size > 0 && (await pdf.slice(0, 1024).text()).includes('%PDF-');
}

function finishImport(d: any, pdf: Blob): LessonDocument {
  return { ...d, id: crypto.randomUUID(), updatedAt: Date.now(), pdfBase64: null, pdfBlob: pdf.size ? pdf : undefined };
}

async function checkAndFinish(d: any, pdf: Blob): Promise<LessonDocument> {
  const shapeProblem = documentShapeProblem(d);
  if (shapeProblem) throw new Error(`Progetto non valido: ${shapeProblem}`);
  const annotationProblem = firstAnnotationProblem(d);
  if (annotationProblem) throw new Error(`Contenuto non valido: ${annotationProblem}`);
  if (d.pages.some((p: any) => p.template === 'pdf') && !(await hasPdfSignature(pdf))) throw new Error('PDF mancante');
  return finishImport(d, pdf);
}

async function importV1(file: Blob): Promise<LessonDocument> {
  const header = await file.slice(0, HEADER_V1).arrayBuffer();
  if (header.byteLength !== HEADER_V1) throw new Error('Formato non valido');
  const n = new DataView(header).getUint32(8);
  if (n > file.size - HEADER_V1 || n > MAX_JSON_BYTES) throw new Error('Dimensione non valida');
  const d = JSON.parse(await file.slice(HEADER_V1, HEADER_V1 + n).text());
  const pdf = file.slice(HEADER_V1 + n, undefined, 'application/pdf');
  return checkAndFinish(d, pdf);
}

async function importV2(file: Blob): Promise<LessonDocument> {
  const header = await file.slice(0, HEADER_V2).arrayBuffer();
  if (header.byteLength !== HEADER_V2) throw new Error('Formato non valido');
  const view = new DataView(header);
  const jsonLen = view.getUint32(8);
  const pdfLen = view.getUint32(12);
  if (jsonLen > MAX_JSON_BYTES || HEADER_V2 + jsonLen + pdfLen > file.size) throw new Error('Dimensione non valida');

  const d = JSON.parse(await file.slice(HEADER_V2, HEADER_V2 + jsonLen).text());
  const shapeProblem = documentShapeProblem(d);
  if (shapeProblem) throw new Error(`Progetto non valido: ${shapeProblem}`);

  const table: unknown = d.imageTable ?? [];
  if (!Array.isArray(table) || table.length > MAX_IMAGES) throw new Error('Progetto non valido: tabella immagini');
  let imagesBytes = 0;
  for (const entry of table as ImageTableEntry[]) {
    if (!entry || !Number.isInteger(entry.size) || entry.size <= 0 || typeof entry.type !== 'string' || !IMAGE_TYPE.test(entry.type)) {
      throw new Error('Progetto non valido: tabella immagini');
    }
    imagesBytes += entry.size;
  }
  const pdfStart = HEADER_V2 + jsonLen;
  const imagesStart = pdfStart + pdfLen;
  if (imagesStart + imagesBytes !== file.size) throw new Error('File danneggiato o incompleto');

  // le immagini tornano indirizzi `data:` in memoria, come nel resto dell'app
  const offsets: number[] = [];
  let at = imagesStart;
  for (const entry of table as ImageTableEntry[]) {
    offsets.push(at);
    at += entry.size;
  }
  const urls = new Map<number, string>();
  for (const ann of d.annotations as any[]) {
    if (ann?.kind !== 'image' || typeof ann.fileImage !== 'number') continue;
    const i = ann.fileImage;
    if (!Number.isInteger(i) || i < 0 || i >= table.length) throw new Error('Contenuto non valido: immagine mancante');
    let url = urls.get(i);
    if (url === undefined) {
      const entry = (table as ImageTableEntry[])[i];
      url = await blobToDataUrl(file.slice(offsets[i], offsets[i] + entry.size, entry.type));
      urls.set(i, url);
    }
    ann.dataUrl = url;
    delete ann.fileImage;
  }
  delete d.imageTable;

  const pdf = file.slice(pdfStart, imagesStart, 'application/pdf');
  return checkAndFinish(d, pdf);
}

export async function importProject(file: Blob): Promise<LessonDocument> {
  const magic = new TextDecoder().decode(await file.slice(0, 8).arrayBuffer());
  if (magic === MAGIC_V2) return importV2(file);
  if (magic === MAGIC_V1) return importV1(file);
  throw new Error('Formato non valido');
}
