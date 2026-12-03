import { describe, expect, it } from 'vitest';
import type { Placement } from '../core/placement';
import { newSave } from '../core/save/schema';
import { isFresh, layoutChanges, projectSnapshot } from './map';
import { Receiver, Sender, type Frame } from './stream';
import type { Snapshot } from './types';

const P = (uid: string, x: number, parent: string | null = null): Placement => ({ uid, itemId: 'table', floor: 0, pos: [x, 0, 0], q: 0, parent });
const F = (t: number, x: number, anim: Frame['anim'] = 'walk'): Frame => ({ t, x, y: 0, z: 0, yaw: 0, lie: 0, floor: 0, anim, prop: null });

describe('layoutChanges (Edit Room -> server)', () => {
  it('sends only what changed', () => {
    const saved = [P('a', 0), P('b', 1)];
    expect(layoutChanges(saved, [P('a', 0), P('b', 2)], {}, {})).toEqual([{ uid: 'b', placed: true, floor: 0, pos: [2, 0, 0], q: 0, parent: null }]);
    expect(layoutChanges(saved, saved, {}, {})).toEqual([]);
  });
  it('marks things standing on a moved item as carried', () => {
    const saved = [P('t', 0), P('lamp', 0, 't')];
    const ch = layoutChanges(saved, [P('t', 1), P('lamp', 1, 't')], {}, {});
    expect(ch.find(c => c.uid === 'lamp')?.carried).toBe(true);
    expect(ch.find(c => c.uid === 't')?.carried).toBeUndefined();
  });
  it('storing a table leaves its children to the server (store_tree)', () => {
    const saved = [P('t', 0), P('lamp', 0, 't')];
    expect(layoutChanges(saved, [], {}, {})).toEqual([{ uid: 't', placed: false }]);
  });
  it('colour change is sent with the position (never as carried)', () => {
    const saved = [P('t', 0), P('lamp', 0, 't')];
    const ch = layoutChanges(saved, [P('t', 1), P('lamp', 1, 't')], { lamp: '#ff0000' }, { lamp: null });
    const lamp = ch.find(c => c.uid === 'lamp')!;
    expect(lamp.color).toBe('#ff0000');
    expect(lamp.carried).toBeUndefined();
  });
});

describe('motion stream', () => {
  it('sender throttles while moving and keeps alive while idle', () => {
    const s = new Sender({ hz: 6, idleSec: 2 });
    expect(s.next(F(0, 0), 0)).not.toBeNull();
    expect(s.next(F(50, 0.5), 50)).toBeNull(); // < 1/6 s
    expect(s.next(F(200, 0.5), 200)).not.toBeNull();
    expect(s.next(F(900, 0.5), 900)).toBeNull(); // idle: unchanged until 2 s
    expect(s.next(F(2300, 0.5), 2300)).not.toBeNull();
  });
  it('receiver interpolates in the past and ignores late packets', () => {
    const r = new Receiver(200);
    r.push('b', F(1000, 0), 1050);
    r.push('b', F(1200, 2), 1250);
    r.push('b', F(1100, 99), 1260); // late, out of order
    const mid = r.sample('b', 1350)!; // render time = 1350 - 50 - 200 = 1100
    expect(mid.x).toBeCloseTo(1, 5);
    expect(r.sample('b', 99999)).toBeNull(); // stream stale
  });
  it('a floor change snaps instead of sliding', () => {
    const r = new Receiver(0);
    r.push('b', { ...F(0, 0), floor: 0 }, 0);
    r.push('b', { ...F(100, 1), floor: 1 }, 100);
    expect(r.sample('b', 40)!.floor).toBe(0);
    expect(r.sample('b', 60)!.floor).toBe(1);
  });
});

describe('snapshot projection', () => {
  const snap: Snapshot = {
    server_now: '2026-12-03T10:00:00Z', me: 'u1',
    house: { id: 'h', owner_id: 'u1', level: 1, next_due_at: '2026-12-10T00:00:00Z', layout_version: 3, rent_mode: 'equal', rent_split: {}, fund_coins: 0, require_approval: true },
    members: [
      { user_id: 'u1', role: 'owner', bed_uid: 'bed1', auto_pay: false, perms: { edit: true, sell: true, fund: true, invite: true }, joined_at: '', username: 'aa', display_name: 'A', appearance: {}, character_id: 'c1', online: true, last_seen: '2026-12-03T10:00:00Z', focus_state: 'idle', activity: null },
      { user_id: 'u2', role: 'member', bed_uid: null, auto_pay: true, perms: { edit: false, sell: false, fund: false, invite: false }, joined_at: '', username: 'bb', display_name: 'B', appearance: {}, character_id: 'c2', online: false, last_seen: null, focus_state: null, activity: null },
    ],
    items: [{ uid: 'bed1', item_id: 'bed', owner_id: 'u1', house_id: 'h', scope: 'personal', fixture_of: null, color: null, price_paid: 0, paid_from: 'template', acquired_at: '2026-12-01T00:00:00Z' }],
    placements: [{ uid: 'bed1', house_id: 'h', floor: 0, pos: [1, 0, 1], q: 0, parent: null }, { uid: 'ghost', house_id: 'h', floor: 0, pos: [0, 0, 0], q: 0, parent: null }],
    bills: [{ id: 'b1', amount: 200, due_at: '2026-12-02T00:00:00Z', issued_at: '2026-12-01T00:00:00Z', status: 'unpaid', mode: 'equal', shares: [{ user_id: 'u1', amount: 100, paid_at: '2026-12-01T05:00:00Z', paid_from: 'personal' }, { user_id: 'u2', amount: 100, paid_at: null, paid_from: null }] }],
    fund_log: [], history: [], wallet: { coins: 70, gems: 0 }, clothing: ['top:Hoodie'],
    profile: { user_id: 'u1', username: 'aa', display_name: 'A', appearance: {}, character_id: 'c1', local_import_at: null },
    template: { level: 1, rent: 200, capacity: 2 },
  };
  it('maps server data into the save shape the game renders', () => {
    const base = newSave(0, 'local');
    const s = projectSnapshot(snap, base, { online: m => m.user_id === 'u1' });
    expect(s.player.id).toBe('u1');
    expect(s.wallet.coins).toBe(70);
    expect(s.house.layout.map(p => p.uid)).toEqual(['bed1']); // placement without a known item is ignored
    expect(s.house.members.map(m => m.presence)).toEqual(['online', 'offline']);
    expect(s.house.rent.records[0].shares[1].paidAt).toBeNull();
    expect(s.wardrobe.owned).toContain('top:Hoodie');
    expect(s.settings.autoPayRent).toBe(false);
    expect(s.timer).toBe(base.timer); // device-local state is kept
  });
  it('online = heartbeat newer than the timeout', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(isFresh('2026-12-03T09:59:30Z', now, 45)).toBe(true);
    expect(isFresh('2026-12-03T09:59:00Z', now, 45)).toBe(false);
    expect(isFresh(null, now, 45)).toBe(false);
  });
});
