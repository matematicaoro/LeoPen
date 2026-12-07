import { useCallback, useEffect, useState } from 'react';
import { readStorageHealth, requestPersistence, type StorageHealth } from '../utils/storageHealth';

const EMPTY: StorageHealth = { persisted: null, usage: null, quota: null, ratio: null };

/** Chiede la persistenza dei dati al browser e ne controlla periodicamente lo spazio usato. */
export function useStorageHealth(intervalMs = 120_000) {
  const [health, setHealth] = useState<StorageHealth>(EMPTY);

  const refresh = useCallback(async () => {
    setHealth(await readStorageHealth());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await requestPersistence();
      if (!cancelled) await refresh();
    })();
    const timer = window.setInterval(() => { void refresh(); }, intervalMs);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [refresh, intervalMs]);

  return { health, refresh };
}
