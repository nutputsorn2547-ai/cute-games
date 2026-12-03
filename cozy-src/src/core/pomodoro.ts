/**
 * Pomodoro state machine. Pure functions only: time always comes in as `now`
 * (epoch ms) and remaining time is derived from saved timestamps, never from a
 * counting interval. That makes it correct after closing the browser, sleeping
 * the laptop or a throttled background tab.
 */
import type { FocusActivity } from '../config/pomodoro';

export type Phase = 'idle' | 'focus' | 'break';

export interface TimerState {
  phase: Phase;
  sessionId: string | null;
  task: string;
  activity: FocusActivity;
  focusMs: number;
  breakMs: number;
  /** wall clock when the current phase started */
  phaseStartedAt: number | null;
  /** set while paused */
  pausedAt: number | null;
  /** total paused time inside the current phase */
  pausedMs: number;
  /** first start of the focus phase (for history) */
  focusStartedAt: number | null;
  /** focus pauses, kept for history after the phase moves to break */
  focusPausedMs: number;
}

export type TimerEvent =
  | { type: 'focus-completed'; sessionId: string; task: string; focusMs: number; startedAt: number; endedAt: number; pausedMs: number }
  | { type: 'focus-cancelled'; sessionId: string; task: string; focusMs: number; startedAt: number; endedAt: number; workedMs: number }
  | { type: 'break-completed'; sessionId: string; endedAt: number }
  | { type: 'break-skipped'; sessionId: string; endedAt: number };

export const IDLE_TIMER: TimerState = {
  phase: 'idle', sessionId: null, task: '', activity: 'typing', focusMs: 25 * 60_000, breakMs: 5 * 60_000,
  phaseStartedAt: null, pausedAt: null, pausedMs: 0, focusStartedAt: null, focusPausedMs: 0,
};

export class TimerError extends Error {}

export function phaseDuration(s: TimerState): number {
  return s.phase === 'focus' ? s.focusMs : s.phase === 'break' ? s.breakMs : 0;
}

/** Elapsed active (non-paused) time in the current phase. Never negative, even if the clock went backwards. */
export function elapsedMs(s: TimerState, now: number): number {
  if (s.phase === 'idle' || s.phaseStartedAt == null) return 0;
  const end = s.pausedAt ?? now;
  return Math.max(0, end - s.phaseStartedAt - s.pausedMs);
}

export function remainingMs(s: TimerState, now: number): number {
  return Math.max(0, phaseDuration(s) - elapsedMs(s, now));
}

export function progress(s: TimerState, now: number): number {
  const d = phaseDuration(s);
  return d > 0 ? Math.min(1, elapsedMs(s, now) / d) : 0;
}

export const isPaused = (s: TimerState) => s.phase !== 'idle' && s.pausedAt != null;

export function startFocus(
  s: TimerState,
  opts: { task: string; activity: FocusActivity; focusMs: number; breakMs: number; sessionId: string },
  now: number,
): TimerState {
  if (s.phase === 'focus') throw new TimerError('กำลังโฟกัสอยู่แล้ว');
  if (!(opts.focusMs > 0) || !(opts.breakMs > 0)) throw new TimerError('เวลาไม่ถูกต้อง');
  return {
    phase: 'focus', sessionId: opts.sessionId, task: opts.task, activity: opts.activity,
    focusMs: opts.focusMs, breakMs: opts.breakMs,
    phaseStartedAt: now, pausedAt: null, pausedMs: 0, focusStartedAt: now, focusPausedMs: 0,
  };
}

export function pause(s: TimerState, now: number): TimerState {
  if (s.phase === 'idle') throw new TimerError('ยังไม่ได้เริ่มจับเวลา');
  if (s.pausedAt != null) return s;
  return { ...s, pausedAt: now };
}

export function resume(s: TimerState, now: number): TimerState {
  if (s.phase === 'idle' || s.pausedAt == null) return s;
  return { ...s, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), pausedAt: null };
}

/** Cancel a focus session (no reward, nothing taken away) or end a break early. */
export function cancel(s: TimerState, now: number): { state: TimerState; events: TimerEvent[] } {
  if (s.phase === 'focus' && s.sessionId) {
    const ev: TimerEvent = {
      type: 'focus-cancelled', sessionId: s.sessionId, task: s.task, focusMs: s.focusMs,
      startedAt: s.focusStartedAt ?? now, endedAt: now, workedMs: elapsedMs(s, now),
    };
    return { state: { ...IDLE_TIMER, task: s.task, activity: s.activity, focusMs: s.focusMs, breakMs: s.breakMs }, events: [ev] };
  }
  if (s.phase === 'break' && s.sessionId) {
    return {
      state: { ...IDLE_TIMER, task: s.task, activity: s.activity, focusMs: s.focusMs, breakMs: s.breakMs },
      events: [{ type: 'break-skipped', sessionId: s.sessionId, endedAt: now }],
    };
  }
  return { state: s, events: [] };
}

/**
 * Advance phases whose time is up. Runs any number of transitions, so a page
 * reopened hours later resolves focus -> break -> idle in one call, each with
 * the exact time it really ended.
 */
export function tick(s: TimerState, now: number): { state: TimerState; events: TimerEvent[] } {
  const events: TimerEvent[] = [];
  let cur = s;
  for (let guard = 0; guard < 3; guard++) {
    if (cur.phase === 'idle' || cur.pausedAt != null || cur.phaseStartedAt == null || !cur.sessionId) break;
    const endAt = cur.phaseStartedAt + cur.pausedMs + phaseDuration(cur);
    if (now < endAt) break;
    if (cur.phase === 'focus') {
      events.push({
        type: 'focus-completed', sessionId: cur.sessionId, task: cur.task, focusMs: cur.focusMs,
        startedAt: cur.focusStartedAt ?? cur.phaseStartedAt, endedAt: endAt, pausedMs: cur.pausedMs,
      });
      cur = { ...cur, phase: 'break', phaseStartedAt: endAt, pausedAt: null, pausedMs: 0, focusPausedMs: cur.pausedMs };
    } else {
      events.push({ type: 'break-completed', sessionId: cur.sessionId, endedAt: endAt });
      cur = { ...IDLE_TIMER, task: cur.task, activity: cur.activity, focusMs: cur.focusMs, breakMs: cur.breakMs };
    }
  }
  return { state: cur, events };
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Validate a timer loaded from storage; anything inconsistent falls back to idle. */
export function sanitizeTimer(raw: unknown): TimerState {
  if (!raw || typeof raw !== 'object') return { ...IDLE_TIMER };
  const r = raw as Partial<TimerState>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const phase: Phase = r.phase === 'focus' || r.phase === 'break' ? r.phase : 'idle';
  const s: TimerState = {
    phase,
    sessionId: typeof r.sessionId === 'string' ? r.sessionId : null,
    task: typeof r.task === 'string' ? r.task.slice(0, 80) : '',
    activity: r.activity === 'reading' ? 'reading' : 'typing',
    focusMs: Math.max(60_000, num(r.focusMs, IDLE_TIMER.focusMs)),
    breakMs: Math.max(60_000, num(r.breakMs, IDLE_TIMER.breakMs)),
    phaseStartedAt: numOrNull(r.phaseStartedAt),
    pausedAt: numOrNull(r.pausedAt),
    pausedMs: Math.max(0, num(r.pausedMs, 0)),
    focusStartedAt: numOrNull(r.focusStartedAt),
    focusPausedMs: Math.max(0, num(r.focusPausedMs, 0)),
  };
  if (s.phase !== 'idle' && (s.phaseStartedAt == null || !s.sessionId)) {
    return { ...IDLE_TIMER, task: s.task, activity: s.activity, focusMs: s.focusMs, breakMs: s.breakMs };
  }
  return s;
}
