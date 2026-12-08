import {IDBFactory} from 'fake-indexeddb';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {
  collectUnusedImagesLocal,
  deleteArchiveBackupLocal,
  getArchiveBackupLocal,
  getArchiveSnapshotLocal,
  listArchiveBackupsLocal,
  loadActiveDocumentChecked,
  resetStoreCaches,
  saveActiveDocumentLocal,
  saveArchiveBackupLocal,
} from '../src/utils/localDocStore';
import type {AnnotationItem, LessonDocument} from '../src/types/lesson';
import {PNG} from './fixtures';

const PNG2 = PNG.replace('AAAA', 'BBBB');

const stroke = (id: string, pageIndex: number): AnnotationItem => ({
  id, kind: 'stroke', pageIndex, color: '#000', width: 2, createdAt: 1, isHighlighter: false,
  points: [{x: 0, y: 0}, {x: 5, y: 5}],
});
const image = (id: string, pageIndex: number, dataUrl = PNG): AnnotationItem => ({
  id, kind: 'image', pageIndex, color: '#000', width: 1, createdAt: 1, x: 0, y: 0, w: 10, h: 10, dataUrl,
});

function makeDoc(id: string, annotations: AnnotationItem[], pages = 3): LessonDocument {
  return {
    id, title: 'Lezione', courseName: 'C', createdAt: 1, updatedAt: 1, pdfBase64: null,
    pdfBlob: new Blob(['%PDF-1.4 contenuto di prova'], {type: 'application/pdf'}),
    pages: Array.from({length: pages}, (_, index) => ({index, width: 794, height: 1123, template: 'blank' as const})),
    annotations,
  };
}

function rawDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('aulamath_private_vault_v1');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function readAll<T = unknown>(store: string): Promise<T[]> {
  const db = await rawDb();
  const result = await new Promise<T[]>((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}
async function keysOf(store: string): Promise<string[]> {
  const db = await rawDb();
  const result = await new Promise<string[]>((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAllKeys();
    req.onsuccess = () => resolve((req.result as IDBValidKey[]).map(String));
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}
function countPuts() {
  const counts: Record<string, number> = {};
  const original = IDBObjectStore.prototype.put;
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
    counts[this.name] = (counts[this.name] ?? 0) + 1;
    return original.apply(this, args);
  });
  return {counts, restore: () => spy.mockRestore()};
}

beforeEach(() => {
  (globalThis as {indexedDB: IDBFactory}).indexedDB = new IDBFactory();
  resetStoreCaches();
});

describe('immagini come Blob nella sessione attiva', () => {
  it('salva l\'immagine una volta come Blob e la ricostruisce al recupero', async () => {
    await saveActiveDocumentLocal(makeDoc('a1', [image('i1', 0), stroke('s1', 1)]));
    const pages = await readAll<AnnotationItem[]>('active_pages');
    const stored = pages.flat().find(a => a.kind === 'image') as {dataUrl: string; imageRef?: string};
    expect(stored.dataUrl).toBe('');
    expect(stored.imageRef).toBeTruthy();
    expect(await keysOf('images')).toEqual([stored.imageRef]);

    resetStoreCaches();
    const loaded = await loadActiveDocumentChecked();
    expect(loaded.dropped).toBe(0);
    const img = loaded.document!.annotations.find(a => a.kind === 'image') as {dataUrl: string};
    expect(img.dataUrl).toBe(PNG);
  });

  it('la stessa immagine usata più volte occupa un solo Blob', async () => {
    await saveActiveDocumentLocal(makeDoc('a2', [image('i1', 0), image('i2', 1), image('i3', 2, PNG2)]));
    expect((await keysOf('images')).length).toBe(2);
  });

  it('modificare un\'altra pagina non riscrive immagini né pagine invariate', async () => {
    const doc = makeDoc('a3', [image('i1', 0), stroke('s1', 1)]);
    await saveActiveDocumentLocal(doc);
    const {counts, restore} = countPuts();
    await saveActiveDocumentLocal({...doc, annotations: [...doc.annotations, stroke('s2', 1)]});
    restore();
    expect(counts['images'] ?? 0).toBe(0);
    expect(counts['active_pages']).toBe(1);
  });

  it('un\'immagine il cui Blob manca viene scartata e segnalata', async () => {
    await saveActiveDocumentLocal(makeDoc('a4', [image('i1', 0), stroke('s1', 0)]));
    const db = await rawDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').clear();
      tx.oncomplete = () => resolve();
    });
    db.close();
    resetStoreCaches();
    const loaded = await loadActiveDocumentChecked();
    expect(loaded.dropped).toBe(1);
    expect(loaded.document!.annotations.map(a => a.id)).toEqual(['s1']);
  });

  it('dopo l\'eliminazione di un\'immagine la pulizia libera il Blob, ma non quelli in uso', async () => {
    const doc = makeDoc('a5', [image('i1', 0), image('i2', 1, PNG2)]);
    await saveActiveDocumentLocal(doc);
    expect((await keysOf('images')).length).toBe(2);
    await saveActiveDocumentLocal({...doc, annotations: [doc.annotations[1]]});
    expect(await collectUnusedImagesLocal()).toBe(1);
    expect((await keysOf('images')).length).toBe(1);
    // un'immagine eliminata e poi ripristinata (annulla) viene riscritta
    await saveActiveDocumentLocal(doc);
    resetStoreCaches();
    const loaded = await loadActiveDocumentChecked();
    expect(loaded.dropped).toBe(0);
    expect(loaded.document!.annotations).toHaveLength(2);
  });
});

describe('archivio incrementale', () => {
  it('riscrive solo le pagine cambiate e il PDF una volta sola', async () => {
    const doc = makeDoc('b1', [stroke('s0', 0), stroke('s1', 1), stroke('s2', 2)]);
    const {counts, restore} = countPuts();
    await saveArchiveBackupLocal(doc, false);
    expect(counts['archive_pages']).toBe(3);
    expect(counts['archive_pdf']).toBe(1);
    await saveArchiveBackupLocal({...doc, annotations: [...doc.annotations, stroke('s3', 1)]}, false);
    restore();
    expect(counts['archive_pages']).toBe(4); // 3 + una sola pagina modificata
    expect(counts['archive_pdf']).toBe(1);
  });

  it('gli snapshot non contengono il PDF e non lo duplicano', async () => {
    const doc = makeDoc('b2', [stroke('s0', 0)]);
    const {counts, restore} = countPuts();
    for (let i = 0; i < 5; i++) await saveArchiveBackupLocal(doc, true);
    restore();
    expect(counts['archive_pdf']).toBe(1);
    expect((await keysOf('archive_snapshots')).length).toBe(5);
    expect((await keysOf('archive_pdf')).length).toBe(1);
  });

  it('tiene al massimo 15 snapshot anche nei record', async () => {
    const doc = makeDoc('b3', [stroke('s0', 0)]);
    for (let i = 0; i < 20; i++) await saveArchiveBackupLocal(doc, true);
    expect((await keysOf('archive_snapshots')).length).toBe(15);
    expect((await getArchiveBackupLocal('b3'))!.snapshots).toHaveLength(15);
  });

  it('ricostruisce documento, immagini e PDF; lo snapshot conserva lo stato di allora', async () => {
    const doc = makeDoc('b4', [image('i1', 0), stroke('s0', 1)]);
    const first = await saveArchiveBackupLocal(doc, false);
    expect(first.snapshotCount).toBe(1);
    const later = {...doc, annotations: [...doc.annotations, stroke('s9', 2)]};
    await saveArchiveBackupLocal(later, false);

    const got = await getArchiveBackupLocal('b4');
    expect(got!.document.annotations.map(a => a.id).sort()).toEqual(['i1', 's0', 's9']);
    expect((got!.document.annotations.find(a => a.id === 'i1') as {dataUrl: string}).dataUrl).toBe(PNG);
    expect(await got!.document.pdfBlob!.text()).toContain('%PDF-1.4');

    const snapshot = await getArchiveSnapshotLocal('b4', got!.snapshots[0].snapshotId);
    expect(snapshot!.annotations.map(a => a.id).sort()).toEqual(['i1', 's0']);
    expect(snapshot!.pdfBlob).toBeDefined();
  });

  it('l\'elenco non carica i contenuti e riporta i conteggi', async () => {
    await saveArchiveBackupLocal(makeDoc('b5', [stroke('s0', 0), stroke('s1', 0)]), false);
    const list = await listArchiveBackupsLocal();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({id: 'b5', annotationCount: 2, pageCount: 3, hasPdf: true, snapshotCount: 1});
  });

  it('dopo il riavvio (cache vuote) non perde nulla e non duplica il PDF', async () => {
    const doc = makeDoc('b6', [stroke('s0', 0)]);
    await saveArchiveBackupLocal(doc, false);
    resetStoreCaches();
    const {counts, restore} = countPuts();
    await saveArchiveBackupLocal({...doc, annotations: [stroke('s0', 0), stroke('s1', 1)], pdfBlob: new Blob(['%PDF-1.4 contenuto di prova'])}, false);
    restore();
    expect(counts['archive_pdf'] ?? 0).toBe(0); // stessa dimensione: non riscritto
    expect((await getArchiveBackupLocal('b6'))!.document.annotations).toHaveLength(2);
  });

  it('la cancellazione rimuove tutto, immagini comprese', async () => {
    await saveArchiveBackupLocal(makeDoc('b7', [image('i1', 0), stroke('s0', 1)]), true);
    expect((await keysOf('images')).length).toBe(1);
    await deleteArchiveBackupLocal('b7');
    await collectUnusedImagesLocal();
    for (const store of ['archives', 'archive_pages', 'archive_pdf', 'archive_snapshots', 'images']) {
      expect(await keysOf(store)).toEqual([]);
    }
    expect(await getArchiveBackupLocal('b7')).toBeNull();
  });
});

describe('migrazione dei vecchi archivi', () => {
  async function seedLegacy(id: string) {
    await listArchiveBackupsLocal(); // crea il database
    const oldDoc = makeDoc(id, [image('i1', 0), stroke('s0', 1)]);
    const olderDoc = makeDoc(id, [stroke('s0', 1)]);
    const record = {
      id,
      document: oldDoc,
      snapshots: [
        {meta: {snapshotId: 'snapB', savedAt: 20, annotationCount: 2, pageCount: 3}, document: oldDoc},
        {meta: {snapshotId: 'snapA', savedAt: 10, annotationCount: 1, pageCount: 3}, document: olderDoc},
      ],
    };
    const db = await rawDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('archives', 'readwrite');
      tx.objectStore('archives').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return oldDoc;
  }

  it('un archivio vecchio resta leggibile senza essere convertito', async () => {
    await seedLegacy('c1');
    const list = await listArchiveBackupsLocal();
    expect(list[0]).toMatchObject({id: 'c1', annotationCount: 2, snapshotCount: 2, hasPdf: true});
    const got = await getArchiveBackupLocal('c1');
    expect(got!.document.annotations).toHaveLength(2);
    expect((await getArchiveSnapshotLocal('c1', 'snapA'))!.annotations).toHaveLength(1);
  });

  it('al primo salvataggio viene convertito: snapshot, immagini e PDF restano accessibili', async () => {
    const oldDoc = await seedLegacy('c2');
    const result = await saveArchiveBackupLocal({...oldDoc, annotations: [...oldDoc.annotations, stroke('s5', 2)]}, false);
    expect(result.snapshotCount).toBe(2);

    const rec = (await readAll<{incremental?: boolean; document?: unknown}>('archives'))[0];
    expect(rec.incremental).toBe(true);
    expect(rec.document).toBeUndefined();

    const got = await getArchiveBackupLocal('c2');
    expect(got!.document.annotations.map(a => a.id).sort()).toEqual(['i1', 's0', 's5']);
    expect(got!.snapshots.map(s => s.snapshotId)).toEqual(['snapB', 'snapA']);
    const snapB = await getArchiveSnapshotLocal('c2', 'snapB');
    expect((snapB!.annotations.find(a => a.kind === 'image') as {dataUrl: string}).dataUrl).toBe(PNG);
    expect(await snapB!.pdfBlob!.text()).toContain('%PDF-1.4');
    expect((await keysOf('images')).length).toBe(1);
  });
});
