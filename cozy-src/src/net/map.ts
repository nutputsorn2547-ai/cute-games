/**
 * Server snapshot -> the SaveData shape the game already renders. In online mode the
 * server owns house, furniture, wallet, clothing and rent; the local cache only keeps
 * per-device things (timer, focus history, settings, saved outfits).
 */
import { STARTER_CLOTHING } from '../config/character';
import { ECONOMY } from '../config/economy';
import type { Transaction, TxKind } from '../core/economy';
import type { HouseMember, OwnedItem } from '../core/house';
import type { Placement, Vec3 } from '../core/placement';
import type { RentState } from '../core/rent';
import { sanitizeAppearance, type SaveData } from '../core/save/schema';
import type { ServerTx, Snapshot, SnapMember } from './types';

const ms = (s: string | null | undefined) => (s ? Date.parse(s) : 0);

export interface Liveness { online: (m: SnapMember) => boolean }

export function projectSnapshot(snap: Snapshot, base: SaveData, live: Liveness): SaveData {
  const owner = snap.house.owner_id;
  const items: OwnedItem[] = snap.items.map(i => ({
    uid: i.uid, itemId: i.item_id, ownerId: i.owner_id ?? owner, scope: i.scope, fixtureOf: i.fixture_of,
    acquiredAt: ms(i.acquired_at), pricePaid: i.price_paid, color: i.color,
  }));
  const kind = new Map(items.map(i => [i.uid, i.itemId]));
  const layout: Placement[] = snap.placements
    .filter(p => kind.has(p.uid))
    .map(p => ({ uid: p.uid, itemId: kind.get(p.uid)!, floor: p.floor, pos: [p.pos[0], p.pos[1], p.pos[2]] as Vec3, q: p.q, parent: p.parent }));
  const prev = new Map(base.house.members.map(m => [m.userId, m]));
  const members: HouseMember[] = snap.members.map(m => {
    const me = m.user_id === snap.me;
    const old = prev.get(m.user_id);
    return {
      userId: m.user_id, characterId: m.character_id, name: m.display_name, role: m.role,
      presence: me || live.online(m) ? 'online' : 'offline',
      lastActiveAt: ms(m.last_seen), activity: m.activity ?? 'idle', room: null,
      floor: old?.floor ?? 0, bedUid: m.bed_uid, pos: old?.pos ?? null,
      appearance: me ? null : sanitizeAppearance(m.appearance), simulated: false,
    };
  });
  const rent: RentState = {
    amount: snap.template.rent,
    periodDays: ECONOMY.rent.periodDays,
    nextDueAt: ms(snap.house.next_due_at),
    records: snap.bills.map(b => ({
      id: b.id, dueAt: ms(b.due_at), amount: b.amount, createdAt: ms(b.issued_at), status: b.status,
      paidAt: b.status === 'paid' ? Math.max(0, ...b.shares.map(s => ms(s.paid_at))) : null,
      shares: b.shares.map(s => ({ userId: s.user_id, amount: s.amount, paidAt: s.paid_at ? ms(s.paid_at) : null })),
    })),
  };
  const meRow = snap.members.find(m => m.user_id === snap.me);
  return {
    ...base,
    player: { id: snap.me },
    character: sanitizeAppearance({ ...(snap.profile.appearance as object), name: snap.profile.display_name }),
    flags: { ...base.flags, characterCreated: true },
    wardrobe: { owned: [...new Set([...STARTER_CLOTHING, ...snap.clothing])], outfits: base.wardrobe.outfits },
    wallet: { coins: snap.wallet.coins, gems: snap.wallet.gems },
    items,
    house: { id: snap.house.id, level: snap.house.level, ownerId: owner, members, layout, rent },
    settings: { ...base.settings, autoPayRent: meRow?.auto_pay ?? base.settings.autoPayRent },
  };
}

const KINDS: Record<string, TxKind> = {
  focus_reward: 'focus_reward', starting_bonus: 'starting_bonus', purchase: 'purchase', sale: 'sale', rent: 'rent',
};
export function mapTransactions(rows: ServerTx[]): Transaction[] {
  return rows.map(t => ({
    id: t.id, kind: KINDS[t.kind] ?? ('adjustment' as TxKind), currency: t.currency, amount: t.amount,
    balanceAfter: t.balance_after, refId: t.ref_id, note: t.note, at: ms(t.created_at),
  }));
}

/** A member is online while their last heartbeat is newer than the server timeout. */
export function isFresh(lastSeen: string | null, serverNow: number, timeoutSec: number): boolean {
  return !!lastSeen && serverNow - ms(lastSeen) < timeoutSec * 1000;
}

/**
 * Edit Room draft -> save_layout changes. Only what changed is sent; things standing on a
 * moved/stored item are marked `carried` (they move with it, the server allows that even for
 * someone else's item) and children of a stored item are left to the server's store_tree.
 */
export function layoutChanges(saved: Placement[], draft: Placement[], colors: Record<string, string | null>, itemColors: Record<string, string | null>) {
  const before = new Map(saved.map(p => [p.uid, p]));
  const after = new Map(draft.map(p => [p.uid, p]));
  const out: Record<string, unknown>[] = [];
  const movedOrStored = new Set<string>();
  const same = (a: Placement, b: Placement) => a.floor === b.floor && a.q === b.q && a.parent === b.parent && a.pos.every((v, i) => Math.abs(v - b.pos[i]) < 1e-4);
  for (const p of draft) {
    const b = before.get(p.uid);
    const colorChanged = p.uid in colors && (colors[p.uid] ?? null) !== (itemColors[p.uid] ?? null);
    if (b && same(b, p) && !colorChanged) continue;
    if (!b || !same(b, p)) movedOrStored.add(p.uid);
    out.push({ uid: p.uid, placed: true, floor: p.floor, pos: p.pos, q: p.q, parent: p.parent, ...(colorChanged ? { color: colors[p.uid] } : {}) });
  }
  const storedRoots = saved.filter(p => !after.has(p.uid));
  const storedSet = new Set(storedRoots.map(p => p.uid));
  for (const p of storedRoots) {
    // a child whose parent is stored too goes along on the server (store_tree)
    if (p.parent && storedSet.has(p.parent)) continue;
    movedOrStored.add(p.uid);
    out.push({ uid: p.uid, placed: false });
  }
  for (const c of out) if (c.placed && c.parent && movedOrStored.has(c.parent as string) && !('color' in c)) c.carried = true;
  return out;
}
