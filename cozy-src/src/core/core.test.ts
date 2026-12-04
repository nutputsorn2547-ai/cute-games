import { describe, expect, it } from 'vitest';
import { cancel, elapsedMs, IDLE_TIMER, pause, remainingMs, resume, sanitizeTimer, startFocus, tick, formatClock } from './pomodoro';
import { ECONOMY, focusRewardCoins } from '../config/economy';
import { applyTransaction, EconomyError } from './economy';
import { computeStats, type SessionRecord } from './stats';
import { FloorGrid, footprintRect } from './grid';
import { LocalSaveRepository, MemoryKV, SAVE_KEY } from './save/repository';
import { migrate, newSave } from './save/schema';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 3, 2, 0, 0);
const start = (focus = 25, brk = 5) =>
  startFocus(IDLE_TIMER, { task: 'รายงาน', activity: 'typing', focusMs: focus * MIN, breakMs: brk * MIN, sessionId: 's1' }, T0);

describe('pomodoro timer', () => {
  it('counts down from timestamps', () => {
    const s = start();
    expect(remainingMs(s, T0)).toBe(25 * MIN);
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN);
    expect(formatClock(remainingMs(s, T0 + 10 * MIN + 500))).toBe('15:00');
    expect(formatClock(61 * MIN)).toBe('1:01:00');
  });

  it('pause freezes time and resume continues', () => {
    let s = start();
    s = pause(s, T0 + 5 * MIN);
    expect(remainingMs(s, T0 + 60 * MIN)).toBe(20 * MIN);
    s = resume(s, T0 + 60 * MIN);
    expect(remainingMs(s, T0 + 61 * MIN)).toBe(19 * MIN);
    expect(tick(s, T0 + 70 * MIN).events).toHaveLength(0);
    const r = tick(s, T0 + 80 * MIN);
    expect(r.events[0]).toMatchObject({ type: 'focus-completed', endedAt: T0 + 80 * MIN, pausedMs: 55 * MIN });
  });

  it('paused timer never completes', () => {
    const s = pause(start(), T0 + MIN);
    expect(tick(s, T0 + 999 * MIN).events).toHaveLength(0);
  });

  it('resolves focus and break while the browser was closed', () => {
    const r = tick(start(), T0 + 3 * 60 * MIN);
    expect(r.events.map(e => e.type)).toEqual(['focus-completed', 'break-completed']);
    expect(r.events[1]).toMatchObject({ endedAt: T0 + 30 * MIN });
    expect(r.state.phase).toBe('idle');
  });

  it('enters break with the real end time', () => {
    const r = tick(start(), T0 + 27 * MIN);
    expect(r.state.phase).toBe('break');
    expect(remainingMs(r.state, T0 + 27 * MIN)).toBe(3 * MIN);
  });

  it('cancel gives an event and no completion', () => {
    const r = cancel(start(), T0 + 7 * MIN);
    expect(r.events[0]).toMatchObject({ type: 'focus-cancelled', workedMs: 7 * MIN });
    expect(r.state.phase).toBe('idle');
  });

  it('clock going backwards does not produce negative time', () => {
    expect(elapsedMs(start(), T0 - 5 * MIN)).toBe(0);
  });

  it('cannot start twice', () => {
    expect(() => startFocus(start(), { task: '', activity: 'typing', focusMs: MIN, breakMs: MIN, sessionId: 'x' }, T0)).toThrow();
  });

  it('sanitizes broken saved timer', () => {
    expect(sanitizeTimer({ phase: 'focus' }).phase).toBe('idle');
    expect(sanitizeTimer('nope').phase).toBe('idle');
  });
});

describe('economy', () => {
  it('rewards from config', () => {
    expect(focusRewardCoins(25)).toBe(75);
    expect(focusRewardCoins(50)).toBe(180);
    expect(focusRewardCoins(15)).toBe(45);
    expect(focusRewardCoins(2)).toBe(0);
  });

  it('never pays the same reward twice', () => {
    const tx = { kind: 'focus_reward' as const, currency: 'coins' as const, amount: 25, refId: 's1', note: '', id: 't1', at: T0 };
    const a = applyTransaction({ coins: 0, gems: 0 }, [], tx);
    const b = applyTransaction(a.wallet, a.log, { ...tx, id: 't2' });
    expect(a.wallet.coins).toBe(25);
    expect(b.applied).toBe(false);
    expect(b.wallet.coins).toBe(25);
  });

  it('refuses to go negative', () => {
    expect(() => applyTransaction({ coins: 10, gems: 0 }, [], { kind: 'purchase', currency: 'coins', amount: -20, refId: 'p', note: '', id: 'x', at: 0 }))
      .toThrow(EconomyError);
  });
});

describe('stats', () => {
  it('computes totals and streak', () => {
    const day = 24 * 60 * MIN;
    const rec = (id: string, end: number, status: 'completed' | 'cancelled' = 'completed'): SessionRecord =>
      ({ id, task: '', status, plannedMin: 25, focusedMs: 25 * MIN, startedAt: end - 25 * MIN, endedAt: end, coins: 25 });
    const h = [rec('a', T0), rec('b', T0 - day), rec('c', T0 - 2 * day), rec('d', T0 - 4 * day), rec('e', T0, 'cancelled')];
    const s = computeStats(h, T0 + MIN);
    expect(s.completed).toBe(4);
    expect(s.cancelled).toBe(1);
    expect(s.streakDays).toBe(3);
    expect(s.todayCompleted).toBe(1);
    expect(s.week).toHaveLength(7);
  });
});

describe('grid', () => {
  it('finds a path around a blocked wall', () => {
    const g = new FloorGrid({ minX: -3, maxX: 3, minZ: -3, maxZ: 3 }, 0.5);
    g.blockRect({ minX: -0.1, maxX: 0.1, minZ: -3, maxZ: 2 });
    const p = g.findPath([-2, -2], [2, -2]);
    expect(p).not.toBeNull();
    expect(p![p!.length - 1]).toEqual([2, -2]);
    for (let i = 0; i < p!.length; i++) {
      const [c, r] = g.toCell(p![i][0], p![i][1]);
      expect(g.isBlocked(c, r)).toBe(false);
    }
  });

  it('rotates footprints', () => {
    expect(footprintRect(0, 0, [2, 1], 1)).toEqual({ minX: -0.5, maxX: 0.5, minZ: -1, maxZ: 1 });
  });
});

describe('save system', () => {
  it('round-trips through storage', async () => {
    const kv = new MemoryKV();
    const repo = new LocalSaveRepository(kv, () => T0);
    const s = newSave(T0);
    s.wallet.coins = 123;
    s.timer = start();
    await repo.save(s);
    const { data } = await repo.load();
    expect(data!.wallet.coins).toBe(123);
    expect(data!.timer.phase).toBe('focus');
    expect(data!.house.layout.length).toBeGreaterThan(5);
  });

  it('recovers from a corrupt save via backup', async () => {
    const kv = new MemoryKV();
    const repo = new LocalSaveRepository(kv, () => T0);
    const s = newSave(T0);
    s.wallet.coins = 77;
    await repo.save(s);
    await repo.save({ ...s, wallet: { coins: 88, gems: 0 } });
    kv.setItem(SAVE_KEY, '{broken');
    const r = await repo.load();
    expect(r.warning).toBeTruthy();
    expect(r.data!.wallet.coins).toBe(77);
  });

  it('cleans hostile values', () => {
    const d = migrate({ version: 1, wallet: { coins: -5, gems: 1.5 }, character: { skin: 'red', name: 'x'.repeat(99) }, house: { layout: [{ uid: 'a', defId: 'nope' }] } }, T0);
    expect(d.wallet.coins).toBe(ECONOMY.startingCoins);
    expect(d.character.skin).toMatch(/^#/);
    expect(d.character.name.length).toBeLessThanOrEqual(20);
    expect(d.house.layout.some(p => p.uid === 'a')).toBe(false);
    expect(d.items.some(i => i.itemId === 'nope')).toBe(false);
  });

  it('rejects saves from a newer game version', () => {
    expect(() => migrate({ version: 99 }, T0)).toThrow();
  });
});
