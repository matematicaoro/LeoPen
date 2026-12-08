import { exportProject } from '../../utils/projectFile';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LessonDocument } from '../../types/lesson';
import { saveActiveDocumentLocal, loadActiveDocumentChecked, saveArchiveBackupLocal } from '../../utils/localDocStore';
import { isQuotaError } from '../../utils/storageHealth';
import type { AppStateApi } from './useAppState';

/** Salvataggio della sessione, archivio automatico, recupero e backup. */
export function useDocumentPersistence(deps: AppStateApi) {
  const {
    backup,
    doc,
    docRef,
    setArchiveStatus,
    setLastBackupAt,
    showToast,
  } = deps;


  const [saveError, setSaveError] = useState(false);
  const [activeSaveStatus, setActiveSaveStatus] = useState<'saving' | 'saved' | 'error'>('saved');
  const [activeSavedAt, setActiveSavedAt] = useState<number | null>(null);
  const saveGeneration = useRef(0);
  const [retrySave, setRetrySave] = useState(0);
  const [recovery, setRecovery] = useState<LessonDocument | null>(null);
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);
  const [saveErrorQuota, setSaveErrorQuota] = useState(false);
  useEffect(() => {
    void loadActiveDocumentChecked().then((result) => {
      setRecovery(result.document);
      if (result.problem) setRecoveryNote(`L'ultimo lavoro salvato è danneggiato e non si può recuperare (${result.problem}). Prova dagli archivi o da un file .leopen.`);
      else if (result.dropped > 0) setRecoveryNote(`${result.dropped} elementi danneggiati sono stati scartati dal recupero; il resto è intatto.`);
    }).catch(() => setSaveError(true));
  }, []);
  useEffect(() => {
    if (!doc) return;
    setRecovery(null);
    const generation = ++saveGeneration.current;
    setActiveSaveStatus('saving');
    void saveActiveDocumentLocal(doc).then(() => {
      if (generation !== saveGeneration.current) return;
      setSaveError(false); setSaveErrorQuota(false); setActiveSaveStatus('saved'); setActiveSavedAt(Date.now());
    }).catch(error => {
      console.error('Leo Pen: salvataggio sessione', error);
      if (generation !== saveGeneration.current) return;
      setSaveError(true); setSaveErrorQuota(isQuotaError(error)); setActiveSaveStatus('error');
    });
  }, [doc, retrySave]);
  useEffect(() => {
    if (!saveError && activeSaveStatus !== 'saving') return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveError, activeSaveStatus]);

  // Automatic Private Local Archive (debounced 1200ms in browser IndexedDB)
  const saveToArchive = useCallback(async (targetDoc: LessonDocument, createSnapshot = false) => {
    setArchiveStatus('saving');
    try {
      const res = await saveArchiveBackupLocal(targetDoc, createSnapshot);
      setArchiveStatus('saved');
      setLastBackupAt(res.updatedAt || Date.now());
      return true;
    } catch {
      setArchiveStatus('offline');
      showToast('Archivio locale: salvataggio non riuscito. Esporta il PDF.');
      return false;
    }
  }, [showToast]);

  // Salvataggio immediato quando la scheda passa in background o viene chiusa
  // (su tablet è l'evento più affidabile prima che il browser sospenda l'app).
  useEffect(() => {
    const flush = () => {
      const current = docRef.current;
      if (!current) return;
      void saveActiveDocumentLocal(current).catch((error) => console.error('Leo Pen: flush sessione', error));
      void saveToArchive(current, false);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [saveToArchive]);

  useEffect(() => {
    if (!doc) return;
    const timer = window.setTimeout(() => {
      void saveToArchive(doc, false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [doc, saveToArchive]);

  const exportTracked = useCallback(
    (target: LessonDocument) => exportProject(target).then(() => backup.noteManualExport()),
    [backup.noteManualExport]
  );

  return {
    activeSaveStatus,
    activeSavedAt,
    exportTracked,
    recovery,
    recoveryNote,
    saveError,
    saveErrorQuota,
    saveToArchive,
    setRecovery,
    setRecoveryNote,
    setRetrySave,
    setSaveError,
  };
}

export type DocumentPersistenceApi = ReturnType<typeof useDocumentPersistence>;
