import { SmartOptionsPopover } from './toolbar/SmartOptionsPopover';
import { ToolbarInsert, ToolbarTools, ToolbarUndoRedo } from './toolbar/ToolbarTools';
import { ExportButton, ToolbarMenus } from './toolbar/ToolbarMenus';
import type { AppController } from '../../hooks/useAppController';

/**
 * Barra degli strumenti su una sola riga: strumenti, colori e spessori sempre visibili,
 * poi i menu Pagine, Opzioni e File e il pulsante principale. Su schermi stretti la riga scorre.
 */
export function WorkspaceToolbar({ c }: { c: AppController }) {
  const { doc, isProjectionMode } = c;
  if (isProjectionMode || !doc) return null;
  return (
    <div className="relative z-40 shrink-0 border-b border-slate-200 bg-white">
      <div className="flex items-center gap-2 overflow-x-auto px-2.5 py-1.5 sm:px-4" role="toolbar" aria-label="Strumenti di scrittura">
        <ToolbarTools c={c} />
        <ToolbarInsert c={c} />
        <ToolbarUndoRedo c={c} />
        <div className="ml-auto flex shrink-0 items-center gap-2 pl-2 pr-1">
          <ToolbarMenus c={c} />
          <ExportButton c={c} />
        </div>
      </div>
      <SmartOptionsPopover c={c} />
    </div>
  );
}
