import type { ToolType } from '../types/lesson';

const cache = new Map<string, string>();

/** Cursore a puntino: un cerchietto pieno del colore dato, con un bordo che si vede su ogni sfondo. */
export function dotCursor(fill: string, stroke = '#ffffff'): string {
  const key = `${fill}|${stroke}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'>` +
    `<circle cx='8' cy='8' r='3.2' fill='${fill}' stroke='${stroke}' stroke-width='1.4'/></svg>`;
  const css = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 8 8, crosshair`;
  cache.set(key, css);
  return css;
}

/** Il cursore da mostrare sulla pagina per lo strumento scelto: la punta è un puntino, non una crocetta. */
export function cursorForTool(tool: ToolType, penColor: string, highlighterColor: string): string {
  switch (tool) {
    case 'select':
      return 'default';
    case 'pen':
      return dotCursor(penColor);
    case 'highlighter':
      return dotCursor(highlighterColor, '#475569');
    case 'laser':
      return dotCursor('#dc2626');
    default:
      return dotCursor('#475569');
  }
}
