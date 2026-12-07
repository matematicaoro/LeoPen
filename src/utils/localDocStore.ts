import { sanitizeDocument } from './docValidation';
import type {
  LocalArchiveSummary,
  LocalSnapshotMeta,
  LessonDocument,
} from '../types/lesson';

interface StoredSnapshot {
  meta: LocalSnapshotMeta;
  document: LessonDocument;
}

interface StoredArchiveRecord {
  id: string;
  document: LessonDocument;
  snapshots: StoredSnapshot[];
}

interface ActiveDocRecord {
  key: 'current';
  document: LessonDocument;
  updatedAt: number;
}

const DB_NAME = 'aulamath_private_vault_v1';
const DB_VERSION = 2;
const STORE_ACTIVE = 'active_doc';
const STORE_ARCHIVES = 'archives';
const STORE_PAGES = 'active_pages';
const STORE_PDF = 'active_pdf';
let queue: Promise<void> = Promise.resolve();
let archiveQueue: Promise<unknown> = Promise.resolve();
let lastDoc: LessonDocument | null = null;
let pendingActive: {doc: LessonDocument; resolve: (() => void)[]; reject: ((e: unknown) => void)[]} | null = null;
let draining = false;
const MAX_SNAPSHOTS = 15;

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
      if (!db.objectStoreNames.contains(STORE_ACTIVE)) {
        db.createObjectStore(STORE_ACTIVE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_ARCHIVES)) {
        db.createObjectStore(STORE_ARCHIVES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Errore apertura IndexedDB'));
  });
}

export function saveActiveDocumentLocal(doc: LessonDocument): Promise<void> {
  return new Promise((resolve, reject) => {
    if (pendingActive) { pendingActive.doc = doc; pendingActive.resolve.push(resolve); pendingActive.reject.push(reject); }
    else pendingActive = {doc, resolve:[resolve], reject:[reject]};
    if (!draining) void drainActive();
  });
}
async function drainActive() {
  draining = true;
  try {
    while (pendingActive) {
      const batch = pendingActive; pendingActive = null;
      try { await writeActive(batch.doc); batch.resolve.forEach(fn => fn()); }
      catch (error) { batch.reject.forEach(fn => fn(error)); }
    }
  } finally { draining = false; }
}
async function writeActive(doc: LessonDocument): Promise<void> {
  const job = queue.catch(() => {}).then(async () => {
    const db = await openVaultDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_ACTIVE, STORE_PAGES, STORE_PDF], 'readwrite');
        const pages = tx.objectStore(STORE_PAGES);
        const pdf = tx.objectStore(STORE_PDF);
        const previous = lastDoc?.id === doc.id ? lastDoc : null;
        if (!previous) { pages.clear(); pdf.clear(); }
        if (!previous || previous.pdfBlob !== doc.pdfBlob || previous.pdfBase64 !== doc.pdfBase64) {
          if (doc.pdfBlob) pdf.put(doc.pdfBlob, 'current');
          else pdf.delete('current');
        }
        const group = (d: LessonDocument) => {
          const map = new Map<number, LessonDocument['annotations']>();
          for (const a of d.annotations) { if (!map.has(a.pageIndex)) map.set(a.pageIndex, []); map.get(a.pageIndex)!.push(a); }
          return map;
        };
        const before = previous ? group(previous) : new Map<number, LessonDocument['annotations']>();
        const after = group(doc);
        for (const [i, items] of after) {
          const old = before.get(i);
          if (!old || old.length !== items.length || items.some((a,j) => a !== old[j])) pages.put(items, i);
        }
        for (const i of before.keys()) if (!after.has(i)) pages.delete(i);
        tx.objectStore(STORE_ACTIVE).put({key:'current', document:{...doc, pdfBlob:undefined, annotations:[]}, updatedAt:Date.now(), incremental:true});
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Salvataggio interrotto'));
      });
      lastDoc = doc;
    } finally { db.close(); }
  });
  queue = job;
  return job;
}

export async function loadActiveDocumentLocal(): Promise<LessonDocument | null> {
  const db = await openVaultDb();
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction([STORE_ACTIVE, STORE_PAGES, STORE_PDF], 'readonly');
      const a = tx.objectStore(STORE_ACTIVE).get('current');
      const p = tx.objectStore(STORE_PAGES).getAll();
      const f = tx.objectStore(STORE_PDF).get('current');
      tx.oncomplete = () => {
        const r = a.result;
        resolve(!r?.document ? null : r.incremental ? {...r.document, annotations:p.result.flat(), pdfBlob:f.result} : r.document);
      };
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export interface CheckedActiveDocument {
  document: LessonDocument | null;
  /** Annotazioni danneggiate scartate durante il recupero. */
  dropped: number;
  /** Motivo per cui il documento non è recuperabile. */
  problem?: string;
}

/** Come loadActiveDocumentLocal, ma valida il contenuto e scarta solo le parti danneggiate. */
export async function loadActiveDocumentChecked(): Promise<CheckedActiveDocument> {
  const raw = await loadActiveDocumentLocal();
  if (!raw) return { document: null, dropped: 0 };
  const result = sanitizeDocument(raw);
  if (!result.document) return result;
  return { ...result, document: { ...result.document, pdfBlob: raw.pdfBlob, pdfBase64: raw.pdfBase64 ?? null } };
}

export function saveArchiveBackupLocal(doc: LessonDocument, createSnapshot = false): Promise<{updatedAt:number; snapshotCount:number}> {
  const job = archiveQueue.catch(() => {}).then(() => writeArchiveBackup(doc, createSnapshot));
  archiveQueue = job;
  return job;
}

async function writeArchiveBackup(
  doc: LessonDocument,
  createSnapshot = false
): Promise<{ updatedAt: number; snapshotCount: number }> {
  const db = await openVaultDb();
  try {
    const existing = await new Promise<StoredArchiveRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readonly');
      const store = tx.objectStore(STORE_ARCHIVES);
      const req = store.get(doc.id);
      req.onsuccess = () => resolve(req.result as StoredArchiveRecord | undefined);
      req.onerror = () => reject(req.error);
    });

    const snapshots: StoredSnapshot[] = existing?.snapshots ? [...existing.snapshots] : [];
    const now = Date.now();
    const updatedDoc: LessonDocument = { ...doc, updatedAt: now };

    if (createSnapshot || snapshots.length === 0) {
      const snapshotId = `${now}_${Math.random().toString(36).slice(2, 7)}`;
      snapshots.unshift({
        meta: {
          snapshotId,
          savedAt: now,
          annotationCount: updatedDoc.annotations.length,
          pageCount: updatedDoc.pages.length,
        },
        document: updatedDoc,
      });
      if (snapshots.length > MAX_SNAPSHOTS) {
        snapshots.splice(MAX_SNAPSHOTS);
      }
    }

    const nextRecord: StoredArchiveRecord = {
      id: doc.id,
      document: updatedDoc,
      snapshots,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readwrite');
      const store = tx.objectStore(STORE_ARCHIVES);
      store.put(nextRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return { updatedAt: now, snapshotCount: snapshots.length };
  } finally {
    db.close();
  }
}

export async function listArchiveBackupsLocal(): Promise<LocalArchiveSummary[]> {
  try {
    const db = await openVaultDb();
    const records = await new Promise<StoredArchiveRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readonly');
      const store = tx.objectStore(STORE_ARCHIVES);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredArchiveRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    return records
      .filter((r) => Boolean(r?.document))
      .map((r) => ({
        id: r.document.id,
        title: r.document.title,
        courseName: r.document.courseName,
        pageCount: r.document.pages.length,
        annotationCount: r.document.annotations.length,
        updatedAt: r.document.updatedAt,
        createdAt: r.document.createdAt,
        hasPdf: Boolean(r.document.pdfBlob || r.document.pdfBase64),
        snapshotCount: r.snapshots?.length ?? 0,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getArchiveBackupLocal(
  id: string
): Promise<{ document: LessonDocument; snapshots: LocalSnapshotMeta[] } | null> {
  try {
    const db = await openVaultDb();
    const record = await new Promise<StoredArchiveRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readonly');
      const store = tx.objectStore(STORE_ARCHIVES);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as StoredArchiveRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record?.document) return null;
    return {
      document: record.document,
      snapshots: (record.snapshots || []).map((s) => s.meta),
    };
  } catch {
    return null;
  }
}

export async function getArchiveSnapshotLocal(
  docId: string,
  snapshotId: string
): Promise<LessonDocument | null> {
  try {
    const db = await openVaultDb();
    const record = await new Promise<StoredArchiveRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readonly');
      const store = tx.objectStore(STORE_ARCHIVES);
      const req = store.get(docId);
      req.onsuccess = () => resolve(req.result as StoredArchiveRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const found = record?.snapshots?.find((s) => s.meta.snapshotId === snapshotId);
    return found?.document ?? null;
  } catch {
    return null;
  }
}

export function deleteArchiveBackupLocal(id: string): Promise<void> {
  const job = archiveQueue.catch(() => {}).then(() => deleteArchiveRecord(id));
  archiveQueue = job;
  return job;
}
async function deleteArchiveRecord(id: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ARCHIVES, 'readwrite');
      const store = tx.objectStore(STORE_ARCHIVES);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore errors
  }
}
