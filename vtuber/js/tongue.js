'use strict';
// แลบลิ้น: ก้อนลิ้นสามมิติ มีฟิสิก ส่าย ห่อขอบ ม้วนปลาย กลิ้งรอบตัวได้ ใช้รูปที่ผู้ใช้วาดเป็นลายบนลิ้นได้
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
VT.TONGUE = { len: 1, width: 1, thick: 1, color: '', speed: 1, open: 0.5, x: 0, wag: 0.35, roll: 0, curl: 0, twist: 0, shape: 'U', fork: false, split: 0.5 };
// use: 'all' ใช้ครบ · 'in' ไม่แลบ แต่มีลิ้นในปาก · 'none' ไม่มีลิ้นเลย
VT.tongueUse = (s) => (['in', 'none'].includes(s?.tongue?.use) ? s.tongue.use : 'all');
VT.tongueOf = (s) => ({ ...VT.TONGUE, ...s.tongue });
const COLS = 18, ROWS = 26, BONES = 7, SUN = [-0.33, -0.5, 0.8], HALF = [-0.18, -0.3, 0.937];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c, k, to = [0, 0, 0], m = 0) => `rgb(${c.map((v, i) => Math.round(clamp(lerp(v * k, to[i], m), 0, 255))).join()})`;

/* ---------- ลายลิ้นที่โปรแกรมวาดให้ ---------- */
let art = null, painted = '';
const notchOf = (c) => (c.fork ? 500 - clamp(c.split, 0.25, 1) * 300 : 506); // แฉกลึกถึงตรงไหนของลาย
// ครึ่งขวาของขอบลิ้น จากโคนลงไปปลาย อีกครึ่งกลับด้าน
function outline(c) {
  const y = notchOf(c), right = c.shape === 'V'
    ? [[100, 110, 118, 170, 108, 260], ...(c.fork ? [[100, 350, 84, 440, 70, 498], [67, 509, 59, 509, 55, 499], [44, 455, 22, y + 50, 7, y + 8], [4, y, 2, y - 2, 0, y - 2]] : [[94, 370, 44, 440, 12, 496], [7, 506, 4, 508, 0, 508]])]
    : [[98, 120, 120, 250, 116, 360], ...(c.fork ? [[115, 450, 98, 506, 66, 506], [36, 506, 22, 470, 14, y + 34], [10, y + 10, 6, y, 0, y]] : [[112, 462, 54, 506, 0, 506]])];
  const p = new Path2D(), pts = [[94, -20]];
  p.moveTo(128 + 94, -20);
  for (const b of right) { p.bezierCurveTo(128 + b[0], b[1], 128 + b[2], b[3], 128 + b[4], b[5]); pts.push([b[4], b[5]]); }
  for (let i = right.length - 1; i >= 0; i--) { const b = right[i], e = pts[i]; p.bezierCurveTo(128 - b[2], b[3], 128 - b[0], b[1], 128 - e[0], e[1]); }
  p.closePath();
  return p;
}
function paint(color, o) {
  art ||= VT.layerCanvas(256, 512);
  const key = [color, o.shape, o.fork, o.fork && o.split].join();
  if (painted === key) return;
  painted = key;
  art.turn = (art.turn || 0) + 1;
  const g = art.getContext('2d'), c = rgb(color), edge = outline(o);
  g.clearRect(0, 0, 256, 512);
  const f = g.createLinearGradient(0, 0, 0, 512); f.addColorStop(0, css(c, 0.82)); f.addColorStop(0.5, css(c, 1)); f.addColorStop(1, css(c, 1, [255, 255, 255], 0.1));
  g.fillStyle = f; g.fill(edge);
  g.save(); g.clip(edge); g.lineJoin = 'round'; g.strokeStyle = css(c, 0.5, [60, 10, 30], 0.25); g.lineWidth = 18; g.stroke(edge); g.restore();
  g.lineCap = 'round'; g.strokeStyle = css(c, 0.72);
  const end = Math.min(o.shape === 'V' ? 380 : 400, notchOf(o) - 26);
  for (const [w, a] of [[16, 0.18], [8, 0.35], [3.5, 0.75]]) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.moveTo(128, 20); g.bezierCurveTo(131, end * 0.4, 126, end * 0.7, 128, end); g.stroke(); }
  g.globalAlpha = 1;
}
function grid(layer) {
  const n = (COLS + 1) * (ROWS + 1), base = new Float32Array(n * 2), uv = new Float32Array(n * 2), idx = new Uint16Array(COLS * ROWS * 6);
  let i = 0, k = 0;
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++, i += 2) { uv[i] = c / COLS; uv[i + 1] = r / ROWS; const q = VT.layerPoint(layer, uv[i], uv[i + 1]); base[i] = q.x; base[i + 1] = q.y; }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++, k += 6) { const a = r * (COLS + 1) + c; idx.set([a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1], k); }
  const last = n * 2 - 2;
  return { base, pos: new Float32Array(base), uv, idx, cols: COLS, rows: ROWS, x0: base[0], y0: base[1], x1: base[last], y1: base[last + 1] };
}

Object.assign(VT.Rig.prototype, {
  prepareTongue() {
    const H = this.head, s = VT.tongueOf(this.model.settings);
    let item = this.items.find((it) => it.layer.part === 'tongue_out' && it.layer.visible);
    for (const it of this.items) if (it.layer.part === 'tongue_out') it.mesh = grid(it.layer);
    const color = s.color || this.model.settings.ready?.tongue || '#ee7f90';
    if (item) this.items.splice(this.items.indexOf(item), 1);
    else {
      paint(color, s);
      const w = H.rx * 0.34, layer = { id: -320, name: '', part: 'tongue_out', canvas: art, x: H.cx - w / 2, y: H.cy + H.ry * 0.5, w, h: w * 2, dx: 0, dy: 0, scale: 1, depthAdj: 0, opacity: 1, visible: true, version: art.turn };
      item = { layer, def: VT.PARTS.tongue_out, mesh: grid(layer), side: 'L', alpha: 0, virtual: true };
    }
    // วางไว้หน้าปากทุกชิ้น แต่ยังอยู่หลังผม
    let at = this.items.reduce((n, it, i) => (it.def.group === 'mouth' && it.layer.part !== 'tongue_out' ? i + 1 : n), 0);
    if (!at) at = this.items.map((it) => it.layer.part).lastIndexOf('face') + 1 || this.items.length;
    this.items.splice(at, 0, item);
    const dark = rgb(color), mix = item.virtual ? dark : averageOf(item.layer);
    item.solid = { light: new Float32Array((COLS + 1) * (ROWS + 1) * 3).fill(1), idx: item.mesh.idx, under: css(mix, 0.8, [120, 40, 70], 0.22).match(/\d+/g).map((v) => v / 255), cast: [], drop: H.r * 0.012 };
    this.tongue = item;
  },

  // ฟิสิก: โซ่มุมจากโคนถึงปลาย ปลายตามหลังโคน และห้อยลงตามแรงดึงดูดเมื่อเอียงหัว
  stepTongue(dt, p) {
    const t = (this.tongueState ||= { a: new Array(BONES).fill(0), v: new Array(BONES).fill(0), out: 0, vo: 0, clock: 0 }), c = VT.tongueOf(this.model.settings);
    Object.assign(t, { roll: clamp(p.tongueRoll, 0, 1), curl: clamp(p.tongueCurl, -1, 1), twist: clamp(p.tongueTwist, -1, 1) });
    const want = clamp(p.tongue, 0, 1), lean = p.angleZ * (Math.PI / 4) * this.model.settings.tilt, push = clamp(-(this.anchor?.v || 0) * 0.14, -0.9, 0.9);
    t.clock += dt * Math.PI * 2 * 1.35 * c.speed;
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      t.vo += (210 * (want - t.out) - 15 * t.vo) * h; t.out += t.vo * h; // ยืดเด้งนิดหน่อยตอนแลบออกมา
      for (let i = 0; i < BONES; i++) {
        const k = lerp(260, 120, i / (BONES - 1)), f = (i + 1) / BONES;
        const wag = p.tongueWag * 0.62 * f * Math.sin(t.clock - i * 0.32);
        const to = (i ? t.a[i - 1] + p.tongueX * 0.07 + push * 0.22 : p.tongueX * 0.55 + lean * 0.85 + push * 0.5) + wag * (i ? 0.34 : 1);
        t.v[i] += (k * (to - t.a[i]) - 2 * Math.sqrt(k) * 0.5 * t.v[i]) * h;
        t.a[i] = clamp(t.a[i] + t.v[i] * h, -1.9, 1.9);
      }
    }
  },

  // กลางช่องปากตอนนี้ และครึ่งความกว้าง
  tongueRoot(mouth) {
    const M = this.mouthSet;
    if (this.readyItem && this.ready) { const L = this.ready; return { x: M.cx + L.ox * M.W, y: M.cy + (L.oy + lerp(L.upper(0), L.lower(0), 0.62)) * M.W, half: L.w * M.W }; }
    if (M && this.lips) { const L = this.lips; return { x: L.cx, y: lerp(L.upper(0), L.lower(0), 0.62), half: L.w }; }
    const m = this.mouthNow || this.items.find((it) => it.layer.part === mouth)?.mesh;
    if (m) return { x: (m.x0 + m.x1) / 2, y: lerp(m.y0, m.y1, 0.6), half: (m.x1 - m.x0) / 2 };
    return { x: this.head.cx, y: this.head.cy + this.head.ry * 0.5, half: this.head.rx * 0.2 };
  },

  shapeTongue(item, mouth) {
    const P = item.mesh.pos, S = item.solid, t = this.tongueState;
    if (this.rawMouth && !item.virtual) { item.alpha = 1; if (S) { S.light.fill(0); for (let i = 0; i < S.light.length; i += 3) S.light[i] = 1; S.idx = item.mesh.idx; S.cast = []; } return; }
    item.alpha = S && !this.rawMouth ? clamp(t.out / 0.06, 0, 1) : 0;
    if (item.alpha <= 0) return;
    const c = VT.tongueOf(this.model.settings), H = this.head, root = this.tongueRoot(mouth), L = item.layer;
    const half = H.rx * 0.18 * c.width, neck = Math.min(1, (root.half * 0.9) / half), fork = item.virtual && c.fork ? notchOf(c) / 512 : 0, ratio = item.virtual ? 1.5 : clamp(L.h / L.w, 0.6, 6);
    const len = Math.min(H.rx * 0.18, root.half * 0.9) * 2 * ratio * c.len * Math.max(0, t.out), thick = half * neck * 0.62 * c.thick;
    const n = COLS + 1, X = (this.tongueXYZ ||= new Float32Array((COLS + 1) * (ROWS + 1) * 3)), step = len / ROWS;
    let x = root.x, y = root.y, z = 0;
    for (let r = 0; r <= ROWS; r++) {
      const s = r / ROWS, f = s * (BONES - 1), i = Math.min(BONES - 2, Math.floor(f)), yaw = lerp(t.a[i], t.a[i + 1], f - i) * smooth(s / 0.3 + 0.25), k = smooth((s - 0.22) / 0.78);
      // โผล่พ้นริมฝีปากออกมาหาคนดูก่อน แล้วค่อยทิ้งตัวลง
      const pitch = 1.0 * (1 - smooth(s / 0.26)) + 0.12 + t.roll * 0.62 * smooth(s / 0.5) + (t.curl > 0 ? t.curl * 4.1 * k * s : t.curl * 3.4 * k * s);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const T = [sy * cp, cy * cp, sp], B0 = [cy, -sy, 0], N0 = [B0[1] * T[2] - B0[2] * T[1], B0[2] * T[0] - B0[0] * T[2], B0[0] * T[1] - B0[1] * T[0]];
      const tau = t.twist * Math.PI * 1.1 * smooth((s - 0.12) / 0.88), ct = Math.cos(tau), st = Math.sin(tau);
      const B = B0.map((v, j) => v * ct + N0[j] * st), N = N0.map((v, j) => v * ct - B0[j] * st);
      if (r) { x += T[0] * step; y += T[1] * step; z += T[2] * step; }
      const roll = t.roll * 2.05 * smooth(s / 0.45 + 0.1), w = half * lerp(neck, 1, smooth((s - 0.02) / 0.42)) * (1 + 0.25 * t.roll); // โคนไม่กว้างเกินปาก แล้วค่อยบานออก
      const part = fork ? smooth((s - fork) / (1 - fork)) : 0, flick = part * half * 0.1 * Math.sin(t.clock * 0.8); // แฉกแยกออกจากกันและกระดิกสลับข้าง
      // ปลายบางกว่าโคน
      const fat = thick * lerp(1, 0.45, smooth((s - 0.55) / 0.45));
      for (let q = 0; q <= COLS; q++) {
        const u = (q / COLS) * 2 - 1, a = u * roll;
        const side = roll > 0.02 ? (w / roll) * Math.sin(a) : w * u, rise = (roll > 0.02 ? (w / roll) * (1 - Math.cos(a)) : 0), dome = fat * (1 - 0.8 * t.roll) * Math.sqrt(Math.max(0, 1 - u * u * 0.96));
        // ความนูนตั้งฉากกับผิวที่ห่อแล้ว
        const na = Math.cos(a), nb = -Math.sin(a), o = (r * n + q) * 3, sx = side * (1 + 0.28 * part) + Math.sign(u) * flick + nb * dome, up = rise + na * dome;
        X[o] = x + B[0] * sx + N[0] * up; X[o + 1] = y + B[1] * sx + N[1] * up; X[o + 2] = z + B[2] * sx + N[2] * up;
      }
    }
    for (let i = 0, o = 0; i < P.length; i += 2, o += 3) { P[i] = X[o]; P[i + 1] = X[o + 1]; }
    this.lightTongue(item, X, t.out);
  },

  lightTongue(item, X, out) {
    const roll = this.tongueState.roll, S = item.solid, n = COLS + 1, l = S.light;
    for (let r = 0; r <= ROWS; r++) for (let q = 0; q <= COLS; q++) {
      const a = (r * n + Math.max(0, q - 1)) * 3, b = (r * n + Math.min(COLS, q + 1)) * 3, c = (Math.max(0, r - 1) * n + q) * 3, d = (Math.min(ROWS, r + 1) * n + q) * 3, o = (r * n + q) * 3;
      const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[d] - X[c], vy = X[d + 1] - X[c + 1], vz = X[d + 2] - X[c + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const m = Math.hypot(nx, ny, nz) || 1, under = nz < 0, k = (under ? -1 : 1) / m;
      nx *= k; ny *= k; nz *= k;
      const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]), glint = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), v = r / ROWS;
      l[o] = (0.6 + 0.46 * sun) * lerp(0.42, 1, smooth(v / 0.15)) * (under ? 1 : 1 - 0.34 * roll * smooth(v / 0.3) * (1 - Math.abs((q / COLS) * 2 - 1)) ** 0.8) * (1 + 0.3 * roll * smooth((Math.abs((q / COLS) * 2 - 1) - 0.8) / 0.12));
      l[o + 1] = clamp(0.5 - ((ux * vy - uy * vx) / m) * 2.2, 0, 1);
      l[o + 2] = (under ? 0.05 : 0.3) * glint ** 38 * smooth((v - 0.1) / 0.15);
    }
    // วาดจากไกลไปใกล้ ส่วนที่ม้วนมาอยู่ข้างหน้าจะทับส่วนหลังถูกต้อง
    const src = item.mesh.idx, quads = [];
    for (let k = 0; k < src.length; k += 6) quads.push([X[src[k] * 3 + 2] + X[src[k + 4] * 3 + 2], k]);
    quads.sort((a, b) => a[0] - b[0]);
    const idx = (S.order ||= new Uint16Array(src.length));
    quads.forEach(([, k], i) => { for (let j = 0; j < 6; j++) idx[i * 6 + j] = src[k + j]; });
    S.idx = idx;
    S.cast = out > 0.3 ? [1, 1.8, 2.6] : [];
  },
});

// สีเฉลี่ยของรูปลิ้นที่ผู้ใช้ให้มา ใช้เป็นสีใต้ลิ้น
function averageOf(layer) {
  return VT.memo(layer, 'mean', () => {
    const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.canvas.width, layer.canvas.height).data, c = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 128) { c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; n++; }
    return n ? c.map((v) => v / n) : [220, 110, 130];
  });
}
})();
