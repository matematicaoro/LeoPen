export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

export interface StorageHealth {
  /** true se il browser garantisce di non cancellare i dati; null se non verificabile. */
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  /** usage/quota tra 0 e 1, null se non disponibile. */
  ratio: number | null;
}

/** Oltre questa quota di spazio usato l'app avvisa di esportare e liberare spazio. */
export const QUOTA_WARN_RATIO = 0.8;

function defaultStorage(): StorageManagerLike | undefined {
  return typeof navigator !== 'undefined' ? (navigator.storage as StorageManagerLike | undefined) : undefined;
}

export async function requestPersistence(storage: StorageManagerLike | undefined = defaultStorage()): Promise<boolean | null> {
  try {
    if (!storage?.persist) return null;
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return null;
  }
}

export async function readStorageHealth(storage: StorageManagerLike | undefined = defaultStorage()): Promise<StorageHealth> {
  let persisted: boolean | null = null;
  let usage: number | null = null;
  let quota: number | null = null;
  try {
    if (storage?.persisted) persisted = await storage.persisted();
  } catch {
    persisted = null;
  }
  try {
    if (storage?.estimate) {
      const e = await storage.estimate();
      usage = typeof e.usage === 'number' ? e.usage : null;
      quota = typeof e.quota === 'number' && e.quota > 0 ? e.quota : null;
    }
  } catch {
    usage = quota = null;
  }
  const ratio = usage !== null && quota !== null ? Math.min(1, usage / quota) : null;
  return { persisted, usage, quota, ratio };
}

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { name?: unknown; code?: unknown; message?: unknown };
  return (
    e.name === 'QuotaExceededError' ||
    e.code === 22 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}
