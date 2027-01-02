'use strict';
// ของตกแต่งสำเร็จรูป (วาดเป็นเวกเตอร์ในโปรแกรม) และนำเข้ารูปเอง · แต่ละชิ้นเป็นเลเยอร์ธรรมดาและเก็บเป็น "ของ" ในตู้เสื้อผ้า
(() => {
const VT = window.VT, app = VT.app, el = app.el, { btn, hint, range, tick } = VT.ui, box = document.querySelector('#propBox');
const clamp = app.clamp, INK = '#3a2430';
const mix = (hex, to, t) => { const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16); return '#' + [16, 8, 0].map((s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t).toString(16).padStart(2, '0')).join(''); };
const dk = (c, t = 0.3) => mix(c, '#2a1030', t), lt = (c, t = 0.35) => mix(c, '#ffffff', t);
const P = (d, fill, w = 3.5, more = '') => `<path d="${d}" fill="${fill}" stroke="${w ? INK : 'none'}" stroke-width="${w}" ${more}/>`;
const S = (d, c, w, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`;
const O = (x, y, rx, ry, fill, w = 3.5, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${w ? INK : 'none'}" stroke-width="${w}" ${more}/>`;
const two = (f) => f + `<g transform="scale(-1 1)">${f}</g>`;
const star = (x, y, r, n = 5, k = 0.45) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r * k : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L') + 'Z';
const heart = (x, y, r) => `M${x} ${y + r}C${x - r * 1.9} ${y - r * 0.2} ${x - r} ${y - r * 1.35} ${x} ${y - r * 0.45}C${x + r} ${y - r * 1.35} ${x + r * 1.9} ${y - r * 0.2} ${x} ${y + r}Z`;
const fluff = (x0, x1, y, h, n) => { const w = (x1 - x0) / n; let d = `M${x0} ${y}`; for (let i = 0; i < n; i++) d += `q${w / 2} ${-h} ${w} 0`; d += `q${h} ${h * 0.7} 0 ${h * 1.3}`; for (let i = 0; i < n; i++) d += `q${-w / 2} ${h} ${-w} 0`; return d + `q${-h} ${-h * 0.6} 0 ${-h * 1.3}Z`; };
const lens = (d, c) => P(d, c, 5, 'fill-opacity=".9"');

/* พิกัดในแต่ละแบบ: cap = ขอบหมวกที่ (0,0) ผมกว้าง ±100 · eyes = กลางตาอยู่ที่ ±50 · mouth = กลางปาก แก้มกว้าง ±100 · neck = โคนคอ · stage = ใต้คาง หน่วยเดียวกับหน้า */
const PROPS = [
  // บนหัว
  { id: 'santa', name: 'หมวกคริสต์มาส', at: 'cap', c: '#d8322f', box: [-135, -190, 175, 45], draw: (c) => [
    P('M-104 4C-96 -92 -40 -172 34 -172C92 -172 138 -120 146 -46C128 -74 110 -88 92 -92C100 -58 104 -28 104 4Z', c) + S('M20 -150C60 -140 84 -118 96 -92M-62 -80C-44 -112 -20 -134 8 -146', dk(c), 5, 'opacity=".55"') + P(fluff(-112, 112, -2, 20, 8), '#fffaf4'),
    O(146, -34, 24, 24, '#fffaf4') + S('M134 -30q8 10 22 4M138 -46q8 -6 16 0', '#d9cfc8', 3)], hang: [146, -62] },
  { id: 'party', name: 'หมวกปาร์ตี้', at: 'cap', c: '#f2619b', box: [-70, -170, 70, 20], draw: (c) => [P('M-52 0Q0 22 52 0L4 -136Q0 -142 -4 -136Z', c) + `<g opacity=".9">${S('M-41 -30Q0 -14 41 -30M-28 -68Q0 -56 28 -68M-15 -104Q0 -98 15 -104', '#ffe36e', 9)}</g>` + S('M-52 0Q0 22 52 0L4 -136Q0 -142 -4 -136Z', INK, 3.5) + P(star(0, -140, 24), '#ffe36e')] },
  { id: 'witch', name: 'หมวกแม่มด', at: 'cap', c: '#5b3f8c', box: [-175, -215, 175, 50], draw: (c) => [P('M-166 10C-90 -26 90 -26 166 10C90 50 -90 50 -166 10Z', dk(c, 0.15)) + P('M-82 2C-60 -70 -40 -130 10 -200C50 -196 74 -176 92 -150C66 -164 46 -162 38 -148C52 -100 70 -50 82 2C40 22 -40 22 -82 2Z', c) + P('M-82 2C-78 -12 -74 -22 -71 -32C-30 -14 30 -14 71 -32C75 -22 79 -10 82 2C40 22 -40 22 -82 2Z', '#f2a93b') + P('M-16 -24h32v32h-32z', '#ffe9a8', 4) + O(0, -8, 7, 7, '#f2a93b', 3)] },
  { id: 'tophat', name: 'หมวกทรงสูง', at: 'cap', c: '#3d3a4d', box: [-130, -165, 130, 40], draw: (c) => [P('M-122 4C-70 -22 70 -22 122 4C70 38 -70 38 -122 4Z', dk(c, 0.2)) + P('M-74 4L-84 -138C-40 -158 40 -158 84 -138L74 4C36 22 -36 22 -74 4Z', c) + P('M-74 4L-77 -34C-36 -18 36 -18 77 -34L74 4C36 22 -36 22 -74 4Z', '#c63a4b') + S('M-62 -126L-56 -44', lt(c), 8, 'opacity=".5"')] },
  { id: 'crown', name: 'มงกุฎ', at: 'cap', c: '#f5bf3a', box: [-98, -116, 98, 25], draw: (c) => [P('M-74 2L-84 -72L-42 -38L0 -96L42 -38L84 -72L74 2Q0 24 -74 2Z', c) + S('M-72 -12Q0 10 72 -12', dk(c, 0.25), 4) + two(O(84, -76, 9, 9, '#ff6f91', 3)) + O(0, -100, 10, 10, '#ff6f91', 3) + P('M0 -40L14 -22L0 -4L-14 -22Z', '#5cc4e8', 3) + two(O(44, -16, 7, 7, '#ff6f91', 3)) + S('M-64 -50L-58 -20', lt(c, 0.7), 5)] },
  { id: 'flowers', name: 'มงกุฎดอกไม้', at: 'cap', c: '#ff9fc0', box: [-130, -60, 130, 45], draw: (c) => { const f = (x, y, r, a) => Array.from({ length: 5 }, (_, i) => { const t = (i / 5) * 6.283 + x; return O((x + Math.cos(t) * r * 0.6).toFixed(1), (y + Math.sin(t) * r * 0.6).toFixed(1), r * 0.52, r * 0.52, a, 3); }).join('') + O(x, y, r * 0.34, r * 0.34, '#ffd95a', 2.5), leaf = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})">${P('M0 0Q16 -14 34 0Q16 14 0 0Z', '#6cbf7a', 3)}</g>`; return [S('M-108 10Q0 -50 108 10', '#4f9a5e', 7) + leaf(-90, -4, 200) + leaf(-50, -26, -60) + leaf(30, -32, -50) + leaf(84, -6, -10) + f(-98, 6, 24, '#fff4e6') + f(-60, -14, 28, c) + f(-18, -26, 25, '#fff4e6') + f(24, -26, 30, c) + f(66, -12, 26, '#c8a8ff') + f(100, 8, 23, c)]; } },
  { id: 'antlers', name: 'เขากวาง', at: 'cap', c: '#a8703e', box: [-130, -170, 130, 30], draw: (c) => { const d = 'M44 -12C50 -60 56 -84 82 -146M60 -66C80 -70 96 -84 108 -108M52 -40C74 -38 98 -46 118 -62'; return [S('M-92 14Q0 -34 92 14', INK, 15) + S('M-92 14Q0 -34 92 14', '#c43c3c', 9) + two(S(d, INK, 23) + S(d, c, 16) + S('M48 -20C54 -62 60 -90 80 -138', lt(c), 4, 'opacity=".7"'))]; } },
  { id: 'halo', name: 'วงแหวนเทวดา', at: 'cap', c: '#ffd75e', box: [-100, -130, 100, -50], draw: (c) => [`<ellipse cx="0" cy="-92" rx="78" ry="22" fill="none" stroke="${lt(c, 0.5)}" stroke-width="26" opacity=".35"/><ellipse cx="0" cy="-92" rx="78" ry="22" fill="none" stroke="${dk(c, 0.3)}" stroke-width="15"/><ellipse cx="0" cy="-92" rx="78" ry="22" fill="none" stroke="${c}" stroke-width="10"/><path d="M-62 -102Q-30 -112 6 -113" fill="none" stroke="#fff" stroke-width="5"/>`] },
  { id: 'headphones', name: 'หูฟัง', at: 'cap', c: '#ff7aa8', box: [-145, -95, 145, 135], draw: (c) => [S('M-112 50C-124 -96 124 -96 112 50', INK, 25) + S('M-112 50C-124 -96 124 -96 112 50', '#f7f1ee', 18) + S('M-94 -18C-70 -62 -20 -74 20 -70', '#fff', 5) + two(`<rect x="92" y="28" width="34" height="86" rx="16" fill="${dk(c)}" stroke="${INK}" stroke-width="3.5"/><rect x="108" y="36" width="28" height="70" rx="14" fill="${c}" stroke="${INK}" stroke-width="3.5"/>` + P(heart(122, 70, 10), '#fff', 2))] },
  { id: 'bunny', name: 'ที่คาดหูกระต่าย', at: 'cap', c: '#fff3f0', box: [-110, -230, 110, 30], draw: (c) => [S('M-96 16Q0 -40 96 16', INK, 15) + S('M-96 16Q0 -40 96 16', '#4a4358', 9) + two(`<g transform="rotate(10 40 -14)">${P('M20 -14C2 -90 14 -196 42 -206C72 -198 80 -90 60 -14Z', c) + P('M30 -26C20 -90 28 -164 42 -174C58 -164 62 -90 50 -26Z', '#ffb3c4', 0)}</g>`)] },
  // ตาและหน้า
  { id: 'sunglasses', name: 'แว่นกันแดด', at: 'eyes', c: '#2b2833', box: [-118, -40, 118, 50], draw: (c) => [S('M-16 -14Q0 -24 16 -14', INK, 8) + two(lens('M12 -20Q50 -32 94 -22Q98 26 66 36Q24 40 14 8Z', c) + S('M94 -18L112 -24', INK, 8) + P('M28 -14L48 -16L32 20L22 8Z', '#ffffff', 0, 'opacity=".28"') + P('M56 -17L64 -17L46 24L40 23Z', '#ffffff', 0, 'opacity=".2"'))] },
  { id: 'round', name: 'แว่นกลม', at: 'eyes', c: '#8a5a34', box: [-118, -48, 118, 48], draw: (c) => [S('M-10 -6Q0 -16 10 -6', c, 6) + two(`<ellipse cx="50" cy="0" rx="40" ry="38" fill="#e8f6ff" fill-opacity=".18" stroke="${c}" stroke-width="7"/>` + S('M90 -4L112 -12', c, 6) + S('M28 -14Q34 -24 46 -26', '#fff', 5, 'opacity=".8"'))] },
  { id: 'hearts', name: 'แว่นหัวใจ', at: 'eyes', c: '#ff5f8f', box: [-118, -52, 118, 56], draw: (c) => [S('M-14 -12Q0 -22 14 -12', dk(c), 7) + two(`<path d="${heart(50, 2, 42)}" fill="${c}" fill-opacity=".62" stroke="${dk(c)}" stroke-width="7" stroke-linejoin="round"/>` + S('M96 -18L112 -24', dk(c), 7) + S('M22 -12Q24 -26 38 -28', '#fff', 6, 'opacity=".9"'))] },
  { id: 'stars', name: 'แว่นดาว', at: 'eyes', c: '#ffc83d', box: [-118, -58, 118, 54], draw: (c) => [S('M-14 -8Q0 -18 14 -8', dk(c), 7) + two(`<path d="${star(50, 2, 52, 5, 0.55)}" fill="#4b3a70" fill-opacity=".72" stroke="${c}" stroke-width="9" stroke-linejoin="round"/>` + S('M98 -14L112 -20', c, 7) + S('M38 -14L46 -30', '#fff', 5, 'opacity=".8"'))] },
  { id: 'eyepatch', name: 'ผ้าปิดตา', at: 'eyes', c: '#2e2a38', box: [-106, -56, 112, 52], draw: (c) => [S('M-98 20L18 -18M84 -30L104 -42', INK, 8) + P('M12 -24Q50 -40 92 -28Q94 22 54 44Q16 28 12 -24Z', c, 4) + S('M22 -18Q50 -28 82 -20', lt(c), 3, 'stroke-dasharray="5 5" opacity=".7"')] },
  { id: 'mustache', name: 'หนวดโค้ง', at: 'mouth', c: '#4a2f22', box: [-62, -45, 62, 5], draw: (c) => [two(P('M0 -28C12 -38 30 -32 38 -20C44 -12 52 -14 54 -26C62 -10 50 2 34 -2C20 -4 8 -10 0 -18Z', c, 2.5))] },
  { id: 'brush', name: 'หนวดหนา', at: 'mouth', c: '#5b3a26', box: [-50, -45, 50, 5], draw: (c) => [P('M0 -32C20 -40 40 -24 44 -4C28 -12 14 -10 0 -12C-14 -10 -28 -12 -44 -4C-40 -24 -20 -40 0 -32Z', c, 2.5) + S('M-26 -24L-30 -12M-10 -28L-12 -16M10 -28L12 -16M26 -24L30 -12', lt(c, 0.25), 2.5)] },
  { id: 'beard', name: 'เคราซานตา', at: 'mouth', c: '#fffaf4', under: true, box: [-110, -60, 110, 125], draw: (c) => [P('M-98 -52C-92 -20 -70 -18 -52 -20C-34 -30 34 -30 52 -20C70 -18 92 -20 98 -52C106 0 96 34 76 52C78 74 54 86 44 84C36 108 8 112 0 104C-8 112 -36 108 -44 84C-54 86 -78 74 -76 52C-96 34 -106 0 -98 -52Z', c) + S('M-60 20Q-48 44 -54 62M-24 34Q-20 66 -24 84M24 34Q20 66 24 84M60 20Q48 44 54 62', '#d8cec6', 4)] },
  { id: 'mask', name: 'หน้ากากอนามัย', at: 'mouth', c: '#bfe3ee', box: [-112, -62, 112, 62], draw: (c) => [S('M-70 -30L-104 -48M70 -30L104 -48M-62 26L-98 -4M62 26L98 -4', '#f5f2ee', 5) + P('M-74 -34Q0 -62 74 -34Q78 20 40 42Q0 58 -40 42Q-78 20 -74 -34Z', c, 3) + S('M-70 -14Q0 -34 70 -14M-66 6Q0 -8 66 6M-54 26Q0 16 54 26', dk(c, 0.2), 3, 'opacity=".6"')] },
  { id: 'nose', name: 'จมูกแดง', at: 'nose', c: '#e8352e', box: [-24, -24, 24, 24], draw: (c) => [O(0, 0, 19, 18, c, 2.5) + O(-6, -7, 5, 4, '#fff', 0, 'opacity=".85"')] },
  { id: 'whiskers', name: 'หนวดแมว', at: 'nose', c: '#3a2430', box: [-98, -14, 98, 40], draw: (c) => [two(S('M44 8L92 -2M44 17L94 18M42 26L88 36', c, 3.5)) + P('M-9 -4Q0 -9 9 -4Q6 7 0 8Q-6 7 -9 -4Z', '#ff8fa3', 2)] },
  // คอและตัว
  { id: 'bowtie', name: 'หูกระต่าย', at: 'neck', c: '#d23c4c', box: [-62, -38, 62, 38], draw: (c) => [two(P('M6 0C24 -26 44 -34 54 -28C60 -10 60 10 54 28C44 34 24 26 6 0Z', c) + S('M16 0L40 -10M16 2L40 12', dk(c), 3.5)) + P('M-12 -13Q0 -18 12 -13Q16 0 12 13Q0 18 -12 13Q-16 0 -12 -13Z', lt(c, 0.12))] },
  { id: 'scarf', name: 'ผ้าพันคอ', at: 'neck', c: '#d94f4f', box: [-92, -62, 92, 150], draw: (c) => [P('M22 6L58 2L70 128L34 134Z', dk(c, 0.12)) + S('M36 134v12M46 133v12M56 131v12M66 129v12', dk(c), 4) + S('M30 92L67 88M31 106L68 102', '#fff4e6', 7) + P('M-80 -40C-40 -14 40 -14 80 -40C92 -14 84 12 62 22C24 40 -24 40 -62 22C-84 12 -92 -14 -80 -40Z', c) + S('M-46 -18Q-54 4 -46 26M0 -8Q-4 14 0 34M46 -18Q54 4 46 26', '#fff4e6', 8, 'opacity=".9"') + S('M-80 -40C-40 -14 40 -14 80 -40C92 -14 84 12 62 22C24 40 -24 40 -62 22C-84 12 -92 -14 -80 -40Z', INK, 3.5)] },
  { id: 'bell', name: 'ปลอกคอกระดิ่ง', at: 'neck', c: '#d8364a', box: [-62, -44, 62, 36], draw: (c) => [S('M-50 -30Q0 2 50 -30', INK, 17) + S('M-50 -30Q0 2 50 -30', c, 11), O(0, 8, 19, 19, '#f7c948') + S('M-18 6Q0 14 18 6', INK, 3) + O(0, 17, 4, 4, INK, 0) + O(-7, 0, 4, 3, '#fff', 0)], hang: [0, -12] },
  // ตั้งหน้าฉาก
  { id: 'mic', name: 'ไมค์ตั้ง', at: 'stage', c: '#c9ced8', dx: 0.55, box: (L) => [-95, -40, 95, L + 24], draw: (c, L) => [S(`M0 66L0 ${L - 8}`, INK, 15) + S(`M0 66L0 ${L - 8}`, '#4a4658', 9) + S(`M-2 130L-2 ${L - 16}`, '#8d88a0', 2.5) + `<rect x="-10" y="150" width="20" height="26" rx="5" fill="#2f2b3a" stroke="${INK}" stroke-width="3"/>` + P(`M-80 ${L + 8}Q-76 ${L - 16} 0 ${L - 20}Q76 ${L - 16} 80 ${L + 8}Q0 ${L + 28} -80 ${L + 8}Z`, '#35313f') + S('M-38 6C-38 78 38 78 38 6', INK, 11) + S('M-38 6C-38 78 38 78 38 6', '#4a4658', 5.5) + `<rect x="-25" y="-36" width="50" height="88" rx="25" fill="${c}" stroke="${INK}" stroke-width="3.5"/>` + S('M-22 -16H22M-24 -4H24M-24 8H24M-10 -33V16M0 -35V16M10 -33V16', dk(c, 0.35), 2.5) + `<rect x="-26" y="16" width="52" height="11" fill="#f2b632" stroke="${INK}" stroke-width="3"/>` + S('M-15 -18Q-14 -26 -8 -29', '#fff', 5)] },
  { id: 'boom', name: 'ไมค์แขนยื่น', at: 'stage', c: '#3b3747', dx: 1.05, box: [-90, -60, 300, 200], draw: (c) => [S('M40 4L210 -40L262 190', INK, 17) + S('M40 4L210 -40L262 190', '#6b6678', 10) + O(210, -40, 14, 14, '#4a4658') + `<g transform="rotate(68)"><rect x="-36" y="-44" width="66" height="92" rx="24" fill="${c}" stroke="${INK}" stroke-width="3.5"/><path d="M-32 14H26V26Q26 44 6 44H-12Q-32 44 -32 26Z" fill="${lt(c, 0.25)}" stroke="${INK}" stroke-width="3"/></g>` + S('M-38 -8Q-30 -26 -10 -30', lt(c, 0.5), 5, 'opacity=".7"')] },
  { id: 'desk', name: 'โต๊ะ โน้ตบุ๊ก แก้ว', at: 'desk', c: '#c58a55', box: (L) => [-330, -100, 330, L + 4], draw: (c, L) => [P('M-320 10L320 10L326 36L-326 36Z', lt(c, 0.25)) + P(`M-326 36H326V${L}H-326Z`, c) + S('M-300 84H-40M60 120H300M-240 160H100', dk(c, 0.18), 4, 'opacity=".5"') + P('M-96 -86Q-96 -92 -90 -92H90Q96 -92 96 -86L104 8H-104Z', '#d9dce6') + P(heart(0, -42, 15), '#fff', 2.5) + P('M-112 6H112L118 18H-118Z', '#b9bdcc') + P('M176 -46H232V4Q232 20 216 20H192Q176 20 176 4Z', '#fff4e6') + S('M232 -34C258 -36 258 2 232 -4', INK, 11) + S('M232 -34C258 -36 258 2 232 -4', '#fff4e6', 5) + P(heart(204, -14, 11), '#ff7d93', 2) + S('M192 -60q-8 -12 0 -22M212 -60q-8 -12 0 -22', '#ffffff', 5, 'opacity=".75"')] },
  { id: 'tree', name: 'ต้นคริสต์มาส', at: 'side', c: '#3f9a63', box: [-130, -420, 130, 30], draw: (c) => { const ball = (x, y, a) => O(x, y, 11, 11, a, 3) + O(x - 3, y - 4, 3, 2.5, '#fff', 0); return [P('M-16 -30H16V4H-16Z', '#8a5a34') + P('M-42 0H42L32 26H-32Z', '#d8364a') + P('M0 -250L118 -40Q90 -22 62 -38Q30 -18 0 -36Q-30 -18 -62 -38Q-90 -22 -118 -40Z', dk(c, 0.12)) + P('M0 -320L94 -140Q66 -122 46 -138Q22 -120 0 -136Q-22 -120 -46 -138Q-66 -122 -94 -140Z', c) + P('M0 -392L68 -236Q48 -222 32 -234Q16 -220 0 -232Q-16 -220 -32 -234Q-48 -222 -68 -236Z', lt(c, 0.12)) + S('M-44 -262Q0 -240 48 -268M-62 -166Q0 -140 66 -172M-84 -68Q0 -40 90 -74', '#ffe08a', 5) + ball(-22, -284, '#ff6f7d') + ball(30, -212, '#5cc4e8') + ball(-42, -196, '#ffc83d') + ball(14, -152, '#ff6f7d') + ball(-70, -104, '#5cc4e8') + ball(60, -100, '#ffc83d') + ball(-10, -76, '#ff6f7d') + P(star(0, -392, 28), '#ffd84d')]; } },
  { id: 'balloons', name: 'ลูกโป่ง', at: 'side', c: '#ff7f9f', box: [-110, -420, 110, 10], draw: (c) => { const b = (x, y, a) => P(`M${x} ${y + 54}C${x - 54} ${y + 24} ${x - 46} ${y - 52} ${x} ${y - 52}C${x + 46} ${y - 52} ${x + 54} ${y + 24} ${x} ${y + 54}Z`, a) + P(`M${x - 7} ${y + 62}L${x} ${y + 52}L${x + 7} ${y + 62}Z`, a, 3) + S(`M${x - 24} ${y - 12}Q${x - 22} ${y - 32} ${x - 8} ${y - 38}`, '#fff', 7, 'opacity=".75"'); return [S('M-50 -254Q-24 -120 0 0M46 -230Q20 -110 0 0M0 -300Q6 -140 0 0', '#8c8296', 3) + b(0, -362, '#8ec9ff') + b(-50, -316, c) + b(46, -292, '#ffd166')]; } },
];
PROPS.push({ id: 'hands-pad', name: 'มือถือจอยเกม', at: 'hands', c: '#4b4f63', hands: 'pad' }, { id: 'hands-keys', name: 'มือพิมพ์คีย์บอร์ด', at: 'hands', c: '#3d4054', hands: 'keys' });
const TABS = [['cap', 'หัว', ['cap']], ['face', 'หน้า', ['eyes', 'mouth', 'nose']], ['neck', 'คอ', ['neck']], ['stage', 'ตั้งหน้าฉาก', ['stage', 'desk', 'side']], ['hands', 'มือ ขยับตามปุ่ม', ['hands']]];
const WHERE = [['hat', 'บนหัว'], ['face_item', 'บนหน้า'], ['deco', 'ติดเสื้อผ้า / ตัว'], ['charm', 'ห้อยแกว่ง'], ['stage_item', 'ตั้งหน้าฉาก'], ['behind', 'ข้างหลังตัว']];
const propOf = (id) => PROPS.find((p) => p.id === id);
const boxOf = (p, L) => (typeof p.box === 'function' ? p.box(L) : p.box);
const svg = (body, [x0, y0, x1, y1], w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
async function bitmap(text) { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text); await i.decode(); return i; }

// ปากตอนหุบ: ใช้ปากสำเร็จรูป ไม่งั้นใช้ภาพปากที่วาดมา
function mouthAt(H, rig) {
  const M = rig?.mouthSet;
  if (rig?.readyItem && M) { const o = VT.readyOf?.(app.model.settings) || {}; return { x: M.cx + (o.x || 0) * M.W, y: M.cy + (o.y || 0) * M.W }; }
  for (const re of [/^mouth_smile_closed$/, /^mp_line/, /^mouth_/, /^mp_/]) { const b = VT.boundsOf(app.model.layers.filter((l) => re.test(l.part))); if (b) return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
  return { x: H.cx, y: H.cy + H.ry * 0.55 };
}
/* ---------- หาที่วางบนตัวละครที่เปิดอยู่ ---------- */
function spots() {
  const m = app.model, H = VT.headFrame(m), rig = app.rig, L = rig?.eyes?.L, R = rig?.eyes?.R, mid = (e) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });
  const a = L && R ? mid(L) : { x: H.cx - H.rx * 0.45, y: H.cy + H.ry * 0.1 }, b = L && R ? mid(R) : { x: H.cx + H.rx * 0.45, y: a.y };
  const eyes = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, k: Math.abs(b.x - a.x) / 100, rot: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  if (Math.abs(eyes.rot) > 40) eyes.rot = 0;
  const unit = H.rx / 100, q = mouthAt(H, rig), mouth = { x: q.x, y: q.y, k: unit };
  // ขอบหมวก: วัดทรงผมจริง (ไม่นับผมชี้กับหู)
  const hair = m.layers.filter((l) => l.visible && /^(hair_front|hair_back|hair_side|face)$/.test(l.part)), B = VT.boundsOf(hair) || { x: H.cx - H.rx, y: H.cy - H.ry, w: H.rx * 2, h: H.ry * 2 };
  const c = VT.makeCanvas(160, 160), g = c.getContext('2d'), span = H.r * 3.4, x0 = H.cx - span / 2, y0 = H.cy - span * 0.6, z = 160 / span;
  g.setTransform(z, 0, 0, z, -x0 * z, -y0 * z); for (const l of hair) VT.drawLayer(g, l); g.setTransform(1, 0, 0, 1, 0, 0);
  const d = g.getImageData(0, 0, 160, 160).data, row = (y) => { let lo = 999, hi = -1; for (let x = 0; x < 160; x++) if (d[(y * 160 + x) * 4 + 3] > 90) { lo = Math.min(lo, x); hi = Math.max(hi, x); } return [lo, hi]; };
  let top = 0; for (let y = 0; y < 160; y++) { const [lo, hi] = row(y); if (hi - lo > H.rx * 0.7 * z) { top = y; break; } }
  const topY = top ? y0 + top / z : B.y, brim = topY + (eyes.y - topY) * 0.36, [lo, hi] = row(clamp(Math.round((brim - y0) * z), 0, 159));
  const wide = hi > lo ? clamp((hi - lo) / z, H.rx * 1.7, H.rx * 2.9) : H.rx * 2.2, cap = { x: hi > lo ? H.cx * 0.5 + (x0 + (lo + hi) / 2 / z) * 0.5 : H.cx, y: brim, k: wide / 200 };
  const low = Math.max(H.neckY, H.cy + H.ry * 1.02);
  return { H, cap, eyes, mouth, nose: { x: H.cx, y: eyes.y + (mouth.y - eyes.y) * 0.55, k: unit }, neck: { x: H.neckX, y: low + H.ry * 0.3, k: unit }, stage: { x: H.cx, y: low + H.ry * 0.12, k: unit }, desk: { x: H.cx, y: low + H.ry * 1.9, k: unit }, side: { ...((k) => ({ x: H.cx - Math.max(H.rx * 2.6, 72 * k), y: m.height, k }))(Math.max(unit, (m.height - H.cy + H.ry * 0.4) / 400)) } };
}
// แทรกเลเยอร์ให้ถูกชั้น
function slot(kind) {
  const L = app.model.layers, last = (test) => L.reduce((n, l, i) => (test(l) ? i + 1 : n), 0), g = (l) => VT.PARTS[l.part]?.group;
  if (kind === 'behind') return 0;
  if (kind === 'stage_item') return L.length;
  if (kind === 'hat' || kind === 'charm') return last((l) => /^(hair_|ahoge|ear|accessory|hat$|face|charm)/.test(l.part) || ['eye', 'mouth'].includes(g(l))) || L.length;
  const face = L.findIndex((l) => l.part === 'face');
  if (kind === 'beard') return face >= 0 ? last((l) => l.part === 'face') : L.length;
  if (kind === 'face_item') return last((l) => ['eye', 'mouth'].includes(g(l)) || /^(face|nose|blush|brow|face_item)$/.test(l.part)) || L.length;
  const body = L.reduce((n, l, i) => ((face < 0 || i < face) && (['neck', 'body'].includes(g(l)) || /^(torso_|shoulder|coat|deco)/.test(l.part)) ? i + 1 : n), 0);
  return body || (face >= 0 ? face : L.length);
}
const SS = 1.5;
async function build(p, c, flip) {
  const at = spots()[p.at], L = typeof p.box === 'function' ? clamp((app.model.height - at.y) / at.k - 20, 200, 1100) : 0, b = boxOf(p, L), ss = Math.min(SS, 1500 / ((b[3] - b[1]) * at.k), 1500 / ((b[2] - b[0]) * at.k)), w = Math.ceil((b[2] - b[0]) * at.k * ss), h = Math.ceil((b[3] - b[1]) * at.k * ss), f = flip ? -1 : 1, out = [];
  for (const body of p.draw(c, L)) {
    const cv = VT.makeCanvas(w, h), g = cv.getContext('2d'), img = await bitmap(svg(body, b, w, h));
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(img, 0, 0, w, h);
    const l = VT.makeLayer(p.name, cv), ox = at.x + (p.dx || 0) * 100 * at.k * f, mx = flip ? w - l.x - l.w / 2 : l.x + l.w / 2;
    const cx = ox + f * (b[0] * at.k + mx / ss), cy = at.y + b[1] * at.k + (l.y + l.h / 2) / ss;
    Object.assign(l, { x: cx - l.w / 2, y: cy - l.h / 2, scale: 1 / ss, rot: at.rot || 0 });
    out.push(l);
  }
  return out;
}
const PART = { cap: 'hat', eyes: 'face_item', mouth: 'face_item', nose: 'face_item', neck: 'deco', stage: 'stage_item', desk: 'stage_item', side: 'stage_item', hands: 'stage_item' };
let sel = null, tab = 'cap', busy = false, attach = 'hat', cut = true;
const items = () => (app.model?.settings.wear?.items || []).filter((i) => i.kind === 'item');
const find = (id) => items().find((i) => i.id === id);
const done = () => { app.rebuild(); app.renderLists(); app.changed(); VT.wardrobe.render(); render(); };
async function add(p) {
  const had = items().find((i) => i.prop?.id === p.id);
  if (had) { VT.wardrobe.wear(had); sel = VT.wardrobe.worn(had) ? had.id : null; return render(); }
  if (busy) return; busy = true;
  try {
    const list = p.hands ? [VT.hands.make(p.hands, p.name)] : await build(p, p.c, false), W = VT.wardrobe;
    list.forEach((l, i) => { l.part = i && p.hang ? 'charm' : PART[p.at]; if (i) l.name += ' (ห้อย)'; });
    const at = slot(p.id === 'beard' ? 'beard' : p.at === 'side' ? 'behind' : PART[p.at]);
    app.model.layers.splice(at, 0, ...list);
    const it = W.add(list, p.name); it.prop = { id: p.id, c: p.c, flip: false }; sel = it.id;
    done();
    app.status(`ใส่ "${p.name}" แล้ว ปรับขนาดและตำแหน่งได้ในแท็บใช้งาน`, 4000);
  } catch (err) { console.error(err); app.status('ใส่ไม่ได้: ' + err.message, 6000); }
  busy = false;
}
// เปลี่ยนสีหรือกลับด้าน: วาดใหม่ลงเลเยอร์เดิม ตำแหน่งที่จัดไว้ไม่หาย
async function redraw(it, v) {
  const p = propOf(it.prop.id), turned = 'flip' in v && v.flip !== it.prop.flip, mine = VT.wardrobe.layersOf(it);
  Object.assign(it.prop, v);
  const mark = (it.job = (it.job || 0) + 1), fresh = await build(p, it.prop.c, it.prop.flip);
  if (it.job !== mark) return;
  delete it.job;
  mine.forEach((l, i) => {
    const n = fresh[i]; if (!n) return;
    const real = l.scale * l.w; l.canvas = n.canvas; l.w = n.w; l.h = n.h; l.version++;
    if (turned) { const cx = l.x + l.dx + l.w / 2; l.scale = real / l.w; l.rot = -(l.rot || 0); void cx; }
  });
  if (turned) { const b = VT.boundsOf(mine), mid = PART[p.at] === 'stage_item' ? VT.headFrame(app.model).cx : b.x + b.w / 2; for (const l of mine) l.dx += 2 * (mid - (l.x + l.dx + l.w / 2)); }
  app.rebuildSoon(); app.renderLists(); app.changed();
  if (turned) render();
}

/* ---------- นำเข้ารูปเอง ---------- */
// ลบพื้นสีเรียบที่ติดขอบภาพ
function clearBack(c) {
  const g = c.getContext('2d'), w = c.width, h = c.height, im = g.getImageData(0, 0, w, h), d = im.data, px = (x, y) => (y * w + x) * 4;
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
  if (corners.some((i) => d[i + 3] < 200)) return false; // ใสอยู่แล้ว
  const ref = corners.map((i) => [d[i], d[i + 1], d[i + 2]]), far = (i, r) => Math.max(Math.abs(d[i] - r[0]), Math.abs(d[i + 1] - r[1]), Math.abs(d[i + 2] - r[2]));
  if (ref.some((r) => Math.max(...r.map((v, k) => Math.abs(v - ref[0][k]))) > 24)) return false; // มุมคนละสี ไม่ใช่พื้นเรียบ
  const seen = new Uint8Array(w * h), q = [];
  const push = (x, y) => { const n = y * w + x; if (x < 0 || y < 0 || x >= w || y >= h || seen[n]) return; if (far(n * 4, ref[0]) < 34) { seen[n] = 1; q.push(n); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); } for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (q.length) { const n = q.pop(), x = n % w, y = (n / w) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  for (let n = 0; n < w * h; n++) if (seen[n]) d[n * 4 + 3] = 0;
  if (seen.reduce((n, v) => n + v, 0) > w * h * 0.97) return false; // ทั้งรูปเป็นสีเดียว ไม่ใช่พื้นหลัง
  // ขอบที่เหลือสีพื้นปนอยู่ ทำให้จางตามความใกล้สีพื้น
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const n = y * w + x; if (!seen[n] && (seen[n - 1] || seen[n + 1] || seen[n - w] || seen[n + w])) d[n * 4 + 3] = Math.min(d[n * 4 + 3], clamp(far(n * 4, ref[0]) / 110, 0.25, 1) * 255); }
  g.putImageData(im, 0, 0);
  return true;
}
async function bring(files) {
  let n = 0, last = null;
  for (const file of files) try {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode();
    const iw = img.naturalWidth || 600, ih = img.naturalHeight || 600, k = Math.min(1, 1024 / Math.max(iw, ih)), c = VT.makeCanvas(iw * k, ih * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    if (cut) clearBack(c);
    const name = file.name.replace(/\.[^.]+$/, '') || 'ของ', l = VT.makeLayer(name, c);
    if (!l) throw new Error('รูปนี้ว่าง');
    const s = spots(), H = s.H, at = { hat: [s.cap.x, s.cap.y - H.r * 0.35, 1.5], face_item: [s.eyes.x, s.eyes.y, 1.5], deco: [s.neck.x, s.neck.y + H.r * 0.5, 0.7], charm: [H.cx + H.rx * 0.9, H.cy + H.ry * 0.9, 0.35], stage_item: [H.cx + H.rx * 1.1, s.stage.y + H.r * 0.9, 1.4], behind: [H.cx - H.rx * 1.9, H.cy + H.r * 0.5, 2] }[attach];
    Object.assign(l, { x: at[0] - l.w / 2, y: at[1] - l.h / 2, scale: (H.r * at[2]) / Math.max(l.w, l.h), part: attach === 'behind' ? 'stage_item' : attach });
    app.model.layers.splice(slot(attach), 0, l);
    last = VT.wardrobe.add([l], name); sel = last.id; n++;
  } catch (err) { console.error(err); app.status(`ใช้รูป ${file.name} ไม่ได้ ลองเป็น PNG หรือ JPG`, 6000); }
  if (n) { done(); app.status(`ใส่ ${n} ชิ้นแล้ว เลื่อนตำแหน่งและขนาดได้ด้านล่าง`, 5000); }
}

/* ---------- หน้าจอ ---------- */
function editor(it) {
  const mine = VT.wardrobe.layersOf(it);
  if (!mine.length) return null;
  const H = VT.headFrame(app.model), b0 = VT.boundsOf(mine), cx0 = b0.x + b0.w / 2, kind = it.prop && propOf(it.prop.id)?.at, cy0 = b0.y + b0.h * ({ stage: 0, desk: 0, side: 1, cap: 0.9 }[kind] ?? 0.5), from = mine.map((l) => ({ dx: l.dx, dy: l.dy, scale: l.scale, rot: l.rot || 0, x: l.x + l.dx + l.w / 2, y: l.y + l.dy + l.h / 2 })), now = { s: 1, r: 0, x: 0, y: 0 };
  const move = (v) => {
    Object.assign(now, v);
    const a = (now.r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    mine.forEach((l, i) => { const o = from[i], x = (o.x - cx0) * now.s, y = (o.y - cy0) * now.s; l.scale = o.scale * now.s; l.rot = o.rot + now.r; l.dx = cx0 + x * c - y * s + now.x * H.r - l.x - l.w / 2; l.dy = cy0 + x * s + y * c + now.y * H.r - l.y - l.h / 2; });
    app.rebuildSoon(); app.changed();
  };
  const shift = (way) => { const L = app.model.layers, i = L.indexOf(way > 0 ? mine.at(-1) : mine[0]), j = i + way; if (j < 0 || j >= L.length) return; const [o] = L.splice(j, 1); L.splice(way > 0 ? L.indexOf(mine[0]) : L.indexOf(mine.at(-1)) + 1, 0, o); app.rebuild(); app.renderLists(); app.changed(); };
  const edge = (front) => { app.model.layers = app.model.layers.filter((l) => !mine.includes(l)); if (front) app.model.layers.push(...mine); else app.model.layers.unshift(...mine); app.rebuild(); app.renderLists(); app.changed(); };
  const hands = mine[0].hands, ink = it.prop && !hands && el('input', { type: 'color', value: it.prop.c, oninput: () => redraw(it, { c: ink.value }) });
  const part = mine[0].part, where = el('select', {}, ...WHERE.filter(([k]) => k !== 'behind').map(([k, t]) => el('option', { value: k, textContent: t }))); where.value = WHERE.some(([k]) => k === part) ? part : '';
  where.setAttribute('aria-label', 'ขยับตาม'); where.onchange = () => { app.assignMany([mine[0]], where.value); render(); };
  return el('fieldset', { className: 'propedit' }, el('strong', { textContent: it.name }),
    range('ขนาด', 1, 0.3, 2.5, 0.01, (s) => move({ s })), range('เลื่อน ↔', 0, -2.5, 2.5, 0.01, (x) => move({ x })), range('เลื่อน ↕', 0, -2.5, 2.5, 0.01, (y) => move({ y })), range('หมุน', 0, -180, 180, 1, (r) => move({ r })),
    ...(hands ? VT.hands.controls(mine[0]) : []),
    ...(ink ? [el('label', { className: 'tone' }, ink, el('span', { textContent: 'สี' }))] : []),
    el('label', { className: 'slider' }, el('span', { textContent: 'ขยับตาม' }), where),
    el('div', { className: 'row' }, btn('ไว้หน้าขึ้น', () => shift(1), ''), btn('ไว้หลังลง', () => shift(-1), '')),
    el('div', { className: 'row' }, btn('หน้าสุด', () => edge(true), ''), btn('หลังสุด', () => edge(false), '')),
    el('div', { className: 'row' }, ...(it.prop ? [btn('กลับซ้าย–ขวา', () => (hands ? VT.hands.flip(mine[0]) : redraw(it, { flip: !it.prop.flip })), '')] : []), btn('ลากจัดบนภาพ', () => { document.querySelector('#tabs [data-tab=layers]').click(); VT.transform.select(mine[0].id); }, '')),
    el('div', { className: 'row' }, btn('ลบทิ้ง', () => { const W = app.model.settings.wear; W.items = W.items.filter((x) => x !== it); W.on.item = (W.on.item || []).filter((x) => x !== it.id); app.model.layers = app.model.layers.filter((l) => !mine.includes(l)); sel = null; done(); }, ''), btn('เสร็จ', () => { sel = null; render(); }, 'primary')));
}
const thumbs = new Map();
const thumb = (p) => { if (p.hands) { if (!VT.hands) return ''; if (!thumbs.has(p.id)) thumbs.set(p.id, VT.hands.thumb(p.hands)); return thumbs.get(p.id); } if (!thumbs.has(p.id)) { const b = boxOf(p, p.id === 'desk' ? 190 : 300), s = Math.max(b[2] - b[0], b[3] - b[1]) * 1.06, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; thumbs.set(p.id, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(p.draw(p.c, p.id === 'desk' ? 190 : 300).join(''), [cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2], 120, 120))); } return thumbs.get(p.id); };
function render() {
  if (!app.model || VT.obsPage) return;
  const worn = (i) => VT.wardrobe.worn(i), kinds = TABS.find((t) => t[0] === tab)[2], all = items(), it = find(sel);
  const file = el('input', { type: 'file', multiple: true, hidden: true, accept: 'image/png,image/webp,image/jpeg,image/svg+xml,image/gif', onchange: () => { if (file.files.length) bring([...file.files]); } });
  const top = box.closest('aside')?.scrollTop;
  box.replaceChildren(
    el('div', { className: 'chips' }, ...TABS.map(([k, t]) => el('button', { type: 'button', textContent: t, className: tab === k ? 'on' : '', onclick: () => { tab = k; render(); } }))),
    el('div', { className: 'wears' }, ...PROPS.filter((p) => kinds.includes(p.at)).map((p) => { const have = all.find((i) => i.prop?.id === p.id), on = !!have && worn(have), b = el('button', { type: 'button', className: on ? 'on' : '', onclick: () => add(p) }, el('img', { src: thumb(p), alt: '' }), el('span', { textContent: p.name })); b.setAttribute('aria-pressed', on); return b; })),
    hint('แตะเพื่อใส่ แตะอีกครั้งเพื่อถอด ใส่พร้อมกันได้หลายชิ้น'),
    ...(all.length ? [(() => { const s = el('select', {}, el('option', { value: '', textContent: 'ปรับของที่ใส่ …' }), ...all.map((i) => el('option', { value: i.id, textContent: i.name + (worn(i) ? '' : ' (ถอดอยู่)') }))); s.value = it ? it.id : ''; s.setAttribute('aria-label', 'เลือกของที่จะปรับ'); s.onchange = () => { sel = s.value || null; render(); }; return s; })()] : []),
    ...(it ? [editor(it)].filter(Boolean) : []),
    el('p', { className: 'lead', textContent: 'นำเข้ารูปของคุณเอง' }),
    el('div', { className: 'chips' }, ...WHERE.map(([k, t]) => el('button', { type: 'button', textContent: t, className: attach === k ? 'on' : '', onclick: () => { attach = k; render(); } }))),
    tick('ลบพื้นสีเรียบให้ (ถ้ารูปไม่ใช่พื้นใส)', cut, (v) => { cut = v; }),
    btn('เลือกรูป (PNG JPG เลือกได้หลายรูป)', () => file.click(), 'wide primary'), file,
    hint('เลือกก่อนว่าอยากให้ติดกับส่วนไหน แล้วค่อยเลือกรูป · ตั้งปุ่มลัดหรือเก็บไปใช้กับตัวละครอื่นได้ใน “ตู้เสื้อผ้า > ของ”'));
  if (top) box.closest('aside').scrollTop = top;
}
VT.props = { list: PROPS, add: (id) => add(propOf(id)), bring, spots, render, clearBack };
(VT.extras ||= []).push(render);
render();
})();
