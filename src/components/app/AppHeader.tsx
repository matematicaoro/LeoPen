
import { HeaderMobileDrawer } from './header/HeaderMobileDrawer';
import { HeaderActions } from './header/HeaderActions';
import { HeaderNav } from './header/HeaderNav';
import { HeaderMobileBar } from './header/HeaderMobileBar';
import { HeaderBrand } from './header/HeaderBrand';
import type { AppController } from '../../hooks/useAppController';

/** Barra superiore con logo, navigazione e azioni sul documento. */
export function AppHeader({ c }: { c: AppController }) {
  const {
    activeSaveStatus,
    activeSavedAt,
    doc,
    isProjectionMode,
    setRetrySave,
  } = c;
  return (
    <>
      {/* Top Navigation Bar — Clean, Non-Overflowing on Every Screen (Hidden in Projection Mode) */}
      {!isProjectionMode && (
        <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-slate-200 bg-white px-3 py-2 lg:h-11 lg:flex-nowrap lg:px-4 lg:py-0">
          <HeaderBrand c={c} />

          {doc ? (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <span role="status" className={`text-xs ${activeSaveStatus === 'error' ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                {activeSaveStatus === 'saving' ? 'Salvataggio…' : activeSaveStatus === 'error' ? 'Salvataggio non riuscito' : activeSavedAt ? `Sessione salvata · ${new Date(activeSavedAt).toLocaleTimeString('it-IT')}` : 'Sessione locale'}
              </span>
              {activeSaveStatus === 'error' && <button className="rounded border px-2 py-0.5 text-xs" onClick={() => setRetrySave((n) => n + 1)}>Riprova</button>}
            </div>
          ) : (
            <>
              <HeaderMobileBar c={c} />

              <HeaderNav c={c} />

              <HeaderActions c={c} />

              <HeaderMobileDrawer c={c} />
            </>
          )}
        </header>
      )}
    </>
  );
}
