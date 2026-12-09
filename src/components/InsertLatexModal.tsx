import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useKatex } from '../utils/katexLoader';
import { X, Sigma } from 'lucide-react';

interface InsertLatexModalProps {
  isOpen: boolean;
  initialLatex?: string;
  initialColor?: string;
  initialFontSize?: number;
  isEditing?: boolean;
  onClose: () => void;
  onSave: (data: {
    latex: string;
    color: string;
    fontSize: number;
    boxW: number;
    boxH: number;
  }) => void;
}

const FORMULA_SNIPPETS: { label: string; code: string }[] = [
  { label: 'Integrale', code: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'Sommatoria', code: '\\sum_{n=1}^{\\infty} a_n' },
  { label: 'Limite', code: '\\lim_{x \\to x_0} f(x) = L' },
  { label: 'Frazione', code: '\\frac{a}{b}' },
  { label: 'Derivata', code: '\\frac{df}{dx}' },
  { label: 'Parziale', code: '\\frac{\\partial f}{\\partial x}' },
  { label: 'Radice', code: '\\sqrt{x^2 + y^2}' },
  { label: 'Matrice 2×2', code: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Sistema', code: '\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}' },
];

const QUICK_SYMBOLS = [
  '\\in',
  '\\forall',
  '\\exists',
  '\\subseteq',
  '\\mathbb{R}',
  '\\alpha',
  '\\beta',
  '\\theta',
  '\\lambda',
  '\\infty',
  '\\neq',
  '\\leq',
  '\\geq',
];

const FORMULA_COLORS = [
  { hex: '#0F172A', label: 'Nero Inchiostro' },
  { hex: '#1D4ED8', label: 'Blu Cobalto' },
  { hex: '#DC2626', label: 'Rosso' },
  { hex: '#059669', label: 'Verde' },
  { hex: '#7C3AED', label: 'Viola' },
];

const FONT_SIZES = [16, 20, 26, 34];

export const InsertLatexModal: React.FC<InsertLatexModalProps> = ({
  isOpen,
  initialLatex = '\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)',
  initialColor = '#0F172A',
  initialFontSize = 20,
  isEditing = false,
  onClose,
  onSave,
}) => {
  const [latex, setLatex] = useState(initialLatex);
  const [color, setColor] = useState(initialColor);
  const [fontSize, setFontSize] = useState(initialFontSize);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLatex(initialLatex);
      setColor(initialColor);
      setFontSize(initialFontSize);
      window.setTimeout(() => textareaRef.current?.focus(), 40);
    }
  }, [isOpen, initialLatex, initialColor, initialFontSize]);

  const katex = useKatex();
  const renderedHtml = useMemo(() => {
    const trimmed = latex.trim();
    if (!trimmed || !katex) return '';
    try {
      return katex.renderToString(trimmed, {
                trust: false,
                maxExpand: 1000,
                maxSize: 20,
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return '';
    }
  }, [latex, katex]);

  if (!isOpen) return null;

  const insertAtCursor = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      setLatex((prev) => (prev ? `${prev} ${snippet}` : snippet));
      return;
    }
    const start = ta.selectionStart ?? latex.length;
    const end = ta.selectionEnd ?? latex.length;
    const next = latex.slice(0, start) + snippet + latex.slice(end);
    setLatex(next);
    window.setTimeout(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = latex.trim();
    if (!trimmed) return;

    const measuredEl = measureRef.current;
    const rect = measuredEl?.getBoundingClientRect();
    const boxW = Math.max(80, Math.min(680, Math.ceil((rect?.width || 220) + 20)));
    const boxH = Math.max(36, Math.min(480, Math.ceil((rect?.height || fontSize * 2.2) + 16)));

    onSave({
      latex: trimmed,
      color,
      fontSize,
      boxW,
      boxH,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-2.5 sm:p-4 backdrop-blur-[1px]">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sigma className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              {isEditing ? 'Modifica Formula LaTeX' : 'Inserisci Formula LaTeX'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Chiudi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Quick Templates */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {FORMULA_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => insertAtCursor(s.code)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {QUICK_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insertAtCursor(` ${sym} `)}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:bg-slate-100"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          {/* LaTeX Source */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Codice LaTeX
            </label>
            <textarea
              ref={textareaRef}
              rows={3}
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
              placeholder="Es. \int_{0}^{+\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}"
              className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Color & Size */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">Colore:</span>
              <div className="flex items-center gap-1.5">
                {FORMULA_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => setColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`h-5 w-5 rounded-full transition-transform ${
                      color === c.hex ? 'ring-2 ring-blue-600 ring-offset-2 scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">Dimensione:</span>
              <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                {FONT_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontSize(sz)}
                    className={`rounded px-2 py-0.5 font-mono text-xs tabular-nums ${
                      fontSize === sz
                        ? 'bg-white font-semibold text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live KaTeX Preview */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">
              Anteprima sulla lavagna
            </span>
            <div className="flex min-h-[88px] items-center justify-center overflow-x-auto rounded-lg border border-slate-200 bg-[#FAFBFC] p-4">
              {renderedHtml ? (
                <div
                  style={{ color, fontSize: `${fontSize}px`, lineHeight: 1.25 }}
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />
              ) : (
                <span className="text-xs text-slate-400">Scrivi una formula LaTeX per vedere l&apos;anteprima</span>
              )}
            </div>
          </div>

          {/* Hidden exact-scale measurement node */}
          <div className="pointer-events-none fixed -left-[9999px] -top-[9999px] opacity-0" aria-hidden="true">
            <div
              ref={measureRef}
              className="inline-block whitespace-nowrap px-2 py-1"
              style={{ color, fontSize: `${fontSize}px`, lineHeight: 1.25 }}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={!latex.trim()}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isEditing ? 'Aggiorna Formula' : 'Inserisci nella Pagina'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
