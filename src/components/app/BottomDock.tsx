import { Hand, LayoutGrid, PenTool } from 'lucide-react';
import type { AppController } from '../../hooks/useAppController';

/** Barra in basso, a portata di mano: Scrivi o Scorri, e le miniature. */
export function BottomDock({ c }: { c: AppController }) {
  const {
    doc, interactionMode, isProjectionMode, setInteractionMode, setSelectedAnnotationIds, setSidebarOpen,
    setThumbnailsSidebarOpen, thumbnailsSidebarOpen,
  } = c;
  if (!doc || isProjectionMode) return null;
  const base = 'flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold whitespace-nowrap transition-colors';
  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-3 py-1.5" role="group" aria-label="Modalità interazione schermo">
      <button
        type="button"
        title="Modalità Scrittura"
        aria-pressed={interactionMode === 'write'}
        onClick={() => setInteractionMode('write')}
        className={`${base} ${interactionMode === 'write' ? 'bg-blue-700 text-white shadow' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
      >
        <PenTool className="h-4 w-4" />
        <span>Scrivi</span>
      </button>
      <button
        type="button"
        title="Modalità Scorrimento e Zoom"
        aria-pressed={interactionMode === 'navigate'}
        onClick={() => { setInteractionMode('navigate'); setSelectedAnnotationIds([]); }}
        className={`${base} ${interactionMode === 'navigate' ? 'bg-teal-700 text-white shadow' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
      >
        <Hand className="h-4 w-4" />
        <span>Scorri</span>
      </button>
      <button
        type="button"
        title="Miniature pagine"
        aria-label="Miniature"
        aria-pressed={thumbnailsSidebarOpen}
        onClick={() => setThumbnailsSidebarOpen((v) => { const next = !v; if (next && window.innerWidth < 1024) setSidebarOpen(false); return next; })}
        className={`${base} ml-auto ${thumbnailsSidebarOpen ? 'border border-blue-600 bg-blue-50 text-blue-800' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
      >
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden sm:inline">Miniature</span>
      </button>
    </div>
  );
}
