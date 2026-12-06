import React, { useState } from 'react';
import { X, Grid, FileText, Compass, AlignLeft, Square } from 'lucide-react';
import type { PageTemplate } from '../types/lesson';

interface GeneratePdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (options: {
    title: string;
    courseName: string;
    pageCount: number;
    template: PageTemplate;
  }) => void;
}

const TEMPLATES: { id: PageTemplate; label: string; desc: string; icon: React.ReactNode }[] = [
  {
    id: 'grid5mm',
    label: 'Quadretti 5 mm',
    desc: 'Quaderno standard per esercizi e calcoli',
    icon: <Grid className="h-4 w-4" />,
  },
  {
    id: 'cartesian',
    label: 'Piano Cartesiano',
    desc: 'Assi X/Y centrati su griglia per funzioni e coniche',
    icon: <Compass className="h-4 w-4" />,
  },
  {
    id: 'millimeter',
    label: 'Carta Millimetrata',
    desc: 'Reticolo fitto ad alta precisione per grafici e geometria',
    icon: <Square className="h-4 w-4" />,
  },
  {
    id: 'lined',
    label: 'Rigato con Margine',
    desc: 'Righe orizzontali con margine sinistro per dimostrazioni',
    icon: <AlignLeft className="h-4 w-4" />,
  },
  {
    id: 'blank',
    label: 'Foglio Bianco A4',
    desc: 'Pagina pulita senza griglia per lavagna libera',
    icon: <FileText className="h-4 w-4" />,
  },
];

export const GeneratePdfModal: React.FC<GeneratePdfModalProps> = ({
  isOpen,
  onClose,
  onGenerate,
}) => {
  const [title, setTitle] = useState('Esercitazione 01 — Studio di Funzione');
  const [courseName, setCourseName] = useState('Matematica · Lezione');
  const [pageCount, setPageCount] = useState(3);
  const [template, setTemplate] = useState<PageTemplate>('grid5mm');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate({ title, courseName, pageCount, template });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4 backdrop-blur-[1px]">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Genera Nuovo Documento PDF
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Titolo Esercitazione
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Corso e Aula
              </label>
              <input
                type="text"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Pagine A4
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={pageCount}
                onChange={(e) => setPageCount(Math.max(1, Math.min(25, Number(e.target.value) || 1)))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-700">
              Modello Carta Matematica
            </label>
            <div className="grid grid-cols-1 gap-2">
              {TEMPLATES.map((t) => {
                const active = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className={active ? 'text-blue-700' : 'text-slate-400'}>{t.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold">{t.label}</p>
                      <p className="text-[11px] text-slate-500">{t.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              Crea Documento PDF
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
