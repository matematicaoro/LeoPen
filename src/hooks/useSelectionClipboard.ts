import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnnotationItem, LessonDocument } from '../types/lesson';
import type { PageRegion } from '../utils/pasteView';
import {
  clipText,
  copySelection,
  pasteSelection,
  tokenFromClipText,
  type SelectionClip,
} from '../utils/selectionClipboard';

interface Params {
  doc: LessonDocument | null;
  selectedIds: string[];
  activePageIndex: number;
  /** Rimuove e/o aggiunge annotazioni in un solo passo di annullamento. */
  onReplace: (removeIds: string[], addItems: AnnotationItem[], message?: string) => void;
  onSelect: (ids: string[]) => void;
  /** Messaggio breve all'utente (non modifica il documento né la cronologia). */
  notify: (message: string) => void;
  /** Chiamata dopo un incolla riuscito (es. per attivare il lazo). */
  onPasted?: () => void;
  /** La pagina di cui si vede di più e la parte che se ne vede: l'incolla va lì. Se manca, vale la pagina attiva. */
  getPasteView?: () => { pageIndex: number; visible: PageRegion } | null;
}

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

const plural = (n: number) => (n === 1 ? '1 elemento' : `${n} elementi`);

/**
 * Copia, taglia e incolla delle annotazioni selezionate con il lazo, anche tra pagine diverse (Ctrl/Cmd+C, X, V
 * e pulsanti). Convive con l'incolla delle immagini dagli appunti di sistema.
 */
export function useSelectionClipboard(params: Params) {
  const latest = useRef(params);
  latest.current = params;
  const clipRef = useRef<SelectionClip | null>(null);
  const pasteCounts = useRef(new Map<number, number>());
  const [hasClip, setHasClip] = useState(false);

  const doCopy = useCallback((): SelectionClip | null => {
    const { doc, selectedIds } = latest.current;
    if (!doc) return null;
    const clip = copySelection(doc.annotations, selectedIds);
    if (!clip) return null;
    clipRef.current = clip;
    pasteCounts.current.clear();
    setHasClip(true);
    return clip;
  }, []);

  const doPaste = useCallback((): boolean => {
    const { doc, activePageIndex, onReplace, onSelect, onPasted, getPasteView } = latest.current;
    const clip = clipRef.current;
    if (!doc || !clip) return false;
    const view = getPasteView?.() ?? null;
    const pageIndex = Math.max(0, Math.min(doc.pages.length - 1, view ? view.pageIndex : activePageIndex));
    const page = doc.pages[pageIndex];
    const repeat = pasteCounts.current.get(pageIndex) ?? 0;
    const items = pasteSelection(
      clip,
      { pageIndex, width: page.width, height: page.height, visible: view && view.pageIndex === pageIndex ? view.visible : undefined },
      repeat
    );
    pasteCounts.current.set(pageIndex, repeat + 1);
    onReplace([], items, `Incollati ${plural(items.length)} a pagina ${pageIndex + 1}`);
    onSelect(items.map((i) => i.id));
    onPasted?.();
    return true;
  }, []);

  /** Per i pulsanti: copia e prova a scrivere il segnaposto negli appunti di sistema. */
  const copyFromUi = useCallback(() => {
    const clip = doCopy();
    if (!clip) return;
    void navigator.clipboard?.writeText(clipText(clip)).catch(() => {});
    latest.current.notify(`Copiati ${plural(clip.items.length)}`);
  }, [doCopy]);

  const cutFromUi = useCallback(() => {
    const clip = doCopy();
    if (!clip) return;
    void navigator.clipboard?.writeText(clipText(clip)).catch(() => {});
    latest.current.onReplace(latest.current.selectedIds, [], `Tagliati ${plural(clip.items.length)}`);
  }, [doCopy]);

  useEffect(() => {
    const onCopyOrCut = (e: ClipboardEvent, cut: boolean) => {
      if (isEditable(e.target)) return;
      const clip = doCopy();
      if (!clip) return;
      e.clipboardData?.setData('text/plain', clipText(clip));
      e.preventDefault();
      if (cut) latest.current.onReplace(latest.current.selectedIds, [], `Tagliati ${plural(clip.items.length)}`);
      else latest.current.notify(`Copiati ${plural(clip.items.length)}`);
    };
    const onCopy = (e: ClipboardEvent) => onCopyOrCut(e, false);
    const onCut = (e: ClipboardEvent) => onCopyOrCut(e, true);
    const onPaste = (e: ClipboardEvent) => {
      if (isEditable(e.target)) return;
      const token = tokenFromClipText(e.clipboardData?.getData('text/plain') ?? '');
      if (!token || clipRef.current?.token !== token) return;
      if (doPaste()) e.preventDefault();
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
    };
  }, [doCopy, doPaste]);

  return { hasClip, copyFromUi, cutFromUi, pasteFromUi: doPaste };
}
