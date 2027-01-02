'use strict';
// เส้นกระดูก: ผู้ใช้ลากเส้นบนชิ้นส่วน ชิ้นนั้นจะเลิกแกว่งเอง แล้วงอเฉพาะที่ข้อ
// settings.rods = [{ kind: 'leg' ขา ปลายอยู่กับที่ · 'arm' แขน งอตามท่าแขน · 'still' แข็ง ตามตัวไม่แกว่ง, pts: [{x,y}…] พิกัดเอกสาร โคน→ปลาย, keys: [รหัสเลเยอร์], width: ครึ่งความกว้างของแขน (แขนเท่านั้น) }]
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
  const { rod, i, n, s, len, d } = best, r = len * 0.3;
  if (s < r && i > 0) return { d, s: 1e6, rod, i, j: i - 1, w: 0.5 * (1 - clamp(s / r, 0, 1)) };
  if (len - s < r && (i < n - 1 || rod.kind === 'leg')) return { d, s: i ? 1e6 : s, rod, i, j: i + 1, w: i < n - 1 ? 0.5 * (1 - clamp((len - s) / r, 0, 1)) : clamp(0.5 - (len - s) / r / 2, 0, 1) };
  return { d, s: i ? 1e6 : s, rod, i, j: i, w: 0 };
}
/* ---------- เสื้อที่แขนกับตัวอยู่เลเยอร์เดียวกัน ---------- */
const far = (rod, x, y) => { let m = Infinity; for (let i = 0; i < rod.pts.length - 1; i++) { const a = rod.pts[i], b = rod.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); m = Math.min(m, Math.hypot(x - a.x - dx * t, y - a.y - dy * t)); } return m; };
// จุดสีบนเลเยอร์ (พิกัดเอกสาร) เก็บไว้ใช้ซ้ำ
const dots = (l) => { const c = l.canvas, w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, k = Math.max(1, Math.round(Math.max(w, h) / 40)), out = []; for (let y = k >> 1; y < h; y += k) for (let x = k >> 1; x < w; x += k) if (d[(y * w + x) * 4 + 3] > 40) out.push(VT.layerPoint(l, x / w, y / h)); return out; };
const length = (rod) => rod.pts.reduce((n, p, i) => (i ? n + Math.hypot(p.x - rod.pts[i - 1].x, p.y - rod.pts[i - 1].y) : 0), 0);
// ครึ่งความกว้างของแขน: วัดจากชิ้นที่เป็นแขนล้วน ไม่มีก็กะจากความยาว
VT.rodWidth = (model, rod) => {
  if (Number.isFinite(rod.width)) return rod.width;
  const len = length(rod), got = model.layers.filter((l) => l.visible && l.key && rod.keys.includes(l.key)).map((l) => dots(l).map((p) => far(rod, p.x, p.y)).sort((a, b) => a - b)).filter((a) => a.length).map((a) => a[Math.floor(a.length * 0.93)]).filter((v) => v < len * 0.34);
  return Math.round(got.length ? Math.max(...got) * 1.15 : len * 0.19);
};
// แยกแขนเสื้อออกจากตัวเสื้อ: ไหลจากเส้นกระดูกกับจากกลางตัวมาเจอกัน ข้ามเส้นที่วาดหรือช่องว่างยาก รอยแยกจึงอยู่ตรงเส้นขอบแขนเสื้อ
function splitMap(model, l, rods, H) {
  const sig = JSON.stringify([rods.map((r) => [r.pts, r.width]), Math.round(H.cx), VT.layerSig(l)]);
  return VT.memoLast(l, 'rodsplit', sig, () => {
    const k = Math.min(1, 440 / Math.max(l.canvas.width, l.canvas.height)), w = Math.max(2, Math.round(l.canvas.width * k)), h = Math.max(2, Math.round(l.canvas.height * k)), c = VT.makeCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(l.canvas, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, N = w * h, near = new Uint8Array(N), own = new Uint8Array(N), dist = new Int32Array(N).fill(1 << 30), B = 128, Q = Array.from({ length: B }, () => []);
    let left = 0; const seed = (i, who) => { if (own[i]) return; own[i] = who; dist[i] = 0; Q[0].push(i); left++; };
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (d[i * 4 + 3] < 12) continue;
      const p = VT.layerPoint(l, (x + 0.5) / w, (y + 0.5) / h); let best = null;
      rods.forEach((r, n) => { const f = far(r, p.x, p.y), a = r.pts[0], b = r.pts[1], s = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1); if (!best || f < best.f) best = { f, n, s, R: r.width }; });
      const root = rods[best.n].pts[0]; if (best.s > 0 && Math.hypot(p.x - root.x, p.y - root.y) < best.R * 1.05 && Math.abs(p.x - H.cx) < Math.abs(root.x - H.cx) + best.R * 0.3) near[i] = 1;
      if (best.s > 0 && best.f < best.R * 0.4) seed(i, best.n + 2);
      else if (best.s <= 0 || best.f > best.R * 1.6 || Math.abs(p.x - H.cx) < H.r * 0.22) seed(i, 1);
    }
    for (let t = 0; left > 0; t++) { const q = Q[t % B]; while (q.length) {
      const i = q.pop(); left--; if (dist[i] !== t) continue; const x = i % w, y = (i / w) | 0;
      for (const [j, in_] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]]) { if (!in_) continue; const a = i * 4, b = j * 4, e = (Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2])) / 3 + Math.abs(d[a + 3] - d[b + 3]), cost = 1 + Math.min(110, Math.round(e * 1.1)) + (d[b + 3] < 12 ? 8 : 0), n = t + Math.min(120, cost); if (n < dist[j]) { dist[j] = n; own[j] = own[i]; Q[n % B].push(j); left++; } }
    } }
    return { l, w, h, own, near };
  });
}
// ตัดเลเยอร์ (ตัวเสื้อ หรือลายที่ครอบอยู่) ตามแผนที่ · who 1 = ลำตัว 2… = แขนแต่ละข้าง
function cutBy(layer, map, who) {
  return VT.memoLast(layer, `rodcut${who}`, map, () => {
    const W = layer.canvas.width, H = layer.canvas.height, m = VT.makeCanvas(map.w, map.h), q = m.getContext('2d'), im = q.createImageData(map.w, map.h); let any = false;
    for (let i = 0; i < map.own.length; i++) if (map.own[i] === who || (who === 1 && map.near[i] && map.own[i])) { im.data[i * 4 + 3] = 255; any = true; } if (!any) return null; q.putImageData(im, 0, 0);
    // ขยายแผนที่แบบเกลี่ยแล้วตัดให้คม ขอบจะโค้งเรียบ
    const M = VT.makeCanvas(W, H), g = M.getContext('2d', { willReadFrequently: true }), at = (u, v) => { const p = VT.layerPoint(map.l, u, v), t = VT.layerUV(layer, p.x, p.y); return [t.u * W, t.v * H]; }, o = at(0, 0), a = at(1, 0), b = at(0, 1);
    g.setTransform((a[0] - o[0]) / map.w, (a[1] - o[1]) / map.w, (b[0] - o[0]) / map.h, (b[1] - o[1]) / map.h, o[0], o[1]); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const s = layer.canvas.getContext('2d').getImageData(0, 0, W, H), f = g.getImageData(0, 0, W, H).data, D = s.data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    // ใต้รักแร้: ตัวเสื้อเก็บผ้าทึบช่วงหัวไหล่ไว้ด้วย ยกแขนแล้วจะได้ไม่เห็นรู (ผ้าโปร่งไม่ซ้อน สีจะได้ไม่เข้มขึ้น)
    const own = who === 1 && (() => { const t = new Uint8Array(map.own.length); for (let i = 0; i < t.length; i++) t[i] = map.near[i] && map.own[i] > 1 ? 1 : 0; return t; })(), back = (x, y) => { const p = VT.layerPoint(layer, (x + 0.5) / W, (y + 0.5) / H), t = VT.layerUV(map.l, p.x, p.y), i = Math.floor(t.v * map.h) * map.w + Math.floor(t.u * map.w); return own[i] === 1; };
    for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) { if (!D[i]) continue; if (own && D[i] < 235 && back(x, y)) { D[i] = 0; continue; } D[i] = D[i] * clamp((f[i] - 96) / 63, 0, 1); if (D[i] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return null; if (who === 1) { x0 = y0 = 0; x1 = W - 1; y1 = H - 1; }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = VT.layerCanvas(cw, ch); out.getContext('2d').putImageData(s, -x0, -y0); return { canvas: out, x0, y0, cw, ch };
  });
}
const piece = (l, cut, more = {}) => {
  // กลางของชิ้นย่อยต้องอยู่ที่เดิมแม้เลเยอร์ถูกย่อหรือหมุน
  const p = VT.layerPoint(l, (cut.x0 + cut.cw / 2) / l.canvas.width, (cut.y0 + cut.ch / 2) / l.canvas.height), w = (l.w * cut.cw) / l.canvas.width, h = (l.h * cut.ch) / l.canvas.height, val = (v) => ({ value: v, writable: true });
  return Object.create(l, { canvas: val(cut.canvas), version: val(1), w: val(w), h: val(h), dx: val(0), dy: val(0), x: val(p.x - w / 2), y: val(p.y - h / 2), from: val(l.id), ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, val(v)])) });
};
// เลเยอร์นี้มีส่วนที่ไม่ใช่แขนปนอยู่ (ตัวเสื้อ ผ้าคลุม): มีสีไกลจากเส้นเกินความกว้างแขนมากพอ
VT.rodMixed = (l, rod, width) => { const P = dots(l); return P.length > 0 && P.filter((p) => far(rod, p.x, p.y) > width * 1.35).length > P.length * 0.16; };

Object.assign(VT.Rig.prototype, {
  prepareRods() {
    this.rods = [];
    const byId = new Map(this.items.map((it) => [it.layer.id, it])), of = new Map();
    for (const r of VT.rodsOf(this.model)) {
      const rod = { kind: r.kind, pts: r.pts, width: r.kind === 'arm' ? VT.rodWidth(this.model, r) : 0, side: r.pts[0].x < this.head.cx ? 'L' : 'R' };
      this.rods.push(rod);
      for (const it of this.items) if (!it.virtual && it.layer.key && r.keys.includes(it.layer.key)) of.set(it, [...(of.get(it) || []), rod]);
    }
    if (!of.size) return;
    // ลายและเงาที่ครอบตัดอยู่บนชิ้นที่มีกระดูก ใช้กระดูกเดียวกัน
    for (const it of this.items) { let b = it; for (let n = 0; n < 5 && b && !of.has(it); n++) { b = byId.get(b.layer.clip); if (b && of.has(b)) of.set(it, of.get(b)); } }
    const split = [];
    for (const [it, rods] of of) {
      const move = rods.filter((r) => r.kind !== 'still'); it.rod = move.length ? move : rods; it.still = !move.length;
      it.mesh = VT.buildMesh(it.layer, true);
      if (it.still) continue;
      const base = this.items.find((o) => o.layer.id === it.layer.clip);
      if (move.every((r) => r.kind === 'arm') && (base?.rodMap || (!base?.rodBind && move.every((r) => VT.rodMixed(it.layer, r, r.width))))) { it.rodMap = base?.rodMap || splitMap(this.model, it.layer, move, this.head); split.push([it, move]); continue; }
      const B = it.mesh.base; it.rodBind = Array.from({ length: B.length / 2 }, (_, i) => bind(move, B[i * 2], B[i * 2 + 1]));
    }
    // แขนเสื้อกลายเป็นชิ้นของตัวเอง วาดทับตัวเสื้อ
    for (const [it, move] of split) {
      const l = it.layer, body = cutBy(l, it.rodMap, 1);
      it.rodMixed = true; it.source = l; it.rod = null; if (body) it.layer = piece(l, body);
      let at = this.items.indexOf(it); while (this.items[at + 1] && this.items[at + 1].layer.clip === (l.clip ?? l.id)) at++; while (this.items[at + 1]?.armOf) at++;
      move.forEach((rod, n) => {
        const cut = cutBy(l, it.rodMap, n + 2); if (!cut) return;
        const layer = piece(l, cut, { id: `${l.id}/${n}`, ...(l.clip != null && typeof l.clip !== 'undefined' ? { clip: `${l.clip}/${n}` } : {}) }), mesh = VT.buildMesh(layer, true), B = mesh.base, arm = { layer, def: it.def, mesh, side: it.side, alpha: 1, rod: [rod], rodMixed: true, armOf: it, source: l };
        arm.rodBind = Array.from({ length: B.length / 2 }, (_, i) => bind([rod], B[i * 2], B[i * 2 + 1])); this.items.splice(++at, 0, arm);
      });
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
      if (item.rodMixed) {
        // ตรงหัวไหล่ติดกับตัวเสื้อ แล้วค่อย ๆ ตามแขน
        const t = clamp(b.s / (b.rod.width * 0.8), 0, 1), k = t * t * (3 - 2 * t);
        a.x = P[i * 2] + (a.x - P[i * 2]) * k; a.y = P[i * 2 + 1] + (a.y - P[i * 2 + 1]) * k;
      }
      P[i * 2] = a.x; P[i * 2 + 1] = a.y;
    });
    if (item.rodMixed) return;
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
