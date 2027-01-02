'use strict';
// มือถือจอยเกม และมือพิมพ์คีย์บอร์ด วาดสดทุกครั้งที่ขยับ (มองจากด้านหน้าตัวละคร: มือซ้ายของตัวละครอยู่ขวาของภาพ)
(() => {
const VT = window.VT, INK = '#3a2430', clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const mix = (hex, to, t) => { const p = (h) => { const n = parseInt(String(h).slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }, a = p(hex), b = p(to); return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`; };
const BOX = { pad: [-226, -130, 226, 92], keys: [-212, -120, 212, 97] };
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

/* ---------- คีย์บอร์ด ---------- */
const ROW = [66, 50, 34, 19, 4]; // แถวเลข … แถวเว้นวรรค (แถวเลขอยู่ใกล้คนดู)
function keys(g, o, st) {
  const c = tones(o), body = o.color, dark = mix(body, '#15101f', 0.45), cap = mix(body, '#ffffff', 0.3), L = o.long;
  shape(g, 'M-166 -10Q-168 -16 -160 -17H160Q168 -16 166 -10L190 74Q192 82 182 82H-182Q-192 82 -190 74Z', body, INK, 3.5); shape(g, 'M-190 74Q-192 82 -182 82H182Q192 82 190 74L191 84Q190 92 180 92H-180Q-190 92 -191 84Z', dark, INK);
  for (let r = 0; r < 5; r++) {
    const y = ROW[r], w = lerp(158, 178, (y - 4) / 62), h = 12.5, n = [13, 13, 12, 11, 0][r], list = n ? Array.from({ length: n }, (_, i) => [-w + (2 * w * i) / n, (2 * w) / n]) : [[-w, 40], [-w + 42, 34], [-70, 140], [w - 76, 34], [w - 40, 40]];
    for (const [x, kw] of list) { g.beginPath(); g.roundRect(x + 1.5, y - h / 2, kw - 3, h, 3.5); g.fillStyle = dark; g.fill(); g.beginPath(); g.roundRect(x + 2.5, y - h / 2 - 1.5, kw - 5, h - 2, 3); g.fillStyle = cap; g.fill(); }
  }
  for (const s of [1, -1]) mirror(g, s, () => {
    // นิ้วของมือนี้ 0 ก้อย … 3 ชี้ 4 โป้ง · มือซ้ายของตัวละครอยู่ขวา
    const F = s > 0 ? st.f.slice(0, 5) : st.f.slice(5).reverse(), down = F.reduce((n, f) => n + f.p, 0), lean = F.reduce((n, f, i) => n + f.p * (i - 2), 0), rows = F.reduce((n, f) => n + f.p * (ROW[f.r] - 34), 0) / Math.max(1, down);
    const mx = 84 - lean * 1.5, my = -46 + rows * 0.45 + Math.min(1, down) * 2.5;
    // นิ้วโป้งอยู่ใต้ฝ่ามือ
    const t = F[4]; nail(g, limb(g, [V(mx - 24, my - 6), V(mx - 46, my + 18 + t.p * 3), V(mx - 52, lerp(my + 42, ROW[4] + 1, 0.75) + t.p * 5)], 12.5, 9.5, c, { joint: 0.55 }), c, L * 0.7, { w: 0.68 });
    const hand = new Path2D(`M${mx - 24} ${my - 38}C${mx - 36} ${my - 24} ${mx - 42} ${my - 4} ${mx - 36} ${my + 14}C${mx - 18} ${my + 26} ${mx + 30} ${my + 26} ${mx + 44} ${my + 10}C${mx + 50} ${my - 8} ${mx + 46} ${my - 26} ${mx + 36} ${my - 40}C${mx + 24} ${my - 62} ${mx - 10} ${my - 62} ${mx - 24} ${my - 38}Z`);
    shape(g, hand, c.skin, c.ink);
    F.slice(0, 4).forEach((f, i) => {
      const bx = mx + 34 - i * 21.5, by = my + [6, 11, 12, 9][i], reach = lerp(34, ROW[f.r], f.a), tx = mx + 47 - i * 27.5 + (i === 3 ? -f.a * (f.r === 4 ? 0 : 3) : 0), ty = reach - [5, 0, 0, 2][i] - (1 - f.p) * 5;
      if (f.p > 0.05) { g.globalAlpha = f.p * 0.75; g.beginPath(); g.ellipse(tx, ty + 9, 15, 7, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
      const up = (1 - f.p) * 5 + 3; nail(g, limb(g, [V(bx, by - 8), V(lerp(bx, tx, 0.5) + 2, lerp(by, ty, 0.42) - up), V(tx, ty)], [10.5, 12, 12.5, 12][i], [8.5, 9.5, 10, 9.8][i], c, { joint: 0.5, open: true }), c, L, {});
    });
    // กลบรอยต่อโคนนิ้ว แล้วเติมข้อนิ้ว
    shape(g, `M${mx - 26} ${my + 2}Q${mx + 4} ${my + 10} ${mx + 34} ${my - 2}`, null, c.skin, 13); g.globalAlpha = 0.6;
    for (let i = 0; i < 4; i++) shape(g, `M${mx + 29 - i * 21.5} ${my + [3, 7, 8, 6][i]}q5 4 10 0`, null, c.shade, 3); g.globalAlpha = 1;
  });
}

VT.handsBox = (kind) => BOX[kind];
VT.handsRest = () => ({ b: new Float32Array(17), x: [0, 0, 0, 0], t: [0, 0], aim: [0, 0], bob: 0, f: Array.from({ length: 10 }, () => ({ p: 0, r: 2, a: 0 })) });
VT.drawHands = (canvas, hands, st) => {
  const o = { ...VT.HANDS, ...hands }, b = BOX[o.kind], g = canvas.getContext('2d'); o.color = o.color || VT.HANDS[o.kind];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
  const k = canvas.width / (b[2] - b[0]); g.setTransform(o.flip ? -k : k, 0, 0, k, o.flip ? b[2] * k : -b[0] * k, -b[1] * k); g.lineJoin = g.lineCap = 'round';
  (o.kind === 'pad' ? pad : keys)(g, o, st);
};
})();
