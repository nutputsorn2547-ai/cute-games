'use strict';
// กาว: ยึดสองชิ้นไว้ด้วยกันตรงบริเวณที่ทาไว้ ตอนขยับบริเวณนั้นของทั้งสองชิ้นจะไปด้วยกันเสมอ
// เก็บใน settings.glues = [{ a, b, mix, dots: [{ u, v, r }] }]  a/b = รหัสถาวรของเลเยอร์
// dots = รอยพู่กัน (u,v บนชิ้น a, r เทียบขนาดหัว) · mix = 0 ชิ้น a ขยับตาม b … 1 ชิ้น b ขยับตาม a
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const feather = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }; // จางนุ่มกว่า ไม่เห็นขอบ

VT.layerKey = (l) => (l.key ||= Math.random().toString(36).slice(2, 10));
VT.glueLayers = (model, glue) => [glue.a, glue.b].map((k) => model.layers.find((l) => l.key === k));
// กาวแบบเก่าเป็นจุดเดียว → รอยพู่กันหนึ่งรอย
VT.fixGlues = (settings) => {
  settings.glues = (settings.glues || []).map((g) => (g.dots ? g : { a: g.a, b: g.b, mix: g.mix, dots: [{ u: g.u, v: g.v, r: g.r * 0.6 }] }));
};

const cellOf = (m) => Math.hypot(m.base[2] - m.base[0], m.base[3] - m.base[1], m.base[(m.cols + 1) * 2] - m.base[0], m.base[(m.cols + 1) * 2 + 1] - m.base[1]);
// จุดของ mesh ที่โดนกาว: น้ำหนัก และตำแหน่งเดียวกันบนอีกชิ้น
function touch(item, other, dots) {
  const B = item.mesh.base, out = [], m = other.mesh;
  for (let i = 0; i < B.length / 2; i++) {
    const x = B[i * 2], y = B[i * 2 + 1];
    let w = 0;
    for (const d of dots) { const t = 1.12 - Math.max(0, Math.hypot(d.x - x, d.y - y) - d.core * 0.35) / (d.core * 0.65 + d.soft); if (t > w) w = t; if (w >= 1) break; }
    if (w <= 0) continue;
    const { u, v } = VT.layerUV(other.layer, x, y), fu = clamp(u, 0, 1) * m.cols, fv = clamp(v, 0, 1) * m.rows;
    const c = Math.min(Math.floor(fu), m.cols - 1), r = Math.min(Math.floor(fv), m.rows - 1), a = fu - c, b = fv - r, k = r * (m.cols + 1) + c;
    out.push({ i, w: feather(w), at: [k, k + 1, k + m.cols + 1, k + m.cols + 2], by: [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], x: 0, y: 0 });
  }
  return out;
}
// ต่างกันเท่าไร ณ ตำแหน่งเดียวกัน (ของชิ้นนี้ ลบ ของอีกชิ้น)
function measure(list, me, other) {
  const P = me.mesh.pos, B = me.mesh.base, Q = other.mesh.pos, D = other.mesh.base;
  let most = 0;
  for (const t of list) {
    let x = P[t.i * 2] - B[t.i * 2], y = P[t.i * 2 + 1] - B[t.i * 2 + 1];
    for (let j = 0; j < 4; j++) { const k = t.at[j] * 2; x -= (Q[k] - D[k]) * t.by[j]; y -= (Q[k + 1] - D[k + 1]) * t.by[j]; }
    t.x = x * t.w; t.y = y * t.w;
    const d = Math.abs(t.x) + Math.abs(t.y);
    if (d > most) most = d;
  }
  return most;
}
const shift = (list, me, amount) => { const P = me.mesh.pos; for (const t of list) { P[t.i * 2] -= t.x * amount; P[t.i * 2 + 1] -= t.y * amount; } };

/* ---------- ตามกันทั้งชิ้น ไม่ให้พับ ---------- */
// ตำแหน่งในช่อง mesh ของจุดบนภาพ (ใช้อ่านระยะขยับ ณ จุดนั้น)
function cellAt(item, x, y) {
  const m = item.mesh, { u, v } = VT.layerUV(item.layer, x, y), fu = clamp(u, 0, 1) * m.cols, fv = clamp(v, 0, 1) * m.rows;
  const c = Math.min(Math.floor(fu), m.cols - 1), r = Math.min(Math.floor(fv), m.rows - 1), a = fu - c, b = fv - r, k = r * (m.cols + 1) + c;
  return { at: [k, k + 1, k + m.cols + 1, k + m.cols + 2], by: [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b] };
}
function moved(cell, P, B) {
  let x = 0, y = 0;
  for (let j = 0; j < 4; j++) { const k = cell.at[j] * 2; x += (P[k] - B[k]) * cell.by[j]; y += (P[k + 1] - B[k + 1]) * cell.by[j]; }
  return [x, y];
}
// จุดตัวแทนของรอยกาว กระจายห่างกันที่สุด ไม่เกิน 8 จุด
function pickSites(dots) {
  const out = [dots[0]], far = dots.map(() => Infinity);
  while (out.length < Math.min(8, dots.length)) {
    let best = -1, top = 0;
    dots.forEach((d, i) => { far[i] = Math.min(far[i], Math.hypot(d.x - out.at(-1).x, d.y - out.at(-1).y)); if (far[i] > top) { top = far[i]; best = i; } });
    if (best < 0 || top < dots[0].core * 0.5) break;
    out.push(dots[best]);
  }
  return out;
}
// ทุกจุดของชิ้น: ห่างรอยกาวเท่าไร และควรตามจุดตัวแทนไหนมากน้อย
function fieldOf(item, dots, sites) {
  const B = item.mesh.base, n = B.length / 2, k = sites.length, away = new Float32Array(n), pull = new Float32Array(n * k);
  for (let i = 0; i < n; i++) {
    const x = B[i * 2], y = B[i * 2 + 1];
    let r = Infinity, sum = 0;
    for (const d of dots) r = Math.min(r, Math.hypot(d.x - x, d.y - y) - d.core);
    away[i] = Math.max(0, r);
    for (let j = 0; j < k; j++) { const d = sites[j], q = 1 / ((d.x - x) ** 2 + (d.y - y) ** 2 + d.core * d.core * 1.2); pull[i * k + j] = q; sum += q; }
    for (let j = 0; j < k; j++) pull[i * k + j] /= sum;
  }
  return { away, pull, k };
}
// ยิ่งต้องขยับไกล ยิ่งกระจายไปไกล ความต่างระหว่างจุดข้างกันจึงน้อยเสมอ ไม่มีทางพับ
function follow(item, field, gaps, amount, least) {
  if (!amount) return;
  const P = item.mesh.pos, { away, pull, k } = field;
  let most = 0;
  for (let j = 0; j < k; j++) most = Math.max(most, Math.hypot(gaps[j][0], gaps[j][1]));
  if (most * Math.abs(amount) < 0.12) return; // ชิดแล้ว
  const reach = Math.max(least, most * Math.abs(amount) * 6.5);
  for (let i = 0; i < away.length; i++) {
    if (away[i] >= reach) continue;
    const w = feather(1 - away[i] / reach) * amount;
    let x = 0, y = 0;
    for (let j = 0; j < k; j++) { const q = pull[i * k + j]; x += gaps[j][0] * q; y += gaps[j][1] * q; }
    P[i * 2] += x * w; P[i * 2 + 1] += y * w;
  }
}
// มีสามเหลี่ยมไหนพลิกหรือแบนลงจากก่อนติดกาวไหม
function folded(mesh, P, before) {
  const I = mesh.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 2, b = I[t + 1] * 2, c = I[t + 2] * 2;
    const was = (before[b] - before[a]) * (before[c + 1] - before[a + 1]) - (before[b + 1] - before[a + 1]) * (before[c] - before[a]);
    if (Math.abs(was) < 0.5) continue;
    const now = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
    if (now / was < 0.3) return true;
  }
  return false;
}
// เกลี่ยระยะขยับให้ไล่กันนุ่มทั้งชิ้น จุดกลางรอยกาวยังยึดแน่น (hold 0..1)
function soften(item, hold, soft) {
  const grip = 0.98 - 0.6 * soft, passes = Math.round(2 + soft * 14);
  const m = item.mesh, P = m.pos, before = item.unglued, n = P.length / 2, W = m.cols + 1;
  const D = (item.slide ||= new Float32Array(P.length));
  if (item.looseAt !== soft) { item.looseAt = soft; item.loose = Float32Array.from(hold, (h) => 0.95 * (1 - h * grip)); }
  let any = false;
  for (let i = 0; i < P.length; i++) { D[i] = P[i] - before[i]; if (D[i] > 0.05 || D[i] < -0.05) any = true; }
  if (!any) return;
  // แก้ในที่เดียวสลับทิศไปกลับ เรียบเร็วกว่าเดิมราวสองเท่า
  for (let pass = 0; pass < passes; pass++) {
    const back = pass % 2;
    for (let q = 0; q < n; q++) {
      const i = back ? n - 1 - q : q, k = item.loose[i];
      if (k < 0.02) continue;
      const c = i % W, j = i * 2, l = c ? j - 2 : j, e = c < m.cols ? j + 2 : j, u = i >= W ? j - W * 2 : j, d = i < n - W ? j + W * 2 : j;
      D[j] += ((D[l] + D[e] + D[u] + D[d]) * 0.25 - D[j]) * k;
      D[j + 1] += ((D[l + 1] + D[e + 1] + D[u + 1] + D[d + 1]) * 0.25 - D[j + 1]) * k;
    }
  }
  for (let i = 0; i < P.length; i++) P[i] = before[i] + D[i];
}
// คลี่ให้เรียบ: เกลี่ยระยะขยับให้เพื่อนบ้านก่อน ถ้ายังพับให้ค่อย ๆ เลื่อนทั้งชิ้นไปด้วยกัน
function unfold(item, pinned) {
  const m = item.mesh, P = m.pos, before = item.unglued;
  if (!folded(m, P, before)) return;
  const n = P.length / 2, W = m.cols + 1, D = new Float32Array(P.length), next = new Float32Array(P.length);
  for (let i = 0; i < P.length; i++) D[i] = P[i] - before[i];
  const put = () => { for (let i = 0; i < P.length; i++) P[i] = before[i] + D[i]; };
  for (let round = 0; round < 6; round++) {
    const hold = round < 3; // รอบแรก ๆ ตรึงรอยกาวไว้
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < n; i++) {
        if (hold && pinned[i]) { next[i * 2] = D[i * 2]; next[i * 2 + 1] = D[i * 2 + 1]; continue; }
        const c = i % W, r = (i - c) / W;
        let x = D[i * 2], y = D[i * 2 + 1], k = 1;
        if (c > 0) { x += D[i * 2 - 2]; y += D[i * 2 - 1]; k++; }
        if (c < m.cols) { x += D[i * 2 + 2]; y += D[i * 2 + 3]; k++; }
        if (r > 0) { x += D[(i - W) * 2]; y += D[(i - W) * 2 + 1]; k++; }
        if (r < m.rows) { x += D[(i + W) * 2]; y += D[(i + W) * 2 + 1]; k++; }
        next[i * 2] = x / k; next[i * 2 + 1] = y / k;
      }
      D.set(next);
    }
    put();
    if (!folded(m, P, before)) return;
  }
  let sx = 0, sy = 0, k = 0;
  for (let i = 0; i < n; i++) if (pinned[i]) { sx += D[i * 2]; sy += D[i * 2 + 1]; k++; }
  sx /= k || 1; sy /= k || 1;
  for (let step = 0; step < 4; step++) {
    const t = step === 3 ? 1 : 0.4;
    for (let i = 0; i < n; i++) { D[i * 2] += (sx - D[i * 2]) * t; D[i * 2 + 1] += (sy - D[i * 2 + 1]) * t; }
    put();
    if (!folded(m, P, before)) return;
  }
}

Object.assign(VT.Rig.prototype, {
  prepareGlue() {
    const model = this.model;
    this.glued = [];
    this.glueItems = new Map(); // ชิ้น → จุดที่อยู่ในรอยกาว
    this.glueHold = new Map(); // ชิ้น → แต่ละจุดยึดแน่นแค่ไหน
    for (const glue of model.settings.glues || []) {
      const [a, b] = VT.glueLayers(model, glue).map((l) => l && this.items.find((it) => it.layer === l || (it.source === l && !it.armOf)));
      if (!a || !b || a === b || !glue.dots.length) continue;
      // รอยเล็กกว่าช่อง mesh ต้องโดนครบทั้งช่อง ไม่งั้นยึดไม่อยู่
      const cell = Math.max(cellOf(a.mesh), cellOf(b.mesh));
      const dots = glue.dots.map((d) => { const core = Math.max(d.r * this.head.r, cell * 1.05); return { ...VT.layerPoint(a.layer, d.u, d.v), core, soft: Math.max(core * 1.4, cell * 2.5) }; });
      const sites = pickSites(dots), onA = touch(a, b, dots), onB = touch(b, a, dots);
      // ใบหน้ามีตา คิ้ว ปากวางอยู่ ถ้าใบหน้าถูกดึงไปคนเดียวจะเลื่อนหลุดกัน ให้อีกชิ้นเป็นฝ่ายตาม
      const face = (it) => it.layer.part === 'face', mixA = face(a) && !face(b) ? 0 : face(b) && !face(a) ? 1 : 1 - glue.mix;
      this.glued.push({
        joint: dots.length === 1 && glue.dots[0].r * this.head.r < cell * 1.05, // จุดเดียวเล็ก ๆ = ข้อหมุน ยึดแค่จุดนั้น รอบ ๆ หมุนได้อิสระ
        glue, a, b, onA, onB, mixA, mixB: 1 - mixA, least: Math.max(this.head.r * 0.55, ...dots.map((d) => d.soft * 2)),
        fieldA: fieldOf(a, dots, sites), fieldB: fieldOf(b, dots, sites),
        sites: sites.map((d) => ({ a: cellAt(a, d.x, d.y), b: cellAt(b, d.x, d.y) })),
      });
      for (const [it, list] of [[a, onA], [b, onB]]) {
        if (!this.glueItems.has(it)) { this.glueItems.set(it, new Uint8Array(it.mesh.base.length / 2)); this.glueHold.set(it, new Float32Array(it.mesh.base.length / 2)); }
        const hold = this.glueHold.get(it);
        for (const t of list) { if (t.w > 0.98) this.glueItems.get(it)[t.i] = 1; hold[t.i] = Math.max(hold[t.i], t.w); }
      }
    }
    for (const it of this.glueItems.keys()) it.unglued = new Float32Array(it.mesh.pos.length);
    // แสง เงา ลาย ที่ครอบอยู่บนชิ้นที่ติดกาว ต้องขยับตามชิ้นนั้น
    this.riders = [];
    for (const it of this.items) {
      const host = it.layer.clip && !this.glueItems.has(it) && [...this.glueItems.keys()].find((o) => o.layer.id === it.layer.clip);
      if (host) this.riders.push({ it, host, cells: Array.from({ length: it.mesh.base.length / 2 }, (_, i) => cellAt(host, it.mesh.base[i * 2], it.mesh.base[i * 2 + 1])) });
    }
  },
  applyGlue() {
    if (!this.glued?.length) return;
    const live = this.glued.filter((g) => g.a.alpha > 0 && g.b.alpha > 0 && g.a.layer.visible && g.b.layer.visible);
    if (!live.length) return;
    for (const it of this.glueItems.keys()) it.unglued.set(it.mesh.pos);
    const loops = live.length > 1 ? 6 : 1;
    // 1) พาทั้งชิ้นไปหากันแบบนุ่ม ๆ (หลายคู่ที่ต่อกันเป็นทอดต้องทำซ้ำ)
    for (let n = loops; n > 0; n--) {
      let most = 0;
      for (const g of live) {
        const gaps = g.sites.map((c) => { const p = moved(c.a, g.a.mesh.pos, g.a.mesh.base), q = moved(c.b, g.b.mesh.pos, g.b.mesh.base); return [p[0] - q[0], p[1] - q[1]]; });
        for (const d of gaps) most = Math.max(most, Math.abs(d[0]) + Math.abs(d[1]));
        follow(g.a, g.fieldA, gaps, -g.mixA, g.least);
        follow(g.b, g.fieldB, gaps, g.mixB, g.least);
      }
      if (most < 0.3) break;
    }
    // 2) เก็บช่องว่างเล็ก ๆ ที่เหลือในรอยกาวให้แนบสนิท
    for (let n = loops; n > 0; n--) {
      let most = 0;
      for (const g of live) {
        if (g.joint) continue;
        most = Math.max(most, measure(g.onA, g.a, g.b), measure(g.onB, g.b, g.a));
        shift(g.onA, g.a, g.mixA); shift(g.onB, g.b, g.mixB);
      }
      if (most < 0.08) break;
    }
    // 3) เกลี่ยให้นุ่ม แล้วห้ามมีชิ้นไหนพับ
    for (const [it, hold] of this.glueHold) if (it.alpha > 0) soften(it, hold, clamp(this.model.settings.glueSoft ?? 0.6, 0, 1));
    for (const [it, pinned] of this.glueItems) if (it.alpha > 0) unfold(it, pinned);
    for (const { it, host, cells } of this.riders) {
      const P = it.mesh.pos;
      for (let i = 0; i < cells.length; i++) { const [x, y] = moved(cells[i], host.mesh.pos, host.unglued); P[i * 2] += x; P[i * 2 + 1] += y; }
    }
  },
});

/* ---------- เดาจุดเชื่อมของร่างกาย ---------- */
const PARENTS = {
  neck: ['torso_upper', 'body'], torso_mid: ['torso_upper'], torso_lower: ['torso_mid', 'torso_upper'], shoulder: ['torso_upper', 'body'], upperarm: ['shoulder', 'torso_upper'],
  forearm: ['upperarm'], hand: ['forearm'], thigh: ['torso_lower', 'torso_mid'], shin: ['thigh'], foot: ['shin'],
};
const SIDED = ['shoulder', 'upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];
function alphaOf(l) {
  const d = l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data, w = l.canvas.width, h = l.canvas.height;
  return (x, y) => { const { u, v } = VT.layerUV(l, x, y); return u >= 0 && v >= 0 && u < 1 && v < 1 && d[(Math.floor(v * h) * w + Math.floor(u * w)) * 4 + 3] > 100; };
}
VT.guessGlues = function (model) {
  const H = VT.headFrame(model), shown = model.layers.filter((l) => l.visible), out = [];
  for (const child of shown) {
    for (const part of PARENTS[child.part] || []) {
      const side = (l) => VT.sideOf(l, H.cx), both = SIDED.includes(part) && SIDED.includes(child.part);
      const parents = shown.filter((l) => l.part === part && (!both || side(l) === side(child)));
      let best = null;
      for (const parent of parents) {
        const A = VT.boundsOf([parent]), B = VT.boundsOf([child]);
        const x0 = Math.max(A.x, B.x), y0 = Math.max(A.y, B.y), w = Math.min(A.x + A.w, B.x + B.w) - x0, h = Math.min(A.y + A.h, B.y + B.h) - y0;
        if (w < 2 || h < 2) continue;
        const inA = alphaOf(parent), inB = alphaOf(child), N = 40;
        const spots = [];
        let sx = 0, sy = 0, n = 0, l = 1, r = 0, t = 1, b = 0;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const fx = (i + 0.5) / N, fy = (j + 0.5) / N, x = x0 + fx * w, y = y0 + fy * h;
          if (!inA(x, y) || !inB(x, y)) continue;
          sx += x; sy += y; n++; spots.push([x, y]);
          l = Math.min(l, fx); r = Math.max(r, fx); t = Math.min(t, fy); b = Math.max(b, fy);
        }
        const area = (n / N / N) * w * h;
        if (n > 4 && (!best || area > best.area)) best = { area, parent, spots, x: sx / n, y: sy / n, size: Math.max((r - l) * w, (b - t) * h) };
      }
      if (!best) continue;
      // ข้อที่หมุนได้ (แขน ขา) แต้มจุดเดียวกลางข้อ ไม่งั้นงอแล้วยับ
      if (SIDED.includes(child.part)) {
        out.push({ a: VT.layerKey(best.parent), b: VT.layerKey(child), mix: 0.75, dots: [{ ...VT.layerUV(best.parent, best.x, best.y), r: 0.02 }] });
        break;
      }
      // คอกับลำตัว: ทากาวให้ทั่วบริเวณที่ซ้อนกัน
      const r = Math.max(best.size * 0.14, H.r * 0.03), dots = [];
      for (const [x, y] of [[best.x, best.y], ...best.spots]) if (!dots.some((d) => Math.hypot(d.x - x, d.y - y) < r * 0.9)) dots.push({ x, y });
      out.push({ a: VT.layerKey(best.parent), b: VT.layerKey(child), mix: 0.75, dots: dots.map((d) => ({ ...VT.layerUV(best.parent, d.x, d.y), r: r / H.r })) });
      break;
    }
  }
  return out;
};
})();
