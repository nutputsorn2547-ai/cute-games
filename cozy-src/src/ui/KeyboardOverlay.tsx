import { useEffect, useRef, useState } from 'react';
import { KEYS } from '../config/life';
import * as L from '../core/life';
import { elapsedMs, isPaused } from '../core/pomodoro';
import { useGame } from '../state/store';

const NOTES_KEY = 'cozy-notes';
const readNotes = () => { try { return localStorage.getItem(NOTES_KEY) ?? ''; } catch { return ''; } };
const writeNotes = (v: string) => { try { localStorage.setItem(NOTES_KEY, v); } catch { /* private mode: notes just are not kept */ } };

/**
 * Counts key presses while focusing at the computer and shows a little keyboard that
 * lights up the key just pressed. Browsers only report keys typed while this tab is in
 * front, so there is a notepad to type into. Only the count is kept, never the keys.
 */
export function KeyboardOverlay() {
  const timer = useGame(s => s.save.timer);
  const show = useGame(s => s.save.settings.showKeyboard);
  const life = useGame(s => s.save.life);
  const lastKey = useGame(s => s.lastKey);
  const now = useGame(s => s.now);
  const [open, setOpen] = useState(true);
  const [notes, setNotes] = useState(readNotes);
  const [lit, setLit] = useState<string | null>(null);
  const timeout = useRef(0);
  const active = timer.phase === 'focus' && timer.activity === 'typing';

  // counting runs whenever a typing focus is on (even with the keyboard hidden)
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.isComposing && e.key === 'Process') || MODIFIERS.has(e.key)) return;
      // e.code is the physical key, so the light also works with a Thai layout
      useGame.getState().pressKey(e.code || e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  useEffect(() => {
    if (!lastKey) return;
    setLit(normalize(lastKey.key));
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setLit(null), 180);
  }, [lastKey]);

  if (!active || !timer.sessionId) return null;
  const count = L.sessionKeys(life, timer.sessionId);
  const mins = elapsedMs(timer, now) / 60_000;
  const rate = mins > 0.25 ? Math.round(count / mins) : 0;
  const paused = isPaused(timer);

  return (
    <section
      aria-label="ตัวนับแป้นพิมพ์"
      data-testid="keyboard"
      className="pop-in absolute inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-20 mx-auto w-[min(520px,calc(100%-24px))] rounded-[22px] border-2 border-border bg-card/95 p-2.5 shadow-[var(--shadow-soft)] backdrop-blur"
    >
      <div className="flex items-center gap-2">
        <span className="text-lg" aria-hidden>⌨️</span>
        <div className="min-w-0 flex-1 text-sm">
          <b data-testid="key-count" className="tabular-nums">{count.toLocaleString('th-TH')}</b> ครั้งรอบนี้
          {rate > 0 && <span className="text-soft"> · {rate} ครั้ง/นาที</span>}
          {paused && <span className="text-soft"> · หยุดนับระหว่างพัก</span>}
        </div>
        {show && (
          <button type="button" onClick={() => setOpen(o => !o)} className="min-h-9 rounded-xl bg-secondary px-3 text-sm" aria-expanded={open} data-testid="keyboard-toggle">
            {open ? 'ย่อ' : 'ขยาย'}
          </button>
        )}
      </div>
      {show && open && (
        <>
          <div className="mt-2 flex flex-col items-center gap-1" aria-hidden>
            {KEYS.rows.map((row, i) => (
              <div key={i} className="flex gap-1" style={{ paddingLeft: i * 8 }}>
                {row.map(k => (
                  <span key={k} className={`grid h-6 min-w-6 place-items-center rounded-md border px-1 text-[11px] uppercase transition-all duration-100 sm:h-7 sm:min-w-7 ${lit === k ? '-translate-y-0.5 border-primary bg-primary text-on-primary' : 'border-border bg-secondary text-soft'}`}>{k}</span>
                ))}
              </div>
            ))}
            <span className={`mt-0.5 h-6 w-48 rounded-md border transition ${lit === ' ' ? 'border-primary bg-primary' : 'border-border bg-secondary'}`} />
          </div>
          <textarea
            value={notes}
            onChange={e => { setNotes(e.target.value); writeNotes(e.target.value); }}
            placeholder="จดงานตรงนี้ได้เลย (นับเฉพาะตอนพิมพ์ในหน้านี้ เพราะเบราว์เซอร์มองไม่เห็นการพิมพ์ในโปรแกรมอื่น)"
            data-testid="notes"
            className="mt-2 h-16 w-full resize-none rounded-xl border-2 border-border bg-secondary/40 p-2 text-sm text-text outline-none focus:border-primary"
          />
        </>
      )}
    </section>
  );
}

/** Shift / Ctrl / Alt alone are not keystrokes (Shift+A counts once, as A) */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn']);
const CODE: Record<string, string> = {
  Space: ' ', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
};
function normalize(key: string): string {
  if (key.startsWith('Key')) return key.slice(3).toLowerCase();
  if (key.startsWith('Digit')) return key.slice(5);
  if (CODE[key]) return CODE[key];
  if (key === ' ' || key === 'Spacebar') return ' ';
  return key.length === 1 ? key.toLowerCase() : key;
}
