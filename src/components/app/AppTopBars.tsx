import { QUOTA_WARN_RATIO } from '../../utils/storageHealth';
import type { AppController } from '../../hooks/useAppController';

/** Parte dell'interfaccia di Leo Pen: legge dal controller solo ciò che usa. */
export function AppTopBars({ c }: { c: AppController }) {
  const {
    activeSaveStatus,
    activeSavedAt,
    backup,
    doc,
    exportTracked,
    importBusy,
    importStatus,
    isProjectionMode,
    projectInputRef,
    recovery,
    recoveryNote,
    saveError,
    saveErrorQuota,
    setActivePageIndex,
    setDoc,
    setFileBackupOpen,
    setImportStatus,
    setRecovery,
    setRecoveryNote,
    setRetrySave,
    showToast,
    storageHealth,
  } = c;
  return (
    <>
      {saveError && <div role="alert" className="bg-red-700 text-white p-2 text-sm">{saveErrorQuota ? 'Spazio del browser esaurito: il lavoro non viene più salvato. Esporta subito il progetto .leopen.' : 'Salvataggio locale non riuscito. Esporta subito il progetto .leopen.'} <button className="underline" onClick={() => doc && void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}>Esporta progetto</button></div>}
      {!saveError && storageHealth.ratio !== null && storageHealth.ratio >= QUOTA_WARN_RATIO && <div role="alert" className="bg-amber-200 p-2 text-sm text-slate-900">Spazio del browser quasi esaurito ({Math.round(storageHealth.ratio * 100)}%). Esporta i progetti importanti ed elimina gli archivi che non servono. <button className="underline" onClick={() => setFileBackupOpen(true)}>Dettagli</button></div>}
      {doc && backup.stale && <div role="status" className="flex flex-wrap items-center gap-3 bg-amber-100 p-2 text-sm text-slate-900">Nessuna copia su file negli ultimi 30 minuti. {backup.folderName ? <button className="underline" onClick={() => void backup.backupNow()}>Salva copia ora</button> : backup.supported ? <button className="underline" onClick={() => setFileBackupOpen(true)}>Scegli una cartella di backup</button> : null}<button className="underline" onClick={() => void exportTracked(doc).catch(() => showToast('Esportazione non riuscita'))}>Esporta .leopen</button><button className="underline" onClick={backup.dismissReminder}>Più tardi</button></div>}
      {!doc && recoveryNote && <div role="alert" className="flex items-center gap-3 bg-amber-100 p-2 text-sm text-slate-900">{recoveryNote}<button className="underline" onClick={() => setRecoveryNote(null)}>Chiudi</button></div>}
      {!doc && recovery && <div className="bg-amber-100 p-2 text-sm">Ultimo lavoro recuperabile: {recovery.title} <button className="underline" onClick={() => {setDoc(recovery); setRecovery(null); setActivePageIndex(0);}}>Riprendi</button> <button className="underline ml-3" onClick={() => setRecovery(null)}>Ignora</button></div>}
      {importStatus && <div role="status" className="flex items-center gap-3 bg-amber-100 px-3 py-2 text-sm text-slate-900">{importStatus}{!importBusy && <button onClick={() => setImportStatus(null)} className="underline">Chiudi</button>}</div>}
      {!isProjectionMode && <div className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 bg-white px-3 py-1"><button disabled={importBusy} onClick={() => projectInputRef.current?.click()} className="rounded border px-3 py-1 text-sm">Apri progetto .leopen</button><button disabled={!doc || importBusy} onClick={() => doc && void exportTracked(doc).catch(error => setImportStatus(String(error)))} className="rounded border px-3 py-1 text-sm disabled:opacity-40">Salva progetto .leopen</button><button onClick={() => setFileBackupOpen(true)} title="Backup su file e spazio del browser" className="inline-flex items-center gap-1 rounded border px-3 py-1 text-sm"><span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${backup.status === 'ready' || backup.status === 'working' ? 'bg-emerald-500' : backup.status === 'needs-permission' || backup.status === 'error' ? 'bg-amber-500' : 'bg-slate-300'}`} />Backup su file</button>{doc && <span role="status" className={`self-center text-xs ${activeSaveStatus === 'error' ? 'text-red-700' : 'text-slate-600'}`}>{activeSaveStatus === 'saving' ? 'Salvataggio…' : activeSaveStatus === 'error' ? 'Salvataggio non riuscito' : activeSavedAt ? `Sessione salvata · ${new Date(activeSavedAt).toLocaleTimeString('it-IT')}` : 'Sessione locale'}</span>}{doc && activeSaveStatus === 'error' && <button className="rounded border px-2 text-xs" onClick={() => setRetrySave(n => n+1)}>Riprova</button>}</div>}
    </>
  );
}
