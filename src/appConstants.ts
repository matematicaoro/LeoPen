import type { AnnotationItem } from './types/lesson';

/** Costanti dell'interfaccia (colori, spessori). */
export const PEN_COLORS = [
  { hex: '#0F172A', label: 'Nero Inchiostro' },
  { hex: '#1D4ED8', label: 'Blu Cobalto' },
  { hex: '#DC2626', label: 'Rosso Correzione' },
  { hex: '#059669', label: 'Verde Teorema' },
  { hex: '#7C3AED', label: 'Viola Dimostrazione' },
];

export const PASTEL_HIGHLIGHTERS = [
  { hex: '#FEF08A', label: 'Giallo Limone Pastello' },
  { hex: '#FBCFE8', label: 'Rosa Quarzo Pastello' },
  { hex: '#BAE6FD', label: 'Azzurro Cielo Pastello' },
  { hex: '#BBF7D0', label: 'Verde Menta Pastello' },
  { hex: '#DDD6FE', label: 'Lavanda Pastello' },
];

/** Spessori della penna: dal tratto finissimo al segno marcato. */
export const PEN_WIDTHS = [0.8, 1.2, 1.8, 2.5, 4];
export const DEFAULT_PEN_WIDTH = 1.2;

export const HIGHLIGHTER_WIDTHS = [14, 22, 32];

export const EMPTY_ANNOTATIONS: AnnotationItem[] = [];
