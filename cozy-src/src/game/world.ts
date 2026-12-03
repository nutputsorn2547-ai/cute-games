import { FURNITURE, type InteractionPoint } from '../config/furniture';
import type { HouseDef, PlacedFurniture } from '../config/houses';
import { FloorGrid, footprintRect, type Vec2 } from '../core/grid';

export interface WorldSpot {
  uid: string;
  /** character root position (x, y, z) */
  pos: [number, number, number];
  yaw: number;
  approach: Vec2;
}

export interface World {
  grid: FloorGrid;
  seat: WorldSpot | null;
  bed: WorldSpot | null;
}

export const yawOfQ = (q: number) => (q * Math.PI) / 2;

/** Rotate a local (x,z) offset by yaw (character/model faces +Z at yaw 0). */
export function rotate(x: number, z: number, yaw: number): Vec2 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

function spot(p: PlacedFurniture, ip: InteractionPoint): WorldSpot {
  const yaw = yawOfQ(p.q);
  const [ox, oz] = rotate(ip.pos[0], ip.pos[2], yaw);
  const [ax, az] = rotate(ip.approach[0], ip.approach[2], yaw);
  return {
    uid: p.uid,
    pos: [p.pos[0] + ox, p.pos[1] + ip.pos[1], p.pos[2] + oz],
    yaw: yaw + ip.yaw,
    approach: [p.pos[0] + ax, p.pos[2] + az],
  };
}

/** Character body radius used to keep it off furniture. */
const BODY_MARGIN = 0.12;

export function buildWorld(house: HouseDef, layout: PlacedFurniture[]): World {
  const grid = new FloorGrid(house.bounds, house.cell);
  let seat: WorldSpot | null = null;
  let bed: WorldSpot | null = null;
  for (const p of layout) {
    const def = FURNITURE[p.defId];
    if (!def) continue;
    if (def.blocks && !def.surface) grid.blockRect(footprintRect(p.pos[0], p.pos[2], def.footprint, p.q), BODY_MARGIN);
    // the first chair that sits next to a desk is the work seat
    if (def.sit && !seat) seat = spot(p, def.sit);
    if (def.lie && !bed) bed = spot(p, def.lie);
  }
  return { grid, seat, bed };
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
