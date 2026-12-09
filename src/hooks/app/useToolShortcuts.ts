import { useEffect } from 'react';
import type { AppStateApi } from './useAppState';
import { HIGHLIGHTER_WIDTHS, PEN_WIDTHS } from '../../appConstants';
import { isEditableTarget, shortcutAction, stepWidth } from '../../utils/toolShortcuts';

/** Scorciatoie da tastiera per gli strumenti (P, H, E, L, R, [ e ]). */
export function useToolShortcuts(deps: AppStateApi) {
  const { doc, isProjectionMode, penWidth, highlighterWidth, setInteractionMode, setTool, setPenWidth, setHighlighterWidth, tool } = deps;

  useEffect(() => {
    if (!doc || isProjectionMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = shortcutAction({
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        inEditable: isEditableTarget(e.target),
      });
      if (!action) return;
      if (action.kind === 'tool') {
        setInteractionMode('write');
        setTool(action.tool);
        return;
      }
      if (tool === 'pen') setPenWidth(stepWidth(PEN_WIDTHS, penWidth, action.delta));
      else if (tool === 'highlighter') setHighlighterWidth(stepWidth(HIGHLIGHTER_WIDTHS, highlighterWidth, action.delta));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, isProjectionMode, tool, penWidth, highlighterWidth, setInteractionMode, setTool, setPenWidth, setHighlighterWidth]);
}
