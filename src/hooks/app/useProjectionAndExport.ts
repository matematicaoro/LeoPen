import { useCallback, useEffect } from 'react';
import { clearExportHandle, saveExportHandle, type ExportFileHandle } from '../../utils/exportHandleStore';
import type { AppStateApi } from './useAppState';

/** Modalità proiezione ed esportazione del PDF vettoriale. */
export function useProjectionAndExport(deps: AppStateApi) {
  const {
    doc,
    exportFileHandleRef,
    isProjectionMode,
    savedExportFileName,
    setIsExporting,
    setIsProjectionMode,
    setSavedExportFileName,
    showToast,
  } = deps;


  // Toggle Projection Mode (Fullscreen + clean canvas)
  const toggleProjectionMode = useCallback(() => {
    setIsProjectionMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isProjectionMode) {
        // User pressed native browser Escape out of fullscreen
        setIsProjectionMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isProjectionMode]);

  // Vector PDF Export (saves to the same file on subsequent exports when supported)
  const handleExportVectorPdf = async (forceNewFile = false) => {
    if (!doc) return;
    setIsExporting(true);
    try {
      const defaultFileName = `${doc.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_vettoriale.pdf`;

      const ensureWritePermission = async (handle: ExportFileHandle) => {
        if (handle.queryPermission) {
          let perm = await handle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted' && handle.requestPermission) {
            perm = await handle.requestPermission({ mode: 'readwrite' });
          }
          if (perm !== 'granted') {
            throw new Error('Permesso scrittura negato');
          }
        }
      };

      const writeBlobToHandle = async (handle: ExportFileHandle, blob: Blob) => {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      };

      let targetHandle: ExportFileHandle | null = null;
      let isUpdate = false;

      // 1) Subsequent export: reuse existing file handle if still permitted
      if (!forceNewFile && exportFileHandleRef.current) {
        try {
          await ensureWritePermission(exportFileHandleRef.current);
          targetHandle = exportFileHandleRef.current;
          isUpdate = true;
        } catch (err) {
          console.warn('Permesso sul file precedente non valido:', err);
          exportFileHandleRef.current = null;
          setSavedExportFileName(null);
          void clearExportHandle(doc.id);
        }
      }

      // 2) First export (or "Salva con nome"): open native picker immediately while user gesture is active
      if (!targetHandle) {
        const pickerWin = window as unknown as {
          showSaveFilePicker?: (opts: {
            suggestedName?: string;
            types?: Array<{ description: string; accept: Record<string, string[]> }>;
          }) => Promise<ExportFileHandle>;
        };

        if (typeof pickerWin.showSaveFilePicker === 'function') {
          try {
            const handle = await pickerWin.showSaveFilePicker({
              suggestedName: savedExportFileName || defaultFileName,
              types: [
                {
                  description: 'Documento PDF',
                  accept: { 'application/pdf': ['.pdf'] },
                },
              ],
            });
            await ensureWritePermission(handle);
            targetHandle = handle;
          } catch (err) {
            const domErr = err as { name?: string };
            if (domErr?.name === 'AbortError') {
              return; // User cancelled save dialog
            }
            // SecurityError (e.g. inside iframe) or unsupported context -> fall back to download
          }
        }
      }

      const { exportVectorPdf } = await import('../../utils/pdfVector');
      const pdfBytes = await exportVectorPdf(doc);
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });

      if (targetHandle) {
        try {
          await writeBlobToHandle(targetHandle, blob);
          exportFileHandleRef.current = targetHandle;
          setSavedExportFileName(targetHandle.name);
          void saveExportHandle(doc.id, targetHandle);
          showToast(
            isUpdate
              ? `PDF aggiornato sullo stesso file: "${targetHandle.name}".`
              : `PDF salvato in "${targetHandle.name}". Le prossime esportazioni aggiorneranno questo file.`
          );
          return;
        } catch (err) {
          const errName = (err as { name?: string })?.name;
          console.warn('Scrittura su file fallita:', err);
          if (errName === 'NoModificationAllowedError' || errName === 'InvalidStateError') {
            showToast('Il file PDF è aperto o bloccato in un altro programma: chiudilo e riprova, oppure usa "Salva con nome".');
            return;
          }
          exportFileHandleRef.current = null;
          setSavedExportFileName(null);
          void clearExportHandle(doc.id);
        }
      }

      // 3) Standard browser download fallback (Safari, Firefox, or preview iframe)
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultFileName;
      a.click();
      URL.revokeObjectURL(url);
      showToast('PDF vettoriale esportato con successo.');
    } catch (err) {
      console.error('Export PDF error:', err);
      showToast('Errore durante l’esportazione del PDF vettoriale.');
    } finally {
      setIsExporting(false);
    }
  };

  return {
    handleExportVectorPdf,
    toggleProjectionMode,
  };
}

export type ProjectionAndExportApi = ReturnType<typeof useProjectionAndExport>;
