import { useEffect, useState } from 'react';
import { formatClock, isPaused, progress, remainingMs } from '../core/pomodoro';
import { useGame, type Panel } from '../state/store';
import { Btn } from './kit';

/** Drives the timer from wall-clock time (4x per second) and mirrors it in the tab title. */
export function TimerDriver() {
  const tick = useGame(s => s.tick);
  useEffect(() => {
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [tick]);
  const timer = useGame(s => s.save.timer);
  const now = useGame(s => s.now);
  useEffect(() => {
    if (timer.phase === 'idle') { document.title = 'Cozy Life Pomodoro'; return; }
    const icon = timer.phase === 'focus' ? '🍅' : '☕';
    document.title = `${isPaused(timer) ? '⏸ ' : ''}${icon} ${formatClock(remainingMs(timer, now))} · Cozy Life`;
  }, [timer, now]);
  return null;
}

export function TopBar() {
  const wallet = useGame(s => s.save.wallet);
  const name = useGame(s => s.save.character.name);
  const status = useGame(s => s.saveStatus);
  const [bump, setBump] = useState(false);
  const [prev, setPrev] = useState(wallet.coins);
  if (prev !== wallet.coins) { setPrev(wallet.coins); setBump(true); }
  useEffect(() => { if (!bump) return; const t = setTimeout(() => setBump(false), 700); return () => clearTimeout(t); }, [bump]);
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))]">
      <div className="pointer-events-auto rounded-2xl border-2 border-border bg-card/90 px-3 py-1.5 shadow-[var(--shadow-soft)] backdrop-blur">
        <div className="text-[15px] font-semibold leading-tight">🏡 {name}</div>
        <div className="flex items-center gap-1 text-xs text-soft" aria-live="polite">
          <span className={`inline-block size-2 rounded-full ${status === 'error' ? 'bg-[#e0606f]' : status === 'saving' ? 'bg-accent' : 'bg-[#7cc48b]'}`} />
          {status === 'error' ? 'บันทึกไม่สำเร็จ' : status === 'saving' ? 'กำลังบันทึก…' : 'บันทึกอัตโนมัติ'}
        </div>
      </div>
      <div className="pointer-events-auto flex gap-2">
        <div
          className={`flex items-center gap-1.5 rounded-2xl border-2 border-border bg-card/90 px-3 py-1.5 text-[17px] font-semibold shadow-[var(--shadow-soft)] backdrop-blur transition-transform ${bump ? 'scale-110' : ''}`}
          title="เหรียญ: ได้จากการโฟกัสสำเร็จ" aria-label={`เหรียญ ${wallet.coins}`}
        >
          <span className="coin-spin" aria-hidden>🪙</span><span data-testid="coins">{wallet.coins.toLocaleString('th-TH')}</span>
        </div>
        <div className="flex items-center gap-1.5 rounded-2xl border-2 border-border bg-card/90 px-3 py-1.5 text-[17px] font-semibold shadow-[var(--shadow-soft)] backdrop-blur"
          title="เพชร: ได้จากความสำเร็จและกิจกรรมพิเศษ" aria-label={`เพชร ${wallet.gems}`}>
          <span aria-hidden>💎</span>{wallet.gems}
        </div>
      </div>
    </header>
  );
}

function Ring({ value, children }: { value: number; children: React.ReactNode }) {
  const r = 46, c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[112px] shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--c-secondary)" strokeWidth="7" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--c-primary)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - value)} style={{ transition: 'stroke-dashoffset .3s linear' }} />
      </svg>
      {children}
    </div>
  );
}

export function TimerCard() {
  const timer = useGame(s => s.save.timer);
  const now = useGame(s => s.now);
  const { pause, resume, cancel, setPanel } = useGame.getState();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setConfirm(false), [timer.phase, timer.sessionId]);

  if (timer.phase === 'idle') {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-20 flex justify-center px-4">
        <Btn variant="primary" className="pointer-events-auto px-7 text-lg" onClick={() => setPanel('focus')} data-testid="open-focus">
          🍅 เริ่มโฟกัส
        </Btn>
      </div>
    );
  }
  const paused = isPaused(timer);
  const focus = timer.phase === 'focus';
  return (
    <section
      aria-label="ตัวจับเวลา"
      className="pop-in absolute left-1/2 top-[calc(72px+env(safe-area-inset-top))] z-20 flex w-[min(380px,calc(100%-24px))] -translate-x-1/2 items-center gap-4 rounded-[26px] border-2 border-border bg-card/95 p-3 pr-4 shadow-[var(--shadow-soft)] backdrop-blur sm:left-auto sm:right-4 sm:top-[calc(72px+env(safe-area-inset-top))] sm:translate-x-0"
    >
      <Ring value={progress(timer, now)}>
        <div className="text-center">
          <div className="text-[26px] font-semibold tabular-nums leading-none" data-testid="time-left" aria-live="off">{formatClock(remainingMs(timer, now))}</div>
          <div className="mt-1 text-xs text-soft">{paused ? 'หยุดชั่วคราว' : focus ? 'โฟกัส' : 'พักผ่อน'}</div>
        </div>
      </Ring>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 text-xs text-soft">{focus ? (timer.activity === 'reading' ? '📖 อ่านหนังสือ' : '💻 ทำงาน') : '☕ เวลาพัก'}</div>
        <div className="truncate text-[17px] font-semibold" data-testid="task-name">{focus ? timer.task || 'โฟกัสกันเถอะ' : 'ลุกไปยืดเส้นกันหน่อย'}</div>
        {confirm ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="w-full text-sm">ยกเลิกรอบนี้? (จะไม่ได้เหรียญรอบนี้ แต่เหรียญเดิมไม่หาย)</span>
            <Btn variant="danger" onClick={() => { cancel(); setConfirm(false); }} data-testid="confirm-cancel">ยกเลิกรอบ</Btn>
            <Btn variant="soft" onClick={() => setConfirm(false)}>ทำต่อ</Btn>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {paused
              ? <Btn variant="primary" onClick={resume} data-testid="resume">▶ ทำต่อ</Btn>
              : <Btn variant="soft" onClick={pause} data-testid="pause">⏸ หยุด</Btn>}
            {focus
              ? <Btn variant="ghost" onClick={() => setConfirm(true)} data-testid="cancel">ยกเลิก</Btn>
              : <Btn variant="ghost" onClick={() => setPanel('focus')} data-testid="next-focus">เริ่มรอบใหม่</Btn>}
            {!focus && <Btn variant="ghost" onClick={cancel} data-testid="skip-break">จบพัก</Btn>}
          </div>
        )}
      </div>
    </section>
  );
}

const NAV: { id: Exclude<Panel, null>; icon: string; label: string }[] = [
  { id: 'focus', icon: '🍅', label: 'โฟกัส' },
  { id: 'actions', icon: '🧸', label: 'กิจกรรม' },
  { id: 'character', icon: '🎨', label: 'ตัวละคร' },
  { id: 'stats', icon: '📊', label: 'สถิติ' },
  { id: 'settings', icon: '⚙️', label: 'ตั้งค่า' },
];

export function BottomNav() {
  const panel = useGame(s => s.panel);
  const setPanel = useGame(s => s.setPanel);
  return (
    <nav aria-label="เมนูหลัก" className="absolute inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-lg justify-between gap-1 rounded-[26px] border-2 border-border bg-card/95 p-1.5 shadow-[var(--shadow-soft)] backdrop-blur">
        {NAV.map(n => (
          <button
            key={n.id}
            type="button"
            onClick={() => setPanel(panel === n.id ? null : n.id)}
            aria-pressed={panel === n.id}
            data-testid={`nav-${n.id}`}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center rounded-[20px] text-xs transition ${panel === n.id ? 'bg-primary text-on-primary' : 'text-text hover:bg-secondary'}`}
          >
            <span className="text-[22px] leading-none" aria-hidden>{n.icon}</span>
            <span className="mt-1">{n.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
