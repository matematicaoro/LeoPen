import type { LessonDocument } from '../types/lesson';

const KINDS = ['stroke', 'line', 'circle', 'ellipse', 'rect', 'latex', 'image'];
const TEMPLATES = ['blank', 'grid5mm', 'millimeter', 'cartesian', 'lined', 'pdf'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const allNum = (o: Record<string, unknown>, keys: string[]) => keys.every((k) => num(o[k]));

function pointsProblem(points: unknown, min: number): string | null {
  if (!Array.isArray(points) || points.length < min) return 'punti mancanti';
  for (const p of points) {
    if (!isObj(p) || !num(p.x) || !num(p.y)) return 'punto non valido';
    if (p.p !== undefined && !num(p.p)) return 'pressione non valida';
  }
  return null;
}

/** Restituisce una descrizione del problema, oppure null se l'annotazione è utilizzabile. */
export function annotationProblem(a: unknown, pageCount: number): string | null {
  if (!isObj(a)) return 'elemento non valido';
  if (typeof a.id !== 'string' || !a.id) return 'identificativo mancante';
  if (typeof a.kind !== 'string' || !KINDS.includes(a.kind)) return 'tipo sconosciuto';
  if (!Number.isInteger(a.pageIndex) || (a.pageIndex as number) < 0 || (a.pageIndex as number) >= pageCount) {
    return 'pagina inesistente';
  }
  if (typeof a.color !== 'string') return 'colore non valido';
  if (!num(a.width) || a.width < 0) return 'spessore non valido';
  if (a.originalPoints !== undefined && pointsProblem(a.originalPoints, 0)) return 'punti originali non validi';

  switch (a.kind) {
    case 'stroke':
      if (a.isHighlighter !== undefined && typeof a.isHighlighter !== 'boolean') return 'tratto non valido';
      return pointsProblem(a.points, 1);
    case 'line':
      return allNum(a, ['x1', 'y1', 'x2', 'y2']) ? null : 'retta non valida';
    case 'circle':
      return allNum(a, ['cx', 'cy', 'r']) && (a.r as number) >= 0 ? null : 'cerchio non valido';
    case 'ellipse':
      return allNum(a, ['cx', 'cy', 'rx', 'ry', 'rotation']) ? null : 'ellisse non valida';
    case 'rect':
      return allNum(a, ['cx', 'cy', 'w', 'h', 'rotation']) ? null : 'rettangolo non valido';
    case 'latex':
      return allNum(a, ['x', 'y', 'boxW', 'boxH', 'fontSize']) && typeof a.latex === 'string' ? null : 'formula non valida';
    case 'image':
      return allNum(a, ['x', 'y', 'w', 'h']) && typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:image/')
        ? null
        : 'immagine non valida';
    default:
      return 'tipo sconosciuto';
  }
}

/** Controlla titolo, pagine ed elenco annotazioni (non le singole annotazioni). */
export function documentShapeProblem(d: unknown): string | null {
  if (!isObj(d)) return 'documento non valido';
  if (typeof d.title !== 'string' || typeof d.courseName !== 'string') return 'titolo mancante';
  if (!Array.isArray(d.pages) || d.pages.length === 0) return 'pagine mancanti';
  if (!Array.isArray(d.annotations)) return 'annotazioni mancanti';
  for (let i = 0; i < d.pages.length; i++) {
    const p = d.pages[i];
    if (!isObj(p) || p.index !== i || !num(p.width) || p.width <= 0 || !num(p.height) || p.height <= 0) {
      return `pagina ${i + 1} non valida`;
    }
    if (typeof p.template !== 'string' || !TEMPLATES.includes(p.template)) return `modello della pagina ${i + 1} non valido`;
    if (p.pdfPageNumber !== undefined && !Number.isInteger(p.pdfPageNumber)) return `numero PDF della pagina ${i + 1} non valido`;
  }
  return null;
}

/** Primo problema trovato nelle annotazioni, con la posizione (per i messaggi di errore dell'import). */
export function firstAnnotationProblem(d: { pages: unknown[]; annotations: unknown[] }): string | null {
  for (let i = 0; i < d.annotations.length; i++) {
    const problem = annotationProblem(d.annotations[i], d.pages.length);
    if (problem) return `annotazione ${i + 1}: ${problem}`;
  }
  return null;
}

export interface SanitizeResult {
  document: LessonDocument | null;
  /** Annotazioni scartate perché danneggiate. */
  dropped: number;
  /** Presente quando il documento non è recuperabile. */
  problem?: string;
}

/**
 * Per il recupero di sessione: tiene tutto ciò che è utilizzabile e scarta solo le annotazioni
 * danneggiate, invece di rifiutare l'intero documento.
 */
export function sanitizeDocument(d: unknown): SanitizeResult {
  const problem = documentShapeProblem(d);
  if (problem || !isObj(d)) return { document: null, dropped: 0, problem: problem ?? 'documento non valido' };
  if (typeof d.id !== 'string' || !d.id) return { document: null, dropped: 0, problem: 'identificativo documento mancante' };
  const pageCount = (d.pages as unknown[]).length;
  const annotations = (d.annotations as unknown[]).filter((a) => annotationProblem(a, pageCount) === null);
  const dropped = (d.annotations as unknown[]).length - annotations.length;
  return { document: { ...(d as unknown as LessonDocument), annotations: annotations as LessonDocument['annotations'] }, dropped };
}
