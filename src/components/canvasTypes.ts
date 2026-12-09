import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  AnnotationItem,
  EraserMode,
  InteractionMode,
  LatexAnnotation,
  LessonPage,
  ToolType,
  CircleShapeAnnotation,
  EllipseShapeAnnotation,
  LineShapeAnnotation,
  Point,
  RectShapeAnnotation,
} from '../types/lesson';

export type BoxResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export type DragHandleState =
  | {
      kind: 'move_group';
      startX: number;
      startY: number;
      initialItems: AnnotationItem[];
      initialLasso: Point[] | null;
    }
  | {
      kind: 'scale_group';
      handle: BoxResizeHandle;
      initialBox: { minX: number; minY: number; maxX: number; maxY: number };
      initialItems: AnnotationItem[];
      initialLasso: Point[] | null;
    }
  | { kind: 'line_p1' | 'line_p2'; initial: LineShapeAnnotation }
  | { kind: 'circle_r'; initial: CircleShapeAnnotation }
  | { kind: 'ellipse_rx' | 'ellipse_ry' | 'ellipse_corner' | 'ellipse_rotate'; initial: EllipseShapeAnnotation }
  | { kind: 'rect_w' | 'rect_h' | 'rect_corner' | 'rect_rotate'; initial: RectShapeAnnotation };

export interface PdfPageCanvasProps {
  page: LessonPage;
  pdfDocProxy: PDFDocumentProxy | null;
  docTitle: string;
  courseName: string;
  isFirstGeneratedPage: boolean;
  zoom: number;
  interactionMode: InteractionMode;
  tool: ToolType;
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  eraserMode: EraserMode;
  eraserRadius: number;
  shapeRecognitionEnabled: boolean;
  shapePauseRequired: boolean;
  scribbleAutoEraseEnabled: boolean;
  palmRejectionEnabled: boolean;
  stylusOnlyMode: boolean;
  annotations: AnnotationItem[];
  selectedAnnotationIds: string[];
  onSelectAnnotations: (ids: string[]) => void;
  onCommitAnnotation: (ann: AnnotationItem, autoRecognizedLabel?: string) => void;
  onUpdateAnnotations: (updatedItems: AnnotationItem[], commitHistory?: boolean) => void;
  onBatchReplace: (removeIds: string[], addItems: AnnotationItem[], feedbackMsg?: string) => void;
  onEditLatex?: (ann: LatexAnnotation) => void;
  onStylusDetected?: () => void;
}
