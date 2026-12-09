import React from 'react';
import type { AnnotationItem, LatexAnnotation, LessonPage, Point } from '../types/lesson';
import {
  computeConvexHull,
  expandPolygon,
  getAnnotationBounds,
  getCombinedBounds,
  pointsToSmoothSvgPath,
} from '../utils/geometry';
import type { BoxResizeHandle, DragHandleState } from './canvasTypes';

interface SelectionHandlesLayerProps {
  page: LessonPage;
  selectedAnns: AnnotationItem[];
  selectedAnn: AnnotationItem | null;
  activeLassoPts: Point[] | null;
  startHandleDrag: (e: React.PointerEvent, handleState: DragHandleState) => void;
  toPageCoords: (clientX: number, clientY: number) => Point;
  onEditLatex?: (ann: LatexAnnotation) => void;
}

/** Maniglie e contorno della selezione: seguono la forma o il lazo reali, mai un rettangolo generico. */
export function SelectionHandlesLayer({ page, selectedAnns, selectedAnn, activeLassoPts, startHandleDrag, toPageCoords, onEditLatex }: SelectionHandlesLayerProps) {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${page.width} ${page.height}`}
    >
      {/* Single Line Selection */}
      {selectedAnn && selectedAnn.kind === 'line' && !activeLassoPts && (() => {
        const mx = (selectedAnn.x1 + selectedAnn.x2) / 2;
        const my = (selectedAnn.y1 + selectedAnn.y2) / 2;
        const lenPx = Math.round(Math.hypot(selectedAnn.x2 - selectedAnn.x1, selectedAnn.y2 - selectedAnn.y1));
        const angleDeg = (((Math.atan2(selectedAnn.y2 - selectedAnn.y1, selectedAnn.x2 - selectedAnn.x1) * 180) / Math.PI) % 360).toFixed(1);
        return (
          <g>
            <line
              x1={selectedAnn.x1}
              y1={selectedAnn.y1}
              x2={selectedAnn.x2}
              y2={selectedAnn.y2}
              stroke="#1D4ED8"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
            {/* Center move handle */}
            <circle
              cx={mx}
              cy={my}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) =>
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: mx,
                  startY: my,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                })
              }
            />
            {/* Endpoint 1 */}
            <circle
              cx={selectedAnn.x1}
              cy={selectedAnn.y1}
              r={7}
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth={2}
              className="pointer-events-auto cursor-grab"
              onPointerDown={(e) =>
                startHandleDrag(e, { kind: 'line_p1', initial: selectedAnn })
              }
            />
            {/* Endpoint 2 */}
            <circle
              cx={selectedAnn.x2}
              cy={selectedAnn.y2}
              r={7}
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth={2}
              className="pointer-events-auto cursor-grab"
              onPointerDown={(e) =>
                startHandleDrag(e, { kind: 'line_p2', initial: selectedAnn })
              }
            />
            <g transform={`translate(${mx}, ${Math.min(selectedAnn.y1, selectedAnn.y2) - 16})`}>
              <rect x={-52} y={-12} width={104} height={20} rx={4} fill="#0F172A" opacity={0.86} />
              <text
                x={0}
                y={2}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                L:{lenPx} · {angleDeg}°
              </text>
            </g>
          </g>
        );
      })()}

      {/* Single Circle Selection (Dashed circle contour — NO rectangle!) */}
      {selectedAnn && selectedAnn.kind === 'circle' && !activeLassoPts && (() => {
        const { cx, cy, r } = selectedAnn;
        const cardinalPts = [
          { x: cx + r, y: cy, cursor: 'ew-resize' },
          { x: cx - r, y: cy, cursor: 'ew-resize' },
          { x: cx, y: cy + r, cursor: 'ns-resize' },
          { x: cx, y: cy - r, cursor: 'ns-resize' },
        ];
        return (
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={r + 5}
              fill="rgba(29, 78, 216, 0.04)"
              stroke="#1D4ED8"
              strokeWidth={1.6}
              strokeDasharray="6 4"
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {/* Move handle at center */}
            <circle
              cx={cx}
              cy={cy}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) =>
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: cx,
                  startY: cy,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                })
              }
            />
            {cardinalPts.map((hp, i) => (
              <circle
                key={i}
                cx={hp.x}
                cy={hp.y}
                r={5.5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                style={{ cursor: hp.cursor }}
                className="pointer-events-auto"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'circle_r', initial: selectedAnn })
                }
              />
            ))}
            <g transform={`translate(${cx}, ${cy - r - 18})`}>
              <rect x={-38} y={-12} width={76} height={20} rx={4} fill="#0F172A" opacity={0.86} />
              <text
                x={0}
                y={2}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                r = {Math.round(r)} px
              </text>
            </g>
          </g>
        );
      })()}

      {/* Single Ellipse Selection (Dashed ellipse contour — NO rectangle!) */}
      {selectedAnn && selectedAnn.kind === 'ellipse' && !activeLassoPts && (() => {
        const { cx, cy, rx, ry, rotation } = selectedAnn;
        const rotDeg = (rotation * 180) / Math.PI;
        return (
          <g transform={`rotate(${rotDeg} ${cx} ${cy})`}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx + 5}
              ry={ry + 5}
              fill="rgba(29, 78, 216, 0.04)"
              stroke="#1D4ED8"
              strokeWidth={1.6}
              strokeDasharray="6 4"
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {/* Rotation stem */}
            <line x1={cx} y1={cy - ry - 5} x2={cx} y2={cy - ry - 24} stroke="#1D4ED8" strokeWidth={1.5} strokeDasharray="3 3" />
            <circle
              cx={cx}
              cy={cy - ry - 26}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-grab"
              onPointerDown={(e) =>
                startHandleDrag(e, { kind: 'ellipse_rotate', initial: selectedAnn })
              }
            />
            {/* Center move handle */}
            <circle
              cx={cx}
              cy={cy}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {/* Horizontal rx handles */}
            {[cx - rx, cx + rx].map((hx, idx) => (
              <circle
                key={`rx_${idx}`}
                cx={hx}
                cy={cy}
                r={5.5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                className="pointer-events-auto cursor-ew-resize"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'ellipse_rx', initial: selectedAnn })
                }
              />
            ))}
            {/* Vertical ry handles */}
            {[cy - ry, cy + ry].map((hy, idx) => (
              <circle
                key={`ry_${idx}`}
                cx={cx}
                cy={hy}
                r={5.5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                className="pointer-events-auto cursor-ns-resize"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'ellipse_ry', initial: selectedAnn })
                }
              />
            ))}
            <g transform={`translate(${cx}, ${cy + ry + 18})`}>
              <rect x={-48} y={-10} width={96} height={19} rx={4} fill="#0F172A" opacity={0.86} />
              <text
                x={0}
                y={3}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                a:{Math.round(rx)} · b:{Math.round(ry)}
              </text>
            </g>
          </g>
        );
      })()}

      {/* Single Rectangle Selection */}
      {selectedAnn && selectedAnn.kind === 'rect' && !activeLassoPts && (() => {
        const { cx, cy, w, h, rotation } = selectedAnn;
        const rotDeg = (rotation * 180) / Math.PI;
        const hw = w / 2;
        const hh = h / 2;
        return (
          <g transform={`rotate(${rotDeg} ${cx} ${cy})`}>
            <rect
              x={cx - hw - 4}
              y={cy - hh - 4}
              width={w + 8}
              height={h + 8}
              fill="rgba(29, 78, 216, 0.04)"
              stroke="#1D4ED8"
              strokeWidth={1.6}
              strokeDasharray="6 4"
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {/* Rotation stem */}
            <line x1={cx} y1={cy - hh - 4} x2={cx} y2={cy - hh - 23} stroke="#1D4ED8" strokeWidth={1.5} strokeDasharray="3 3" />
            <circle
              cx={cx}
              cy={cy - hh - 25}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-grab"
              onPointerDown={(e) =>
                startHandleDrag(e, { kind: 'rect_rotate', initial: selectedAnn })
              }
            />
            {/* Center move handle */}
            <circle
              cx={cx}
              cy={cy}
              r={6}
              fill="#FFFFFF"
              stroke="#1D4ED8"
              strokeWidth={2}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {/* Edge width handles */}
            {[cx - hw, cx + hw].map((hx, idx) => (
              <circle
                key={`rw_${idx}`}
                cx={hx}
                cy={cy}
                r={5.5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                className="pointer-events-auto cursor-ew-resize"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'rect_w', initial: selectedAnn })
                }
              />
            ))}
            {/* Edge height handles */}
            {[cy - hh, cy + hh].map((hy, idx) => (
              <circle
                key={`rh_${idx}`}
                cx={cx}
                cy={hy}
                r={5.5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                className="pointer-events-auto cursor-ns-resize"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'rect_h', initial: selectedAnn })
                }
              />
            ))}
            {/* Corner handles */}
            {[
              { x: cx - hw, y: cy - hh },
              { x: cx + hw, y: cy - hh },
              { x: cx - hw, y: cy + hh },
              { x: cx + hw, y: cy + hh },
            ].map((cp, idx) => (
              <circle
                key={`rc_${idx}`}
                cx={cp.x}
                cy={cp.y}
                r={5}
                fill="#FFFFFF"
                stroke="#1D4ED8"
                strokeWidth={2}
                className="pointer-events-auto cursor-nwse-resize"
                onPointerDown={(e) =>
                  startHandleDrag(e, { kind: 'rect_corner', initial: selectedAnn })
                }
              />
            ))}
            <g transform={`translate(${cx}, ${cy + hh + 18})`}>
              <rect x={-48} y={-10} width={96} height={19} rx={4} fill="#0F172A" opacity={0.86} />
              <text
                x={0}
                y={3}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                {Math.round(w)} × {Math.round(h)}
              </text>
            </g>
          </g>
        );
      })()}

      {/* Single LaTeX or Image Selection */}
      {selectedAnn && (selectedAnn.kind === 'latex' || selectedAnn.kind === 'image') && !activeLassoPts && (() => {
        const box = getAnnotationBounds(selectedAnn);
        const w = box.maxX - box.minX;
        const h = box.maxY - box.minY;
        const corners: { id: BoxResizeHandle; x: number; y: number; cursor: string }[] = [
          { id: 'nw', x: box.minX - 4, y: box.minY - 4, cursor: 'nwse-resize' },
          { id: 'ne', x: box.maxX + 4, y: box.minY - 4, cursor: 'nesw-resize' },
          { id: 'se', x: box.maxX + 4, y: box.maxY + 4, cursor: 'nwse-resize' },
          { id: 'sw', x: box.minX - 4, y: box.maxY + 4, cursor: 'nesw-resize' },
        ];
        return (
          <g>
            <rect
              x={box.minX - 4}
              y={box.minY - 4}
              width={w + 8}
              height={h + 8}
              fill="rgba(29, 78, 216, 0.04)"
              stroke="#1D4ED8"
              strokeWidth={1.6}
              strokeDasharray="6 4"
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => {
                const p = toPageCoords(e.clientX, e.clientY);
                startHandleDrag(e, {
                  kind: 'move_group',
                  startX: p.x,
                  startY: p.y,
                  initialItems: [selectedAnn],
                  initialLasso: null,
                });
              }}
            />
            {corners.map((hp) => (
              <circle
                key={hp.id}
                cx={hp.x}
                cy={hp.y}
                r={5.5}
                fill="#FFFFFF"
                stroke="#1D4ED8"
                strokeWidth={2}
                style={{ cursor: hp.cursor }}
                className="pointer-events-auto"
                onPointerDown={(e) =>
                  startHandleDrag(e, {
                    kind: 'scale_group',
                    handle: hp.id,
                    initialBox: box,
                    initialItems: [selectedAnn],
                    initialLasso: null,
                  })
                }
              />
            ))}
            {selectedAnn.kind === 'latex' && onEditLatex && (
              <g
                transform={`translate(${box.cx}, ${Math.max(20, box.minY - 18)})`}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onEditLatex(selectedAnn);
                }}
              >
                <rect x={-52} y={-11} width={104} height={21} rx={4} fill="#1D4ED8" />
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={10}
                  fontWeight={600}
                >
                  Modifica LaTeX
                </text>
              </g>
            )}
          </g>
        );
      })()}

      {/* Any Freehand Stroke OR Lasso Selection: Preserves freeform dashed lasso OR true stroke convex hull/contour (NO rectangle!) */}
      {(activeLassoPts || selectedAnns.length > 1 || (selectedAnn && selectedAnn.kind === 'stroke')) && (() => {
        const box = getCombinedBounds(selectedAnns);
        const mx = (box.minX + box.maxX) / 2;
        const my = (box.minY + box.maxY) / 2;
        const pad = 6;
        const hullPts =
          !activeLassoPts && selectedAnn && selectedAnn.kind === 'stroke'
            ? expandPolygon(computeConvexHull(selectedAnn.points), 7)
            : null;

        const cardinalHandles: { id: BoxResizeHandle; x: number; y: number; cursor: string }[] = [
          { id: 'n', x: mx, y: box.minY - pad, cursor: 'ns-resize' },
          { id: 'e', x: box.maxX + pad, y: my, cursor: 'ew-resize' },
          { id: 's', x: mx, y: box.maxY + pad, cursor: 'ns-resize' },
          { id: 'w', x: box.minX - pad, y: my, cursor: 'ew-resize' },
        ];

        return (
          <g>
            {/* Dashed highlight directly on every selected item's actual shape */}
            {selectedAnns.map((item) => {
              if (item.kind === 'stroke') {
                return (
                  <path
                    key={`sel_${item.id}`}
                    d={pointsToSmoothSvgPath(item.points)}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={item.width + 6}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.35}
                  />
                );
              }
              if (item.kind === 'line') {
                return (
                  <line
                    key={`sel_${item.id}`}
                    x1={item.x1}
                    y1={item.y1}
                    x2={item.x2}
                    y2={item.y2}
                    stroke="#1D4ED8"
                    strokeWidth={item.width + 5}
                    strokeDasharray="6 4"
                    opacity={0.45}
                  />
                );
              }
              if (item.kind === 'circle') {
                return (
                  <circle
                    key={`sel_${item.id}`}
                    cx={item.cx}
                    cy={item.cy}
                    r={item.r + 4}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                );
              }
              if (item.kind === 'rect') {
                return (
                  <rect
                    key={`sel_${item.id}`}
                    x={item.cx - item.w / 2 - 4}
                    y={item.cy - item.h / 2 - 4}
                    width={item.w + 8}
                    height={item.h + 8}
                    transform={`rotate(${(item.rotation * 180) / Math.PI} ${item.cx} ${item.cy})`}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                );
              }
              if (item.kind === 'latex') {
                return (
                  <rect
                    key={`sel_${item.id}`}
                    x={item.x - 4}
                    y={item.y - 4}
                    width={item.boxW + 8}
                    height={item.boxH + 8}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                );
              }
              if (item.kind === 'image') {
                return (
                  <rect
                    key={`sel_${item.id}`}
                    x={item.x - 4}
                    y={item.y - 4}
                    width={item.w + 8}
                    height={item.h + 8}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={1.6}
                    strokeDasharray="6 4"
                  />
                );
              }
              return (
                <ellipse
                  key={`sel_${item.id}`}
                  cx={item.cx}
                  cy={item.cy}
                  rx={item.rx + 4}
                  ry={item.ry + 4}
                  transform={`rotate(${(item.rotation * 180) / Math.PI} ${item.cx} ${item.cy})`}
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth={1.6}
                  strokeDasharray="6 4"
                />
              );
            })}

            {/* Freeform dashed lasso contour OR convex hull contour (never a rectangle!) */}
            {activeLassoPts && activeLassoPts.length >= 3 ? (
              <path
                d={`${pointsToSmoothSvgPath(activeLassoPts)} Z`}
                fill="rgba(29, 78, 216, 0.06)"
                stroke="#1D4ED8"
                strokeWidth={1.7}
                strokeDasharray="6 4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-auto cursor-move"
                onPointerDown={(e) => {
                  const p = toPageCoords(e.clientX, e.clientY);
                  startHandleDrag(e, {
                    kind: 'move_group',
                    startX: p.x,
                    startY: p.y,
                    initialItems: selectedAnns,
                    initialLasso: activeLassoPts,
                  });
                }}
              />
            ) : hullPts && hullPts.length >= 3 ? (
              <polygon
                points={hullPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="rgba(29, 78, 216, 0.05)"
                stroke="#1D4ED8"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                strokeLinejoin="round"
                className="pointer-events-auto cursor-move"
                onPointerDown={(e) => {
                  const p = toPageCoords(e.clientX, e.clientY);
                  startHandleDrag(e, {
                    kind: 'move_group',
                    startX: p.x,
                    startY: p.y,
                    initialItems: selectedAnns,
                    initialLasso: null,
                  });
                }}
              />
            ) : null}

            {/* Subtle circular scale handles at cardinal extrema (no rectangular frame!) */}
            {cardinalHandles.map((h) => (
              <circle
                key={h.id}
                cx={h.x}
                cy={h.y}
                r={5}
                fill="#1D4ED8"
                stroke="#FFFFFF"
                strokeWidth={1.75}
                style={{ cursor: h.cursor }}
                className="pointer-events-auto"
                onPointerDown={(e) =>
                  startHandleDrag(e, {
                    kind: 'scale_group',
                    handle: h.id,
                    initialBox: box,
                    initialItems: selectedAnns,
                    initialLasso: activeLassoPts,
                  })
                }
              />
            ))}
          </g>
        );
      })()}
    </svg>
  );
}
