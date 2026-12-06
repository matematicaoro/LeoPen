import React from 'react';
import { ShieldCheck, X, HardDrive, Lock, Trash2 } from 'lucide-react';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Informativa Privacy e GDPR
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi informativa privacy"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-slate-600">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
            <p className="font-semibold">Spazio di lavoro privato per singolo dispositivo</p>
            <p className="mt-1">
              Leo Pen non richiede registrazione, non effettua registrazioni audio o video,
              non utilizza cookie di profilazione e non condivide i tuoi PDF o appunti con altri utenti o dispositivi.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-2.5">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <h3 className="font-semibold text-slate-900">1. Salvataggio esclusivo sul tuo dispositivo</h3>
                <p className="mt-0.5">
                  I documenti PDF caricati, le formule, le immagini, le annotazioni e la cronologia delle versioni
                  vengono salvati esclusivamente nella memoria locale protetta del tuo browser (IndexedDB e cache locale).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <h3 className="font-semibold text-slate-900">2. Isolamento tra utenti e dispositivi</h3>
                <p className="mt-0.5">
                  Ogni browser e dispositivo mantiene un archivio completamente separato: altri utenti che aprono
                  l’applicazione non possono vedere, aprire o modificare il tuo lavoro.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <h3 className="font-semibold text-slate-900">3. Conservazione e Cancellazione</h3>
                <p className="mt-0.5">
                  Puoi eliminare in qualsiasi momento i documenti salvati dall’<strong>Archivio</strong> locale (fino a
                  15 versioni recenti per documento) oppure cancellando i dati del sito dal tuo browser.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Ho capito
          </button>
        </div>
      </div>
    </div>
  );
};
