'use strict';
// มือถือจอยเกม และมือพิมพ์คีย์บอร์ด วาดสดทุกครั้งที่ขยับ (มองจากด้านหน้าตัวละคร: มือซ้ายของตัวละครอยู่ขวาของภาพ)
(() => {
const VT = window.VT, INK = '#3a2430', clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const mix = (hex, to, t) => { const p = (h) => { const n = parseInt(String(h).slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }, a = p(hex), b = p(to); return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`; };
const BOX = { pad: [-226, -130, 226, 92], keys: [-212, -116, 212, 130], num: [-318, -116, 212, 130] };
VT.HANDS = { pad: '#4b4f63', keys: '#3d4054', skin: '#ffe0d0', nail: '#ff6f9f', long: 0.45 };
const V = (x, y) => ({ x, y });

/* ---------- ชิ้นของมือ ---------- */
// นิ้ว: แท่งปลายมนเรียวลง ลากผ่านจุดทั้งหมด · เส้นขอบก่อน แล้วสีผิว แล้วเงาข้างล่าง
function limb(g, pts, r0, r1, c, o = {}) {
  const P = [], n = 14; // เส้นโค้งผ่านจุด
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], d = pts[i + 1], e = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, q = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); P.push(V(q(a.x, b.x, d.x, e.x), q(a.y, b.y, d.y, e.y))); }
  }
  const m = P.length - 1, side = (s) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(m, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, r = lerp(r0, r1, i / m) + (o.joint ? Math.exp(-(((i / m - o.joint) * 7) ** 2)) * r0 * 0.07 : 0); return V(p.x - (dy / l) * r * s, p.y + (dx / l) * r * s); });
  const A = side(1), B = side(-1).reverse(), tip = P[m], back = P[m - 1], ang = Math.atan2(tip.y - back.y, tip.x - back.x), path = new Path2D();
  A.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.arc(tip.x, tip.y, r1, ang + Math.PI / 2, ang - Math.PI / 2, true); B.forEach((p) => path.lineTo(p.x, p.y)); if (!o.open) path.closePath();
  g.fillStyle = c.skin; g.fill(path);
  g.save(); g.clip(path); g.strokeStyle = c.shade; g.lineWidth = r0 * 0.62; g.lineCap = 'round'; g.globalAlpha = 0.55; g.beginPath(); A.slice(o.open ? Math.round((o.from?.[0] ?? 0.14) * m) + 2 : 0).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.restore();
  // เส้นขอบ: เว้นช่วงโคนที่ละลายไปกับหลังมือ
  g.strokeStyle = c.ink; g.lineWidth = 3;
  if (!o.open) g.stroke(path);
  else { const f = o.from || [0.14, 0.14], ia = Math.round(f[0] * m), ib = Math.round(f[1] * m); g.beginPath(); A.slice(ia).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.arc(tip.x, tip.y, r1, ang + Math.PI / 2, ang - Math.PI / 2, true); B.slice(0, m + 1 - ib).forEach((p) => g.lineTo(p.x, p.y)); g.stroke(); }
  return { tip, ang, r: r1 };
}
// เล็บ: อยู่บนหลังนิ้ว ยาวเลยปลายตามที่ตั้ง
function nail(g, f, c, long, o = {}) {
  const w = f.r * (o.w || 0.72), inn = f.r * 0.95, out = f.r * (0.72 + long * 2.1), x = f.tip.x + (o.dx || 0), y = f.tip.y + (o.dy || 0);
  g.save(); g.translate(x, y); g.rotate(f.ang);
  const p = new Path2D(), pt = lerp(0.95, 0.42, clamp(long * 1.3, 0, 1)); // ยาวขึ้นปลายเรียวขึ้น ทรงอัลมอนด์
  p.moveTo(-inn, 0); p.bezierCurveTo(-inn, -w * 1.1, -inn * 0.3, -w, out * 0.25, -w); p.bezierCurveTo(out * 0.7, -w, out, -w * pt, out, 0); p.bezierCurveTo(out, w * pt, out * 0.7, w, out * 0.25, w); p.bezierCurveTo(-inn * 0.3, w, -inn, w * 1.1, -inn, 0); p.closePath();
  g.fillStyle = c.nail; g.fill(p); g.save(); g.clip(p); g.fillStyle = c.nailDark; g.globalAlpha = 0.5; g.fillRect(-inn, w * 0.35, inn + out, w); g.restore();
  g.strokeStyle = c.ink; g.lineWidth = 2.1; g.stroke(p); g.strokeStyle = '#fff'; g.globalAlpha = 0.85; g.lineWidth = Math.max(1.6, w * 0.3); g.lineCap = 'round'; g.beginPath(); g.moveTo(-inn * 0.25, -w * 0.42); g.lineTo(out * 0.42, -w * 0.45); g.stroke(); g.restore();
}
const shape = (g, d, fill, ink, w = 3) => { const p = d instanceof Path2D ? d : new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (w) { g.strokeStyle = ink; g.lineWidth = w; g.stroke(p); } return p; };
function tones(o) {
  return { skin: o.skin, shade: mix(o.skin, '#c0506a', 0.24), ink: mix(o.skin, '#331522', 0.86), nail: o.nail, nailDark: mix(o.nail, '#3a1030', 0.3) };
}
const mirror = (g, s, f) => { g.save(); g.scale(s, 1); f(); g.restore(); };

/* ---------- จอยเกม ---------- */
// ตำแหน่งในกรอบของมือซ้ายตัวละคร (ขวาของภาพ) มือขวาใช้ภาพกลับด้าน
function pad(g, o, st) {
  const c = tones(o), body = o.color, dark = mix(body, '#15101f', 0.42), lite = mix(body, '#ffffff', 0.2), L = o.long, B = st.b;
  const lx = st.x[0], ly = st.x[1], rx = st.x[2], ry = st.x[3];
  g.save(); g.translate(-(lx + rx) * 2, st.bob * 3 - (ly + ry) * 1); g.rotate((lx + rx) * -0.018);
  const both = (f) => { mirror(g, 1, () => f(1, 0)); mirror(g, -1, () => f(-1, 1)); };
  // ข้อมือ และนิ้วที่อ้อมใต้จอย
  both(() => {
    shape(g, 'M146 -92C152 -122 198 -122 203 -94C205 -62 196 -34 176 -14C158 0 130 -8 124 -32C122 -56 136 -72 146 -92Z', c.skin, c.ink);
    for (const [y, x, yy] of [[-6, 112, 30], [-22, 126, 18], [-38, 138, 2]]) limb(g, [V(166, y - 30), V(171, y), V(x, yy)], 12, 10, c, { joint: 0.5, open: true, from: [0.42, 0.42] });
  });
  // ไกและปุ่มบ่า อยู่ขอบหน้า
  both((s, i) => { const t = st.t[i], bp = B[4 + i]; shape(g, `M52 ${44 + t * 2}C70 ${40 + t * 2} 96 ${36 + t * 2} 112 ${26 + t * 2}C118 ${36 + t * 2} 112 ${56 - t * 6} 98 ${64 - t * 9}C82 ${70 - t * 9} 62 ${66 - t * 8} 54 ${58 - t * 5}Z`, mix(body, '#15101f', 0.55), INK); shape(g, `M44 ${34 + bp * 3}C72 ${32 + bp * 3} 98 ${24 + bp * 3} 116 ${8 + bp * 3}L122 ${20 + bp * 3}C108 ${38 + bp * 3} 76 ${48 + bp * 3} 46 ${48 + bp * 3}Z`, dark, INK); });
  // ตัวจอย
  const top = new Path2D('M-70 24Q0 16 70 24C108 26 130 10 133 -18C137 -52 128 -96 106 -98C88 -99 80 -72 66 -56Q0 -46 -66 -56C-80 -72 -88 -99 -106 -98C-128 -96 -137 -52 -133 -18C-130 10 -108 26 -70 24Z'), low = new Path2D('M-70 24Q0 16 70 24C108 26 130 10 133 -18L134 -4C130 28 106 44 70 42Q0 34 -70 42C-106 44 -130 28 -134 -4L-133 -18C-130 10 -108 26 -70 24Z');
  shape(g, low, dark, INK); const gr = g.createLinearGradient(0, -96, 0, 30); gr.addColorStop(0, mix(body, '#15101f', 0.12)); gr.addColorStop(1, lite); shape(g, top, gr, INK);
  g.globalAlpha = 0.5; shape(g, 'M-112 -4C-100 12 -80 16 -62 15M62 15C80 16 100 12 112 -4', null, '#fff', 3.5); g.globalAlpha = 1;
  // ปุ่มกลาง
  const glow = Math.max(B[8], B[9], B[16]); g.beginPath(); g.ellipse(0, 2, 10, 7.5, 0, 0, 7); g.fillStyle = glow > 0.2 ? '#fff' : mix(body, '#ffffff', 0.55); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
  for (const [x, k] of [[17, 8], [-17, 9]]) { g.beginPath(); g.ellipse(x, -16 + B[k] * 1.5, 5.5, 3.6, 0, 0, 7); g.fillStyle = B[k] > 0.3 ? '#fff' : dark; g.fill(); g.lineWidth = 2; g.stroke(); }
  // ก้านอนาล็อก
  const stick = (x, y, dx, dy, press) => { g.beginPath(); g.ellipse(x, y, 25, 17, 0, 0, 7); g.fillStyle = dark; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); const X = x + dx * 9, Y = y - 7 + dy * 6 + press * 4; g.beginPath(); g.ellipse((x + X) / 2, y - 2, 9, 7, 0, 0, 7); g.fillStyle = '#1d1926'; g.fill(); g.beginPath(); g.ellipse(X, Y + 3, 18, 12, 0, 0, 7); g.fillStyle = '#1d1926'; g.fill(); g.stroke(); g.beginPath(); g.ellipse(X, Y, 18, 12, 0, 0, 7); g.fillStyle = mix(body, '#15101f', 0.6); g.fill(); g.stroke(); g.globalAlpha = 0.35; g.beginPath(); g.ellipse(X, Y, 11, 7, 0, 0, 7); g.strokeStyle = '#fff'; g.stroke(); g.globalAlpha = 1; return V(X, Y); };
  // มองจากหน้าตัวละคร: ซ้ายขวาและบนล่างกลับกับที่ผู้เล่นเห็น
  const ls = stick(86, -4, -lx, -ly, B[10]), rs = stick(-38, -32, -rx, -ry, B[11]);
  const dp = V(38, -33), dir = [[12, 0, 1], [13, 0, -1], [14, 1, 0], [15, -1, 0]];
  shape(g, 'M31 -49h14v10h13v12h-13v10h-14v-10h-13v-12h13Z', mix(body, '#15101f', 0.66), INK, 2.5);
  for (const [k, x, y] of dir) if (B[k] > 0.05) { g.globalAlpha = B[k]; g.beginPath(); g.ellipse(dp.x + x * 13, dp.y + y * 10.5, 6, 5, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
  const abxy = [[0, -18, '#6fd08c'], [-18, 0, '#ff7b7b'], [18, 0, '#6fa8ff'], [0, 17, '#ffd25e']].map(([x, y, a], k) => { const X = -86 + x, Y = -6 + y * 0.72, d = B[k]; g.beginPath(); g.ellipse(X, Y + 2.5, 9.5, 7, 0, 0, 7); g.fillStyle = '#1d1926'; g.fill(); g.lineWidth = 2.2; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.ellipse(X, Y - 2.5 + d * 4, 9.5, 7, 0, 0, 7); g.fillStyle = d > 0.3 ? mix(a, '#ffffff', 0.55) : a; g.fill(); g.stroke(); return V(X, Y - 2 + d * 4); });
  // นิ้วโป้ง: ซ้าย = ก้านหรือปุ่มทิศ ขวา = ABXY หรือก้าน
  const thumb = (s, T, press) => mirror(g, s, () => { const x = T.x * s, y = T.y, A = V(163, -62), d = Math.hypot(A.x - x, A.y - y), bend = clamp((92 - d) / 92, 0.08, 0.6), M = V(lerp(A.x, x, 0.48) + 8 * bend, lerp(A.y, y, 0.48) - 26 * bend + press * 2); nail(g, limb(g, [A, M, V(x + 3, y - 3 + press * 2)], 16, 11.5, c, { joint: 0.55, open: true, from: [0.3, 0.2] }), c, L * 0.8, { w: 0.74 }); });
  const near = (a, b2, t) => V(lerp(a.x, b2.x, t), lerp(a.y, b2.y, t));
  const dpT = V(dp.x + dir.reduce((n, [k, x]) => n + x * B[k], 0) * 12, dp.y + dir.reduce((n, [k, , y]) => n + y * B[k], 0) * 9), w = abxy.reduce((n, q, k) => n + B[k], 0), btnT = w > 0.05 ? V(abxy.reduce((n, q, k) => n + q.x * B[k], 0) / w, abxy.reduce((n, q, k) => n + q.y * B[k], 0) / w) : near(abxy[0], abxy[2], 0.4);
  // นิ้วชี้บนไก
  both((s, i) => { const t = Math.max(st.t[i], B[4 + i]); nail(g, limb(g, [V(178, -46), V(166 - t * 2, 20 - t * 3), V(97 - t * 4, 47 - t * 7)], 14, 10.5, c, { joint: 0.52, open: true, from: [0.42, 0.05] }), c, L, {}); });
  thumb(1, near(ls, dpT, st.aim[0]), Math.max(B[10], B[12], B[13], B[14], B[15])); thumb(-1, near(btnT, rs, st.aim[1]), Math.max(B[0], B[1], B[2], B[3], B[11]));
  g.restore();
}

/* ---------- คีย์บอร์ดไทย-อังกฤษ (เกษมณี) ---------- */
// ปุ่มทั้งหมดเรียงเป็นแถว: [รหัสปุ่ม, อังกฤษ, ไทย, ไทยกดชิฟต์, กว้าง, นิ้ว]  นิ้ว 0 ก้อยซ้าย … 4 โป้งซ้าย 5 โป้งขวา … 9 ก้อยขวา
const LAYOUT = [
  [5, [['Escape', 'esc', '', '', 1, 0], ...[0, 1, 2, 3, 3, 6, 6, 7, 8, 9, 9, 9].map((f, i) => [`F${i + 1}`, `F${i + 1}`, '', '', 1, f]), ['Delete', 'del', '', '', 1, 9]]],
  [0, [['Backquote', '`', '_', '%', 1, 0], ['Digit1', '1', 'ๅ', '+', 1, 0], ['Digit2', '2', '/', '๑', 1, 1], ['Digit3', '3', '-', '๒', 1, 2], ['Digit4', '4', 'ภ', '๓', 1, 3], ['Digit5', '5', 'ถ', '๔', 1, 3], ['Digit6', '6', 'ุ', 'ู', 1, 6], ['Digit7', '7', 'ึ', '฿', 1, 6], ['Digit8', '8', 'ค', '๕', 1, 7], ['Digit9', '9', 'ต', '๖', 1, 8], ['Digit0', '0', 'จ', '๗', 1, 9], ['Minus', '-', 'ข', '๘', 1, 9], ['Equal', '=', 'ช', '๙', 1, 9], ['Backspace', '←', '', '', 2, 9]]],
  [1, [['Tab', 'tab', '', '', 1.5, 0], ['KeyQ', 'Q', 'ๆ', '๐', 1, 0], ['KeyW', 'W', 'ไ', '"', 1, 1], ['KeyE', 'E', 'ำ', 'ฎ', 1, 2], ['KeyR', 'R', 'พ', 'ฑ', 1, 3], ['KeyT', 'T', 'ะ', 'ธ', 1, 3], ['KeyY', 'Y', 'ั', 'ํ', 1, 6], ['KeyU', 'U', 'ี', '๊', 1, 6], ['KeyI', 'I', 'ร', 'ณ', 1, 7], ['KeyO', 'O', 'น', 'ฯ', 1, 8], ['KeyP', 'P', 'ย', 'ญ', 1, 9], ['BracketLeft', '[', 'บ', 'ฐ', 1, 9], ['BracketRight', ']', 'ล', ',', 1, 9], ['Backslash', '\\', 'ฃ', 'ฅ', 1.5, 9]]],
  [2, [['CapsLock', 'caps', '', '', 1.75, 0], ['KeyA', 'A', 'ฟ', 'ฤ', 1, 0], ['KeyS', 'S', 'ห', 'ฆ', 1, 1], ['KeyD', 'D', 'ก', 'ฏ', 1, 2], ['KeyF', 'F', 'ด', 'โ', 1, 3], ['KeyG', 'G', 'เ', 'ฌ', 1, 3], ['KeyH', 'H', '้', '็', 1, 6], ['KeyJ', 'J', '่', '๋', 1, 6], ['KeyK', 'K', 'า', 'ษ', 1, 7], ['KeyL', 'L', 'ส', 'ศ', 1, 8], ['Semicolon', ';', 'ว', 'ซ', 1, 9], ['Quote', "'", 'ง', '.', 1, 9], ['Enter', 'enter', '', '', 2.25, 9]]],
  [3, [['ShiftLeft', 'shift', '', '', 2.25, 0], ['KeyZ', 'Z', 'ผ', '(', 1, 0], ['KeyX', 'X', 'ป', ')', 1, 1], ['KeyC', 'C', 'แ', 'ฉ', 1, 2], ['KeyV', 'V', 'อ', 'ฮ', 1, 3], ['KeyB', 'B', 'ิ', 'ฺ', 1, 3], ['KeyN', 'N', 'ื', '์', 1, 6], ['KeyM', 'M', 'ท', '?', 1, 6], ['Comma', ',', 'ม', 'ฒ', 1, 7], ['Period', '.', 'ใ', 'ฬ', 1, 8], ['Slash', '/', 'ฝ', 'ฦ', 1, 9], ['ShiftRight', 'shift', '', '', 1.75, 9], ['ArrowUp', '↑', '', '', 1, 7]]],
  [4, [['ControlLeft', 'ctrl', '', '', 1.25, 0], ['MetaLeft', 'win', '', '', 1.25, 4], ['AltLeft', 'alt', '', '', 1.25, 4], ['Space', '', '', '', 6.25, 5], ['AltRight', 'alt', '', '', 1, 5], ['ControlRight', 'ctrl', '', '', 1, 9], ['ArrowLeft', '←', '', '', 1, 6], ['ArrowDown', '↓', '', '', 1, 7], ['ArrowRight', '→', '', '', 1, 8]]],
];
// แป้นตัวเลขด้านขวา: [รหัส, ตัวอักษร, คอลัมน์, กว้าง, แถวบน, แถวล่าง, นิ้ว]
const NUMPAD = [['NumLock', 'num', 0, 1, 0, 0, 6], ['NumpadDivide', '/', 1, 1, 0, 0, 7], ['NumpadMultiply', '*', 2, 1, 0, 0, 8], ['NumpadSubtract', '-', 3, 1, 0, 0, 9], ['Numpad7', '7', 0, 1, 1, 1, 6], ['Numpad8', '8', 1, 1, 1, 1, 7], ['Numpad9', '9', 2, 1, 1, 1, 8], ['NumpadAdd', '+', 3, 1, 1, 2, 9], ['Numpad4', '4', 0, 1, 2, 2, 6], ['Numpad5', '5', 1, 1, 2, 2, 7], ['Numpad6', '6', 2, 1, 2, 2, 8], ['Numpad1', '1', 0, 1, 3, 3, 6], ['Numpad2', '2', 1, 1, 3, 3, 7], ['Numpad3', '3', 2, 1, 3, 3, 8], ['NumpadEnter', 'enter', 3, 1, 3, 4, 9], ['Numpad0', '0', 0, 2, 4, 4, 5], ['NumpadDecimal', '.', 2, 1, 4, 4, 8]];
const ROW = [84, 64.5, 45, 25.5, 6, 100], TALL = [18.5, 18.5, 18.5, 18.5, 18.5, 11.5]; // แถวเลข … แถวเว้นวรรค แถว F (แถวไกลตัวละครอยู่ใกล้คนดู)
const half = (y) => lerp(160, 183, (y - 6) / 94), FONT = '"IBM Plex Sans Thai Looped", "Leelawadee UI", "Noto Sans Thai", Thonburi, sans-serif';
// ตำแหน่งบนภาพ: มือซ้ายของตัวละครอยู่ขวา แป้นจึงกลับซ้าย-ขวาเหมือนมองจากอีกฝั่งโต๊ะ
const KEYS = (VT.KEYS = LAYOUT.flatMap(([r, list]) => { const all = list.reduce((n, k) => n + k[4], 0), y = ROW[r], W = half(y); let u = 0; return list.map(([code, en, th, up, w, f]) => { const a = W - (2 * W * u) / all, b = W - (2 * W * (u + w)) / all; u += w; return { code, en, th, up, f, r, l: b, w: a - b, x: (a + b) / 2, y }; }); }));
for (const [code, en, col, w, r, r2, f] of NUMPAD) { const y = (ROW[r] + ROW[r2]) / 2, W = half(y), u = 15.4 + col, a = W - (2 * W * u) / 15, b = W - (2 * W * (u + w)) / 15; KEYS.push({ code, en, th: '', up: '', f, r, l: b, w: a - b, x: (a + b) / 2, y, h: Math.abs(ROW[r] - ROW[r2]) + 18.5, num: true }); }
VT.KEY_AT = new Map(KEYS.map((k, i) => [k.code, i]));
// ที่พักของแต่ละนิ้ว: ASDF JKL; และแป้นเว้นวรรค
const at = (c) => KEYS[VT.KEY_AT.get(c)], HOME = (VT.KEY_HOME = [...['KeyA', 'KeyS', 'KeyD', 'KeyF'].map((c) => V(at(c).x, at(c).y)), V(34, ROW[4] + 1), V(-2, ROW[4] + 1), ...['KeyJ', 'KeyK', 'KeyL', 'Semicolon'].map((c) => V(at(c).x, at(c).y))]);
VT.keyTarget = (n) => { const k = KEYS[n]; return k.code === 'Space' ? HOME[5] : V(k.w > 30 ? clamp(HOME[k.f].x, k.l + 9, k.l + k.w - 9) : k.x, k.y - (k.r === 5 ? 0 : 1)); };
const light = (c) => { const [r, g, b] = c.match(/\d+/g).map(Number); return r * 0.3 + g * 0.59 + b * 0.11 > 140; };
function capOf(g, k, o, colors, press) {
  const h = k.h || TALL[k.r], y = k.y - h / 2, x = k.l + 1, w = k.w - 2, d = 1.8 * (1 - press), [cap, dark, ink] = colors;
  g.beginPath(); g.roundRect(x, y + 1, w, h - 1, 3); g.fillStyle = dark; g.fill();
  g.beginPath(); g.roundRect(x + 0.8, y + 0.6 + 1.6 * press, w - 1.6, h - 3.2, 2.6); g.fillStyle = cap; g.fill();
  const cx = k.l + k.w / 2, cy = y + 0.6 + 1.6 * press + (h - 3.2) / 2, hw = w / 2 - 2.6, hh = (h - 3.2) / 2;
  g.save(); g.translate(cx, cy); if (o.flip) g.scale(-1, 1); if (o.turn) g.rotate(Math.PI);
  g.fillStyle = ink; g.textBaseline = 'middle';
  if (!k.th) { g.textAlign = 'center'; g.font = `600 ${k.r === 5 ? 6 : k.en.length > 1 ? 6.2 : 9}px ${FONT}`; g.fillText(k.en, 0, 0.4, w - 4); }
  else {
    g.textAlign = 'left'; g.font = `700 8.4px ${FONT}`; g.fillText(k.en, -hw, -hh + 4.9);
    // สระและวรรณยุกต์ลอย: วางบนช่องว่าง ไม่มีวงกลมประ
    const mark = (t) => /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(t), thai = (t, x2, y2, size, a) => { g.globalAlpha = a; g.textAlign = 'center'; const m = mark(t), z = m ? size * 1.55 : size; g.font = `${m ? 700 : 600} ${z}px ${FONT}`; g.fillText(m ? '\u00a0' + t : t, x2 + (m ? z * 0.02 : 0), y2 + (m ? (/[\u0e38-\u0e3a]/.test(t) ? -z * 0.34 : z * 0.44) : 0)); };
    thai(k.th, hw - 3.4, hh - 4.4, 9, 1); thai(k.up, hw - 2.6, -hh + 4.2, 5.6, 0.75);
  }
  g.restore();
}
const paints = (o) => { const cap = mix(o.color, '#ffffff', 0.3), ink = light(cap) ? '#2a2130' : '#ffffff'; return [cap, mix(o.color, '#15101f', 0.45), ink]; };
// แป้นที่ไม่ได้กดวาดเก็บไว้ครั้งเดียว ใช้ซ้ำทุกเฟรม
const boards = new Map();
function board(g, o) {
  const W = g.canvas.width, H = g.canvas.height, id = [W, H, o.color, !!o.flip, !!o.turn, !!o.num, document.fonts?.status].join(); let c = boards.get(id);
  if (!c) {
    if (boards.size > 5) boards.clear(); c = VT.makeCanvas(W, H); const q = c.getContext('2d'); q.setTransform(g.getTransform()); q.lineJoin = q.lineCap = 'round'; const a = o.num ? -268 : -172, z = o.num ? -305 : -197;
    shape(q, `M${a} -10Q${a - 2} -14 ${a + 6} -15H166Q174 -14 172 -10L197 106Q199 115 189 115H${z + 8}Q${z - 2} 115 ${z} 106Z`, o.color, INK, 3.5); shape(q, `M${z} 106Q${z - 2} 115 ${z + 8} 115H189Q199 115 197 106L198 117Q197 126 187 126H${z + 10}Q${z} 126 ${z - 1} 117Z`, mix(o.color, '#15101f', 0.45), INK);
    const P = paints(o); for (const k of KEYS) if (o.num || !k.num) capOf(q, k, o, P, 0); boards.set(id, c);
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
}
function keys(g, o, st) {
  const c = tones(o), L = o.long, P = paints(o), hit = mix(o.nail, '#ffffff', 0.35);
  board(g, o);
  KEYS.forEach((k, i) => { const p = st.g[i]; if (p > 0.03 && (o.num || !k.num)) { g.globalAlpha = Math.min(1, p * 1.5); capOf(g, k, o, [hit, P[1], light(hit) ? '#2a2130' : '#ffffff'], p); g.globalAlpha = 1; } });
  for (const s of [1, -1]) mirror(g, s, () => {
    // นิ้วของมือนี้ 0 ก้อย … 3 ชี้ 4 โป้ง · มือซ้ายของตัวละครอยู่ขวา · ปลายนิ้วไปที่ปุ่มจริง ฝ่ามือเลื่อนตามครึ่งทาง
    const ids = s > 0 ? [0, 1, 2, 3, 4] : [9, 8, 7, 6, 5], F = ids.map((n) => st.f[n]), H = s > 0 ? st.h.slice(0, 2) : st.h.slice(2), T = ids.map((n) => V(s * (HOME[n].x + st.f[n].x), HOME[n].y + st.f[n].y)), down = Math.min(1, F.reduce((n, f) => n + f.p, 0));
    const mx = (s > 0 ? 84 : 50) + s * H[0], my = -44 + H[1] * 0.72 + down * 2;
    // นิ้วโป้งอยู่ใต้ฝ่ามือ
    const t = F[4], q = T[4]; nail(g, limb(g, [V(mx - 24, my - 6), V(lerp(mx - 46, q.x, 0.3), my + 18 + t.p * 3), V(q.x, q.y - 3 - (1 - t.p) * 4)], 12.5, 9.5, c, { joint: 0.55 }), c, L * 0.7, { w: 0.68 });
    const hand = new Path2D(`M${mx - 24} ${my - 38}C${mx - 36} ${my - 24} ${mx - 42} ${my - 4} ${mx - 36} ${my + 14}C${mx - 18} ${my + 26} ${mx + 30} ${my + 26} ${mx + 44} ${my + 10}C${mx + 50} ${my - 8} ${mx + 46} ${my - 26} ${mx + 36} ${my - 40}C${mx + 24} ${my - 62} ${mx - 10} ${my - 62} ${mx - 24} ${my - 38}Z`);
    shape(g, hand, c.skin, c.ink);
    F.slice(0, 4).forEach((f, i) => {
      const bx = mx + 34 - i * 21.5, by = my + [6, 11, 12, 9][i], tx = T[i].x, ty = T[i].y - 4 - L * 5 - (1 - f.p) * 5, up = (1 - f.p) * 5 + 3;
      nail(g, limb(g, [V(bx, by - 8), V(lerp(bx, tx, 0.5) + 2, lerp(by, ty, 0.42) - up), V(tx, ty)], [10.5, 12, 12.5, 12][i], [8, 9, 9.4, 9.2][i], c, { joint: 0.5, open: true }), c, L, {});
    });
    // กลบรอยต่อโคนนิ้ว แล้วเติมข้อนิ้ว
    shape(g, `M${mx - 26} ${my + 2}Q${mx + 4} ${my + 10} ${mx + 34} ${my - 2}`, null, c.skin, 13); g.globalAlpha = 0.6;
    for (let i = 0; i < 4; i++) shape(g, `M${mx + 29 - i * 21.5} ${my + [3, 7, 8, 6][i]}q5 4 10 0`, null, c.shade, 3); g.globalAlpha = 1;
  });
}

// รับชนิด หรือค่าของมือทั้งชุด (คีย์บอร์ดมีแป้นเลขจะกว้างกว่า)
VT.handsBox = (h) => { const k = h?.kind || h; return BOX[k === 'keys' && h?.num ? 'num' : k]; };
VT.handsRest = () => ({ b: new Float32Array(17), x: [0, 0, 0, 0], t: [0, 0], aim: [0, 0], bob: 0, f: Array.from({ length: 10 }, () => ({ p: 0, k: -1, x: 0, y: 0, on: [] })), h: [0, 0, 0, 0], g: new Float32Array(KEYS.length) });
VT.drawHands = (canvas, hands, st) => {
  const o = { ...VT.HANDS, ...hands }, b = VT.handsBox(o), g = canvas.getContext('2d'); o.color = o.color || VT.HANDS[o.kind];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  const k = canvas.width / (b[2] - b[0]); g.setTransform(o.flip ? -k : k, 0, 0, k, o.flip ? b[2] * k : -b[0] * k, -b[1] * k); g.lineJoin = g.lineCap = 'round';
  (o.kind === 'pad' ? pad : keys)(g, o, st);
};
})();
