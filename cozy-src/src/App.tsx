import { lazy, Suspense, useEffect } from 'react';
import { useGame } from './state/store';
import { BottomNav, TimerCard, TimerDriver, TopBar } from './ui/Hud';
import { LoadingOverlay, RewardModal, SceneBoundary, Toasts } from './ui/Overlays';
import { ThemeApplier } from './ui/ThemeApplier';
import { ActionsPanel } from './ui/panels/ActionsPanel';
import { CharacterPanel } from './ui/panels/CharacterPanel';
import { FocusPanel } from './ui/panels/FocusPanel';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { StatsPanel } from './ui/panels/StatsPanel';

const Scene = lazy(() => import('./game/Scene'));

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function App() {
  const loaded = useGame(s => s.loaded);
  const panel = useGame(s => s.panel);
  useEffect(() => { void useGame.getState().init(); }, []);
  const webgl = hasWebGL();

  return (
    <main className="scene-bg relative h-dvh w-full overflow-hidden select-none">
      <ThemeApplier />
      {loaded && <TimerDriver />}
      <SceneBoundary>
        {webgl ? (
          <Suspense fallback={null}>
            {loaded && <Scene />}
          </Suspense>
        ) : (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">เบราว์เซอร์นี้ไม่รองรับ WebGL จึงแสดงห้อง 3D ไม่ได้ แต่จับเวลาและเก็บเหรียญได้ตามปกติ</div>
        )}
      </SceneBoundary>
      {webgl && <LoadingOverlay />}
      {loaded && (
        <>
          <TopBar />
          <TimerCard />
          <BottomNav />
          {panel === 'focus' && <FocusPanel />}
          {panel === 'actions' && <ActionsPanel />}
          {panel === 'character' && <CharacterPanel />}
          {panel === 'stats' && <StatsPanel />}
          {panel === 'settings' && <SettingsPanel />}
          <RewardModal />
        </>
      )}
      <Toasts />
    </main>
  );
}
