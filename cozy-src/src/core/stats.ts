/** Focus history + statistics (derived numbers are recomputed, not trusted from storage). */
export interface SessionRecord {
  id: string;
  task: string;
  status: 'completed' | 'cancelled';
  plannedMin: number;
  /** active (non-paused) focus time */
  focusedMs: number;
  startedAt: number;
  endedAt: number;
  coins: number;
  /** keystrokes typed in the game while focusing at the computer (count only, never the keys) */
  keys?: number;
  /** focus reward multiplier from food effects (Phase 4) */
  factor?: number;
}

export interface FocusStats {
  completed: number;
  cancelled: number;
  totalFocusMs: number;
  todayFocusMs: number;
  todayCompleted: number;
  streakDays: number;
  /** last 7 days, oldest first, minutes per day */
  week: { day: string; minutes: number }[];
}

export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeStats(history: SessionRecord[], now: number): FocusStats {
  const today = dayKey(now);
  const perDay = new Map<string, number>();
  let completed = 0, cancelled = 0, total = 0, todayMs = 0, todayCompleted = 0;
  for (const s of history) {
    total += s.focusedMs;
    const k = dayKey(s.endedAt);
    perDay.set(k, (perDay.get(k) ?? 0) + s.focusedMs);
    if (s.status === 'completed') completed++; else cancelled++;
    if (k === today) {
      todayMs += s.focusedMs;
      if (s.status === 'completed') todayCompleted++;
    }
  }
  const completedDays = new Set(history.filter(s => s.status === 'completed').map(s => dayKey(s.endedAt)));
  let streak = 0;
  const d = new Date(now);
  // today counts if done; otherwise the streak may still be alive from yesterday
  if (!completedDays.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  while (completedDays.has(dayKey(d.getTime()))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const week: { day: string; minutes: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const w = new Date(now);
    w.setDate(w.getDate() - i);
    const k = dayKey(w.getTime());
    week.push({ day: k, minutes: Math.round((perDay.get(k) ?? 0) / 60000) });
  }
  return { completed, cancelled, totalFocusMs: total, todayFocusMs: todayMs, todayCompleted, streakDays: streak, week };
}
