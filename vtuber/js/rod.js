'use strict';
// เส้นกระดูก: ผู้ใช้ลากเส้นบนชิ้นส่วน ชิ้นนั้นจะเลิกแกว่งเอง แล้วงอเฉพาะที่ข้อ
// settings.rods = [{ kind: 'leg' ขา ปลายอยู่กับที่ · 'arm' แขน งอตามท่าแขน · 'still' แข็ง ตามตัวไม่แกว่ง, pts: [{x,y}…] พิกัดเอกสาร โคน→ปลาย, keys: [รหัสเลเยอร์] }]
(() => {
const VT = window.VT, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ok = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const rotAt = (c, a) => { const k = Math.cos(a), s = Math.sin(a); return [k, s, -s, k, c.x - k * c.x + s * c.y, c.y - s * c.x - k * c.y]; };
const to = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
VT.rodsOf = (model) => (Array.isArray(model.settings.rods) ? model.settings.rods : []).filter((r) => r && Array.isArray(r.pts) && r.pts.length >= 2 && r.pts.length <= 8 && r.pts.every(ok) && Array.isArray(r.keys));

// จุดนี้ติดกระดูกท่อนไหน ใกล้ข้อให้ผสมสองท่อน ข้อจะโค้งไม่หัก
function bind(rods, x, y) {
  let best = null;
  for (const rod of rods) for (let i = 0, n = rod.pts.length - 1; i < n; i++) {
    const a = rod.pts[i], b = rod.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, s = ((x - a.x) * dx + (y - a.y) * dy) / len, c = clamp(s, 0, len), d = Math.hypot(x - a.x - (dx * c) / len, y - a.y - (dy * c) / len);
    if (!best || d < best.d - 1e-6) best = { d, rod, i, n, s, len };
  }
  const { rod, i, n, s, len } = best, r = len * 0.3;
  if (s < r && i > 0) return { rod, i, j: i - 1, w: 0.5 * (1 - clamp(s / r, 0, 1)) };
  if (len - s < r && (i < n - 1 || rod.kind === 'leg')) return { rod, i, j: i + 1, w: i < n - 1 ? 0.5 * (1 - clamp((len - s) / r, 0, 1)) : clamp(0.5 - (len - s) / r / 2, 0, 1) };
  return { rod, i, j: i, w: 0 };
}

Object.assign(VT.Rig.prototype, {
  prepareRods() {
    this.rods = [];
    const byId = new Map(this.items.map((it) => [it.layer.id, it])), of = new Map();
    for (const r of VT.rodsOf(this.model)) {
      const rod = { kind: r.kind, pts: r.pts, side: r.pts[0].x < this.head.cx ? 'L' : 'R' };
      this.rods.push(rod);
      for (const it of this.items) if (!it.virtual && it.layer.key && r.keys.includes(it.layer.key)) of.set(it, [...(of.get(it) || []), rod]);
    }
    if (!of.size) return;
    // ลายและเงาที่ครอบตัดอยู่บนชิ้นที่มีกระดูก ใช้กระดูกเดียวกัน
    for (const it of this.items) { let b = it; for (let n = 0; n < 5 && b && !of.has(it); n++) { b = byId.get(b.layer.clip); if (b && of.has(b)) of.set(it, of.get(b)); } }
    for (const [it, rods] of of) {
      const move = rods.filter((r) => r.kind !== 'still'); it.rod = move.length ? move : rods; it.still = !move.length;
      it.mesh = VT.buildMesh(it.layer, true);
      if (it.still) continue;
      const B = it.mesh.base; it.rodBind = Array.from({ length: B.length / 2 }, (_, i) => bind(move, B[i * 2], B[i * 2 + 1]));
    }
  },
  // เมทริกซ์ของแต่ละท่อนในเฟรมนี้ · base(p) = จุดบนลำตัวตรงนั้นเลื่อนไปไหน
  poseRods(p, bones, base) {
    for (const rod of this.rods) {
      const P = rod.pts, n = P.length - 1, root = base(P[0]);
      if (rod.kind === 'leg') {
        // โคนตามสะโพก ปลายยืนอยู่ที่เดิม ระหว่างทางค่อย ๆ ลดลง
        const at = [0]; for (let i = 0; i < n; i++) at.push(at[i] + Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y));
        const Q = P.map((q, i) => { const k = 1 - at[i] / (at[n] || 1); return { x: q.x + (root.x - P[0].x) * k, y: q.y + (root.y - P[0].y) * k }; });
        rod.M = [];
        for (let i = 0; i < n; i++) {
          const ux = P[i + 1].x - P[i].x, uy = P[i + 1].y - P[i].y, vx = Q[i + 1].x - Q[i].x, vy = Q[i + 1].y - Q[i].y, d = ux * ux + uy * uy || 1, c = (ux * vx + uy * vy) / d, s = (ux * vy - uy * vx) / d;
          rod.M.push([c, s, -s, c, Q[i].x - c * P[i].x + s * P[i].y, Q[i].y - s * P[i].x - c * P[i].y]);
        }
        rod.M.push([1, 0, 0, 1, 0, 0]);
      } else if (rod.kind === 'arm') {
        const S = rod.side, sign = S === 'L' ? 1 : -1, q = (k) => p[`arm${S}${k}`] || 0, turn = [q('s') * 2.4, q('e') * 2.3, q('w') * 1.1];
        let m = this.full ? bones.get('chest') : [1, 0, 0, 1, root.x - P[0].x, root.y - P[0].y]; rod.M = [];
        for (let i = 0; i < n; i++) { if (turn[i]) m = mul(m, rotAt(P[i], sign * turn[i])); rod.M.push(m); }
      }
    }
  },
  bendRod(item) {
    const P = item.mesh.pos, B = item.mesh.base;
    item.rodBind.forEach((b, i) => {
      const q = { x: B[i * 2], y: B[i * 2 + 1] }, a = to(b.rod.M[b.i], q);
      if (b.w) { const c = to(b.rod.M[b.j], q); a.x += (c.x - a.x) * b.w; a.y += (c.y - a.y) * b.w; }
      P[i * 2] = a.x; P[i * 2 + 1] = a.y;
    });
    const m = item.rodBind[0].rod.M[0]; item.turn = Math.atan2(m[1], m[0]);
  },
});

/* ---------- เดาเส้นจากรูป ---------- */
// แต่ละแถวมีสีเป็นกี่ก้อน: สองก้อนช่วงล่าง = ขาสองข้างในเลเยอร์เดียว
function runs(l, v) {
  const c = l.canvas, y = clamp(Math.round(v * (c.height - 1)), 0, c.height - 1), d = c.getContext('2d').getImageData(0, y, c.width, 1).data, out = [], gap = c.width * 0.02;
  for (let x = 0; x < c.width; x++) if (d[x * 4 + 3] > 120) { const e = out.at(-1); if (e && x - e[1] <= gap) e[1] = x; else out.push([x, x]); }
  return out.filter((r) => r[1] - r[0] > c.width * 0.06).map((r) => [r[0] / c.width, (r[1] + 1) / c.width]);
}
VT.guessRods = (l, kind) => {
  const at = (f, v) => { const p = VT.layerPoint(l, f, v); return { x: Math.round(p.x), y: Math.round(p.y) }; }, mid = (v, k, two) => { const r = runs(l, v); if (!r.length) return null; const s = two && r.length > 1 ? (k ? r.at(-1) : r[0]) : two ? [k ? (r[0][0] + r[0][1]) / 2 : r[0][0], k ? r[0][1] : (r[0][0] + r[0][1]) / 2] : [r[0][0], r.at(-1)[1]]; return (s[0] + s[1]) / 2; };
  const two = kind === 'leg' && [0.6, 0.7, 0.8].filter((v) => runs(l, v).length === 2).length >= 2;
  if (!two && l.w * (l.scale || 1) > l.h * (l.scale || 1) * 1.25) { // ชิ้นแนวนอน เช่น แขนที่กางออก: โคนอยู่ฝั่งตัว
    const cx = VT.headFrame(VT.app.model).cx, left = VT.layerPoint(l, 0.5, 0.5).x < cx, xs = kind === 'still' ? [0.06, 0.94] : [0.06, 0.5, 0.94], g = l.canvas.getContext('2d');
    return [(left ? xs.reverse() : xs).map((u) => { const d = g.getImageData(clamp(Math.round(u * l.canvas.width), 0, l.canvas.width - 1), 0, 1, l.canvas.height).data; let s = 0, n = 0; for (let y = 0; y < l.canvas.height; y++) { s += d[y * 4 + 3] * y; n += d[y * 4 + 3]; } return at(u, n ? s / n / l.canvas.height : 0.5); })];
  }
  const vs = kind === 'still' ? [0.05, 0.95] : kind === 'leg' ? [0.05, 0.5, 0.92] : [0.07, 0.5, 0.93];
  return (two ? [0, 1] : [0]).map((k) => vs.map((v) => at(mid(v, k, two) ?? 0.5, v)));
};
})();
