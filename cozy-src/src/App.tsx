import { lazy, Suspense, useEffect } from 'react';
import { useGame } from './state/store';
import { EditBar } from './ui/EditBar';
import { BottomNav, HouseStrip, TimerCard, TimerDriver, TopBar } from './ui/Hud';
import { LoadingOverlay, RewardModal, SceneBoundary, Toasts } from './ui/Overlays';
import { ThemeApplier } from './ui/ThemeApplier';
import { ActionsPanel } from './ui/panels/ActionsPanel';
import { CharacterCreator } from './ui/panels/CharacterCreator';
import { FocusPanel } from './ui/panels/FocusPanel';
import { HousePanel } from './ui/panels/HousePanel';
import { InventoryPanel } from './ui/panels/InventoryPanel';
import { MorePanel } from './ui/panels/MorePanel';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { ShopPanel } from './ui/panels/ShopPanel';
import { StatsPanel } from './ui/panels/StatsPanel';
import { WardrobePanel } from './ui/panels/WardrobePanel';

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
  const editing = useGame(s => s.edit != null);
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
          {!editing && <TimerCard />}
          {!editing && <HouseStrip />}
          {editing ? <EditBar /> : <BottomNav />}
          {panel === 'focus' && <FocusPanel />}
          {panel === 'actions' && <ActionsPanel />}
          {panel === 'character' && <CharacterCreator />}
          {panel === 'wardrobe' && <WardrobePanel />}
          {panel === 'shop' && <ShopPanel />}
          {panel === 'inventory' && <InventoryPanel />}
          {panel === 'house' && <HousePanel />}
          {panel === 'more' && <MorePanel />}
          {panel === 'stats' && <StatsPanel />}
          {panel === 'settings' && <SettingsPanel />}
          <RewardModal />
        </>
      )}
      <Toasts />
    </main>
  );
}
