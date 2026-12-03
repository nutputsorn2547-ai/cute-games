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
  };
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
  for (const p of layout) {
    const def = FURNITURE[p.itemId];
    const fw = floors[p.floor];
    if (!def || !fw) continue;
    if (modeOf(p) === 'floor') fw.grid.blockRect(footprintRect(p.pos[0], p.pos[2], def.footprint, p.q), BODY_MARGIN);
    if (def.sit) seats.push(spot(p, def.sit));
    if (def.lie) beds.push(spot(p, def.lie));
    if (def.workDesk) desks.push(p);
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
  return { floors, seats, beds, workSeat: workSeat ?? null, restSpots, stairs: house.stairs };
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
