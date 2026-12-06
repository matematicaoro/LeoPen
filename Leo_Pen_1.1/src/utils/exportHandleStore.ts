export interface ExportFileWritable {
  write: (data: Blob | Uint8Array | ArrayBuffer) => Promise<void>;
  close: () => Promise<void>;
}

export interface ExportFileHandle {
  name: string;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  createWritable: () => Promise<ExportFileWritable>;
}

interface StoredExportHandleRecord {
  docId: string;
  handle: ExportFileHandle;
  fileName: string;
  updatedAt: number;
}

const DB_NAME = 'aulamath_export_handles_v1';
const STORE_NAME = 'handles';

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'docId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Errore apertura IndexedDB'));
  });
}

export async function saveExportHandle(docId: string, handle: ExportFileHandle): Promise<void> {
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredExportHandleRecord = {
        docId,
        handle,
        fileName: handle.name,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors in restricted/private contexts
  }
}

export async function loadExportHandle(
  docId: string
): Promise<{ handle: ExportFileHandle; fileName: string } | null> {
  try {
    const db = await openHandlesDb();
    const record = await new Promise<StoredExportHandleRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(docId);
      req.onsuccess = () => resolve(req.result as StoredExportHandleRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (
      record &&
      record.handle &&
      typeof record.handle.createWritable === 'function' &&
      typeof record.fileName === 'string'
    ) {
      return { handle: record.handle, fileName: record.fileName };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearExportHandle(docId: string): Promise<void> {
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors
  }
}
