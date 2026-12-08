import {IDBFactory} from 'fake-indexeddb';
import {describe, expect, it} from 'vitest';
import {
  loadActiveDocumentChecked,
  deleteArchiveBackupLocal,
  getArchiveBackupLocal,
  listArchiveBackupsLocal,
  loadActiveDocumentLocal,
  saveActiveDocumentLocal,
  saveArchiveBackupLocal,
} from '../src/utils/localDocStore';
import type {AnnotationItem, LessonDocument} from '../src/types/lesson';

const stroke = (id: string, pageIndex: number): AnnotationItem => ({
  id, kind: 'stroke', pageIndex, color: '#000', width: 2, createdAt: 1,
  isHighlighter: false, points: [{x: 0, y: 0}, {x: 5, y: 5}],
});

function makeDoc(id: string, annotations: AnnotationItem[]): LessonDocument {
  return {
    id, title: 'T', courseName: 'C', createdAt: 1, updatedAt: 1, pdfBase64: null,
    pdfBlob: new Blob(['%PDF-1.4 test'], {type: 'application/pdf'}),
    pages: [0, 1].map(index => ({index, width: 794, height: 1123, template: 'blank' as const})),
    annotations,
  };
}

describe('archivio sessione attiva', () => {
  it('salva e ricarica annotazioni e PDF', async () => {
    const doc = makeDoc('active-1', [stroke('a', 0), stroke('b', 1)]);
    await saveActiveDocumentLocal(doc);
    const loaded = await loadActiveDocumentLocal();
    expect(loaded?.id).toBe('active-1');
    expect(loaded?.annotations.map(a => a.id).sort()).toEqual(['a', 'b']);
    expect(loaded?.pdfBlob).toBeDefined();
  });

  it('aggiorna solo le pagine modificate e rimuove quelle svuotate', async () => {
    const first = makeDoc('active-2', [stroke('a', 0), stroke('b', 1)]);
    await saveActiveDocumentLocal(first);
    const second = {...first, annotations: [first.annotations[0], stroke('c', 0)]};
    await saveActiveDocumentLocal(second);
    const loaded = await loadActiveDocumentLocal();
    expect(loaded?.annotations.map(a => a.id).sort()).toEqual(['a', 'c']);
  });

  it('accorpa più richieste ravvicinate mantenendo l\'ultima versione', async () => {
    const base = makeDoc('active-3', [stroke('a', 0)]);
    const writes = [1, 2, 3].map(n => saveActiveDocumentLocal({...base, annotations: [...base.annotations, stroke(`n${n}`, 0)]}));
    await Promise.all(writes);
    const loaded = await loadActiveDocumentLocal();
    expect(loaded?.annotations.map(a => a.id).sort()).toEqual(['a', 'n3']);
  });
});

describe('recupero con validazione', () => {
  it('scarta le annotazioni danneggiate e tiene il resto', async () => {
    const broken = {id: 'rotto', kind: 'stroke', pageIndex: 0, color: '#000', width: 2, createdAt: 1, isHighlighter: false} as unknown as AnnotationItem;
    await saveActiveDocumentLocal(makeDoc('active-bad', [stroke('ok', 0), broken]));
    const result = await loadActiveDocumentChecked();
    expect(result.dropped).toBe(1);
    expect(result.document?.annotations.map(a => a.id)).toEqual(['ok']);
    expect(result.document?.pdfBlob).toBeDefined();
  });

  it('senza documento salvato restituisce null senza errori', async () => {
    (globalThis as {indexedDB: IDBFactory}).indexedDB = new IDBFactory();
    const result = await loadActiveDocumentChecked();
    expect(result).toEqual({document: null, dropped: 0});
  });
});

describe('archivio locale con snapshot', () => {
  it('crea archivio, snapshot e cancellazione', async () => {
    const doc = makeDoc('arch-1', [stroke('a', 0)]);
    await saveArchiveBackupLocal(doc, false);
    const res = await saveArchiveBackupLocal(doc, true);
    expect(res.snapshotCount).toBe(2);
    expect((await listArchiveBackupsLocal()).some(s => s.id === 'arch-1')).toBe(true);
    expect((await getArchiveBackupLocal('arch-1'))?.snapshots).toHaveLength(2);
    await deleteArchiveBackupLocal('arch-1');
    expect(await getArchiveBackupLocal('arch-1')).toBeNull();
  });

  it('mantiene al massimo 15 snapshot', async () => {
    const doc = makeDoc('arch-2', [stroke('a', 0)]);
    for (let i = 0; i < 20; i++) await saveArchiveBackupLocal(doc, true);
    expect((await getArchiveBackupLocal('arch-2'))?.snapshots).toHaveLength(15);
  });
});
