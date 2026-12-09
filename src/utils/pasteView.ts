/** Rettangolo sullo schermo, in pixel. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Parte di una pagina che si vede, in unità di pagina. */
export interface PageRegion {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** La pagina di cui si vede di più nella finestra di lavoro (a parità, la prima). Nulla se non se ne vede nessuna. */
export function mostVisiblePage(viewport: Rect, pages: { index: number; rect: Rect }[]): number | null {
  let best: number | null = null;
  let bestArea = 0;
  for (const p of pages) {
    const area = overlap(viewport, p.rect);
    if (area > bestArea || (area === bestArea && area > 0 && best !== null && p.index < best)) {
      best = p.index;
      bestArea = area;
    }
  }
  return best;
}

/** La parte visibile di una pagina, in unità di pagina (`scale` = pixel per unità di pagina). */
export function visibleRegion(viewport: Rect, pageRect: Rect, scale: number): PageRegion | null {
  if (scale <= 0 || overlap(viewport, pageRect) <= 0) return null;
  return {
    minX: (Math.max(viewport.left, pageRect.left) - pageRect.left) / scale,
    minY: (Math.max(viewport.top, pageRect.top) - pageRect.top) / scale,
    maxX: (Math.min(viewport.right, pageRect.right) - pageRect.left) / scale,
    maxY: (Math.min(viewport.bottom, pageRect.bottom) - pageRect.top) / scale,
  };
}

/** Sposta il meno possibile un segmento [start, start+size] perché stia dentro [min, max]; se non ci sta, lo centra. */
export function fitInto(start: number, size: number, min: number, max: number): number {
  if (size >= max - min) return min + (max - min - size) / 2;
  return Math.max(min, Math.min(start, max - size));
}
