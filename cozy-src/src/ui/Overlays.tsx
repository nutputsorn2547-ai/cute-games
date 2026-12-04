import { useProgress } from '@react-three/drei';
import { Component, type ReactNode } from 'react';
import { useGame } from '../state/store';
import { Btn } from './kit';

export function RewardModal() {
  const reward = useGame(s => s.reward);
  const close = useGame(s => s.closeReward);
  if (!reward) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/25 p-4" role="dialog" aria-modal="true" aria-label="รางวัล">
      <div className="pop-in w-full max-w-sm rounded-[28px] border-2 border-border bg-card p-6 text-center shadow-[var(--shadow-soft)]">
        <div className="text-5xl" aria-hidden>🎉</div>
        <h2 className="mb-1 mt-2 text-2xl font-semibold">{reward.whileAway ? 'ระหว่างที่ไม่อยู่ โฟกัสครบแล้ว!' : 'โฟกัสสำเร็จ!'}</h2>
        <p className="m-0 text-soft">{reward.task || 'โฟกัส'} · {reward.minutes} นาที</p>
        <div className="my-5 text-4xl font-semibold" data-testid="reward-coins"><span className="coin-spin">🪙</span> +{reward.coins}</div>
        {reward.factor != null && reward.factor !== 1 && (
          <p className="-mt-3 mb-3 text-sm text-soft" data-testid="reward-factor-note">
            {reward.factor > 1 ? `✨ กินครบ 4 หมู่ ได้เพิ่ม +${Math.round((reward.factor - 1) * 100)}%` : `🍚 ผลจากการกิน ${Math.round((reward.factor - 1) * 100)}% (ปกติ ${reward.base})`}
          </p>
        )}
        {!!reward.keys && <p className="-mt-2 mb-3 text-sm text-soft" data-testid="reward-keys">⌨️ พิมพ์ไป {reward.keys.toLocaleString('th-TH')} ครั้ง</p>}
        <div className="flex gap-2">
          <Btn variant="primary" className="flex-1 text-lg" onClick={close} data-testid="reward-ok" autoFocus>เก็บเหรียญ</Btn>
          <Btn variant="soft" onClick={() => { close(); useGame.getState().setPanel('leisure'); }} data-testid="reward-leisure">พักทำอะไร?</Btn>
        </div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame(s => s.toasts);
  const dismiss = useGame(s => s.dismissToast);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(72px+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {toasts.map(t => (
        <button
          key={t.id} type="button" onClick={() => dismiss(t.id)}
          className={`pop-in pointer-events-auto max-w-md rounded-2xl border-2 px-4 py-2.5 text-left text-[15px] shadow-[var(--shadow-soft)] ${t.tone === 'warn' ? 'border-[#f0c2ca] bg-[#fff1f3] text-[#7a2b38]' : 'border-border bg-card text-text'}`}
        >
          {t.tone === 'good' ? '✨ ' : t.tone === 'warn' ? '⚠️ ' : ''}{t.text}
        </button>
      ))}
    </div>
  );
}

export function LoadingOverlay() {
  const { active, progress } = useProgress();
  const loaded = useGame(s => s.loaded);
  if (loaded && !active && progress >= 100) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
      <div className="rounded-[24px] border-2 border-border bg-card px-6 py-4 text-center shadow-[var(--shadow-soft)]">
        <div className="text-3xl" aria-hidden>🏡</div>
        <div className="mt-1">กำลังจัดห้อง… {Math.round(progress)}%</div>
      </div>
    </div>
  );
}

/** Keeps the game usable (timer, coins, saves) if WebGL or a model fails. */
export class SceneBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[scene]', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="absolute inset-0 grid place-items-center p-6">
        <div className="max-w-sm rounded-[24px] border-2 border-border bg-card p-5 text-center">
          <div className="text-3xl" aria-hidden>🛠️</div>
          <p>แสดงห้อง 3D ไม่ได้ ({this.state.error.message}) แต่ตัวจับเวลาและเหรียญยังใช้งานได้ตามปกติ</p>
          <Btn variant="primary" onClick={() => this.setState({ error: null })}>ลองอีกครั้ง</Btn>
        </div>
      </div>
    );
  }
}
