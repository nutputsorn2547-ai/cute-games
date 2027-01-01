'use strict';
// เติมตาดำให้เต็มดวง: ไฟล์ที่ตาดำมีแค่ส่วนที่มองเห็น (ขอบล่างหรือบนถูกตัด แหว่งตามขนตา) พอตาขยับจะเห็นรอยตัด
// หาวงรีจากขอบซ้าย-ขวาที่ยังดีอยู่ แล้วลากสีจากข้างในออกไปเติม
(() => {
const VT = window.VT, app = VT.app, clamp = app.clamp;
function shape(l) {
  const { width: W, height: H } = l.canvas, d = l.canvas.getContext('2d').getImageData(0, 0, W, H), D = d.data, rows = [];
  if (W < 8 || H < 8) return null;
  for (let y = 0; y < H; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < W; x++) if (D[(y * W + x) * 4 + 3] >= 128) { if (a < 0) a = x; b = x; }
    if (a >= 0) rows.push({ y, a, b: b + 1 });
  }
  if (rows.length < 8) return null;
  const wide = Math.max(...rows.map((r) => r.b - r.a)), good = rows.filter((r) => r.b - r.a > wide * 0.35), use = good.slice(Math.floor(good.length * 0.06), Math.ceil(good.length * 0.9));
  const cx = use.map((r) => (r.a + r.b) / 2).sort((p, q) => p - q)[use.length >> 1];
  // ครึ่งกว้าง² = พาราโบลาของ y สำหรับวงรี
  let s = [0, 0, 0, 0, 0], t = [0, 0, 0]; const m = H / 2;
  for (const r of use) { const u = (r.y + 0.5 - m) / m, v = ((r.b - r.a) / 2) ** 2; let p = 1; for (let k = 0; k < 5; k++) { s[k] += p; if (k < 3) t[k] += v * p; p *= u; } }
  const det = (a) => a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]);
  const M = [s[0], s[1], s[2], s[1], s[2], s[3], s[2], s[3], s[4]], Q = det(M), col = (k) => { const c = M.slice(); for (let i = 0; i < 3; i++) c[i * 3 + k] = t[i]; return det(c) / Q; };
  const A = col(0), B = col(1), C = col(2), rx0 = wide / 2;
  let cy, ry, rx;
  if (C < 0) { const u = -B / (2 * C), top = A - (B * B) / (4 * C); cy = m + u * m; rx = Math.sqrt(Math.max(1, top)); ry = Math.sqrt(top / -C) * m; }
  const first = rows[0].y, last = rows.at(-1).y + 1;
  // ขอบข้างตรงเกินไปจนเดาวงรีไม่ได้: ใช้สัดส่วนตาดำทั่วไป
  if (!(C < 0) || !Number.isFinite(ry) || ry > rx0 * 1.7 || ry < rx0 * 0.6 || Math.abs(rx - rx0) > rx0 * 0.25 || cy < first || cy > last) {
    const w = rows.filter((r) => r.b - r.a > wide * 0.97); cy = (w[0].y + w.at(-1).y + 1) / 2; rx = rx0; ry = Math.max(rx0 * 1.12, (last - first) / 2);
  }
  rx = Math.max(rx, rx0 * 0.98);
  return { W, H, D, cx, cy, rx, ry, first, last };
}
// ส่วนที่ขาดเทียบกับวงรีเต็ม (0–1) เฉพาะบน-ล่าง
function lack(l) {
  const s = shape(l); if (!s) return 0;
  let all = 0, miss = 0;
  for (let y = Math.floor(s.cy - s.ry); y < s.cy + s.ry; y += 2) for (let x = Math.floor(s.cx - s.rx); x < s.cx + s.rx; x += 2) {
    if (((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 > 0.9) continue;
    all++; if (x < 0 || y < 0 || x >= s.W || y >= s.H || s.D[(y * s.W + x) * 4 + 3] < 128) miss++;
  }
  return all ? miss / all : 0;
}
function fill(l) {
  const s = shape(l); if (!s) return false;
  const up = Math.max(0, Math.ceil(s.ry - s.cy) + 2), down = Math.max(0, Math.ceil(s.cy + s.ry - s.H) + 2), W = s.W, H = s.H + up + down, cy = s.cy + up, N = W * H;
  const src = new Float32Array(N * 4); for (let y = 0; y < s.H; y++) for (let x = 0; x < W * 4; x++) src[((y + up) * W) * 4 + x] = s.D[y * W * 4 + x];
  const edge = Math.max(2, Math.round(s.rx * 0.045)), alpha = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : src[(y * W + x) * 4 + 3]);
  // ความทึบของวงรีเต็ม ขอบนุ่มใกล้เคียงของเดิม
  const want = (x, y) => { const r = Math.hypot((x + 0.5 - s.cx) / s.rx, (y + 0.5 - cy) / s.ry); return clamp(((1 - r) * s.rx) / (edge * 1.2) + 0.5, 0, 1) * 255; };
  // ตรงที่ขาด ขยายออกอีกนิดเพื่อทิ้งขอบสีเพี้ยนของรอยตัด
  let top = 0; for (let i = 3; i < N * 4; i += 4) top = Math.max(top, src[i]);
  const hole = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (want(x, y) > 200 && alpha(x, y) < top * 0.8) hole[y * W + x] = 1;
  const grow = (from, r) => { const a = new Uint8Array(N), b = new Uint8Array(N); for (let y = 0; y < H; y++) { let n = -1e9; for (let x = 0; x < W; x++) { if (from[y * W + x]) n = x; if (x - n <= r) a[y * W + x] = 1; } n = 1e9; for (let x = W - 1; x >= 0; x--) { if (from[y * W + x]) n = x; if (n - x <= r) a[y * W + x] = 1; } } for (let x = 0; x < W; x++) { let n = -1e9; for (let y = 0; y < H; y++) { if (a[y * W + x]) n = y; if (y - n <= r) b[y * W + x] = 1; } n = 1e9; for (let y = H - 1; y >= 0; y--) { if (a[y * W + x]) n = y; if (n - y <= r) b[y * W + x] = 1; } } return b; };
  const zone = grow(hole, edge + 1), lum = (q) => src[q] * 0.3 + src[q + 1] * 0.59 + src[q + 2] * 0.11;
  let peak = 0; const tones = []; for (let i = 0; i < N; i += 3) if (src[i * 4 + 3] > 128) { peak = Math.max(peak, src[i * 4 + 3]); tones.push(lum(i * 4)); }
  tones.sort((a, b) => a - b); const mid = tones[tones.length >> 1] || 0;
  // สีที่ใช้ต่อ: ทึบพอ ไม่อยู่ใกล้รอยตัด และไม่ใช่จุดแสงขาว
  const ok = (i) => !zone[i] && src[i * 4 + 3] > peak * 0.9 && (lum(i * 4) < mid + 70);
  const out = new Float32Array(src), mine = [], from = new Int32Array(N).fill(-1), line = new Int32Array(N);
  let head = 0, tail = 0; for (let i = 0; i < N; i++) if (ok(i)) { from[i] = i; line[tail++] = i; }
  if (!tail) return false;
  const inside = (i) => want(i % W, (i / W) | 0) >= 1;
  while (head < tail) { const i = line[head++], x = i % W, y = (i / W) | 0; for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = x + ox, Y = y + oy, k = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && from[k] < 0 && (inside(k) || zone[k])) { from[k] = from[i]; line[tail++] = k; } } }
  for (let i = 0; i < N; i++) {
    if (!zone[i] || from[i] < 0) continue;
    const a = (want(i % W, (i / W) | 0) * peak) / 255, q = from[i] * 4; if (a < 0.5) { if (hole[i] || src[i * 4 + 3] > 0) { out[i * 4 + 3] = 0; } continue; }
    for (let c = 0; c < 3; c++) out[i * 4 + c] = src[q + c]; out[i * 4 + 3] = a; mine.push(i);
  }
  if (!mine.length) return false;
  // กระจายสีจากขอบที่ดีเข้าไปจนเรียบ ไม่เป็นริ้ว
  const rounds = clamp(Math.round(edge * 14), 50, 180), spot = new Uint8Array(N); for (const i of mine) spot[i] = 1;
  for (let pass = 0; pass < rounds; pass++) for (let m = 0; m < mine.length; m++) {
    const i = mine[pass % 2 ? mine.length - 1 - m : m], x = i % W; let n = 0, r = 0, gg = 0, b = 0;
    for (const k of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (k >= 0 && k < N && (spot[k] || (from[k] === k))) { n++; r += out[k * 4]; gg += out[k * 4 + 1]; b += out[k * 4 + 2]; }
    if (n) { out[i * 4] = r / n; out[i * 4 + 1] = gg / n; out[i * 4 + 2] = b / n; }
  }
  const c = VT.makeCanvas(W, H), g = c.getContext('2d'), img = g.createImageData(W, H); for (let i = 0; i < N * 4; i++) img.data[i] = Math.round(out[i]); g.putImageData(img, 0, 0);
  const at = VT.layerPoint(l, 0.5, (s.H / 2 + (down - up) / 2) / s.H), made = VT.layerCanvas(W, H); made.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0);
  Object.assign(l, { canvas: made, y: l.y - up, h: H, version: (l.version || 0) + 1 });
  l.dx = at.x - l.x - l.w / 2; l.dy = at.y - l.y - l.h / 2; // กลางเลเยอร์เปลี่ยน แต่ภาพเดิมต้องอยู่ที่เดิม
  return true;
}
VT.irisShort = (model) => model.layers.filter((l) => l.part === 'iris' && l.visible && lack(l) > 0.02);
VT.fillIris = (model) => VT.irisShort(model).filter(fill).length;
document.querySelector('#irisFill').onclick = () => {
  if (!app.model) return;
  const n = VT.fillIris(app.model);
  if (n) { app.rebuild(); app.renderLists(); app.changed(); }
  app.status(n ? `เติมตาดำแล้ว ${n} ชิ้น · ไม่ถูกใจกดย้อนกลับได้` : 'ตาดำเต็มดวงอยู่แล้ว ไม่ต้องเติม', 6000);
};
})();
