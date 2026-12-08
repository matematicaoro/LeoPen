import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { LessonDocument } from '../types/lesson';
import {
  BACKUP_INTERVAL_MS,
  BACKUP_STALE_MS,
  checkBackupPermission,
  chooseBackupFolder,
  clearBackupFolder,
  isAutoBackupSupported,
  loadBackupFolder,
  writeBackupToFolder,
  type BackupDirHandle,
} from '../utils/autoBackup';

export type AutoBackupStatus = 'unsupported' | 'off' | 'ready' | 'needs-permission' | 'working' | 'error';

/**
 * Backup automatico del progetto (.leopen) in una cartella scelta dall'utente.
 * Funziona solo nei browser con File System Access API (Edge, Chrome). Al riavvio il browser può chiedere di
 * riconfermare il permesso: in quel caso lo stato diventa 'needs-permission' e serve un clic.
 */
export function useAutoBackup(docRef: MutableRefObject<LessonDocument | null>, doc: LessonDocument | null) {
  const supported = isAutoBackupSupported();
  const [folderName, setFolderName] = useState<string | null>(null);
  const [status, setStatus] = useState<AutoBackupStatus>(supported ? 'off' : 'unsupported');
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [lastFile, setLastFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const dirRef = useRef<BackupDirHandle | null>(null);
  const runningRef = useRef(false);
  const lastDocRef = useRef<LessonDocument | null>(null);      // ultima versione scritta nella cartella
  const initialDocRef = useRef<LessonDocument | null>(null);   // versione all'apertura del documento
  const lastExternalRef = useRef<number | null>(null);         // ultimo backup esterno (cartella o esportazione manuale)
  const openedAtRef = useRef<number>(Date.now());
  const dismissedUntilRef = useRef(0);

  const run = useCallback(async (interactive: boolean): Promise<boolean> => {
    const handle = dirRef.current;
    const current = docRef.current;
    if (!handle || !current || runningRef.current) return false;
    if (!interactive && current === lastDocRef.current) return true;
    const permission = await checkBackupPermission(handle, interactive);
    if (permission !== 'granted') { setStatus('needs-permission'); return false; }
    runningRef.current = true;
    setStatus('working');
    try {
      const result = await writeBackupToFolder(handle, current);
      lastDocRef.current = current;
      lastExternalRef.current = result.at;
      setLastAt(result.at);
      setLastFile(result.fileName);
      setError(null);
      setStatus('ready');
      setStale(false);
      return true;
    } catch (e) {
      console.error('Leo Pen: backup su cartella non riuscito', e);
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
      return false;
    } finally {
      runningRef.current = false;
    }
  }, [docRef]);

  // Carica la cartella salvata all'avvio
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    void (async () => {
      const handle = await loadBackupFolder();
      if (cancelled || !handle) return;
      dirRef.current = handle;
      setFolderName(handle.name);
      const permission = await checkBackupPermission(handle, false);
      if (!cancelled) setStatus(permission === 'granted' ? 'ready' : 'needs-permission');
    })();
    return () => { cancelled = true; };
  }, [supported]);

  // Nuovo documento: azzera i riferimenti e fa un primo backup poco dopo l'apertura
  const docId = doc?.id ?? null;
  useEffect(() => {
    lastDocRef.current = null;
    lastExternalRef.current = null;
    initialDocRef.current = docRef.current;
    openedAtRef.current = Date.now();
    dismissedUntilRef.current = 0;
    setStale(false);
    if (!docId) return;
    const timer = window.setTimeout(() => { void run(false); }, 15_000);
    return () => window.clearTimeout(timer);
  }, [docId, docRef, run]);

  // Backup periodico e quando la scheda va in background
  useEffect(() => {
    const timer = window.setInterval(() => { void run(false); }, BACKUP_INTERVAL_MS);
    const onVisibility = () => { if (document.visibilityState === 'hidden') void run(false); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [run]);

  // Promemoria: documento modificato da troppo tempo senza copia esterna
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = docRef.current;
      const now = Date.now();
      if (!current || current === initialDocRef.current || current === lastDocRef.current || now < dismissedUntilRef.current) {
        setStale(false);
        return;
      }
      const since = lastExternalRef.current ?? openedAtRef.current;
      setStale(now - since > BACKUP_STALE_MS);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [docRef]);

  const chooseFolder = useCallback(async () => {
    try {
      const handle = await chooseBackupFolder();
      dirRef.current = handle;
      setFolderName(handle.name);
      setError(null);
      await run(true);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // scelta annullata
      console.error('Leo Pen: scelta cartella di backup', e);
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    }
  }, [run]);

  const disable = useCallback(async () => {
    await clearBackupFolder();
    dirRef.current = null;
    setFolderName(null);
    setLastAt(null);
    setLastFile(null);
    setError(null);
    setStatus('off');
  }, []);

  /** Da chiamare quando l'utente esporta a mano un .leopen: conta come copia esterna. */
  const noteManualExport = useCallback(() => {
    lastExternalRef.current = Date.now();
    lastDocRef.current = docRef.current;
    setStale(false);
  }, [docRef]);

  const dismissReminder = useCallback(() => {
    dismissedUntilRef.current = Date.now() + BACKUP_STALE_MS;
    setStale(false);
  }, []);

  return {
    supported, status, folderName, lastAt, lastFile, error, stale,
    chooseFolder, disable, backupNow: () => run(true), noteManualExport, dismissReminder,
  };
}

export type AutoBackupApi = ReturnType<typeof useAutoBackup>;
