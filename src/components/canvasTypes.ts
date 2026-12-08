import type {
  AnnotationItem,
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
