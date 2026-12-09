import type { AnnotationItem, Point } from '../types/lesson';
import { getCombinedBounds, translateAnnotation, uid } from './geometry';
import { fitInto, type PageRegion } from './pasteView';

/**
 * Appunti interni di Leo Pen per le annotazioni selezionate con il lazo. Gli elementi restano in memoria;
 * negli appunti di sistema viene scritto solo un testo-segnaposto, che sostituisce un'eventuale immagine
 * copiata prima (altrimenti Ctrl+V incollerebbe quella invece degli elementi copiati).
 */

export const CLIP_TEXT_PREFIX = 'Leo Pen · elementi copiati #';
/** Distanza (in unità pagina) tra incolli successivi sulla stessa pagina. */
export const PASTE_STEP = 24;

export interface SelectionClip {
  token: string;
  items: AnnotationItem[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  sourcePageIndex: number;
}

export interface PasteTarget {
  pageIndex: number;
  width: number;
  height: number;
  /** Parte della pagina che si vede: gli elementi incollati compaiono lì dentro. */
  visible?: PageRegion;
}

export function clipText(clip: Pick<SelectionClip, 'token'>): string {
  return `${CLIP_TEXT_PREFIX}${clip.token}`;
}

export function tokenFromClipText(text: string): string | null {
  return text.startsWith(CLIP_TEXT_PREFIX) ? text.slice(CLIP_TEXT_PREFIX.length).trim() || null : null;
}

/** Copia le annotazioni indicate, nell'ordine in cui compaiono nel documento (conserva la sovrapposizione). */
export function copySelection(annotations: AnnotationItem[], selectedIds: string[]): SelectionClip | null {
  const wanted = new Set(selectedIds);
  const items = annotations.filter((a) => wanted.has(a.id));
  if (items.length === 0) return null;
  const b = getCombinedBounds(items);
  if (![b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite)) return null;
  return {
    token: Math.random().toString(36).slice(2, 10),
    items: items.map((a) => structuredClone(a)),
    bounds: { minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY },
    sourcePageIndex: items[0].pageIndex,
  };
}

const idPrefix = (a: AnnotationItem): string => {
  if (a.kind === 'stroke') return a.isHighlighter ? 'hl' : 'stroke';
  if (a.kind === 'image') return 'img';
  if (a.kind === 'latex') return 'latex';
  return 'shape';
};

/**
 * Crea le copie da aggiungere alla pagina di destinazione. Su un'altra pagina restano nella stessa posizione
 * dell'originale; sulla pagina di origine, o a ogni incolla ripetuto, sono spostate in diagonale per non nascondere
 * gli originali. Se si sa quale parte della pagina si vede, le copie vengono portate lì (il meno possibile).
 * L'insieme resta sempre dentro la pagina.
 * `repeat` è il numero di volte in cui lo stesso contenuto è già stato incollato su quella pagina.
 */
export function pasteSelection(clip: SelectionClip, target: PasteTarget, repeat = 0): AnnotationItem[] {
  const w = clip.bounds.maxX - clip.bounds.minX;
  const h = clip.bounds.maxY - clip.bounds.minY;
  const steps = repeat + (target.pageIndex === clip.sourcePageIndex ? 1 : 0);
  let x = clip.bounds.minX + PASTE_STEP * steps;
  let y = clip.bounds.minY + PASTE_STEP * steps;
  if (target.visible) {
    x = fitInto(x, w, target.visible.minX, target.visible.maxX);
    y = fitInto(y, h, target.visible.minY, target.visible.maxY);
  }
  x = Math.max(0, Math.min(x, target.width - w));
  y = Math.max(0, Math.min(y, target.height - h));
  const dx = x - clip.bounds.minX;
  const dy = y - clip.bounds.minY;

  const now = Date.now();
  return clip.items.map((item) => {
    const moved = translateAnnotation(structuredClone(item), dx, dy) as AnnotationItem;
    // translateAnnotation sposta già anche il tratto originale delle forme riconosciute
    return { ...moved, id: uid(idPrefix(item)), pageIndex: target.pageIndex, createdAt: now } as AnnotationItem;
  });
}
