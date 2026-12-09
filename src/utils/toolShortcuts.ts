import type { ToolType } from '../types/lesson';

export type ShortcutAction =
  | { kind: 'tool'; tool: ToolType }
  | { kind: 'width'; delta: 1 | -1 };

export interface ShortcutKeyInfo {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** true se il tasto è stato premuto in un campo di testo, un menu a tendina o una finestra aperta. */
  inEditable: boolean;
}

/**
 * Scorciatoie a tasto singolo, come in EditorPDF:
 * P penna, H evidenziatore, E gomma, L lazo, R laser, [ e ] spessore.
 * Con Ctrl, Cmd o Alt, o dentro un campo di testo, non fanno nulla.
 */
export function shortcutAction(e: ShortcutKeyInfo): ShortcutAction | null {
  if (e.inEditable || e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key.toLowerCase()) {
    case 'p': return { kind: 'tool', tool: 'pen' };
    case 'h': return { kind: 'tool', tool: 'highlighter' };
    case 'e': return { kind: 'tool', tool: 'eraser' };
    case 'l': return { kind: 'tool', tool: 'select' };
    case 'r': return { kind: 'tool', tool: 'laser' };
    case '[': return { kind: 'width', delta: -1 };
    case ']': return { kind: 'width', delta: 1 };
    default: return null;
  }
}

/** Sposta di un passo lo spessore scelto nella lista, senza uscire dai limiti. */
export function stepWidth(widths: readonly number[], current: number, delta: 1 | -1): number {
  const index = widths.indexOf(current);
  const from = index === -1 ? 0 : index;
  const next = Math.min(widths.length - 1, Math.max(0, from + delta));
  return widths[next];
}

/** Vero se il tasto arriva da un punto in cui si sta scrivendo o scegliendo qualcosa. */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  return !!el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]');
}
