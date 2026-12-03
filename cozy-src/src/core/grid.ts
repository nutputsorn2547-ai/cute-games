/**
 * Floor grid for the house: occupancy from furniture footprints + A* path finding.
 * Used by the character now, and by furniture placement (grid snap / collision) in Phase 2.
 */
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export type Vec2 = [number, number];

export class FloorGrid {
  readonly cols: number;
  readonly rows: number;
  private blocked: Uint8Array;

  constructor(readonly bounds: Rect, readonly cell: number) {
    this.cols = Math.round((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.round((bounds.maxZ - bounds.minZ) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  cellCenter(c: number, r: number): Vec2 {
    return [this.bounds.minX + (c + 0.5) * this.cell, this.bounds.minZ + (r + 0.5) * this.cell];
  }

  toCell(x: number, z: number): [number, number] {
    const c = Math.floor((x - this.bounds.minX) / this.cell);
    const r = Math.floor((z - this.bounds.minZ) / this.cell);
    return [Math.min(this.cols - 1, Math.max(0, c)), Math.min(this.rows - 1, Math.max(0, r))];
  }

  inside(c: number, r: number) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  isBlocked(c: number, r: number) { return !this.inside(c, r) || this.blocked[r * this.cols + c] === 1; }
  setBlocked(c: number, r: number, v: boolean) { if (this.inside(c, r)) this.blocked[r * this.cols + c] = v ? 1 : 0; }

  /** Block every cell whose centre lies inside the rect grown by `margin`. */
  blockRect(rect: Rect, margin = 0) {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const [x, z] = this.cellCenter(c, r);
        if (x > rect.minX - margin && x < rect.maxX + margin && z > rect.minZ - margin && z < rect.maxZ + margin) {
          this.setBlocked(c, r, true);
        }
      }
    }
  }

  freeCells(): [number, number][] {
    const out: [number, number][] = [];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (!this.isBlocked(c, r)) out.push([c, r]);
    return out;
  }

  nearestFree(c: number, r: number): [number, number] | null {
    if (!this.isBlocked(c, r)) return [c, r];
    for (let rad = 1; rad < Math.max(this.cols, this.rows); rad++) {
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const cc = c + dc, rr = r + dr;
        if (!this.isBlocked(cc, rr)) { const d = dc * dc + dr * dr; if (d < bestD) { bestD = d; best = [cc, rr]; } }
      }
      if (best) return best;
    }
    return null;
  }

  /** A* over 8 neighbours without cutting blocked corners. Returns world points (excluding start). */
  findPath(from: Vec2, to: Vec2): Vec2[] | null {
    const s0 = this.toCell(from[0], from[1]);
    const g0 = this.toCell(to[0], to[1]);
    const start = this.nearestFree(s0[0], s0[1]);
    const goal = this.nearestFree(g0[0], g0[1]);
    if (!start || !goal) return null;
    const idx = (c: number, r: number) => r * this.cols + c;
    const N = this.cols * this.rows;
    const g = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: { i: number; f: number }[] = [];
    const h = (c: number, r: number) => {
      const dx = Math.abs(c - goal[0]), dy = Math.abs(r - goal[1]);
      return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    const si = idx(start[0], start[1]);
    const gi = idx(goal[0], goal[1]);
    g[si] = 0;
    open.push({ i: si, f: h(start[0], start[1]) });
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const { i } = open.splice(bi, 1)[0];
      if (closed[i]) continue;
      if (i === gi) break;
      closed[i] = 1;
      const c = i % this.cols, r = (i / this.cols) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (this.isBlocked(nc, nr)) continue;
        if (dr && dc && (this.isBlocked(c + dc, r) || this.isBlocked(c, r + dr))) continue;
        const ni = idx(nc, nr);
        const ng = g[i] + (dr && dc ? Math.SQRT2 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = i; open.push({ i: ni, f: ng + h(nc, nr) }); }
      }
    }
    if (si !== gi && came[gi] === -1) return null;
    const cells: [number, number][] = [];
    for (let i = gi; i !== -1 && i !== si; i = came[i]) cells.push([i % this.cols, (i / this.cols) | 0]);
    cells.reverse();
    const pts = cells.map(([c, r]) => this.cellCenter(c, r));
    // replace the last cell centre with the exact target when it is reachable in a straight line
    if (pts.length && this.lineFree(pts[pts.length - 1], to)) pts[pts.length - 1] = to;
    else if (!pts.length && this.lineFree(from, to)) pts.push(to);
    return this.smooth(from, pts);
  }

  /** Straight segment stays on free cells (sampled). */
  lineFree(a: Vec2, b: Vec2): boolean {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(d / (this.cell * 0.25)));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const [c, r] = this.toCell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
      if (this.isBlocked(c, r)) return false;
    }
    return true;
  }

  private smooth(from: Vec2, pts: Vec2[]): Vec2[] {
    if (pts.length < 2) return pts;
    const out: Vec2[] = [];
    let anchor = from;
    let k = 0;
    while (k < pts.length) {
      let far = k;
      for (let j = pts.length - 1; j > k; j--) if (this.lineFree(anchor, pts[j])) { far = j; break; }
      out.push(pts[far]);
      anchor = pts[far];
      k = far + 1;
    }
    return out;
  }
}

/** World-space footprint rectangle of a model placed at (x,z) with q quarter turns. */
export function footprintRect(x: number, z: number, size: [number, number], q: number): Rect {
  const [w, d] = q % 2 === 0 ? size : [size[1], size[0]];
  return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
}
