import React from 'react';
import type { LessonPage } from '../types/lesson';

/** Fondo della pagina (rigato, quadretti, carta millimetrata, piano cartesiano). Per i PDF e i fogli bianchi non disegna nulla. */
export const PageTemplateBackground: React.FC<{ page: LessonPage }> = React.memo(({ page }) => {
  if (page.template === 'pdf' || page.template === 'blank') return null;

  if (page.template === 'lined') {
    const lines: number[] = [];
    for (let y = 84; y < page.height - 40; y += 28) lines.push(y);
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${page.width} ${page.height}`}
      >
        <line x1={72} y1={0} x2={72} y2={page.height} stroke="#F5B7B1" strokeWidth={1.1} />
        {lines.map((y) => (
          <line key={y} x1={0} y1={y} x2={page.width} y2={y} stroke="#DCE3EE" strokeWidth={0.8} />
        ))}
      </svg>
    );
  }

  if (page.template === 'grid5mm') {
    const step = page.width / 42; // 210mm A4 / 5mm = 42 quadretti esatti (18.9px)
    const patternId = `grid5mm_${page.index}`;
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${page.width} ${page.height}`}
      >
        <defs>
          <pattern id={patternId} width={step} height={step} patternUnits="userSpaceOnUse">
            <path
              d={`M ${step} 0 L 0 0 0 ${step}`}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth={0.75}
            />
          </pattern>
        </defs>
        <rect width={page.width} height={page.height} fill={`url(#${patternId})`} />
      </svg>
    );
  }

  if (page.template === 'millimeter') {
    const step1mm = page.width / 210; // 1 mm (~3.78px)
    const step5mm = step1mm * 5;
    const step10mm = step1mm * 10;
    const p1 = `mm1_${page.index}`;
    const p5 = `mm5_${page.index}`;
    const p10 = `mm10_${page.index}`;
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${page.width} ${page.height}`}
      >
        <defs>
          <pattern id={p1} width={step1mm} height={step1mm} patternUnits="userSpaceOnUse">
            <path d={`M ${step1mm} 0 L 0 0 0 ${step1mm}`} fill="none" stroke="#EDF2F7" strokeWidth={0.45} />
          </pattern>
          <pattern id={p5} width={step5mm} height={step5mm} patternUnits="userSpaceOnUse">
            <path d={`M ${step5mm} 0 L 0 0 0 ${step5mm}`} fill="none" stroke="#D5DFEB" strokeWidth={0.65} />
          </pattern>
          <pattern id={p10} width={step10mm} height={step10mm} patternUnits="userSpaceOnUse">
            <path d={`M ${step10mm} 0 L 0 0 0 ${step10mm}`} fill="none" stroke="#B6C4D6" strokeWidth={0.95} />
          </pattern>
        </defs>
        <rect width={page.width} height={page.height} fill={`url(#${p1})`} />
        <rect width={page.width} height={page.height} fill={`url(#${p5})`} />
        <rect width={page.width} height={page.height} fill={`url(#${p10})`} />
      </svg>
    );
  }

  if (page.template === 'cartesian') {
    const cx = page.width / 2;
    const cy = page.height / 2;
    const patternId = `cart_${page.index}`;
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${page.width} ${page.height}`}
      >
        <defs>
          <pattern id={patternId} width={20} height={20} patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E8EEF6" strokeWidth={0.75} />
          </pattern>
        </defs>
        <rect width={page.width} height={page.height} fill={`url(#${patternId})`} />
        {/* X axis */}
        <line x1={28} y1={cy} x2={page.width - 28} y2={cy} stroke="#475569" strokeWidth={1.5} />
        <polygon points={`${page.width - 24},${cy} ${page.width - 34},${cy - 4} ${page.width - 34},${cy + 4}`} fill="#475569" />
        <text x={page.width - 36} y={cy - 10} fontSize={13} fill="#475569" fontStyle="italic" fontFamily="serif">x</text>
        {/* Y axis */}
        <line x1={cx} y1={page.height - 28} x2={cx} y2={28} stroke="#475569" strokeWidth={1.5} />
        <polygon points={`${cx},24 ${cx - 4},34 ${cx + 4},34`} fill="#475569" />
        <text x={cx + 10} y={36} fontSize={13} fill="#475569" fontStyle="italic" fontFamily="serif">y</text>
        <text x={cx - 14} y={cy + 15} fontSize={12} fill="#64748B" fontStyle="italic" fontFamily="serif">O</text>
      </svg>
    );
  }

  return null;
});
PageTemplateBackground.displayName = 'PageTemplateBackground';
