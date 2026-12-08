export interface Point {
  x: number;
  y: number;
  p?: number;
}

export type AnnotationKind = 'stroke' | 'line' | 'circle' | 'ellipse' | 'rect' | 'latex' | 'image';

export interface BaseAnnotation {
  id: string;
  kind: AnnotationKind;
  pageIndex: number;
  color: string;
  width: number;
  createdAt: number;
}

export interface StrokeAnnotation extends BaseAnnotation {
  kind: 'stroke';
  points: Point[];
  isHighlighter: boolean;
}

export interface LineShapeAnnotation extends BaseAnnotation {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  originalPoints?: Point[];
  /** Forma tracciata con l'evidenziatore: disegnata nello strato evidenziatore, semitrasparente. */
  highlighter?: boolean;
}

export interface CircleShapeAnnotation extends BaseAnnotation {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  originalPoints?: Point[];
  /** Forma tracciata con l'evidenziatore: disegnata nello strato evidenziatore, semitrasparente. */
  highlighter?: boolean;
}

export interface EllipseShapeAnnotation extends BaseAnnotation {
  kind: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation: number;
  originalPoints?: Point[];
  /** Forma tracciata con l'evidenziatore: disegnata nello strato evidenziatore, semitrasparente. */
  highlighter?: boolean;
}

export interface RectShapeAnnotation extends BaseAnnotation {
  kind: 'rect';
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
  originalPoints?: Point[];
  /** Forma tracciata con l'evidenziatore: disegnata nello strato evidenziatore, semitrasparente. */
  highlighter?: boolean;
}

export interface LatexAnnotation extends BaseAnnotation {
  kind: 'latex';
  x: number;
  y: number;
  boxW: number;
  boxH: number;
  fontSize: number;
  latex: string;
}

export interface ImageAnnotation extends BaseAnnotation {
  kind: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Sempre valorizzato in memoria; vuoto nei record salvati, dove l'immagine è un Blob indicato da `imageRef`. */
  dataUrl: string;
  /** Solo nei record salvati: hash del contenuto, chiave del Blob nello store delle immagini. */
  imageRef?: string;
}

export type AnnotationItem =
  | StrokeAnnotation
  | LineShapeAnnotation
  | CircleShapeAnnotation
  | EllipseShapeAnnotation
  | RectShapeAnnotation
  | LatexAnnotation
  | ImageAnnotation;

export type PageTemplate =
  | 'blank'
  | 'grid5mm'
  | 'millimeter'
  | 'cartesian'
  | 'lined'
  | 'pdf';

export interface LessonPage {
  index: number;
  width: number;
  height: number;
  template: PageTemplate;
  pdfPageNumber?: number;
  pdfWidth?: number;
  pdfHeight?: number;
  sizeReferencePdfPage?: number;
  label?: string;
  bookmarkTitle?: string;
}

export interface LessonDocument {
  id: string;
  title: string;
  courseName: string;
  createdAt: number;
  updatedAt: number;
  pdfBase64: string | null; // legacy archives only
  pdfBlob?: Blob;
  pages: LessonPage[];
  annotations: AnnotationItem[];
}

export interface LocalArchiveSummary {
  id: string;
  title: string;
  courseName: string;
  pageCount: number;
  annotationCount: number;
  updatedAt: number;
  createdAt: number;
  hasPdf: boolean;
  snapshotCount: number;
}

export interface LocalSnapshotMeta {
  snapshotId: string;
  savedAt: number;
  annotationCount: number;
  pageCount: number;
}

export type InteractionMode = 'write' | 'navigate';
export type ToolType = 'pen' | 'highlighter' | 'laser' | 'eraser' | 'select';
export type EraserMode = 'partial' | 'scribble';
