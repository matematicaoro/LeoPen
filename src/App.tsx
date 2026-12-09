import { useAppController } from './hooks/useAppController';
import { AppTopBars } from './components/app/AppTopBars';
import { AppFileInputs } from './components/app/AppFileInputs';
import { AppHeader } from './components/app/AppHeader';
import { WorkspaceToolbar } from './components/app/WorkspaceToolbar';
import { SearchBar } from './components/app/SearchBar';
import { MainStage } from './components/app/MainStage';
import { AppModals } from './components/app/AppModals';
import { BottomDock } from './components/app/BottomDock';

export default function App() {
  const c = useAppController();
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#F4F6F9] text-slate-900">
      <AppTopBars c={c} />
      <AppFileInputs c={c} />
      <AppHeader c={c} />
      <WorkspaceToolbar c={c} />
      <SearchBar c={c} />
      <MainStage c={c} />
      <BottomDock c={c} />
      <AppModals c={c} />
    </div>
  );
}
