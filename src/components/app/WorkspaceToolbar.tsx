
import { SmartOptionsPopover } from './toolbar/SmartOptionsPopover';
import { ToolbarSubBar } from './toolbar/ToolbarSubBar';
import { ToolbarRightGroup } from './toolbar/ToolbarRightGroup';
import { ToolbarLeftGroup } from './toolbar/ToolbarLeftGroup';
import type { AppController } from '../../hooks/useAppController';

/** Barra degli strumenti di lavoro. */
export function WorkspaceToolbar({ c }: { c: AppController }) {
  const {
    doc,
    isProjectionMode,
  } = c;
  return (
    <>
      {/* Primary Workspace Toolbar — Organized, Responsive Wrapping, Never Overflows */}
      {!isProjectionMode && doc && (
        <div className="relative z-20 shrink-0 border-b border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:px-4">
            <ToolbarLeftGroup c={c} />

            <ToolbarRightGroup c={c} />
          </div>

          <ToolbarSubBar c={c} />

          <SmartOptionsPopover c={c} />
        </div>
      )}
    </>
  );
}
