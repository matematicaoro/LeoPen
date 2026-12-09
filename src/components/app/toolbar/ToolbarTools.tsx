import { X, PenTool, Highlighter, Eraser, Lasso, Crosshair, Sigma, ImagePlus, Copy, Scissors, ClipboardPaste, Trash2, Undo2, Redo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { HIGHLIGHTER_WIDTHS, PASTEL_HIGHLIGHTERS, PEN_COLORS, PEN_WIDTHS } from '../../../appConstants';
import type { ToolType } from '../../../types/lesson';
import type { AppController } from '../../../hooks/useAppController';

const ERASER_RADII = [8, 14, 24];

/** Diametro del pallino che mostra lo spessore, in pixel: cresce con lo spessore ma resta leggibile. */
export function sizeDot(value: number, kind: 'pen' | 'highlighter' | 'eraser'): number {
  const raw = kind === 'pen' ? 4 + value * 1.6 : kind === 'highlighter' ? value * 0.55 : value * 0.8;
  return Math.round(Math.min(20, Math.max(5, raw)));
}

const BTN = 'flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap transition-colors';

function ToolButton({ label, title, active, activeClass = 'bg-blue-700 text-white shadow', onClick, icon }: {
  label: string; title: string; active: boolean; activeClass?: string; onClick: () => void; icon: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`${BTN} ${active ? activeClass : 'text-slate-700 hover:bg-white'}`}
    >
      {icon}
      <span className="hidden 2xl:inline">{label === 'Evidenziatore' ? 'Evid.' : label}</span>
    </button>
  );
}

/** Strumenti di scrittura, colori e spessori sempre a vista (niente barra che cambia). */
export function ToolbarTools({ c }: { c: AppController }) {
  const {
    eraserMode, eraserRadius, highlighterColor, highlighterWidth, interactionMode, penColor, penWidth,
    setEraserMode, setEraserRadius, setHighlighterColor, setHighlighterWidth, setInteractionMode,
    setPenColor, setPenWidth, setTool, tool,
  } = c;
  const writing = interactionMode === 'write';
  const pick = (t: ToolType) => () => { setInteractionMode('write'); setTool(t); };
  const is = (t: ToolType) => tool === t && writing;

  const sizeButton = (value: number, current: number, onPick: (v: number) => void, kind: 'pen' | 'highlighter' | 'eraser') => {
    const on = value === current;
    const d = sizeDot(value, kind);
    return (
      <button
        key={value}
        type="button"
        aria-label={`${kind === 'eraser' ? 'Raggio' : 'Spessore'} ${value}`}
        title={`${kind === 'eraser' ? 'Raggio' : 'Spessore'} ${value}`}
        aria-pressed={on}
        onClick={() => onPick(value)}
        className={`flex h-9 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${on ? 'bg-blue-700' : 'hover:bg-white'}`}
      >
        <i className={`block rounded-full ${on ? 'bg-white' : 'bg-slate-700'}`} style={{ width: d, height: d }} />
      </button>
    );
  };

  return (
    <>
      <div role="group" aria-label="Strumenti" className="flex shrink-0 items-center gap-0.5 rounded-xl bg-slate-100 p-0.5">
        <ToolButton label="Penna" title="Penna (P)" active={is('pen')} onClick={pick('pen')} icon={<PenTool className="h-4 w-4" />} />
        <ToolButton label="Evidenziatore" title="Evidenziatore pastello (H)" active={is('highlighter')} onClick={pick('highlighter')} icon={<Highlighter className="h-4 w-4" />} />
        <ToolButton label="Laser" title="Puntatore laser temporaneo (R)" active={is('laser')} activeClass="bg-red-600 text-white shadow" onClick={pick('laser')} icon={<Crosshair className="h-4 w-4" />} />
        <ToolButton label="Gomma" title="Gomma (E)" active={is('eraser')} onClick={pick('eraser')} icon={<Eraser className="h-4 w-4" />} />
        <ToolButton label="Lazo" title="Lazo libero per selezionare e spostare (L)" active={is('select')} onClick={pick('select')} icon={<Lasso className="h-4 w-4" />} />
      </div>

      {writing && (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') && (
        <div role="group" aria-label="Colore e spessore" className="flex shrink-0 items-center gap-2 rounded-xl bg-slate-100 px-2 py-0.5">
          {tool === 'pen' && (
            <>
              <div className="flex items-center gap-1.5">
                {PEN_COLORS.map((k) => (
                  <button
                    key={k.hex}
                    type="button"
                    title={k.label}
                    aria-label={k.label}
                    aria-pressed={penColor === k.hex}
                    onClick={() => setPenColor(k.hex)}
                    style={{ backgroundColor: k.hex }}
                    className={`h-7 w-7 shrink-0 rounded-full border-2 border-white transition-transform ${penColor === k.hex ? 'ring-2 ring-blue-700 scale-110' : 'ring-1 ring-slate-300'}`}
                  />
                ))}
              </div>
              <div className="flex items-center">{PEN_WIDTHS.map((w) => sizeButton(w, penWidth, setPenWidth, 'pen'))}</div>
            </>
          )}
          {tool === 'highlighter' && (
            <>
              <div className="flex items-center gap-1.5">
                {PASTEL_HIGHLIGHTERS.map((k) => (
                  <button
                    key={k.hex}
                    type="button"
                    title={k.label}
                    aria-label={k.label}
                    aria-pressed={highlighterColor === k.hex}
                    onClick={() => setHighlighterColor(k.hex)}
                    style={{ backgroundColor: k.hex }}
                    className={`h-7 w-7 shrink-0 rounded-full border-2 border-white transition-transform ${highlighterColor === k.hex ? 'ring-2 ring-blue-700 scale-110' : 'ring-1 ring-slate-300'}`}
                  />
                ))}
              </div>
              <div className="flex items-center">{HIGHLIGHTER_WIDTHS.map((w) => sizeButton(w, highlighterWidth, setHighlighterWidth, 'highlighter'))}</div>
            </>
          )}
          {tool === 'eraser' && (
            <>
              <div className="flex items-center rounded-lg bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setEraserMode('partial')}
                  className={`h-8 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap ${eraserMode === 'partial' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                >
                  Parziale
                </button>
                <button
                  type="button"
                  onClick={() => setEraserMode('scribble')}
                  className={`h-8 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap ${eraserMode === 'scribble' ? 'bg-red-600 text-white' : 'text-slate-600'}`}
                >
                  Scarabocchio
                </button>
              </div>
              {eraserMode === 'partial' && <div className="flex items-center">{ERASER_RADII.map((r) => sizeButton(r, eraserRadius, setEraserRadius, 'eraser'))}</div>}
            </>
          )}
        </div>
      )}
    </>
  );
}

/** Formule, immagini e azioni sulla selezione. */
export function ToolbarInsert({ c }: { c: AppController }) {
  const { clearSelection, deleteSelectedAnnotations, imageInputRef, interactionMode, selectedCount, selectionClipboard, setLatexModalState } = c;
  const writing = interactionMode === 'write';
  const quiet = `${BTN} text-slate-700 hover:bg-slate-100`;
  return (
    <>
      <div className="flex shrink-0 items-center gap-0.5">
        <button type="button" title="Inserisci formula LaTeX" aria-label="Formula LaTeX" onClick={() => setLatexModalState({ open: true, editingAnn: null })} className={`${BTN} text-blue-700 hover:bg-blue-50`}>
          <Sigma className="h-4 w-4" />
          <span className="hidden 2xl:inline">Formula</span>
        </button>
        <button type="button" title="Inserisci immagine" aria-label="Immagine" onClick={() => imageInputRef.current?.click()} className={quiet}>
          <ImagePlus className="h-4 w-4" />
          <span className="hidden 2xl:inline">Immagine</span>
        </button>
      </div>

      {writing && (selectedCount > 0 || selectionClipboard.hasClip) && (
        <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="Copia e incolla selezione">
          {selectedCount > 0 && (
            <>
              <button type="button" title="Copia la selezione (Ctrl+C)" onClick={selectionClipboard.copyFromUi} className={quiet}>
                <Copy className="h-4 w-4" /><span>Copia</span>
              </button>
              <button type="button" title="Taglia la selezione (Ctrl+X)" onClick={selectionClipboard.cutFromUi} className={quiet}>
                <Scissors className="h-4 w-4" /><span>Taglia</span>
              </button>
            </>
          )}
          {selectionClipboard.hasClip && (
            <button type="button" title="Incolla sulla pagina attiva (Ctrl+V)" onClick={() => { selectionClipboard.pasteFromUi(); }} className={quiet}>
              <ClipboardPaste className="h-4 w-4" /><span>Incolla</span>
            </button>
          )}
        </div>
      )}

      {writing && selectedCount > 0 && (
        <button type="button" onClick={clearSelection} title="Deseleziona (Esc)" className={`${BTN} shrink-0 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}>
          <X className="h-4 w-4" />
          <span>Deseleziona</span>
        </button>
      )}

      {writing && selectedCount > 0 && (
        <button type="button" onClick={deleteSelectedAnnotations} className={`${BTN} shrink-0 border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}>
          <Trash2 className="h-4 w-4" />
          <span>Elimina ({selectedCount})</span>
        </button>
      )}
    </>
  );
}

/** Annulla e ripristina. */
export function ToolbarUndoRedo({ c }: { c: AppController }) {
  const { handleRedo, handleUndo, redoStack, undoStack } = c;
  const cls = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35';
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" disabled={undoStack.length === 0} onClick={handleUndo} title="Annulla (Ctrl+Z)" aria-label="Annulla" className={cls}>
        <Undo2 className="h-4 w-4" />
      </button>
      <button type="button" disabled={redoStack.length === 0} onClick={handleRedo} title="Ripristina (Ctrl+Maiusc+Z)" aria-label="Ripristina" className={cls}>
        <Redo2 className="h-4 w-4" />
      </button>
    </div>
  );
}
