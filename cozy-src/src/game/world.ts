import { FURNITURE, type InteractionPoint } from '../config/furniture';
import type { HouseDef, StairsShape } from '../config/houses';
import { FloorGrid, footprintRect, type Vec2 } from '../core/grid';
import { modeOf, type Placement } from '../core/placement';

export interface WorldSpot {
  uid: string;
  floor: number;
  /** character root position (x, y, z), y includes the floor elevation */
  pos: [number, number, number];
  yaw: number;
  approach: Vec2;
  /** catalog id of the item this spot belongs to */
  itemId?: string;
}

export interface FloorWorld { grid: FloorGrid; elevation: number }

export interface World {
  floors: FloorWorld[];
  seats: WorldSpot[];
  beds: WorldSpot[];
  /** the seat at the work desk (focus sessions) */
  workSeat: WorldSpot | null;
  restSpots: { floor: number; pos: Vec2 }[];
  stairs: StairsShape | null;
  /** Phase 4: places to stand and use something (easel, kitchen, garden table) */
  stands: WorldSpot[];
  /** where the character cooks (a kitchen / stove, or in front of a table with a gas stove) */
  cookSpot: WorldSpot | null;
  /** televisions: screen position + the direction it faces */
  tvs: { uid: string; floor: number; pos: Vec2; yaw: number }[];
  /** placed items (pets look up their homes here) */
  layout: Placement[];
}

export const yawOfQ = (q: number) => (q * Math.PI) / 2;

/** Rotate a local (x,z) offset by yaw (character/model faces +Z at yaw 0). */
export function rotate(x: number, z: number, yaw: number): Vec2 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

function spot(p: Placement, ip: InteractionPoint): WorldSpot {
  const yaw = yawOfQ(p.q);
  const [ox, oz] = rotate(ip.pos[0], ip.pos[2], yaw);
  const [ax, az] = rotate(ip.approach[0], ip.approach[2], yaw);
  return {
    uid: p.uid,
    floor: p.floor,
    pos: [p.pos[0] + ox, p.pos[1] + ip.pos[1], p.pos[2] + oz],
    yaw: yaw + ip.yaw,
    approach: [p.pos[0] + ax, p.pos[2] + az],
    itemId: p.itemId,
  };
}

/** A standing spot: walk there, face the item. */
function standSpot(p: Placement, local: [number, number, number], yawLocal: number): WorldSpot {
  const yaw = yawOfQ(p.q);
  const [ox, oz] = rotate(local[0], local[2], yaw);
  const x = p.pos[0] + ox, z = p.pos[2] + oz;
  return { uid: p.uid, floor: p.floor, pos: [x, p.pos[1], z], yaw: yaw + yawLocal, approach: [x, z], itemId: p.itemId };
}

/** Character body radius used to keep it off furniture. */
const BODY_MARGIN = 0.12;
/** walls are thin: block the cells on both sides */
const WALL_MARGIN = 0.26;

export function buildWorld(house: HouseDef, layout: Placement[]): World {
  const floors: FloorWorld[] = house.floors.map((f, i) => {
    const grid = new FloorGrid(f.bounds, house.cell);
    for (const r of [...f.partitions, ...f.railings]) grid.blockRect(r, WALL_MARGIN);
    for (const h of f.holes) grid.blockRect(h, 0.05);
    if (house.stairs && house.stairs.bottom.floor === i) grid.blockRect(house.stairs.block, 0.05);
    return { grid, elevation: f.elevation };
  });
  const seats: WorldSpot[] = [];
  const beds: WorldSpot[] = [];
  const desks: Placement[] = [];
  const stands: WorldSpot[] = [];
  const tvs: World['tvs'] = [];
  let cookSpot: WorldSpot | null = null;
  const byUid = new Map(layout.map(p => [p.uid, p]));
  for (const p of layout) {
    const def = FURNITURE[p.itemId];
    const fw = floors[p.floor];
    if (!def || !fw) continue;
    if (modeOf(p) === 'floor') fw.grid.blockRect(footprintRect(p.pos[0], p.pos[2], def.footprint, p.q), BODY_MARGIN);
    if (def.sit) seats.push(spot(p, def.sit));
    if (def.lie) beds.push(spot(p, def.lie));
    if (def.workDesk) desks.push(p);
    if (def.stand) stands.push(standSpot(p, def.stand.pos, def.stand.yaw));
    if (def.leisure?.includes('tv')) {
      const [fx, fz] = rotate(0, 1, yawOfQ(p.q));
      tvs.push({ uid: p.uid, floor: p.floor, pos: [p.pos[0], p.pos[2]], yaw: Math.atan2(fx, fz) });
    }
    if (def.cook?.includes('heat')) {
      if (def.stand) {
        // a full kitchen / range beats a camping stove on a table
        if (!cookSpot || cookSpot.itemId === 'gas_stove') cookSpot = standSpot(p, def.stand.pos, def.stand.yaw);
      } else if (!cookSpot) {
        // a stove standing on a table / fridge: stand in front of what it stands on
        const base = (p.parent && byUid.get(p.parent)) || p;
        const bd = FURNITURE[base.itemId];
        const s0 = standSpot(base, [0, 0, (bd?.footprint[1] ?? 0.5) / 2 + 0.42], Math.PI);
        cookSpot = { ...s0, uid: p.uid, itemId: p.itemId };
      }
    }
  }
  // the work seat: the seat closest to a desk with a computer/laptop on it (else any desk)
  const hasComputer = (d: Placement) => layout.some(o => o.parent === d.uid && (o.itemId === 'computer' || o.itemId === 'laptop'));
  let workSeat: WorldSpot | null = null;
  let best = Infinity;
  for (const s of seats) {
    for (const d of desks) {
      if (d.floor !== s.floor) continue;
      const raw = Math.hypot(s.pos[0] - d.pos[0], s.pos[2] - d.pos[2]);
      if (raw >= 1.3) continue;
      const score = raw - (hasComputer(d) ? 10 : 0);
      if (score < best) { best = score; workSeat = s; }
    }
  }
  const restSpots = house.restSpots
    .filter(r => floors[r.floor])
    .map(r => {
      const g = floors[r.floor].grid;
      const [c, rr] = g.toCell(r.x, r.z);
      const nf = g.nearestFree(c, rr);
      return { floor: r.floor, pos: nf ? g.cellCenter(nf[0], nf[1]) : ([r.x, r.z] as Vec2) };
    });
  return { floors, seats, beds, workSeat: workSeat ?? null, restSpots, stairs: house.stairs, stands, cookSpot, tvs, layout };
}

export function yawTo(from: Vec2, to: Vec2): number {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
