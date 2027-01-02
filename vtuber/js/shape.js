'use strict';
// ปรับทรงเอง: กำหนดจุดบนชิ้นส่วน แล้วลากให้เป็นทรงที่ต้องการในแต่ละช่วง (เช่น ตอนหลับตา)
// เก็บที่ layer.shapes[ช่วง] = { axis, follow, pts: [{ u, v, dx, dy }] }  dx,dy = ระยะที่ขยับจากทรงอัตโนมัติ
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ทุกค่าอยู่ในช่วง 0..1 · half = ช่วงครึ่งทางของช่วงเต็มที่ระบุ
const shut = (p, s) => 1 - clamp(p['eye' + s], 0, 1), smile = (p, s) => clamp(p['smile' + s], 0, 1);
VT.SHAPE_KEYS = {
  rest:        { group: 'ทั่วไป', label: 'ทรงปกติ (มีผลทุกช่วง)', set: {}, value: () => 1 },
  closed_half: { group: 'ตา', label: 'หลับตาครึ่งทาง', half: 'closed' },
  closed:      { group: 'ตา', label: 'หลับตา', set: { eyeL: 0, eyeR: 0 }, value: (p, s) => shut(p, s) * (1 - smile(p, s)) },
  closedsmile: { group: 'ตา', label: 'หลับตายิ้ม', set: { eyeL: 0, eyeR: 0, smileL: 1, smileR: 1 }, value: (p, s) => shut(p, s) * smile(p, s) },
  smile:       { group: 'ตา', label: 'ตายิ้ม (ลืมตา)', set: { smileL: 1, smileR: 1 }, value: (p, s) => (1 - shut(p, s)) * smile(p, s) },
  open_half:   { group: 'ปาก', label: 'อ้าปากครึ่งทาง', half: 'open' },
  open:        { group: 'ปาก', label: 'อ้าปากสุด', set: { mouthOpen: 1 }, value: (p) => clamp(p.mouthOpen, 0, 1) * (1 - clamp(p.mouthO, 0, 1)) },
  o:           { group: 'ปาก', label: 'ปากโอ', set: { mouthOpen: 0.6, mouthO: 1 }, value: (p) => clamp(p.mouthO, 0, 1) * clamp(p.mouthOpen / 0.3, 0, 1) },
  happy:       { group: 'ปาก', label: 'ปากยิ้ม', set: { mouthForm: 1 }, value: (p) => clamp(p.mouthForm, 0, 1) },
  frown:       { group: 'ปาก', label: 'ปากคว่ำ', set: { mouthForm: -1 }, value: (p) => clamp(-p.mouthForm, 0, 1) },
  grin:        { group: 'ปาก', label: 'ยิ้มกว้างหุบปาก', set: { grin: 1, mouthForm: 1 }, value: (p) => clamp(p.grin, 0, 1) },
  smirk_l:     { group: 'ปาก', label: 'ยิ้มมุมปากซ้าย', set: { mouthTilt: -1 }, value: (p) => clamp(-p.mouthTilt, 0, 1) },
  smirk_r:     { group: 'ปาก', label: 'ยิ้มมุมปากขวา', set: { mouthTilt: 1 }, value: (p) => clamp(p.mouthTilt, 0, 1) },
  brow_up:     { group: 'คิ้วและอารมณ์', label: 'เลิกคิ้ว', set: { browL: 1, browR: 1 }, value: (p, s) => clamp(p['brow' + s], 0, 1) },
  brow_down:   { group: 'คิ้วและอารมณ์', label: 'กดคิ้ว', set: { browL: -1, browR: -1 }, value: (p, s) => clamp(-p['brow' + s], 0, 1) },
  angry:       { group: 'คิ้วและอารมณ์', label: 'โมโห', set: { angry: 1 }, value: (p) => clamp(p.angry, 0, 1) },
  sad:         { group: 'คิ้วและอารมณ์', label: 'เศร้า', set: { sad: 1 }, value: (p) => clamp(p.sad, 0, 1) },
  left_half:   { group: 'หันหัว', label: 'หันซ้ายครึ่งทาง', half: 'left' },
  left:        { group: 'หันหัว', label: 'หันซ้ายสุด', set: { angleX: -1 }, value: (p) => clamp(-p.angleX, 0, 1) },
  right_half:  { group: 'หันหัว', label: 'หันขวาครึ่งทาง', half: 'right' },
  right:       { group: 'หันหัว', label: 'หันขวาสุด', set: { angleX: 1 }, value: (p) => clamp(p.angleX, 0, 1) },
  up:          { group: 'หันหัว', label: 'เงยหน้า', set: { angleY: 1 }, value: (p) => clamp(p.angleY, 0, 1) },
  down:        { group: 'หันหัว', label: 'ก้มหน้า', set: { angleY: -1 }, value: (p) => clamp(-p.angleY, 0, 1) },
  tilt_l:      { group: 'หันหัว', label: 'เอียงคอซ้าย', set: { angleZ: -1 }, value: (p) => clamp(-p.angleZ, 0, 1) },
  tilt_r:      { group: 'หันหัว', label: 'เอียงคอขวา', set: { angleZ: 1 }, value: (p) => clamp(p.angleZ, 0, 1) },
};
// ท่าที่ใช้ตอนแก้ช่วงนั้น (amount 0..1 ใช้ตอนทดลองขยับ)
VT.shapePose = function (key, amount = 1) {
  const k = VT.SHAPE_KEYS[key], full = VT.SHAPE_KEYS[k.half] || k, t = VT.neutralParams(), a = amount * (k.half ? 0.5 : 1);
  t.mouthForm = VT.app.rig.mouthSet ? VT.app.model.settings.mouthRest : 1;
  for (const [n, v] of Object.entries(full.set)) t[n] += (v - t[n]) * a;
  return t;
};

/* ---------- จุดบน mesh ---------- */
function pin(m, u, v) {
  const fu = clamp(u, 0, 1) * m.cols, fv = clamp(v, 0, 1) * m.rows;
  const c = Math.min(Math.floor(fu), m.cols - 1), r = Math.min(Math.floor(fv), m.rows - 1), x = fu - c, y = fv - r, i = r * (m.cols + 1) + c;
  return [[i, (1 - x) * (1 - y)], [i + 1, x * (1 - y)], [i + m.cols + 1, (1 - x) * y], [i + m.cols + 2, x * y]];
}
VT.meshPin = pin;
VT.meshAt = (item, u, v) => pin(item.mesh, u, v).reduce((s, [k, w]) => ({ x: s.x + item.mesh.pos[k * 2] * w, y: s.y + item.mesh.pos[k * 2 + 1] * w }), { x: 0, y: 0 });
// จุดบนจอ → u,v ของชิ้นที่ดัดอยู่
VT.meshFind = function (item, x, y) {
  const { pos: P, idx, uv } = item.mesh;
  for (let i = idx.length - 3; i >= 0; i -= 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], ax = P[a * 2], ay = P[a * 2 + 1];
    const e = P[b * 2] - ax, f = P[b * 2 + 1] - ay, g = P[c * 2] - ax, h = P[c * 2 + 1] - ay, det = e * h - f * g;
    if (Math.abs(det) < 1e-6) continue;
    const s = ((x - ax) * h - (y - ay) * g) / det, t = ((y - ay) * e - (x - ax) * f) / det;
    if (s < -0.001 || t < -0.001 || s + t > 1.001) continue;
    return { u: uv[a * 2] * (1 - s - t) + uv[b * 2] * s + uv[c * 2] * t, v: uv[a * 2 + 1] * (1 - s - t) + uv[b * 2 + 1] * s + uv[c * 2 + 1] * t };
  }
  return null;
};

// จุดเริ่มต้น: ชิ้นยาว (ขนตา คิ้ว เส้นปาก ปอยผม) วางตามแนวเส้น ชิ้นอื่นวางเป็นตาราง
VT.autoShape = function (layer) {
  const w = layer.canvas.width, h = layer.canvas.height, d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const axis = w > h * 1.5 || /^lash$|^lash_lower$|^brow$|^mp_(line|lip)/.test(layer.part) ? 'x' : h > w * 1.5 ? 'y' : null;
  if (!axis) return { axis, pts: [0.08, 0.5, 0.92].flatMap((v) => [0.08, 0.5, 0.92].map((u) => ({ u, v, dx: 0, dy: 0 }))) };
  const n = axis === 'x' ? w : h, m = axis === 'x' ? h : w;
  const mid = (i) => { let s = 0, c = 0; for (let j = 0; j < m; j++) { const a = d[(axis === 'x' ? j * w + i : i * w + j) * 4 + 3]; s += a * j; c += a; } return c > 200 ? s / c / m : null; };
  const pts = [0.03, 0.26, 0.5, 0.74, 0.97].map((t) => {
    const at = Math.round(t * (n - 1));
    let q = null;
    for (let k = 0; k < n && q === null; k++) q = (at - k >= 0 ? mid(at - k) : null) ?? (at + k < n ? mid(at + k) : null);
    return axis === 'x' ? { u: t, v: q ?? 0.5, dx: 0, dy: 0 } : { u: q ?? 0.5, v: t, dx: 0, dy: 0 };
  });
  return { axis, pts };
};

/* ---------- จากจุดไม่กี่จุด → ทั้งชิ้น (ผ่านทุกจุดพอดีและโค้งเนียน) ---------- */
function spread(points, axis) {
  // ชิ้นที่เป็นเส้น: ความหนาของเส้นขยับไปด้วยกัน จึงลดความสำคัญของแนวขวาง
  const kx = axis === 'y' ? 0.3 : 1, ky = axis === 'x' ? 0.3 : 1, n = points.length;
  const dist = (a, b) => Math.hypot((a.x - b.x) * kx, (a.y - b.y) * ky);
  let gap = 0;
  points.forEach((p, i) => { let b = Infinity; points.forEach((q, j) => { if (i !== j) b = Math.min(b, dist(p, q)); }); gap += n > 1 ? b : 1; });
  const c2 = ((gap / n) * 0.5) ** 2 + 0.01, f = (a, b) => Math.sqrt(dist(a, b) ** 2 + c2);
  const N = n + 1, A = Array.from({ length: N }, (_, i) => Array.from({ length: N * 2 }, (_, j) => (j >= N ? +(j - N === i) : i === n && j === n ? 0 : i === n || j === n ? 1 : f(points[i], points[j]))));
  for (let i = 0; i < N; i++) {
    let p = i;
    for (let r = i + 1; r < N; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    const q = A[i][i] || 1e-9;
    for (let j = 0; j < N * 2; j++) A[i][j] /= q;
    for (let r = 0; r < N; r++) if (r !== i && A[r][i]) { const m = A[r][i]; for (let j = 0; j < N * 2; j++) A[r][j] -= m * A[i][j]; }
  }
  return (p) => {
    const b = points.map((q) => f(p, q));
    return points.map((_, j) => b.reduce((s, v, i) => s + v * A[i][N + j], A[n][N + j]));
  };
}
VT.spreadPoints = spread;
const place = (layer, pts) => pts.map((p) => VT.layerPoint(layer, p.u, p.v));
// ระยะขยับ ณ ตำแหน่ง u,v จากจุดที่มีอยู่ (ใช้ตอนเพิ่มจุดใหม่ ทรงจะได้ไม่กระโดด)
VT.shapeAt = function (layer, shape, u, v) {
  const w = spread(place(layer, shape.pts), shape.axis)(VT.layerPoint(layer, u, v));
  return { dx: w.reduce((s, k, i) => s + k * shape.pts[i].dx, 0), dy: w.reduce((s, k, i) => s + k * shape.pts[i].dy, 0) };
};

// ชิ้นที่ขยับตามกันได้: ขนตาข้างเดียวกัน หรือเส้น/ริมฝีปากของปากแยกชิ้น
const FAMILY = [/^lash(_lower|_strand)?$/, /^mp_(line|lip|corner)/];
const familyOf = (part) => FAMILY.find((re) => re.test(part));
VT.shapeFamily = (rig, item) => {
  const re = familyOf(item.layer.part);
  return re ? rig.items.filter((o) => o !== item && !o.virtual && !o.soft && o.layer.visible && re.test(o.layer.part) && (re !== FAMILY[0] || o.side === item.side)) : [];
};

Object.assign(VT.Rig.prototype, {
  prepareShapes() {
    this.shaped = [];
    this.shapeRev = (this.shapeRev || 0) + 1;
    const add = (item, key, from, shape) => {
      const B = item.mesh.base, weigh = spread(place(from, shape.pts), shape.axis), n = shape.pts.length, table = new Float32Array((B.length / 2) * n);
      for (let i = 0; i < B.length / 2; i++) table.set(weigh({ x: B[i * 2], y: B[i * 2 + 1] }), i * n);
      this.shaped.push({ item, key, pts: shape.pts, table });
    };
    const edited = this.items.filter((it) => !it.virtual && it.layer.shapes);
    for (const it of edited) for (const [key, shape] of Object.entries(it.layer.shapes)) {
      if (!VT.SHAPE_KEYS[key] || !shape.pts.length) continue;
      add(it, key, it.layer, shape);
      if (shape.follow) for (const o of VT.shapeFamily(this, it)) if (!o.layer.shapes?.[key] && !this.shaped.some((s) => s.item === o && s.key === key)) add(o, key, it.layer, shape);
    }
    VT.addCages(this, (item, key, shape, cage) => {
      const B = item.mesh.base, weigh = spread(shape.pts, null), n = shape.pts.length, table = new Float32Array((B.length / 2) * n);
      for (let i = 0; i < B.length / 2; i++) table.set(weigh({ x: B[i * 2], y: B[i * 2 + 1] }), i * n);
      this.shaped.push({ item, key, pts: shape.pts, table, cage });
    });
    // ถ้ามีช่วงครึ่งทาง ช่วงเต็มจะเริ่มมีผลหลังผ่านครึ่งทางไปแล้ว
    for (const s of this.shaped) {
      const half = Object.keys(VT.SHAPE_KEYS).find((k) => VT.SHAPE_KEYS[k].half === s.key);
      s.after = !!half && this.shaped.some((o) => o.item === s.item && o.cage === s.cage && o.key === half);
    }
  },
  // turn = มุมที่ชิ้นนั้นหมุนอยู่ เพื่อให้ทรงที่ปรับหมุนตามหัว/แขน
  applyShapes(p) {
    for (const s of this.shaped || []) {
      const { item, pts, table } = s;
      if (item.alpha <= 0) continue;
      const k = VT.SHAPE_KEYS[s.key], side = item.side;
      let w;
      if (k.half) w = 1 - Math.abs(VT.SHAPE_KEYS[k.half].value(p, side) - 0.5) * 2;
      else { w = k.value(p, side); if (s.after) w = Math.max(0, w * 2 - 1); }
      s.weight = w;
      if (w <= 0.001) continue;
      const P = item.mesh.pos, n = pts.length, c = Math.cos(item.turn || 0) * w, q = Math.sin(item.turn || 0) * w;
      for (let i = 0; i < P.length / 2; i++) {
        let x = 0, y = 0;
        for (let j = 0; j < n; j++) { const t = table[i * n + j]; x += t * pts[j].dx; y += t * pts[j].dy; }
        P[i * 2] += x * c - y * q;
        P[i * 2 + 1] += x * q + y * c;
      }
    }
    VT.cageWatch?.(this); // ก่อนกาวดึง จุดจะได้อยู่ใต้นิ้วพอดี
  },
});
})();
