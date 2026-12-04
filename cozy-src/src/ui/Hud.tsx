import { useEffect, useState } from 'react';
import { houseByLevel } from '../config/houses';
import { LEISURE_BY_ID, LIFE } from '../config/life';
import * as L from '../core/life';
import { formatClock, isPaused, progress, remainingMs } from '../core/pomodoro';
import { rentStatus } from '../core/rent';
import { useGame, type Panel } from '../state/store';
import { Btn } from './kit';
import { NetChip } from './Social';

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
        <NetChip />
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
        {!focus && <LeisureButton />}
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

const NAV: { id: string; icon: string; label: string; panel?: Exclude<Panel, null> }[] = [
  { id: 'focus', icon: '🍅', label: 'โฟกัส', panel: 'focus' },
  { id: 'shop', icon: '🛍️', label: 'ร้านค้า', panel: 'shop' },
  { id: 'edit', icon: '🛋️', label: 'จัดห้อง' },
  { id: 'wardrobe', icon: '👗', label: 'ตู้เสื้อผ้า', panel: 'wardrobe' },
  { id: 'more', icon: '☰', label: 'เพิ่มเติม', panel: 'more' },
];
const SUB: Panel[] = ['life', 'leisure', 'actions', 'inventory', 'house', 'character', 'stats', 'settings', 'account', 'friends', 'chat'];

export function BottomNav() {
  const panel = useGame(s => s.panel);
  const setPanel = useGame(s => s.setPanel);
  return (
    <nav aria-label="เมนูหลัก" className="absolute inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
      <div className="flex w-full max-w-lg justify-between gap-1 rounded-[26px] border-2 border-border bg-card/95 p-1.5 shadow-[var(--shadow-soft)] backdrop-blur">
        {NAV.map(n => {
          const on = n.panel ? panel === n.panel || (n.id === 'more' && SUB.includes(panel)) : false;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => (n.panel ? setPanel(on ? null : n.panel) : useGame.getState().startEdit())}
              aria-pressed={on}
              data-testid={`nav-${n.id === 'more' ? 'menu' : n.id}`}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center rounded-[20px] text-xs transition ${on ? 'bg-primary text-on-primary' : 'text-text hover:bg-secondary'}`}
            >
              <span className="text-[22px] leading-none" aria-hidden>{n.icon}</span>
              <span className="mt-1">{n.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** During a break: what the character is doing (tap to change). */
function LeisureButton() {
  const id = useGame(s => s.save.life.leisure);
  const def = id ? LEISURE_BY_ID[id] : null;
  return (
    <button type="button" onClick={() => useGame.getState().setPanel('leisure')} data-testid="open-leisure"
      className="mt-1 max-w-full truncate rounded-full bg-secondary px-2.5 py-0.5 text-left text-xs">
      {def ? `${def.icon} ${def.label}` : '🚶 ตามใจตัวละคร'} · <u>เปลี่ยน</u>
    </button>
  );
}

/** Food effects / hungry pets reminder (opens the food & pets panel). */
function LifeChip() {
  const life = useGame(s => s.save.life);
  const lifeSim = useGame(s => s.save.settings.lifeSim);
  if (!lifeSim) return null;
  const n = L.nutrition(life);
  const petsHungry = L.petsHungry(life);
  const bad = n.effects.filter(e => e !== 'healthy');
  if (!bad.length && !petsHungry && !n.effects.includes('healthy')) return null;
  const open = (tab: 'food' | 'pets') => useGame.setState({ lifeTab: tab, panel: 'life' });
  return (
    <div className="pointer-events-auto flex flex-wrap gap-1.5" data-testid="life-chip">
      {n.effects.map(e => (
        <button key={e} type="button" onClick={() => open('food')} title={LIFE.effects[e].hint} data-testid={`effect-${e}`}
          className={`rounded-2xl border-2 px-2.5 py-1 text-sm shadow-[var(--shadow-soft)] ${LIFE.effects[e].reward > 0 ? 'border-border bg-card/95' : 'border-[#f0c2ca] bg-[#fff0f2] text-[#4a3b40]'}`}>
          {LIFE.effects[e].icon} {LIFE.effects[e].label}
        </button>
      ))}
      {petsHungry && (
        <button type="button" onClick={() => open('pets')} className="rounded-2xl border-2 border-[#f0c2ca] bg-[#fff0f2] px-2.5 py-1 text-sm text-[#4a3b40] shadow-[var(--shadow-soft)]" data-testid="pets-hungry">
          🐾 สัตว์เลี้ยงหิว
        </button>
      )}
    </div>
  );
}

/** Rent reminder + floor switch, under the top bar. */
export function HouseStrip() {
  const rent = useGame(s => s.save.house.rent);
  const me = useGame(s => s.save.player.id);
  const level = useGame(s => s.save.house.level);
  const now = useGame(s => s.now);
  const viewFloor = useGame(s => s.viewFloor);
  const timerOn = useGame(s => s.save.timer.phase !== 'idle');
  const { setPanel, setViewFloor } = useGame.getState();
  const st = rentStatus(rent, me, now);
  const floors = houseByLevel(level).floors.length;
  const owe = st.state !== 'ok' && st.myShare != null && st.myShare.paidAt == null ? st : null;
  const life = useGame(s => s.save.life);
  const lifeSim = useGame(s => s.save.settings.lifeSim);
  const lifeOn = lifeSim && (L.nutrition(life).effects.length > 0 || L.petsHungry(life));
  if (!owe && floors < 2 && !lifeOn) return null;
  return (
    <div className={`pointer-events-none absolute left-4 z-20 flex flex-col items-start gap-2 ${timerOn ? 'top-[calc(200px+env(safe-area-inset-top))] sm:top-[calc(72px+env(safe-area-inset-top))]' : 'top-[calc(72px+env(safe-area-inset-top))]'}`}>
      {owe && (
        <button type="button" onClick={() => setPanel('house')} data-testid="rent-banner"
          className={`pointer-events-auto rounded-2xl border-2 px-3 py-1.5 text-left text-sm shadow-[var(--shadow-soft)] ${owe.state === 'overdue' ? 'border-[#e0606f] bg-[#ffe3e6]' : 'border-border bg-card/95'}`}>
          {owe.state === 'overdue' ? '⚠️ ค่าเช่าค้างชำระ' : '🧾 ค่าเช่ารอบใหม่'} · {owe.myShare?.amount} เหรียญ <u>จ่าย</u>
        </button>
      )}
      <LifeChip />
      {floors > 1 && (
        <div className="pointer-events-auto flex overflow-hidden rounded-2xl border-2 border-border bg-card/95 text-sm shadow-[var(--shadow-soft)]" role="group" aria-label="ดูชั้น">
          {Array.from({ length: floors }, (_, i) => (
            <button key={i} type="button" onClick={() => setViewFloor(i)} aria-pressed={viewFloor === i} data-testid={`floor-${i}`}
              className={`min-h-9 px-3 ${viewFloor === i ? 'bg-primary text-on-primary' : ''}`}>ชั้น {i + 1}</button>
          ))}
        </div>
      )}
    </div>
  );
}
