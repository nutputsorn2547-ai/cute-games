/**
 * Furniture placement rules (pure, tested). Used by Edit Room (ghost preview
 * green/red), by save migration (old layouts re-checked) and by house moves.
 *
 * Rules:
 *  - floor items: inside the floor, not through walls / half walls / stair holes /
 *    railings, no overlap with other floor items, never floating or sunk (y = floor)
 *  - flat items (rugs): same, but only collide with other rugs
 *  - surface items: on top of an item with `surfaceTop`, fully inside its top,
 *    no overlap with other items on the same top (y = host top)
 *  - wall items: on the back or left wall, inside the wall, away from windows,
 *    half walls, other wall items and tall furniture standing against the wall
 *  - items with a seat/bed must keep their "get in" side free
 */
import { FURNITURE, type FurnitureDef, type PlacementType } from '../config/furniture';
import type { FloorShape, HouseDef } from '../config/houses';
import { footprintRect, type Rect } from './grid';

export type Vec3 = [number, number, number];

export interface Placement {
  /** uid of the OwnedItem */
  uid: string;
  itemId: string;
  floor: number;
  /** world position of the model origin */
  pos: Vec3;
  /** quarter turns 0..3 */
  q: number;
  /** uid of the item this stands on (surface items) */
  parent: string | null;
}

export interface Candidate { uid: string; itemId: string; floor: number; x: number; y: number; z: number; q: number }

export interface Verdict {
  ok: boolean;
  reason: string | null;
  mode: PlacementType;
  pos: Vec3;
  q: number;
  parent: string | null;
}

export const SNAP = 0.25;
const EPS = 0.004;

export const overlaps = (a: Rect, b: Rect, eps = EPS) =>
  a.minX < b.maxX - eps && a.maxX > b.minX + eps && a.minZ < b.maxZ - eps && a.maxZ > b.minZ + eps;
const inside = (a: Rect, b: Rect, eps = EPS) =>
  a.minX >= b.minX - eps && a.maxX <= b.maxX + eps && a.minZ >= b.minZ - eps && a.maxZ <= b.maxZ + eps;
const snapTo = (v: number, origin: number, step: number) => origin + Math.round((v - origin) / step) * step;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function rectOf(p: Pick<Placement, 'pos' | 'q'>, def: FurnitureDef): Rect {
  return footprintRect(p.pos[0], p.pos[2], def.footprint, p.q);
}

/** Placement mode of an already placed item. */
export function modeOf(p: Placement): PlacementType {
  const def = FURNITURE[p.itemId];
  if (!def) return 'floor';
  if (p.parent) return 'surface';
  if (def.placements.includes('wall')) return 'wall';
  return def.placements.includes('flat') ? 'flat' : 'floor';
}

/** every uid that (transitively) stands on `uid` */
export function descendants(layout: Placement[], uid: string): Set<string> {
  const out = new Set<string>();
  let frontier = [uid];
  while (frontier.length) {
    const next: string[] = [];
    for (const p of layout) if (p.parent && frontier.includes(p.parent) && !out.has(p.uid)) { out.add(p.uid); next.push(p.uid); }
    frontier = next;
  }
  return out;
}

/** Local offset of a seat/bed "get in" point, rotated into the world. */
function approachPoint(def: FurnitureDef, x: number, z: number, q: number): [number, number] | null {
  const ip = def.sit ?? def.lie;
  if (!ip) return null;
  const yaw = (q * Math.PI) / 2;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const [ax, az] = [ip.approach[0], ip.approach[2]];
  return [x + ax * c + az * s, z - ax * s + az * c];
}

function staticBlockers(house: HouseDef, floor: number, f: FloorShape): { rect: Rect; why: string }[] {
  const out: { rect: Rect; why: string }[] = [];
  for (const p of f.partitions) out.push({ rect: p, why: 'ทะลุผนังกั้นห้อง' });
  for (const h of f.holes) out.push({ rect: h, why: 'ตรงนี้เป็นช่องบันได' });
  for (const r of f.railings) out.push({ rect: r, why: 'ชนราวระเบียง' });
  const st = house.stairs;
  if (st) {
    if (st.bottom.floor === floor) out.push({ rect: st.block, why: 'ขวางบันได' });
    for (const l of [st.bottom, st.top]) {
      if (l.floor === floor) out.push({ rect: { minX: l.x - 0.35, maxX: l.x + 0.35, minZ: l.z - 0.35, maxZ: l.z + 0.35 }, why: 'ขวางทางขึ้นลงบันได' });
    }
  }
  return out;
}

/**
 * Check (and, with `snap`, align to the grid) a candidate position.
 * `layout` may contain the item itself; it is ignored together with its children.
 */
export function evaluate(house: HouseDef, layout: Placement[], c: Candidate, opts: { snap?: boolean } = {}): Verdict {
  const def = FURNITURE[c.itemId];
  const f = house.floors[c.floor];
  const q = ((Math.round(c.q) % 4) + 4) % 4;
  const fail = (reason: string, mode: PlacementType, pos: Vec3, parent: string | null = null, qq = q): Verdict =>
    ({ ok: false, reason, mode, pos, q: qq, parent });
  if (!def) return fail('ไม่รู้จักของชิ้นนี้', 'floor', [c.x, c.y, c.z]);
  if (!f) return fail('ไม่มีชั้นนี้ในบ้าน', 'floor', [c.x, c.y, c.z]);
  const skip = descendants(layout, c.uid);
  skip.add(c.uid);
  const others = layout.filter(p => !skip.has(p.uid) && p.floor === c.floor);
  const b = f.bounds;

  // ---------- wall ----------
  if (def.placements.includes('wall')) {
    const wall: 'back' | 'left' = q % 2 === 0 ? 'back' : 'left';
    const qq = wall === 'back' ? 0 : 1;
    const off = def.wallOffset ?? 0;
    let along = wall === 'back' ? c.x : c.z;
    let y = c.y;
    if (opts.snap) { along = Math.round(along / 0.05) * 0.05; y = Math.round(y / 0.05) * 0.05; }
    const half = def.footprint[0] / 2;
    const pos: Vec3 = wall === 'back' ? [r3(along), r3(y), r3(b.minZ + off)] : [r3(b.minX + off), r3(y), r3(along)];
    const lo = wall === 'back' ? b.minX : b.minZ, hi = wall === 'back' ? b.maxX : b.maxZ;
    const bottom = y - def.height / 2, top = y + def.height / 2;
    if (along - half < lo - EPS || along + half > hi + EPS) return fail('เกินขอบผนัง', 'wall', pos, null, qq);
    if (bottom < f.elevation + 0.5 || top > f.elevation + f.wallHeight - 0.08) return fail('สูงหรือต่ำเกินไป', 'wall', pos, null, qq);
    for (const w of f.windows) {
      if (w.wall !== wall) continue;
      if (along + half > w.at - w.width / 2 - 0.12 && along - half < w.at + w.width / 2 + 0.12 && top > f.elevation + 0.8 && bottom < f.elevation + 2.2) {
        return fail('ทับหน้าต่าง', 'wall', pos, null, qq);
      }
    }
    for (const p of f.partitions) {
      const touches = wall === 'back' ? p.minZ <= b.minZ + 0.05 : p.minX <= b.minX + 0.05;
      const pl = wall === 'back' ? p.minX : p.minZ, ph = wall === 'back' ? p.maxX : p.maxZ;
      if (touches && along + half > pl && along - half < ph && bottom < f.elevation + p.height + 0.05) return fail('ชนผนังกั้นห้อง', 'wall', pos, null, qq);
    }
    for (const o of others) {
      const od = FURNITURE[o.itemId];
      if (!od) continue;
      const om = modeOf(o);
      if (om === 'wall') {
        const ow = o.q % 2 === 0 ? 'back' : 'left';
        if (ow !== wall) continue;
        const oa = ow === 'back' ? o.pos[0] : o.pos[2];
        const oh = od.footprint[0] / 2;
        if (along + half > oa - oh + EPS && along - half < oa + oh - EPS && top > o.pos[1] - od.height / 2 + EPS && bottom < o.pos[1] + od.height / 2 - EPS) {
          return fail(`ชน${od.name}`, 'wall', pos, null, qq);
        }
      } else if (om === 'floor' || om === 'surface') {
        const r = rectOf(o, od);
        const near = wall === 'back' ? r.minZ < b.minZ + 0.35 : r.minX < b.minX + 0.35;
        const ol = wall === 'back' ? r.minX : r.minZ, oh = wall === 'back' ? r.maxX : r.maxZ;
        if (near && along + half > ol + EPS && along - half < oh - EPS && o.pos[1] + od.height > bottom + EPS) {
          return fail(`ชน${od.name}`, 'wall', pos, null, qq);
        }
      }
    }
    return { ok: true, reason: null, mode: 'wall', pos, q: qq, parent: null };
  }

  // ---------- surface ----------
  if (def.placements.includes('surface')) {
    let host: Placement | null = null;
    for (const o of others) {
      const od = FURNITURE[o.itemId];
      if (!od?.surfaceTop || o.parent || modeOf(o) !== 'floor') continue;
      const r = rectOf(o, od);
      if (c.x >= r.minX && c.x <= r.maxX && c.z >= r.minZ && c.z <= r.maxZ) { host = o; break; }
    }
    if (host) {
      const hd = FURNITURE[host.itemId];
      const hr = rectOf(host, hd);
      let x = c.x, z = c.z;
      if (opts.snap) { x = Math.round(x / 0.05) * 0.05; z = Math.round(z / 0.05) * 0.05; }
      // keep it on the top: clamp into the host rect
      const [w, d] = q % 2 === 0 ? def.footprint : [def.footprint[1], def.footprint[0]];
      if (opts.snap) {
        x = Math.min(hr.maxX - w / 2, Math.max(hr.minX + w / 2, x));
        z = Math.min(hr.maxZ - d / 2, Math.max(hr.minZ + d / 2, z));
      }
      const pos: Vec3 = [r3(x), r3(host.pos[1] + (hd.surfaceTop ?? 0)), r3(z)];
      const rect = footprintRect(x, z, def.footprint, q);
      if (!inside(rect, hr, 0.02)) return fail(`ใหญ่เกิน${hd.name}`, 'surface', pos, host.uid);
      for (const o of others) {
        if (o.parent !== host.uid) continue;
        const od = FURNITURE[o.itemId];
        if (od && overlaps(rect, rectOf(o, od))) return fail(`ชน${od.name}`, 'surface', pos, host.uid);
      }
      return { ok: true, reason: null, mode: 'surface', pos, q, parent: host.uid };
    }
    if (!def.placements.includes('floor')) {
      return fail('ต้องวางบนโต๊ะ ตู้ หรือชั้น', 'surface', [r3(c.x), r3(f.elevation), r3(c.z)]);
    }
  }

  // ---------- floor / flat ----------
  const mode: PlacementType = def.placements.includes('flat') ? 'flat' : 'floor';
  const [w, d] = q % 2 === 0 ? def.footprint : [def.footprint[1], def.footprint[0]];
  let x = c.x, z = c.z;
  if (opts.snap) {
    x = snapTo(x - w / 2, b.minX, SNAP) + w / 2;
    z = snapTo(z - d / 2, b.minZ, SNAP) + d / 2;
    // pull back inside if the grid step pushed it through a wall
    x = Math.min(b.maxX - w / 2, Math.max(b.minX + w / 2, x));
    z = Math.min(b.maxZ - d / 2, Math.max(b.minZ + d / 2, z));
  }
  const pos: Vec3 = [r3(x), r3(f.elevation), r3(z)];
  const rect = footprintRect(x, z, def.footprint, q);
  if (!inside(rect, b)) return fail('ทะลุผนังหรือออกนอกห้อง', mode, pos);
  for (const s of staticBlockers(house, c.floor, f)) if (overlaps(rect, s.rect)) return fail(s.why, mode, pos);
  for (const o of others) {
    const od = FURNITURE[o.itemId];
    if (!od) continue;
    const om = modeOf(o);
    if (om === 'wall' || om === 'surface') continue;
    if ((om === 'flat') !== (mode === 'flat')) continue;
    if (overlaps(rect, rectOf(o, od))) return fail(`ชน${od.name}`, mode, pos);
  }
  // a seat / bed must keep its "get in" side free
  const ap = approachPoint(def, x, z, q);
  if (ap && mode === 'floor') {
    const probe: Rect = { minX: ap[0] - 0.15, maxX: ap[0] + 0.15, minZ: ap[1] - 0.15, maxZ: ap[1] + 0.15 };
    let blocked = !inside(probe, b, 0.06);
    if (!blocked) for (const s of staticBlockers(house, c.floor, f)) if (overlaps(probe, s.rect)) blocked = true;
    if (!blocked) {
      for (const o of others) {
        const od = FURNITURE[o.itemId];
        if (od && modeOf(o) === 'floor' && overlaps(probe, rectOf(o, od))) { blocked = true; break; }
      }
    }
    if (blocked) return fail('ด้านที่ใช้ขึ้นนั่ง/นอนถูกบัง ลองหมุนหรือขยับ', mode, pos);
  }
  return { ok: true, reason: null, mode, pos, q, parent: null };
}

/** Re-check an existing placement exactly where it is (no snapping). */
export function checkPlaced(house: HouseDef, layout: Placement[], p: Placement): Verdict {
  return evaluate(house, layout, { uid: p.uid, itemId: p.itemId, floor: p.floor, x: p.pos[0], y: p.pos[1], z: p.pos[2], q: p.q });
}

/** Move an item and carry whatever stands on it (rigidly, including rotation). */
export function moveWithChildren(layout: Placement[], uid: string, v: Verdict, floor: number): Placement[] {
  const cur = layout.find(p => p.uid === uid);
  const kids = descendants(layout, uid);
  if (!cur) return layout;
  const dq = (((v.q - cur.q) % 4) + 4) % 4;
  const yaw = (dq * Math.PI) / 2;
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  const dy = v.pos[1] - cur.pos[1];
  return layout.map(p => {
    if (p.uid === uid) return { ...p, pos: v.pos, q: v.q, parent: v.parent, floor };
    if (!kids.has(p.uid)) return p;
    const lx = p.pos[0] - cur.pos[0], lz = p.pos[2] - cur.pos[2];
    return {
      ...p, floor,
      pos: [r3(v.pos[0] + lx * c + lz * s), r3(p.pos[1] + dy), r3(v.pos[2] - lx * s + lz * c)] as Vec3,
      q: (p.q + dq) % 4,
    };
  });
}

/** Search the floor for the first valid spot (spiral from `near`), trying all rotations. */
export function findFreeSpot(house: HouseDef, layout: Placement[], uid: string, itemId: string, floor: number,
  near?: [number, number], qPrefs: number[] = [0, 1, 2, 3]): Verdict | null {
  const def = FURNITURE[itemId];
  const f = house.floors[floor];
  if (!def || !f) return null;
  const b = f.bounds;
  const cx = near ? near[0] : (b.minX + b.maxX) / 2, cz = near ? near[1] : (b.minZ + b.maxZ) / 2;
  const pts: [number, number][] = [];
  for (let x = b.minX; x <= b.maxX; x += SNAP) for (let z = b.minZ; z <= b.maxZ; z += SNAP) pts.push([x, z]);
  pts.sort((a, b2) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b2[0] - cx, b2[1] - cz));
  if (def.placements.includes('wall')) {
    for (const q of [0, 1]) {
      const wl = q === 0 ? [b.minX, b.maxX] : [b.minZ, b.maxZ];
      for (let a = wl[0] + def.footprint[0] / 2; a <= wl[1] - def.footprint[0] / 2; a += 0.25) {
        const v = evaluate(house, layout, { uid, itemId, floor, x: q === 0 ? a : b.minX, y: f.elevation + 1.6, z: q === 0 ? b.minZ : a, q }, { snap: true });
        if (v.ok) return v;
      }
    }
    return null;
  }
  for (const [x, z] of pts) {
    for (const q of qPrefs) {
      const v = evaluate(house, layout, { uid, itemId, floor, x, y: f.elevation, z, q }, { snap: true });
      if (v.ok) return v;
    }
  }
  return null;
}
