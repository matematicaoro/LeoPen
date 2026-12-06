import leoPenBrand from '../assets/leo-pen-brand.png';
import React, { useState } from 'react';
import { Check, Copy, Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu';
  onAction?: () => void;
  onShowGuide: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onAction,
  onShowGuide,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onAction?.();
        return;
      }
      if (result === 'dismissed') {
        onAction?.();
        return;
      }
    }
    onAction?.();
    onShowGuide();
  };

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700"
      >
        <Download className="h-3.5 w-3.5 text-blue-700" />
        <span>Installa Offline</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Installa sul PC, tablet o smartphone per usare Leo Pen anche offline"
      className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="h-3.5 w-3.5 text-blue-700" />
      <span className="hidden xl:inline">Installa Offline</span>
      <span className="xl:hidden">Installa</span>
    </button>
  );
};

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { isIOS, isAndroid, isInstallable, install } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isOpen) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px]">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={leoPenBrand}
              alt="Logo Leo Pen"
              className="h-9 w-9 rounded-lg object-cover shadow-sm shrink-0"
            />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Installa Leo Pen (PWA)
              </h3>
              <p className="text-[11px] text-slate-500">
                App autonoma installabile dal browser, utilizzabile offline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Chiudi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInIframe && (
          <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-950">
            <p>
              Stai usando l&apos;app dentro il riquadro di anteprima: i browser non permettono
              l&apos;installazione diretta da un riquadro incorporato. Apri prima l&apos;app in una{' '}
              <strong>scheda browser autonoma</strong> (oppure usa il link condiviso).
            </p>
            {appUrl && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={appUrl}
                  className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-2 py-1 font-mono text-[10px] text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex items-center gap-1 rounded bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 shrink-0"
                >
                  {copiedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedUrl ? 'Copiato' : 'Copia link'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {isInstallable && (
          <button
            type="button"
            onClick={async () => {
              const res = await install();
              if (res === 'accepted') onClose();
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Avvia Installazione Adesso</span>
          </button>
        )}

        {isIOS ? (
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">Installazione su iPhone / iPad (Safari):</p>
            <ol className="list-decimal space-y-1 pl-4 text-slate-700">
              <li>
                Apri l&apos;app in <strong>Safari</strong> (non dentro un riquadro di anteprima).
              </li>
              <li>
                Tocca il pulsante <strong>Condividi</strong> nella barra di Safari.
              </li>
              <li>
                Scorri e seleziona <strong>Aggiungi alla schermata Home</strong>.
              </li>
              <li>
                Avvia Leo Pen dalla schermata Home: funzionerà come app autonoma anche offline.
              </li>
            </ol>
          </div>
        ) : isAndroid ? (
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">Installazione su Android (Chrome):</p>
            <ol className="list-decimal space-y-1 pl-4 text-slate-700">
              <li>
                Apri l&apos;app in <strong>Chrome</strong> in una scheda autonoma.
              </li>
              <li>
                Tocca il menu <strong>⋮</strong> in alto a destra e seleziona{' '}
                <strong>Aggiungi a schermata Home</strong> (o <strong>Installa app</strong>).
              </li>
              <li>
                Se ti viene chiesto il tipo di installazione, scegli{' '}
                <strong>Installa app</strong> (non <em>Crea scorciatoia</em>) per abilitare la
                finestra autonoma e l&apos;uso offline.
              </li>
            </ol>
          </div>
        ) : (
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">
              Installazione su PC Windows / Mac (Chrome o Edge):
            </p>
            <ol className="list-decimal space-y-1 pl-4 text-slate-700">
              <li>
                Apri l&apos;app in una <strong>scheda autonoma</strong> di Chrome o Edge (fuori
                dall&apos;editor).
              </li>
              <li>
                Clicca su <strong>Installa Offline</strong> oppure sull&apos;icona{' '}
                <strong>Installa</strong> nella barra degli indirizzi in alto a destra (oppure
                Menu browser &gt; <em>Trasmetti, salva e condividi / App</em> &gt;{' '}
                <em>Installa pagina come app</em>).
              </li>
              <li>
                Conferma <strong>Installa</strong>: verrà creata l&apos;icona sul Desktop per
                l&apos;uso offline senza Internet.
              </li>
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
        >
          Ho capito
        </button>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Modalità Offline — Annotazioni e PDF salvati in locale</span>
    </div>
  );
};
