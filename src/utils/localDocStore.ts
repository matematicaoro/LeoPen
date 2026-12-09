import { sanitizeDocument } from './docValidation';
import { dataUrlToBlob, hydrateImages, prepareImagesForStorage, referencedImageHashes } from './imageStore';
import type {
  AnnotationItem,
  LocalArchiveSummary,
  LocalSnapshotMeta,
  LessonDocument,
} from '../types/lesson';

/*
 * Archivio locale (IndexedDB).
 *
 * Sessione attiva:  active_doc (guscio del documento) + active_pages (annotazioni per pagina) + active_pdf.
 * Archivio:         archives (metadati) + archive_pages (annotazioni per pagina) + archive_pdf (un PDF per documento)
 *                   + archive_snapshots (annotazioni per pagina di ogni snapshot, senza PDF).
 * Immagini:         images (Blob indicizzati dall'hash del contenuto, condivisi da sessione, archivio e snapshot).
 *
 * Ogni scrittura riscrive solo le pagine cambiate. I vecchi archivi (un unico record con documento e snapshot
 * completi, PDF compreso) restano leggibili e vengono convertiti al primo salvataggio.
 */

type DocShell = Omit<LessonDocument, 'annotations' | 'pdfBlob'>;

interface ArchiveMetaRecord {
  id: string;
  incremental: true;
  shell: DocShell;
  hasPdf: boolean;
  annotationCount: number;
  snapshots: LocalSnapshotMeta[];
}

interface LegacyArchiveRecord {
  id: string;
  document: LessonDocument;
  snapshots: { meta: LocalSnapshotMeta; document: LessonDocument }[];
}

interface SnapshotRecord {
  key: string;
  docId: string;
  snapshotId: string;
  shell: DocShell;
  pages: [number, AnnotationItem[]][];
}

const DB_NAME = 'aulamath_private_vault_v1';
const DB_VERSION = 3;
const STORE_ACTIVE = 'active_doc';
const STORE_ARCHIVES = 'archives';
const STORE_PAGES = 'active_pages';
const STORE_PDF = 'active_pdf';
const STORE_IMAGES = 'images';
const STORE_ARCHIVE_PAGES = 'archive_pages';
const STORE_ARCHIVE_PDF = 'archive_pdf';
const STORE_ARCHIVE_SNAPSHOTS = 'archive_snapshots';
const MAX_SNAPSHOTS = 15;
const GC_DELAY_MS = 15_000;

// Tutte le scritture passano da una sola coda: la pulizia delle immagini non può mai incrociarsi con un salvataggio.
let jobQueue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = jobQueue.catch(() => {}).then(job);
  jobQueue = run;
  return run;
}

let lastDoc: LessonDocument | null = null;
let pendingActive: { doc: LessonDocument; resolve: (() => void)[]; reject: ((e: unknown) => void)[] } | null = null;
let draining = false;
const knownHashes = new Set<string>();
let knownPrimed = false;
const archiveState = new Map<string, { pages: Map<number, AnnotationItem[]>; pdfSource: Blob | string | null | undefined }>();
let gcTimer: ReturnType<typeof setTimeout> | null = null;

/** Azzera le cache in memoria (test, o dopo la cancellazione del database). Non tocca i dati salvati. */
export function resetStoreCaches(): void {
  lastDoc = null;
  pendingActive = null;
  knownHashes.clear();
  knownPrimed = false;
  archiveState.clear();
  if (gcTimer) { clearTimeout(gcTimer); gcTimer = null; }
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PAGES)) db.createObjectStore(STORE_PAGES);
      if (!db.objectStoreNames.contains(STORE_PDF)) db.createObjectStore(STORE_PDF);
      if (!db.objectStoreNames.contains(STORE_ACTIVE)) db.createObjectStore(STORE_ACTIVE, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(STORE_ARCHIVES)) db.createObjectStore(STORE_ARCHIVES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_IMAGES)) db.createObjectStore(STORE_IMAGES);
      if (!db.objectStoreNames.contains(STORE_ARCHIVE_PAGES)) db.createObjectStore(STORE_ARCHIVE_PAGES);
      if (!db.objectStoreNames.contains(STORE_ARCHIVE_PDF)) db.createObjectStore(STORE_ARCHIVE_PDF);
      if (!db.objectStoreNames.contains(STORE_ARCHIVE_SNAPSHOTS)) db.createObjectStore(STORE_ARCHIVE_SNAPSHOTS, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Errore apertura IndexedDB'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Salvataggio interrotto'));
  });
}

const pageKey = (docId: string, pageIndex: number) => `${docId}|${String(pageIndex).padStart(6, '0')}`;
const docRange = (docId: string) => IDBKeyRange.bound(`${docId}|`, `${docId}|\uffff`);
const snapshotKey = (docId: string, snapshotId: string) => `${docId}|${snapshotId}`;

function groupByPage(annotations: AnnotationItem[]): Map<number, AnnotationItem[]> {
  const map = new Map<number, AnnotationItem[]>();
  for (const a of annotations) {
    if (!map.has(a.pageIndex)) map.set(a.pageIndex, []);
    map.get(a.pageIndex)!.push(a);
  }
  return map;
}

function changedPages(before: Map<number, AnnotationItem[]>, after: Map<number, AnnotationItem[]>) {
  const changed: number[] = [];
  for (const [i, items] of after) {
    const old = before.get(i);
    if (!old || old.length !== items.length || items.some((a, j) => a !== old[j])) changed.push(i);
  }
  const removed = [...before.keys()].filter((i) => !after.has(i));
  return { changed, removed };
}

async function primeKnownHashes(db: IDBDatabase): Promise<void> {
  if (knownPrimed) return;
  const keys = await request(db.transaction(STORE_IMAGES, 'readonly').objectStore(STORE_IMAGES).getAllKeys());
  keys.forEach((k) => knownHashes.add(String(k)));
  knownPrimed = true;
}

function makeBlobReader(db: IDBDatabase) {
  return async (hash: string): Promise<Blob | undefined> =>
    (await request(db.transaction(STORE_IMAGES, 'readonly').objectStore(STORE_IMAGES).get(hash))) as Blob | undefined;
}

function toShell(doc: LessonDocument): DocShell {
  const { annotations: _annotations, pdfBlob: _pdfBlob, ...rest } = doc;
  void _annotations; void _pdfBlob;
  return { ...rest, pdfBase64: null };
}

function pdfBlobOf(doc: LessonDocument): Blob | undefined {
  if (doc.pdfBlob) return doc.pdfBlob;
  if (doc.pdfBase64) return dataUrlToBlob(`data:application/pdf;base64,${doc.pdfBase64}`);
  return undefined;
}

// ---------------------------------------------------------------- Sessione attiva

export function saveActiveDocumentLocal(doc: LessonDocument): Promise<void> {
  return new Promise((resolve, reject) => {
    if (pendingActive) { pendingActive.doc = doc; pendingActive.resolve.push(resolve); pendingActive.reject.push(reject); }
    else pendingActive = { doc, resolve: [resolve], reject: [reject] };
    if (!draining) void drainActive();
  });
}

async function drainActive() {
  draining = true;
  try {
    while (pendingActive) {
      const batch = pendingActive; pendingActive = null;
      try { await writeActive(batch.doc); batch.resolve.forEach((fn) => fn()); }
      catch (error) { batch.reject.forEach((fn) => fn(error)); }
    }
  } finally { draining = false; }
}

function writeActive(doc: LessonDocument): Promise<void> {
  return enqueue(async () => {
    const db = await openVaultDb();
    try {
      await primeKnownHashes(db);
      const previous = lastDoc?.id === doc.id ? lastDoc : null;
      const before = previous ? groupByPage(previous.annotations) : new Map<number, AnnotationItem[]>();
      const after = groupByPage(doc.annotations);
      const { changed, removed } = changedPages(before, after);
      const toWrite = previous ? changed : [...after.keys()];

      const newBlobs = new Map<string, Blob>();
      const storedPages = new Map<number, AnnotationItem[]>();
      for (const i of toWrite) {
        storedPages.set(i, (await prepareImagesForStorage(after.get(i)!, (h) => knownHashes.has(h), newBlobs)).stored);
      }

      const pdfChanged = !previous || previous.pdfBlob !== doc.pdfBlob || previous.pdfBase64 !== doc.pdfBase64;
      const tx = db.transaction([STORE_ACTIVE, STORE_PAGES, STORE_PDF, STORE_IMAGES], 'readwrite');
      const done = transactionDone(tx);
      const pages = tx.objectStore(STORE_PAGES);
      const pdf = tx.objectStore(STORE_PDF);
      if (!previous) { pages.clear(); pdf.clear(); }
      if (pdfChanged) {
        const blob = pdfBlobOf(doc);
        if (blob) pdf.put(blob, 'current'); else pdf.delete('current');
      }
      const images = tx.objectStore(STORE_IMAGES);
      for (const [hash, blob] of newBlobs) images.put(blob, hash);
      for (const [i, items] of storedPages) pages.put(items, i);
      for (const i of removed) pages.delete(i);
      tx.objectStore(STORE_ACTIVE).put({
        key: 'current',
        document: { ...doc, pdfBlob: undefined, pdfBase64: null, annotations: [] },
        updatedAt: Date.now(),
        incremental: true,
      });
      await done;

      newBlobs.forEach((_, hash) => knownHashes.add(hash));
      lastDoc = doc;
      if (!previous || removed.length > 0) requestImageCleanup();
    } finally { db.close(); }
  });
}

async function loadActiveRaw(): Promise<{ document: LessonDocument | null; missingImages: number }> {
  const db = await openVaultDb();
  try {
    const tx = db.transaction([STORE_ACTIVE, STORE_PAGES, STORE_PDF], 'readonly');
    const rec = request(tx.objectStore(STORE_ACTIVE).get('current'));
    const pages = request(tx.objectStore(STORE_PAGES).getAll());
    const pdf = request(tx.objectStore(STORE_PDF).get('current'));
    const [record, pageArrays, pdfBlob] = await Promise.all([rec, pages, pdf]);
    if (!record?.document) return { document: null, missingImages: 0 };
    if (!record.incremental) return { document: record.document as LessonDocument, missingImages: 0 };
    const flat = (pageArrays as AnnotationItem[][]).flat();
    const hydrated = await hydrateImages(flat, makeBlobReader(db));
    return {
      document: { ...record.document, annotations: hydrated.annotations, pdfBlob: pdfBlob as Blob | undefined },
      missingImages: hydrated.missing,
    };
  } finally { db.close(); }
}

export async function loadActiveDocumentLocal(): Promise<LessonDocument | null> {
  return (await loadActiveRaw()).document;
}

export interface CheckedActiveDocument {
  document: LessonDocument | null;
  /** Annotazioni danneggiate o con immagine mancante, scartate durante il recupero. */
  dropped: number;
  /** Motivo per cui il documento non è recuperabile. */
  problem?: string;
}

/** Come loadActiveDocumentLocal, ma valida il contenuto e scarta solo le parti danneggiate. */
export async function loadActiveDocumentChecked(): Promise<CheckedActiveDocument> {
  const { document: raw, missingImages } = await loadActiveRaw();
  if (!raw) return { document: null, dropped: 0 };
  const result = sanitizeDocument(raw);
  if (!result.document) return result;
  return {
    ...result,
    dropped: result.dropped + missingImages,
    document: { ...result.document, pdfBlob: raw.pdfBlob, pdfBase64: raw.pdfBase64 ?? null },
  };
}

// ---------------------------------------------------------------- Archivio e snapshot

const isMetaRecord = (r: unknown): r is ArchiveMetaRecord => Boolean(r && (r as ArchiveMetaRecord).incremental === true);
const isLegacyRecord = (r: unknown): r is LegacyArchiveRecord =>
  Boolean(r && !(r as ArchiveMetaRecord).incremental && (r as LegacyArchiveRecord).document);

export function saveArchiveBackupLocal(
  doc: LessonDocument,
  createSnapshot = false
): Promise<{ updatedAt: number; snapshotCount: number }> {
  return enqueue(() => writeArchiveBackup(doc, createSnapshot));
}

async function writeArchiveBackup(
  doc: LessonDocument,
  createSnapshot: boolean
): Promise<{ updatedAt: number; snapshotCount: number }> {
  const db = await openVaultDb();
  try {
    await primeKnownHashes(db);
    const now = Date.now();
    const updatedDoc: LessonDocument = { ...doc, updatedAt: now };

    const readTx = db.transaction([STORE_ARCHIVES, STORE_ARCHIVE_PDF], 'readonly');
    const existingReq = request(readTx.objectStore(STORE_ARCHIVES).get(doc.id));
    const storedPdfReq = request(readTx.objectStore(STORE_ARCHIVE_PDF).get(doc.id));
    const existing = (await existingReq) as ArchiveMetaRecord | LegacyArchiveRecord | undefined;
    const storedPdf = (await storedPdfReq) as Blob | undefined;

    const meta = isMetaRecord(existing) ? existing : null;
    const legacy = isLegacyRecord(existing) ? existing : null;
    const state = archiveState.get(doc.id);
    const incremental = Boolean(meta && state);

    const after = groupByPage(updatedDoc.annotations);
    const { changed, removed } = incremental ? changedPages(state!.pages, after) : { changed: [...after.keys()], removed: [] as number[] };

    const existingMetas: LocalSnapshotMeta[] = meta ? meta.snapshots : legacy ? legacy.snapshots.map((s) => s.meta) : [];
    const needSnapshot = createSnapshot || existingMetas.length === 0;

    const newBlobs = new Map<string, Blob>();
    const known = (h: string) => knownHashes.has(h);
    const strip = async (items: AnnotationItem[]) => (await prepareImagesForStorage(items, known, newBlobs)).stored;

    const storedPages = new Map<number, AnnotationItem[]>();
    for (const i of needSnapshot ? [...after.keys()] : changed) storedPages.set(i, await strip(after.get(i)!));

    // Conversione dei vecchi snapshot (documenti completi) nel formato per pagine
    const migratedSnapshots: SnapshotRecord[] = [];
    if (legacy) {
      for (const s of legacy.snapshots) {
        const pages: [number, AnnotationItem[]][] = [];
        for (const [i, items] of groupByPage(s.document.annotations)) pages.push([i, await strip(items)]);
        migratedSnapshots.push({ key: snapshotKey(doc.id, s.meta.snapshotId), docId: doc.id, snapshotId: s.meta.snapshotId, shell: toShell(s.document), pages });
      }
    }

    const pdfSource = doc.pdfBlob ?? doc.pdfBase64 ?? null;
    const pdfBlob = pdfBlobOf(doc);
    const writePdf = Boolean(pdfBlob) && (!state || state.pdfSource !== pdfSource) && (!storedPdf || storedPdf.size !== pdfBlob!.size);

    const snapshots = [...existingMetas];
    let newSnapshot: SnapshotRecord | null = null;
    if (needSnapshot) {
      const snapshotId = `${now}_${Math.random().toString(36).slice(2, 7)}`;
      snapshots.unshift({ snapshotId, savedAt: now, annotationCount: updatedDoc.annotations.length, pageCount: updatedDoc.pages.length });
      newSnapshot = {
        key: snapshotKey(doc.id, snapshotId),
        docId: doc.id,
        snapshotId,
        shell: toShell(updatedDoc),
        pages: [...after.keys()].map((i) => [i, storedPages.get(i)!] as [number, AnnotationItem[]]),
      };
    }
    const dropped = snapshots.length > MAX_SNAPSHOTS ? snapshots.splice(MAX_SNAPSHOTS) : [];

    const record: ArchiveMetaRecord = {
      id: doc.id,
      incremental: true,
      shell: toShell(updatedDoc),
      hasPdf: Boolean(pdfBlob),
      annotationCount: updatedDoc.annotations.length,
      snapshots,
    };

    const tx = db.transaction(
      [STORE_ARCHIVES, STORE_ARCHIVE_PAGES, STORE_ARCHIVE_PDF, STORE_ARCHIVE_SNAPSHOTS, STORE_IMAGES],
      'readwrite'
    );
    const done = transactionDone(tx);
    const pages = tx.objectStore(STORE_ARCHIVE_PAGES);
    if (!incremental) pages.delete(docRange(doc.id));
    for (const i of changed) pages.put(storedPages.get(i)!, pageKey(doc.id, i));
    for (const i of removed) pages.delete(pageKey(doc.id, i));
    if (writePdf && pdfBlob) tx.objectStore(STORE_ARCHIVE_PDF).put(pdfBlob, doc.id);
    else if (!pdfBlob && storedPdf) tx.objectStore(STORE_ARCHIVE_PDF).delete(doc.id);
    const images = tx.objectStore(STORE_IMAGES);
    for (const [hash, blob] of newBlobs) images.put(blob, hash);
    const snapStore = tx.objectStore(STORE_ARCHIVE_SNAPSHOTS);
    for (const s of migratedSnapshots) snapStore.put(s);
    if (newSnapshot) snapStore.put(newSnapshot);
    for (const s of dropped) snapStore.delete(snapshotKey(doc.id, s.snapshotId));
    tx.objectStore(STORE_ARCHIVES).put(record);
    await done;

    newBlobs.forEach((_, hash) => knownHashes.add(hash));
    archiveState.set(doc.id, { pages: after, pdfSource });
    if (legacy || dropped.length > 0 || removed.length > 0 || !incremental) requestImageCleanup();
    return { updatedAt: now, snapshotCount: snapshots.length };
  } finally {
    db.close();
  }
}

function summaryOf(record: ArchiveMetaRecord | LegacyArchiveRecord): LocalArchiveSummary | null {
  if (isMetaRecord(record)) {
    return {
      id: record.id,
      title: record.shell.title,
      courseName: record.shell.courseName,
      pageCount: record.shell.pages.length,
      annotationCount: record.annotationCount,
      updatedAt: record.shell.updatedAt,
      createdAt: record.shell.createdAt,
      hasPdf: record.hasPdf,
      snapshotCount: record.snapshots.length,
    };
  }
  if (!record?.document) return null;
  const d = record.document;
  return {
    id: d.id,
    title: d.title,
    courseName: d.courseName,
    pageCount: d.pages.length,
    annotationCount: d.annotations.length,
    updatedAt: d.updatedAt,
    createdAt: d.createdAt,
    hasPdf: Boolean(d.pdfBlob || d.pdfBase64),
    snapshotCount: record.snapshots?.length ?? 0,
  };
}

export async function listArchiveBackupsLocal(): Promise<LocalArchiveSummary[]> {
  try {
    const db = await openVaultDb();
    try {
      const records = (await request(db.transaction(STORE_ARCHIVES, 'readonly').objectStore(STORE_ARCHIVES).getAll())) as (ArchiveMetaRecord | LegacyArchiveRecord)[];
      return records
        .map(summaryOf)
        .filter((s): s is LocalArchiveSummary => s !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } finally { db.close(); }
  } catch {
    return [];
  }
}

async function assembleDocument(
  db: IDBDatabase,
  shell: DocShell,
  pageArrays: AnnotationItem[][],
  pdf: Blob | undefined
): Promise<LessonDocument> {
  const hydrated = await hydrateImages(pageArrays.flat(), makeBlobReader(db));
  return { ...shell, annotations: hydrated.annotations, pdfBlob: pdf, pdfBase64: null };
}

export async function getArchiveBackupLocal(
  id: string
): Promise<{ document: LessonDocument; snapshots: LocalSnapshotMeta[] } | null> {
  try {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_ARCHIVES, STORE_ARCHIVE_PAGES, STORE_ARCHIVE_PDF], 'readonly');
      const recordReq = request(tx.objectStore(STORE_ARCHIVES).get(id));
      const pagesReq = request(tx.objectStore(STORE_ARCHIVE_PAGES).getAll(docRange(id)));
      const pdfReq = request(tx.objectStore(STORE_ARCHIVE_PDF).get(id));
      const [record, pageArrays, pdf] = await Promise.all([recordReq, pagesReq, pdfReq]);
      if (isMetaRecord(record)) {
        return {
          document: await assembleDocument(db, record.shell, pageArrays as AnnotationItem[][], pdf as Blob | undefined),
          snapshots: record.snapshots,
        };
      }
      if (isLegacyRecord(record)) {
        return { document: record.document, snapshots: (record.snapshots || []).map((s) => s.meta) };
      }
      return null;
    } finally { db.close(); }
  } catch {
    return null;
  }
}

export async function getArchiveSnapshotLocal(docId: string, snapshotId: string): Promise<LessonDocument | null> {
  try {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_ARCHIVES, STORE_ARCHIVE_SNAPSHOTS, STORE_ARCHIVE_PDF], 'readonly');
      const recordReq = request(tx.objectStore(STORE_ARCHIVES).get(docId));
      const snapReq = request(tx.objectStore(STORE_ARCHIVE_SNAPSHOTS).get(snapshotKey(docId, snapshotId)));
      const pdfReq = request(tx.objectStore(STORE_ARCHIVE_PDF).get(docId));
      const [record, snap, pdf] = await Promise.all([recordReq, snapReq, pdfReq]);
      if (isLegacyRecord(record)) {
        return record.snapshots?.find((s) => s.meta.snapshotId === snapshotId)?.document ?? null;
      }
      if (!snap) return null;
      const snapshot = snap as SnapshotRecord;
      return await assembleDocument(db, snapshot.shell, snapshot.pages.map(([, items]) => items), pdf as Blob | undefined);
    } finally { db.close(); }
  } catch {
    return null;
  }
}

export function deleteArchiveBackupLocal(id: string): Promise<void> {
  return enqueue(async () => {
    try {
      const db = await openVaultDb();
      try {
        const tx = db.transaction([STORE_ARCHIVES, STORE_ARCHIVE_PAGES, STORE_ARCHIVE_PDF, STORE_ARCHIVE_SNAPSHOTS], 'readwrite');
        const done = transactionDone(tx);
        tx.objectStore(STORE_ARCHIVES).delete(id);
        tx.objectStore(STORE_ARCHIVE_PAGES).delete(docRange(id));
        tx.objectStore(STORE_ARCHIVE_PDF).delete(id);
        tx.objectStore(STORE_ARCHIVE_SNAPSHOTS).delete(docRange(id));
        await done;
        archiveState.delete(id);
        requestImageCleanup();
      } finally { db.close(); }
    } catch {
      // come prima: un errore di cancellazione non blocca l'interfaccia
    }
  });
}

// ---------------------------------------------------------------- Pulizia immagini non più usate

/**
 * Elimina i Blob non più indicati da nessuna pagina, archivio o snapshot. Legge i riferimenti e cancella
 * in un'unica transazione, ed è in coda insieme ai salvataggi: nessun salvataggio può nel frattempo
 * riferirsi a un'immagine che sta per essere eliminata.
 */
export function collectUnusedImagesLocal(): Promise<number> {
  return enqueue(async () => {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_IMAGES, STORE_PAGES, STORE_ARCHIVE_PAGES, STORE_ARCHIVE_SNAPSHOTS], 'readwrite');
      const done = transactionDone(tx);
      const images = tx.objectStore(STORE_IMAGES);
      const reqs = [
        images.getAllKeys(),
        tx.objectStore(STORE_PAGES).getAll(),
        tx.objectStore(STORE_ARCHIVE_PAGES).getAll(),
        tx.objectStore(STORE_ARCHIVE_SNAPSHOTS).getAll(),
      ] as IDBRequest<unknown[]>[];
      let pending = reqs.length;
      let deleted = 0;
      reqs.forEach((r) => {
        r.onsuccess = () => {
          if (--pending > 0) return;
          const refs = new Set<string>();
          for (const arr of [...(reqs[1].result as AnnotationItem[][]), ...(reqs[2].result as AnnotationItem[][])]) {
            referencedImageHashes(arr).forEach((h) => refs.add(h));
          }
          for (const snap of reqs[3].result as SnapshotRecord[]) {
            for (const [, items] of snap.pages) referencedImageHashes(items).forEach((h) => refs.add(h));
          }
          for (const key of reqs[0].result) {
            if (!refs.has(String(key))) { images.delete(key as IDBValidKey); knownHashes.delete(String(key)); deleted++; }
          }
        };
      });
      await done;
      return deleted;
    } finally { db.close(); }
  });
}

function requestImageCleanup(): void {
  if (gcTimer) return;
  gcTimer = setTimeout(() => {
    gcTimer = null;
    void collectUnusedImagesLocal().catch((error) => console.error('Leo Pen: pulizia immagini', error));
  }, GC_DELAY_MS);
  (gcTimer as unknown as { unref?: () => void }).unref?.();
}
