import { buildProjectBlob } from './projectFile';
import type { LessonDocument } from '../types/lesson';

export interface BackupWritable {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
  abort?: () => Promise<void>;
}
export interface BackupFileHandle {
  name: string;
  getFile: () => Promise<{ size: number; lastModified: number }>;
  createWritable: () => Promise<BackupWritable>;
}
export interface BackupDirHandle {
  name: string;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<BackupFileHandle>;
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export const BACKUP_INTERVAL_MS = 5 * 60 * 1000;
export const BACKUP_STALE_MS = 30 * 60 * 1000;

export function isAutoBackupSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

// ---- Memorizzazione della cartella scelta (handle in IndexedDB, separato dall'archivio documenti) ----
const DB_NAME = 'leopen_backup_folder_v1';
const STORE = 'folder';
const KEY = 'dir';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB non disponibile')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Errore apertura IndexedDB'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveBackupFolder(handle: BackupDirHandle): Promise<void> {
  await withStore('readwrite', (s) => s.put(handle, KEY));
}
export async function loadBackupFolder(): Promise<BackupDirHandle | null> {
  try {
    const handle = (await withStore('readonly', (s) => s.get(KEY))) as BackupDirHandle | undefined;
    return handle && typeof handle.getFileHandle === 'function' ? handle : null;
  } catch {
    return null;
  }
}
export async function clearBackupFolder(): Promise<void> {
  try { await withStore('readwrite', (s) => s.delete(KEY)); } catch { /* ignora */ }
}

export async function chooseBackupFolder(): Promise<BackupDirHandle> {
  const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<BackupDirHandle> }).showDirectoryPicker;
  const handle = await picker.call(window, { id: 'leopen-backup', mode: 'readwrite' });
  await saveBackupFolder(handle);
  return handle;
}

export type BackupPermission = 'granted' | 'prompt' | 'denied';

/** Senza `request` non mostra nulla all'utente; con `request` serve un gesto (clic). */
export async function checkBackupPermission(dir: BackupDirHandle, request = false): Promise<BackupPermission> {
  try {
    const desc = { mode: 'readwrite' as const };
    let state = (await dir.queryPermission?.(desc)) ?? 'granted';
    if (state === 'prompt' && request && dir.requestPermission) state = await dir.requestPermission(desc);
    return state;
  } catch {
    return 'denied';
  }
}

// ---- Scrittura ----
export function backupBaseName(doc: Pick<LessonDocument, 'title' | 'id'>): string {
  const title = (doc.title || 'lezione').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'lezione';
  const short = doc.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'doc';
  return `${title} - ${short}`;
}

async function slotAge(dir: BackupDirHandle, name: string): Promise<number> {
  try {
    return (await (await dir.getFileHandle(name, { create: false })).getFile()).lastModified;
  } catch {
    return -1; // assente: va riempito per primo
  }
}

export interface BackupResult { fileName: string; at: number; bytes: number }

/**
 * Scrive il progetto in una cartella usando due copie a rotazione: ogni volta viene riscritta la più vecchia,
 * così una scrittura interrotta o danneggiata non distrugge mai l'unica copia buona. Dopo la scrittura
 * controlla che la dimensione del file corrisponda.
 */
export async function writeBackupToFolder(dir: BackupDirHandle, doc: LessonDocument): Promise<BackupResult> {
  const base = backupBaseName(doc);
  const names = [`${base} (copia 1).leopen`, `${base} (copia 2).leopen`];
  const ages = await Promise.all(names.map((n) => slotAge(dir, n)));
  const fileName = names[ages[0] <= ages[1] ? 0 : 1];

  const blob = buildProjectBlob(doc);
  const handle = await dir.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    try { await writable.abort?.(); } catch { /* ignora */ }
    throw error;
  }
  const written = await handle.getFile();
  if (written.size !== blob.size) throw new Error('Verifica del backup non riuscita: dimensione diversa dall\'attesa');
  return { fileName, at: Date.now(), bytes: blob.size };
}
