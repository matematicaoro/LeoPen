import {
  PDFDocument,
  rgb,
  degrees,
  LineCapStyle,
  LineJoinStyle,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  setLineWidth,
  setLineCap,
  setLineJoin,
  setStrokingColor,
  setFillingColor,
  moveTo,
  lineTo,
  appendQuadraticCurve,
  closePath,
  stroke,
  fill,
  setGraphicsState,
  PDFName,
  PDFNumber,
} from 'pdf-lib';
import katex from 'katex';
import { toCanvas } from 'html-to-image';
import type {
  AnnotationItem,
  LessonDocument,
  LessonPage,
  PageTemplate,
} from '../types/lesson';
import { getPressureOutlinePoints, getRectCorners, isHighlighterAnnotation, uid } from './geometry';

/** Opacità dell'evidenziatore nel PDF esportato (strumento a mano libera e forme riconosciute). */
const HIGHLIGHTER_OPACITY = 0.42;

export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;

// A4 size in PDF points (72 DPI)
const PDF_A4_WIDTH = 595.28;
const PDF_A4_HEIGHT = 841.89;

export function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return base64ToUint8Array(base64);
}

async function convertDataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, img.naturalWidth || 300);
      canvas.height = Math.max(1, img.naturalHeight || 200);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(dataUrlToUint8Array(canvas.toDataURL('image/png')));
    };
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });
}

function latexToReadableText(latex: string): string {
  return latex
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\int/g, '∫')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\lim/g, 'lim')
    .replace(/\\infty/g, '∞')
    .replace(/\\partial/g, '∂')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\pm/g, '±')
    .replace(/\\forall/g, '∀')
    .replace(/\\exists/g, '∃')
    .replace(/\\in/g, '∈')
    .replace(/\\subseteq/g, '⊆')
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbb\{N\}/g, 'ℕ')
    .replace(/\\mathbb\{Z\}/g, 'ℤ')
    .replace(/\\,|\\;|\\:|\\!/g, ' ')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderLatexFallbackPngBytes(
  latex: string,
  color: string,
  fontSize: number
): { bytes: Uint8Array; width: number; height: number } {
  const text = latexToReadableText(latex) || latex;
  const scale = 3;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }
  const fontSpec = `italic ${fontSize}px "Times New Roman", Georgia, serif`;
  ctx.font = fontSpec;
  const metrics = ctx.measureText(text);
  const w = Math.max(40, Math.ceil(metrics.width + 20));
  const h = Math.max(28, Math.ceil(fontSize * 1.6));

  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  ctx.font = fontSpec;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);

  return {
    bytes: dataUrlToUint8Array(canvas.toDataURL('image/png')),
    width: w,
    height: h,
  };
}

function canvasHasVisiblePixels(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return false;
  try {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 5) return true;
    }
    return false;
  } catch {
    return true;
  }
}

async function renderLatexToPngBytes(
  latex: string,
  color: string,
  fontSize: number,
  boxW: number,
  boxH: number
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  // Host is offscreen so the user never sees a flicker, while wrapper itself stays static at (0,0)
  // so html-to-image's <foreignObject> clone does NOT inherit negative left/top coordinates.
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';

  const wrapper = document.createElement('div');
  wrapper.style.position = 'static';
  wrapper.style.display = 'inline-flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.minWidth = `${Math.max(40, Math.round(boxW))}px`;
  wrapper.style.minHeight = `${Math.max(24, Math.round(boxH))}px`;
  wrapper.style.padding = '4px 8px';
  wrapper.style.margin = '0';
  wrapper.style.color = color;
  wrapper.style.fontSize = `${fontSize}px`;
  wrapper.style.lineHeight = '1.25';
  wrapper.style.background = 'transparent';
  wrapper.style.whiteSpace = 'nowrap';
  wrapper.innerHTML = katex.renderToString(latex, {
                trust: false,
                maxExpand: 1000,
                maxSize: 20,
    displayMode: true,
    throwOnError: false,
    strict: false,
  });

  host.appendChild(wrapper);
  document.body.appendChild(host);

  try {
    const rect = wrapper.getBoundingClientRect();
    const w = Math.max(20, Math.ceil(rect.width || boxW));
    const h = Math.max(20, Math.ceil(rect.height || boxH));
    const pixelRatio = 3;

    const canvas = await toCanvas(wrapper, {
      pixelRatio,
      width: w,
      height: h,
      canvasWidth: w * pixelRatio,
      canvasHeight: h * pixelRatio,
      cacheBust: false,
    });

    if (canvasHasVisiblePixels(canvas)) {
      return {
        bytes: dataUrlToUint8Array(canvas.toDataURL('image/png')),
        width: w,
        height: h,
      };
    }
  } catch {
    // Fall through to clean Unicode canvas fallback
  } finally {
    host.remove();
  }

  return renderLatexFallbackPngBytes(latex, color, fontSize);
}

export function createGeneratedLessonDocument(options: {
  title: string;
  courseName: string;
  pageCount: number;
  template: PageTemplate;
}): LessonDocument {
  const now = Date.now();
  const pages: LessonPage[] = Array.from({ length: options.pageCount }, (_, idx) => ({
    index: idx,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    template: options.template,
    label: `Pagina ${idx + 1}`,
  }));

  return {
    id: uid('doc'),
    title: options.title.trim() || 'Esercitazione di Matematica',
    courseName: options.courseName.trim() || 'Matematica · Lavagna',
    createdAt: now,
    updatedAt: now,
    pdfBase64: null,
    pages,
    annotations: [],
  };
}

function drawTemplateVectorBackground(
  pdfPage: ReturnType<PDFDocument['addPage']>,
  template: PageTemplate,
  pageW: number,
  pageH: number
) {
  if (template === 'blank' || template === 'pdf') return;

  const gridColorMinor = rgb(0.9, 0.92, 0.96);
  const gridColorMajor = rgb(0.81, 0.85, 0.91);
  const axisColor = rgb(0.28, 0.36, 0.48);

  if (template === 'lined') {
    const step = (28 / PAGE_HEIGHT) * pageH;
    const marginX = (72 / PAGE_WIDTH) * pageW;
    pdfPage.drawLine({
      start: { x: marginX, y: 0 },
      end: { x: marginX, y: pageH },
      thickness: 0.75,
      color: rgb(0.95, 0.72, 0.72),
    });
    for (let y = pageH - step * 3; y > step * 1.5; y -= step) {
      pdfPage.drawLine({
        start: { x: 0, y },
        end: { x: pageW, y },
        thickness: 0.5,
        color: gridColorMajor,
      });
    }
    return;
  }

  if (template === 'grid5mm') {
    const step = pageW / 42; // 210mm A4 / 5mm = 42 quadretti esatti (5 mm reali)
    const gridColor5mm = rgb(0.79, 0.84, 0.9);
    for (let x = 0; x <= pageW + 0.1; x += step) {
      pdfPage.drawLine({
        start: { x, y: 0 },
        end: { x, y: pageH },
        thickness: 0.45,
        color: gridColor5mm,
      });
    }
    for (let y = pageH; y >= -0.1; y -= step) {
      pdfPage.drawLine({
        start: { x: 0, y },
        end: { x: pageW, y },
        thickness: 0.45,
        color: gridColor5mm,
      });
    }
    return;
  }

  if (template === 'millimeter') {
    const step = pageW / 210; // 1 mm reale su A4
    let col = 0;
    for (let x = 0; x <= pageW + 0.1; x += step) {
      const is10 = col % 10 === 0;
      const is5 = col % 5 === 0;
      pdfPage.drawLine({
        start: { x, y: 0 },
        end: { x, y: pageH },
        thickness: is10 ? 0.55 : is5 ? 0.35 : 0.2,
        color: is10 ? rgb(0.73, 0.78, 0.85) : is5 ? rgb(0.83, 0.87, 0.92) : gridColorMinor,
      });
      col++;
    }
    let row = 0;
    for (let y = pageH; y >= -0.1; y -= step) {
      const is10 = row % 10 === 0;
      const is5 = row % 5 === 0;
      pdfPage.drawLine({
        start: { x: 0, y },
        end: { x: pageW, y },
        thickness: is10 ? 0.55 : is5 ? 0.35 : 0.2,
        color: is10 ? rgb(0.73, 0.78, 0.85) : is5 ? rgb(0.83, 0.87, 0.92) : gridColorMinor,
      });
      row++;
    }
    return;
  }

  if (template === 'cartesian') {
    const step = (20 / PAGE_WIDTH) * pageW;
    for (let x = 0; x <= pageW; x += step) {
      pdfPage.drawLine({
        start: { x, y: 0 },
        end: { x, y: pageH },
        thickness: 0.35,
        color: gridColorMinor,
      });
    }
    for (let y = pageH; y >= 0; y -= step) {
      pdfPage.drawLine({
        start: { x: 0, y },
        end: { x: pageW, y },
        thickness: 0.35,
        color: gridColorMinor,
      });
    }
    // Center axes
    const cx = pageW / 2;
    const cy = pageH / 2;
    pdfPage.drawLine({
      start: { x: 24, y: cy },
      end: { x: pageW - 24, y: cy },
      thickness: 1.1,
      color: axisColor,
    });
    pdfPage.drawLine({
      start: { x: cx, y: 24 },
      end: { x: cx, y: pageH - 24 },
      thickness: 1.1,
      color: axisColor,
    });
  }
}

export async function exportVectorPdf(doc: LessonDocument): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  pdfDoc.setTitle(doc.title);
  pdfDoc.setSubject(doc.courseName);
  pdfDoc.setCreator('Leo Pen');

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Create ExtGState for translucent pastel highlighters
  const highlighterGsName = PDFName.of('GS_HL_40');
  const gsDict = pdfDoc.context.obj({
    Type: 'ExtGState',
    ca: PDFNumber.of(HIGHLIGHTER_OPACITY),
    CA: PDFNumber.of(HIGHLIGHTER_OPACITY),
  });
  const gsRef = pdfDoc.context.register(gsDict);

  // Assemble pages in exact LessonDocument order (preserving intermediate inserted template pages)
  if (doc.pdfBlob || doc.pdfBase64) {
    const srcPdf = await PDFDocument.load(doc.pdfBlob ? await doc.pdfBlob.arrayBuffer() : base64ToUint8Array(doc.pdfBase64!));
    const srcIndicesToCopy: number[] = [];
    const docIdxToCopySlot = new Map<number, number>();
    doc.pages.forEach((lp, i) => {
      if (lp.template === 'pdf' && lp.pdfPageNumber && lp.pdfPageNumber <= srcPdf.getPageCount()) {
        docIdxToCopySlot.set(i, srcIndicesToCopy.length);
        srcIndicesToCopy.push(lp.pdfPageNumber - 1);
      }
    });
    const copiedPages = srcIndicesToCopy.length > 0 ? await pdfDoc.copyPages(srcPdf, srcIndicesToCopy) : [];

    for (let i = 0; i < doc.pages.length; i++) {
      const lp = doc.pages[i];
      const copySlot = docIdxToCopySlot.get(i);
      if (copySlot !== undefined && copiedPages[copySlot]) {
        pdfDoc.addPage(copiedPages[copySlot]);
      } else {
        let w = lp.pdfWidth ?? PDF_A4_WIDTH;
        let h = lp.pdfHeight ?? (lp.height / lp.width) * w;
        const ref = lp.sizeReferencePdfPage;
        if ((!lp.pdfWidth || !lp.pdfHeight) && ref && ref <= srcPdf.getPageCount()) {
          const original = srcPdf.getPage(ref - 1);
          const crop = original.getCropBox();
          const media = original.getMediaBox();
          const cw = Math.min(crop.x + crop.width, media.x + media.width) - Math.max(crop.x, media.x);
          const ch = Math.min(crop.y + crop.height, media.y + media.height) - Math.max(crop.y, media.y);
          const rotated = Math.abs(original.getRotation().angle % 180) === 90;
          const userUnit = original.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
          if (cw > 0 && ch > 0) {
            w = (rotated ? ch : cw) * userUnit;
            h = (rotated ? cw : ch) * userUnit;
          }
        }
        const added = pdfDoc.addPage([w, h]);
        drawTemplateVectorBackground(added, lp.template, w, h);
      }
    }
  } else {
    for (let i = 0; i < doc.pages.length; i++) {
      const lp = doc.pages[i];
      const added = pdfDoc.addPage([PDF_A4_WIDTH, PDF_A4_HEIGHT]);
      drawTemplateVectorBackground(added, lp.template, PDF_A4_WIDTH, PDF_A4_HEIGHT);
      if (i === 0) {
        added.drawText(doc.title, {
          x: 34,
          y: PDF_A4_HEIGHT - 36,
          size: 13,
          font,
          color: rgb(0.12, 0.16, 0.24),
        });
        added.drawText(doc.courseName, {
          x: 34,
          y: PDF_A4_HEIGHT - 51,
          size: 9,
          font,
          color: rgb(0.42, 0.47, 0.55),
        });
      }
    }
  }

  const pdfPages = pdfDoc.getPages();

  // Group annotations by page (highlighters first, then images/latex, then ink & shapes)
  for (let pIdx = 0; pIdx < doc.pages.length; pIdx++) {
    const lp = doc.pages[pIdx];
    const pdfPage = pdfPages[pIdx];
    if (!pdfPage) continue;

    const { width: pdfW, height: pdfH } = pdfPage.getSize();
    const scaleX = pdfW / lp.width;
    const scaleY = pdfH / lp.height;
    const scaleStroke = (scaleX + scaleY) / 2;

    // Attach ExtGState resource to page
    const resources = pdfPage.node.Resources();
    if (resources) {
      let extGStates = resources.lookup(PDFName.of('ExtGState'));
      if (!extGStates) {
        const map = pdfDoc.context.obj({});
        resources.set(PDFName.of('ExtGState'), map);
        extGStates = map;
      }
      if ('set' in extGStates && typeof extGStates.set === 'function') {
        extGStates.set(highlighterGsName, gsRef);
      }
    }

    const toPdfX = (x: number) => x * scaleX;
    const toPdfY = (y: number) => pdfH - y * scaleY;

    const pageAnns = doc.annotations.filter((a) => a.pageIndex === pIdx);
    const ordered: AnnotationItem[] = [
      ...pageAnns.filter(isHighlighterAnnotation),
      ...pageAnns.filter((a) => a.kind === 'image' || a.kind === 'latex'),
      ...pageAnns.filter((a) => !isHighlighterAnnotation(a) && a.kind !== 'image' && a.kind !== 'latex'),
    ];

    for (const ann of ordered) {
      if (ann.kind === 'image') {
        try {
          let embedded;
          if (ann.dataUrl.startsWith('data:image/png')) {
            embedded = await pdfDoc.embedPng(dataUrlToUint8Array(ann.dataUrl));
          } else if (ann.dataUrl.startsWith('data:image/jpeg') || ann.dataUrl.startsWith('data:image/jpg')) {
            embedded = await pdfDoc.embedJpg(dataUrlToUint8Array(ann.dataUrl));
          } else {
            const pngBytes = await convertDataUrlToPngBytes(ann.dataUrl);
            embedded = await pdfDoc.embedPng(pngBytes);
          }
          pdfPage.drawImage(embedded, {
            x: toPdfX(ann.x),
            y: toPdfY(ann.y + ann.h),
            width: ann.w * scaleX,
            height: ann.h * scaleY,
          });
        } catch {
          // ignore broken image
        }
        continue;
      }

      if (ann.kind === 'latex') {
        try {
          const rendered = await renderLatexToPngBytes(
            ann.latex,
            ann.color,
            ann.fontSize,
            ann.boxW,
            ann.boxH
          );
          const embedded = await pdfDoc.embedPng(rendered.bytes);
          const cx = ann.x + ann.boxW / 2;
          const cy = ann.y + ann.boxH / 2;
          const drawW = rendered.width * scaleX;
          const drawH = rendered.height * scaleY;
          pdfPage.drawImage(embedded, {
            x: toPdfX(cx - rendered.width / 2),
            y: toPdfY(cy + rendered.height / 2),
            width: drawW,
            height: drawH,
          });
        } catch {
          const readable = latexToReadableText(ann.latex) || 'formula';
          pdfPage.drawText(readable.replace(/[^\x20-\xFF]/g, '?'), {
            x: toPdfX(ann.x),
            y: toPdfY(ann.y + ann.boxH * 0.65),
            size: Math.max(8, ann.fontSize * scaleY * 0.75),
            font,
            color: hexToRgb(ann.color),
          });
        }
        continue;
      }

      const color = hexToRgb(ann.color);
      const thickness = Math.max(0.5, ann.width * scaleStroke);
      const shapeHighlighter = ann.kind !== 'stroke' && ann.highlighter === true;

      if (ann.kind === 'line') {
        pdfPage.drawLine({
          start: { x: toPdfX(ann.x1), y: toPdfY(ann.y1) },
          end: { x: toPdfX(ann.x2), y: toPdfY(ann.y2) },
          thickness,
          color,
          lineCap: LineCapStyle.Round,
          ...(shapeHighlighter ? { opacity: HIGHLIGHTER_OPACITY } : {}),
        });
        continue;
      }

      if (ann.kind === 'circle') {
        pdfPage.drawCircle({
          x: toPdfX(ann.cx),
          y: toPdfY(ann.cy),
          size: ann.r * scaleStroke,
          borderWidth: thickness,
          borderColor: color,
          ...(shapeHighlighter ? { borderOpacity: HIGHLIGHTER_OPACITY } : {}),
        });
        continue;
      }

      if (ann.kind === 'ellipse') {
        const rotDeg = (-ann.rotation * 180) / Math.PI;
        pdfPage.drawEllipse({
          x: toPdfX(ann.cx),
          y: toPdfY(ann.cy),
          xScale: ann.rx * scaleX,
          yScale: ann.ry * scaleY,
          rotate: degrees(rotDeg),
          borderWidth: thickness,
          borderColor: color,
          ...(shapeHighlighter ? { borderOpacity: HIGHLIGHTER_OPACITY } : {}),
        });
        continue;
      }

      if (ann.kind === 'rect') {
        const corners = getRectCorners(ann);
        pdfPage.pushOperators(
          pushGraphicsState(),
          ...(shapeHighlighter ? [setGraphicsState(highlighterGsName)] : []),
          setLineWidth(thickness),
          setLineJoin(LineJoinStyle.Round),
          setStrokingColor(color),
          moveTo(toPdfX(corners[0].x), toPdfY(corners[0].y)),
          lineTo(toPdfX(corners[1].x), toPdfY(corners[1].y)),
          lineTo(toPdfX(corners[2].x), toPdfY(corners[2].y)),
          lineTo(toPdfX(corners[3].x), toPdfY(corners[3].y)),
          closePath(),
          stroke(),
          popGraphicsState()
        );
        continue;
      }

      // Freehand Pen (pressure-sensitive filled outline) or Pastel Highlighter
      const pts = ann.points;
      if (pts.length === 0) continue;

      if (!ann.isHighlighter) {
        if (pts.length === 1) {
          pdfPage.drawCircle({
            x: toPdfX(pts[0].x),
            y: toPdfY(pts[0].y),
            size: Math.max(0.5, ann.width * 0.55 * scaleStroke),
            color,
          });
          continue;
        }
        const outline = getPressureOutlinePoints(pts, ann.width);
        if (outline.length >= 3) {
          const ops = [
            pushGraphicsState(),
            setFillingColor(color),
            moveTo(toPdfX(outline[0][0]), toPdfY(outline[0][1])),
            appendQuadraticCurve(
              toPdfX(outline[0][0]),
              toPdfY(outline[0][1]),
              toPdfX((outline[0][0] + outline[1][0]) / 2),
              toPdfY((outline[0][1] + outline[1][1]) / 2)
            ),
          ];
          for (let i = 1; i < outline.length; i++) {
            const [ax, ay] = outline[i];
            const [bx, by] = outline[(i + 1) % outline.length];
            ops.push(
              appendQuadraticCurve(
                toPdfX(ax),
                toPdfY(ay),
                toPdfX((ax + bx) / 2),
                toPdfY((ay + by) / 2)
              )
            );
          }
          ops.push(closePath(), fill(), popGraphicsState());
          pdfPage.pushOperators(...ops);
          continue;
        }
      }

      const ops = [
        pushGraphicsState(),
        setLineWidth(thickness),
        setLineCap(LineCapStyle.Round),
        setLineJoin(LineJoinStyle.Round),
        setStrokingColor(color),
      ];

      if (ann.isHighlighter) {
        ops.push(setGraphicsState(highlighterGsName));
      }

      ops.push(moveTo(toPdfX(pts[0].x), toPdfY(pts[0].y)));
      if (pts.length === 1) {
        ops.push(lineTo(toPdfX(pts[0].x) + 0.2, toPdfY(pts[0].y) + 0.2));
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ops.push(
            appendQuadraticCurve(
              toPdfX(pts[i].x),
              toPdfY(pts[i].y),
              toPdfX(midX),
              toPdfY(midY)
            )
          );
        }
        const last = pts[pts.length - 1];
        ops.push(lineTo(toPdfX(last.x), toPdfY(last.y)));
      }

      ops.push(stroke(), popGraphicsState());
      pdfPage.pushOperators(...ops);
    }
  }

  return pdfDoc.save();
}
