/**
 * House state: owned items, the placed layout, residents and beds (pure, tested).
 * The local player is the house owner in Phase 2. Members, presence and per-item
 * ownership are already modelled so Phase 3 (shared homes over Supabase) only
 * swaps where the data comes from.
 */
import type { Appearance } from '../config/character';
import { FURNITURE } from '../config/furniture';
import { houseByLevel, type HouseDef, type TemplateItem } from '../config/houses';
import { checkPlaced, descendants, findFreeSpot, modeOf, moveWithChildren, type Placement, type Vec3 } from './placement';
import type { RentState } from './rent';

export interface OwnedItem {
  uid: string;
  itemId: string;
  /** user who owns it (personal) or the house owner (house items) */
  ownerId: string;
  /** personal = belongs to a member; house = shared / common area of the house */
  scope: 'personal' | 'house';
  /** set when the item is a fixture of a house template (left behind when moving) */
  fixtureOf: string | null;
  acquiredAt: number;
  pricePaid: number;
  /** chosen colour for recolorable items (null = model default) */
  color: string | null;
}

export type Presence = 'online' | 'offline';

export interface HouseMember {
  userId: string;
  characterId: string;
  name: string;
  role: 'owner' | 'member';
  presence: Presence;
  lastActiveAt: number;
  /** what the member is doing, e.g. 'focus', 'break', 'idle', 'sleep' */
  activity: string;
  /** zone / room the member is in, e.g. 'bedroom', 'kitchen' (updated from the scene) */
  room: string | null;
  floor: number;
  /** bed assigned to this member (OwnedItem uid) */
  bedUid: string | null;
  /** last saved position (x, y, z) so re-entering never warps onto someone */
  pos: Vec3 | null;
  /** appearance of other members (the local player's lives in SaveData.character) */
  appearance: Appearance | null;
  /** a local test roommate (Phase 2 only, clearly labelled in the UI) */
  simulated: boolean;
}

export interface HouseState {
  id: string;
  level: number;
  ownerId: string;
  members: HouseMember[];
  layout: Placement[];
  rent: RentState;
}

export const placedUids = (h: HouseState) => new Set(h.layout.map(p => p.uid));
export const inventoryOf = (items: OwnedItem[], h: HouseState) => {
  const placed = placedUids(h);
  return items.filter(i => !placed.has(i.uid));
};
export const itemsOwnedBy = (items: OwnedItem[], userId: string) => items.filter(i => i.ownerId === userId && i.scope === 'personal');

/** Instantiate template items (starter furniture / fixtures) as owned items + placements. */
export function instantiate(house: HouseDef, list: TemplateItem[], opts: { ownerId: string; scope: OwnedItem['scope']; fixture: boolean; now: number; prefix: string }) {
  const items: OwnedItem[] = [];
  const layout: Placement[] = [];
  list.forEach((t, i) => {
    const uid = `${opts.prefix}-${t.itemId}-${i}`;
    items.push({
      uid, itemId: t.itemId, ownerId: opts.ownerId, scope: opts.scope, fixtureOf: opts.fixture ? house.templateId : null,
      acquiredAt: opts.now, pricePaid: 0, color: null,
    });
    layout.push({ uid, itemId: t.itemId, floor: t.floor, pos: [...t.pos] as Vec3, q: t.q, parent: t.parent != null ? `${opts.prefix}-${list[t.parent].itemId}-${t.parent}` : null });
  });
  return { items, layout };
}

/**
 * Keep only placements that are valid in `house`; everything else goes back to the
 * inventory (nothing is ever deleted). Hosts are checked before the items on them.
 */
export function validateLayout(house: HouseDef, layout: Placement[]): { layout: Placement[]; stored: string[] } {
  const order = [...layout].sort((a, b) => (a.parent ? 1 : 0) - (b.parent ? 1 : 0));
  const kept: Placement[] = [];
  const stored: string[] = [];
  for (const p of order) {
    if (!FURNITURE[p.itemId] || (p.parent && !kept.some(k => k.uid === p.parent))) { stored.push(p.uid); continue; }
    const v = checkPlaced(house, [...kept, p], p);
    // allow tiny drift (old saves were not snapped) but keep the verdict's normalised y / parent
    // (an old save's table-top item has no parent yet: it adopts the table it stands on)
    if (v.ok && (p.parent == null || p.parent === v.parent)) kept.push({ ...p, pos: v.pos, q: v.q, parent: v.parent });
    else stored.push(p.uid);
  }
  return { layout: kept, stored };
}

/** Try to place each item at its own position, else the nearest free spot, else inventory. */
export function placeAll(house: HouseDef, base: Placement[], wanted: Placement[]): { layout: Placement[]; stored: string[] } {
  let layout = [...base];
  const stored: string[] = [];
  for (const p of [...wanted].sort((a, b) => (a.parent ? 1 : 0) - (b.parent ? 1 : 0))) {
    if (p.parent && !layout.some(k => k.uid === p.parent)) {
      const spot = findFreeSpot(house, layout, p.uid, p.itemId, p.floor, [p.pos[0], p.pos[2]]);
      if (spot) { layout = [...layout, { ...p, pos: spot.pos, q: spot.q, parent: spot.parent }]; continue; }
      stored.push(p.uid); continue;
    }
    const v = checkPlaced(house, [...layout, p], p);
    if (v.ok) { layout = [...layout, { ...p, pos: v.pos, q: v.q, parent: v.parent }]; continue; }
    const spot = findFreeSpot(house, layout, p.uid, p.itemId, p.floor, [p.pos[0], p.pos[2]]);
    if (spot) layout = [...layout, { ...p, pos: spot.pos, q: spot.q, parent: spot.parent }];
    else stored.push(p.uid);
  }
  return { layout, stored };
}

/**
 * Move to another house template (upgrade). Fixtures of the old house stay behind,
 * fixtures of the new one are added, the player's items keep their distance from
 * the back-left corner (so things against walls stay against walls); whatever does
 * not fit goes to the inventory.
 */
export function relocate(from: HouseDef, to: HouseDef, items: OwnedItem[], layout: Placement[], ownerId: string, now: number) {
  const keepItems = items.filter(i => i.fixtureOf !== from.templateId);
  const fx = instantiate(to, to.fixtures, { ownerId, scope: 'house', fixture: true, now, prefix: `fx${now.toString(36)}` });
  const fb = from.floors[0].bounds, tb = to.floors[0].bounds;
  const dx = tb.minX - fb.minX, dz = tb.minZ - fb.minZ;
  const moved: Placement[] = layout
    .filter(p => keepItems.some(i => i.uid === p.uid))
    .map(p => {
      const floor = Math.min(p.floor, to.floors.length - 1);
      const dy = to.floors[floor].elevation - from.floors[Math.min(p.floor, from.floors.length - 1)].elevation;
      return { ...p, floor, pos: [p.pos[0] + dx, p.pos[1] + dy, p.pos[2] + dz] as Vec3 };
    });
  const first = placeAll(to, fx.layout, moved);
  return { items: [...keepItems, ...fx.items], layout: first.layout, stored: first.stored };
}

/** Store an item (and everything standing on it) back into the inventory. */
export function storeItem(layout: Placement[], uid: string): { layout: Placement[]; stored: string[] } {
  const gone = descendants(layout, uid);
  gone.add(uid);
  return { layout: layout.filter(p => !gone.has(p.uid)), stored: [...gone] };
}

export { moveWithChildren };

/** Beds in the layout (uids) in a stable order. */
export function bedsIn(layout: Placement[]): Placement[] {
  return layout.filter(p => FURNITURE[p.itemId]?.lie && modeOf(p) === 'floor');
}

/**
 * One bed per member, never two members in one bed. Keeps existing valid
 * assignments, gives free beds to members without one, null = use a rest spot.
 */
export function assignBeds(members: HouseMember[], layout: Placement[]): HouseMember[] {
  const beds = bedsIn(layout).map(b => b.uid);
  const taken = new Set<string>();
  const out = members.map(m => {
    if (m.bedUid && beds.includes(m.bedUid) && !taken.has(m.bedUid)) { taken.add(m.bedUid); return m; }
    return { ...m, bedUid: null };
  });
  // owner first, then members by join order
  for (const m of out) {
    if (m.bedUid) continue;
    const free = beds.find(b => !taken.has(b));
    if (free) { taken.add(free); m.bedUid = free; }
  }
  return out;
}

/** Explicitly give a bed to a member; whoever had it loses it (and gets another free one if any). */
export function setBed(members: HouseMember[], layout: Placement[], userId: string, bedUid: string | null): HouseMember[] {
  const cleared = members.map(m => (m.userId === userId ? { ...m, bedUid } : m.bedUid === bedUid && bedUid ? { ...m, bedUid: null } : m));
  return assignBeds(cleared, layout);
}

export function newHouseState(id: string, ownerId: string, owner: Omit<HouseMember, 'role' | 'userId' | 'simulated' | 'appearance'>, layout: Placement[], rent: RentState): HouseState {
  const members = assignBeds([{ ...owner, userId: ownerId, role: 'owner', simulated: false, appearance: null }], layout);
  return { id, level: 1, ownerId, members, layout, rent };
}

export const currentHouse = (h: HouseState) => houseByLevel(h.level);
