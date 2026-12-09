import type {
  CircleShapeAnnotation,
  EllipseShapeAnnotation,
  LineShapeAnnotation,
  RectShapeAnnotation,
} from '../types/lesson';

export type ShapeAnnotation =
  | LineShapeAnnotation
  | CircleShapeAnnotation
  | EllipseShapeAnnotation
  | RectShapeAnnotation;

interface Props {
  ann: ShapeAnnotation;
  color?: string;
  opacity?: number;
  /** Spessore minimo (miniature). */
  minWidth?: number;
}

/** Forma geometrica tracciata con l'evidenziatore: solo contorno, semitrasparente, estremità arrotondate. */
export function HighlighterShapeSvg({ ann, color, opacity = 0.45, minWidth = 0 }: Props) {
  const common = {
    fill: 'none',
    stroke: color ?? ann.color,
    strokeWidth: Math.max(minWidth, ann.width),
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    opacity,
  };
  if (ann.kind === 'line') {
    return <line x1={ann.x1} y1={ann.y1} x2={ann.x2} y2={ann.y2} {...common} />;
  }
  if (ann.kind === 'circle') {
    return <circle cx={ann.cx} cy={ann.cy} r={ann.r} {...common} />;
  }
  const transform = `rotate(${(ann.rotation * 180) / Math.PI} ${ann.cx} ${ann.cy})`;
  if (ann.kind === 'rect') {
    return (
      <rect x={ann.cx - ann.w / 2} y={ann.cy - ann.h / 2} width={ann.w} height={ann.h} transform={transform} {...common} />
    );
  }
  return <ellipse cx={ann.cx} cy={ann.cy} rx={ann.rx} ry={ann.ry} transform={transform} {...common} />;
}
