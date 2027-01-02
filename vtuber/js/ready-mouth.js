'use strict';
// ปากสำเร็จรูป: ไม่ต้องวาดปากมา ติ๊กใช้ได้เลย รูปปากเปลี่ยนตามตาราง ยิ้ม-คว่ำ × อ้า-หุบ มีแต่เส้น ฟัน ลิ้น ด้านในปาก ไม่มีสีผิว
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
VT.READY = { on: false, teeth: 'flat', tongue: '#ee7f90', inside: '#6a1f2c', line: '#4a2327', white: '#fffdfb', size: 1, x: 0, y: 0, thick: 1, low: 1 };
VT.readyOf = (s) => ({ ...VT.READY, ...s.ready });

// ท่าหลัก หน่วยเป็นครึ่งความกว้างปาก (ลงล่าง = บวก)
// [ครึ่งกว้าง, มุมปาก, กลางขอบบน, กลางขอบล่าง, ทรงขอบบน a b, ทรงขอบล่าง a b]
const FORMS = [-1, -0.5, 0, 0.3, 0.7, 1], OPENS = [0, 0.1, 0.2, 1];
const KEYS = [
  [[0.5, 0.1, -0.1, -0.1, 2, 1, 2, 1], [0.55, 0.05, -0.04, -0.04, 2, 1, 2, 1], [0.68, 0, 0.03, 0.03, 2, 1, 2, 1], [0.68, -0.01, 0.045, 0.045, 2, 1, 2, 1], [0.72, -0.03, 0.055, 0.055, 2, 1, 2, 1], [0.8, -0.05, 0.065, 0.065, 2, 1, 2, 1]],
  [[0.52, 0.16, -0.08, 0.13, 3, 1.4, 2, 1], [0.56, 0.09, -0.07, 0.1, 2.6, 1.2, 2, 1], [0.68, 0.02, -0.06, 0.07, 2, 0.5, 2, 0.6], [0.7, 0, -0.04, 0.09, 2, 0.9, 2, 0.9], [0.78, -0.05, 0, 0.13, 2, 1, 2, 1.1], [0.95, -0.07, 0, 0.14, 2, 1, 2, 1.1]],
  [[0.56, 0.2, -0.12, 0.17, 3, 1.5, 2, 1], [0.58, 0.14, -0.12, 0.17, 2.6, 1.3, 2, 1], [0.66, 0.03, -0.12, 0.15, 2, 0.45, 2, 0.5], [0.72, 0, -0.07, 0.17, 2, 1, 2, 1], [0.82, -0.08, -0.015, 0.21, 2, 1, 2, 1.2], [0.98, -0.11, -0.01, 0.22, 2, 1, 2, 1.2]],
  [[0.72, 0.16, -0.3, 0.55, 2.6, 2, 3.2, 2], [0.72, 0.16, -0.3, 0.55, 2.6, 2, 3.2, 2], [0.5, 0.08, -0.28, 0.6, 2, 2, 2, 2], [0.58, 0.02, -0.24, 0.6, 2, 1.9, 2, 1.95], [0.8, -0.14, -0.13, 0.57, 2, 1.5, 2.2, 1.75], [1, -0.2, -0.14, 0.6, 2, 1.3, 2.2, 1.75]],
];
const ROUND = [0.33, 0.1, -0.2, 0.42, 2, 2, 2, 2];
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const spot = (list, v) => { let i = 0; while (i < list.length - 2 && v > list[i + 1]) i++; return [i, clamp((v - list[i]) / (list[i + 1] - list[i]), 0, 1)]; };
function pose(form, open, o) {
  const [f, u] = spot(FORMS, form), [r, v] = spot(OPENS, open);
  const k = mix(mix(KEYS[r][f], KEYS[r][f + 1], u), mix(KEYS[r + 1][f], KEYS[r + 1][f + 1], u), v);
  if (o <= 0) return k;
  const big = lerp(0.75, 1.15, open);
  return mix(k, ROUND.map((n, i) => (i < 4 ? n * big : n)), o);
}
const hump = (t, a, b) => Math.max(0, 1 - Math.abs(t) ** a) ** (1 / b);

/* ---------- วาด ---------- */
const SIZE = 512, N = 72;
const LADDER = [1.3, 1.7, 2.3, 3.1, 4.2, 5.7, 7.7, 10.4, 14];
let canvas = null, drawn = '';
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((b) => Math.round(clamp(((n >> b) & 255) * k, 0, 255))).join()})`; };

// เส้นหนากลางเรียวปลาย
function stroke(g, pts, width, end) {
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const u = (i / (pts.length - 1)) * 2 - 1, h = (width / 2) * (end + (1 - end) * (1 - u * u) ** 0.6);
    L.push([pts[i][0] - (dy / d) * h, pts[i][1] + (dx / d) * h]); R.push([pts[i][0] + (dy / d) * h, pts[i][1] - (dx / d) * h]);
  }
  g.beginPath();
  for (const [x, y] of [...L, ...R.reverse()]) g.lineTo(x, y);
  g.closePath(); g.fill();
  for (const p of [pts[0], pts.at(-1)]) { g.beginPath(); g.arc(p[0], p[1], (width / 2) * end, 0, 7); g.fill(); }
}

// แถวฟัน: dir 1 = ฟันบนชี้ลง, -1 = ฟันล่างชี้ขึ้น · edge(x) = ขอบเหงือก · room = ที่ว่างตรงกลางปาก · ขนาดฟันคงเดิม ที่แคบก็เลื่อนหลบเข้าหลังริมฝีปาก
function teeth(g, c, kind, dir, edge, w, room, bite) {
  const up = dir > 0, reach = w + 0.12, line = 0.022;
  const high = { flat: up ? 0.16 : 0.12, fang: up ? 0.13 : 0.1, shark: up ? 0.25 : 0.21 }[kind];
  const hide = Math.max(0, high - room * lerp(kind === 'shark' ? (up ? 0.72 : 0.62) : up ? 0.56 : 0.5, kind === 'shark' ? 0.95 : up ? (kind === 'fang' ? 0.34 : 0.5) : 0.5, bite));
  const at = (x, d) => [x, edge(x) + dir * (d - hide)];
  const path = [];
  if (kind === 'shark') {
    // สามเหลี่ยมเรียงกัน แถวล่างสับหว่างกับแถวบน
    const pitch = up ? 0.27 : 0.25, n = Math.ceil(reach / pitch) + 1, off = up ? 0 : pitch / 2;
    for (let i = -n; i <= n; i++) {
      const x = i * pitch + off, tip = high * (1 - 0.1 * Math.min(1.5, Math.abs(x)));
      path.push(at(x - pitch / 2, high * 0.16), at(x - pitch * 0.2, high * 0.62), at(x, tip), at(x + pitch * 0.2, high * 0.62));
    }
  } else {
    const fang = kind === 'fang' && up ? Math.min(0.4, w * 0.66) : 0;
    for (let i = 0; i <= 96; i++) {
      const x = lerp(-reach, reach, i / 96), q = fang ? Math.max(0, 1 - Math.abs(Math.abs(x) - fang) / 0.095) : 0;
      path.push(at(x, high + lerp(0.19, Math.min(0.19, room * 0.36), bite) * q ** 0.85));
    }
  }
  g.beginPath();
  for (const [x, y] of path) g.lineTo(x, y);
  g.lineTo(reach + 0.3, edge(reach) - dir * 2); g.lineTo(-reach - 0.3, edge(-reach) - dir * 2);
  g.closePath();
  g.fillStyle = c.white; g.fill();
  g.strokeStyle = shade(c.inside, 0.75); g.lineWidth = line; g.lineJoin = 'round'; g.stroke();
}

function paint(L, c) {
  const g = canvas.getContext('2d'), k = SIZE / (2 * L.frame);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, SIZE, SIZE);
  g.setTransform(k, 0, 0, k, SIZE / 2 - L.mid[0] * k, SIZE / 2 - L.mid[1] * k);
  const up = [], low = [];
  for (let i = 0; i <= N; i++) { const t = Math.sin(((i / N) * 2 - 1) * (Math.PI / 2)); up.push([t * L.w, L.upper(t)]); low.push([t * L.w, L.lower(t)]); }
  const room = L.lower(0) - L.upper(0), seen = smooth(room / 0.05);
  if (seen > 0) {
    g.save();
    g.beginPath();
    for (const [x, y] of [...up, ...[...low].reverse()]) g.lineTo(x, y);
    g.closePath();
    const fill = g.createLinearGradient(0, L.upper(0), 0, L.upper(0) + Math.max(0.3, room));
    fill.addColorStop(0, shade(c.inside, 0.7)); fill.addColorStop(0.75, c.inside);
    g.fillStyle = fill; g.fill();
    g.clip();
    // ลิ้น
    const top = L.lower(0) - Math.min(0.32, room * 0.42), rx = Math.min(0.5, L.w * 0.78), sx = L.look[0] * 0.6;
    g.fillStyle = c.tongue;
    if (!c.noTongue) {
    g.beginPath();
    g.moveTo(sx - rx, top + 0.34);
    g.bezierCurveTo(sx - rx, top + 0.02, sx - rx * 0.45, top - 0.07, sx, top + 0.015);
    g.bezierCurveTo(sx + rx * 0.45, top - 0.07, sx + rx, top + 0.02, sx + rx, top + 0.34);
    g.lineTo(sx + rx, top + 1); g.lineTo(sx - rx, top + 1); g.closePath(); g.fill();
    g.strokeStyle = shade(c.tongue, 0.8); g.lineWidth = 0.028; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx, top + 0.06); g.quadraticCurveTo(sx + 0.01, top + 0.14, sx, top + 0.22); g.stroke();
    }
    // ฟันเกาะตามขอบปาก แต่โค้งน้อยกว่าขอบเล็กน้อย
    const follow = (edge, n, cat = L.cat) => (x) => { const t = clamp(x / L.w, -1, 1), a = lerp(edge(0), edge(L.gap), cat * 0.55), y = edge(t * 0.96); return lerp(a, y, n * (1 - 0.8 * cat)) + L.look[1] * 0.4; };
    g.translate(L.look[0], 0);
    const wide = smooth((room - 0.3) / 0.3);
    // อ้าแคบ = กัดฟัน: เห็นฟันเต็มช่อง มีแค่รอยต่อระหว่างแถวบนกับล่าง
    const bite = 1 - smooth((room - 0.27) / 0.13);
    // ฟันล่าง: ยิ่งอ้ากว้างยิ่งลงไปแนบขอบล่าง (ปากแมวเดิมยกแถวล่างขึ้นตามขอบบนด้วย เลยดูสูง) · c.low = สูงแค่ไหน
    const sink = lerp(0.14, 0, c.low) * lerp(1, 0, bite), jaw = follow(L.lower, lerp(0.85, 0.5, wide), L.cat * (1 - wide));
    teeth(g, c, c.teeth, -1, (x) => jaw(x) + sink, L.w, room, bite);
    if (bite > 0) { g.globalAlpha = bite; g.fillStyle = c.white; g.fillRect(-L.w - 1, L.mid[1] - 2, 2 * L.w + 2, 4); g.globalAlpha = 1; }
    teeth(g, c, c.teeth, 1, follow(L.upper, lerp(0.9, 0.6, wide)), L.w, room, bite);
    g.translate(-L.look[0], 0);
    // เงาใต้ขอบบน
    g.strokeStyle = shade(c.inside, 0.6); g.globalAlpha = 0.22 * smooth(room / 0.2); g.lineWidth = 0.13;
    g.beginPath(); for (const [x, y] of up) g.lineTo(x, y); g.stroke();
    g.restore();
  }
  g.fillStyle = c.line;
  const th = 0.042 * c.thick, open = smooth(room / 0.25);
  stroke(g, up, th * lerp(0.95, 1.15, open), lerp(0.35, 0.6, open));
  if (seen > 0) { g.globalAlpha = seen; stroke(g, low, th * 0.8, lerp(0.35, 0.6, open)); g.globalAlpha = 1; }
}

/* ---------- ต่อเข้ากับริก ---------- */
const proto = VT.Rig.prototype, was = { prepare: proto.prepareMouth, pose: proto.poseMouth, shape: proto.shapeMouthPart, place: proto.placeMouth };
Object.assign(proto, {
  prepareMouth() {
    this.readyItem = null;
    const c = VT.readyOf(this.model.settings);
    if (!c.on) return was.prepare.call(this);
    const H = this.head, own = this.items.filter((it) => it.def.group === 'mouth' && it.layer.visible && it.layer.part !== 'tongue_out' && it.layer.part !== 'fang');
    const find = (...parts) => { for (const p of parts) { const it = own.find((o) => o.layer.part === p); if (it) return it; } };
    // ใช้ตำแหน่งปากที่วาดมา ถ้าไม่มีก็กะจากใบหน้า
    const ref = find('mp_line_upper', 'mp_lip_upper', 'mouth_smile_closed', 'mouth_frown_closed', 'mouth_grin', 'mp_line_lower', 'mouth_smile_open', 'mouth_o', 'mouth_frown_open', 'mouth_smile_wide', 'mouth_frown_wide') || own[0];
    const b = ref && VT.boundsOf([ref.layer]), W = Math.max(4, H.rx * 0.27 * c.size);
    const cx = (b ? b.x + b.w / 2 : H.cx) + c.x * H.r, cy = (b ? b.y + b.h * (/open|wide|_o$/.test(ref.layer.part) ? 0.25 : 0.5) : H.cy + H.ry * 0.5) + c.y * H.r;
    if (!canvas) { canvas = VT.layerCanvas(SIZE, SIZE); }
    drawn = '';
    const layer = { id: -310, name: '', part: 'mp_inside', canvas, x: cx - 2 * W, y: cy - 2 * W, w: 4 * W, h: 4 * W, dx: 0, dy: 0, scale: 1, depthAdj: 0, opacity: 1, visible: true, version: (canvas.turn = (canvas.turn || 0) + 1), live: true };
    const item = { layer, def: VT.PARTS.mp_inside, mesh: VT.buildMesh(layer), side: 'L', alpha: 1, virtual: true, ready: true };
    let at = ref ? this.items.indexOf(ref) + 1 : this.items.map((it) => it.layer.part).lastIndexOf('face') + 1;
    if (!ref) while (at > 0 && ['nose', 'blush'].includes(this.items[at]?.layer.part)) at++;
    if (!ref && !at) at = this.items.length;
    this.items.splice(at, 0, item);
    const face = this.items.filter((it) => it.layer.part === 'face' && it.layer.visible && it.layer.opacity > 0.5).sort((a, z) => z.layer.w * z.layer.h - a.layer.w * a.layer.h)[0];
    const jaw = face && VT.memoLast(face.layer, 'jaw', VT.layerSig(face.layer), () => VT.mouthProfile(face.layer)).bottom, inFace = jaw && cy < jaw(cx) - H.ry * 0.08;
    this.readyItem = item;
    this.mouthSet = { ready: true, cx, cy, W, span: W, endY: [cy, cy], chin: inFace ? (x) => jaw(x) - H.ry * 0.075 : null };
  },

  poseMouth(p) {
    was.pose.call(this, p);
    const item = this.readyItem;
    if (!item) return;
    const s = this.model.settings, c = { ...VT.readyOf(s), noTongue: VT.tongueUse(s) === 'none' }, M = this.mouthSet, R = this.head.r;
    const all = this.mouthAt('all') || { x: 0, y: 0, w: 1, h: 1, d: 1, r: 0 }, T = this.mouthTilt;
    const open = clamp((p.mouthOpen - 0.03) / 0.97, 0, 1), o = smooth(p.mouthO) * clamp(p.mouthOpen / 0.12, 0, 1), grin = clamp(p.grin || 0, 0, 1);
    const form = clamp(p.mouthForm * s.mouthBend, -1, 1);
    const k = pose(lerp(form, 1, grin), open, o), tall = s.mouthHeight * all.h;
    const w = k[0] * all.w * (1 + 0.16 * grin), corner = k[1] - 0.06 * grin;
    const cat = clamp(Math.max(s.catMouth ? 1 : 0, p.mouthCat || 0), 0, 1) * (1 - o) * (1 - smooth(-form / 0.5)), deep = 0.3 * s.catCurve * cat, gap = clamp(s.catGap, 0.2, 0.8), loose = smooth(open / 0.35);
    const grow = smooth(open / 0.2), stretch = (v, n) => corner + (v - corner) * lerp(1, n, grow);
    let top = stretch(k[2], tall), bot = stretch(k[3], tall * all.d);
    const line = (t) => -VT.mouthLift(T, t) * w + deep * (0.5 - VT.mouthOmega(t, gap)), soft = (t) => -VT.mouthLift(T, t) * w + deep * (0.5 - lerp(VT.mouthOmega(t, gap), t ** 4, loose));
    // ปากแมว: ให้ขอบบนเป็นรูปแมวล้วน ไม่ซ้อนโค้งของยิ้ม
    const flat = 1 - 0.8 * cat, ox = all.x / M.W + T * 0.1 * w, oy = all.y / M.W;
    if (M.chin) for (const t of [0, 0.35, -0.35, 0.65, -0.65]) {
      const n = hump(t, k[6], k[7]), most = (M.chin(M.cx + (ox + t * w) * M.W) - M.cy) / M.W - oy - soft(t);
      if (corner + (bot - corner) * n > most) bot = Math.max(top + 0.04, corner + (most - corner) / n);
    }
    const upper = (t) => { t = clamp(t, -1, 1); return (corner + (top - corner) * hump(t, k[4], k[5])) * flat + line(t); };
    const lower = (t) => { t = clamp(t, -1, 1); return Math.max(upper(t), (corner + (bot - corner) * hump(t, k[6], k[7])) * lerp(flat, 1, loose) + soft(t)); };
    // ฟันกับลิ้นอยู่ลึกกว่าริมฝีปาก เลื่อนสวนนิดหน่อยตอนหันหน้า
    const look = [-clamp(p.angleX, -1, 1) * 0.05 * grow, clamp(p.angleY, -1, 1) * 0.025 * grow];
    let y0 = Infinity, y1 = -Infinity;
    for (let i = -12; i <= 12; i++) { const t = i / 12; y0 = Math.min(y0, upper(t)); y1 = Math.max(y1, lower(t)); }
    const pad = 0.06 * c.thick + 0.02, hw = w + pad, hh = (y1 - y0) / 2 + pad, mid = [0, (y0 + y1) / 2], frame = LADDER.find((f) => f >= Math.max(hw, hh)) || Math.max(hw, hh);
    const L = (this.ready = { w, upper, lower, cat, gap, look, mid, frame, hw, hh, ox, oy, r: all.r });
    const key = [w, corner, top, bot, ...k.slice(4), T, deep, gap, loose, flat, ...look].map((v) => v.toFixed(3)).join() + [c.teeth, c.tongue, c.inside, c.line, c.white, c.thick, c.low, c.noTongue];
    if (key !== drawn) { drawn = key; paint(L, c); item.layer.version = canvas.turn = (canvas.turn || 0) + 1; }
  },

  shapeMouthPart(item) {
    if (!this.readyItem) return was.shape.call(this, item);
    if (!item.ready) { item.alpha = 0; return; }
    item.alpha = 1;
    const L = this.ready, M = this.mouthSet, P = item.mesh.pos, uv = item.mesh.uv, c = Math.cos(L.r), q = Math.sin(L.r);
    for (let i = 0; i < P.length; i += 2) {
      const x = (uv[i] * 2 - 1) * L.frame * M.W, y = (uv[i + 1] * 2 - 1) * L.frame * M.W;
      P[i] = M.cx + (L.ox + L.mid[0]) * M.W + x * c - y * q;
      P[i + 1] = M.cy + (L.oy + L.mid[1]) * M.W + x * q + y * c;
    }
    item.tight = (i) => Math.abs(uv[i] * 2 - 1) * L.frame <= L.hw * 1.02 && Math.abs(uv[i + 1] * 2 - 1) * L.frame <= L.hh + L.frame / item.mesh.rows;
  },

  placeMouth(item, mouth) { if (!this.readyItem) was.place.call(this, item, mouth); },
});

/* ---------- เลือกแบบปาก: แท็บใช้งาน และหมวดปากในแท็บชิ้นส่วน ---------- */
const KINDS = [['ready', 'สำเร็จรูป', () => 'ไม่ต้องวาด'], ['pics', 'แบบภาพ', (n) => (n.pics ? `มี ${n.pics} ภาพ` : 'ยังไม่มีภาพ')], ['split', 'แบบแยกส่วน', (n) => (n.split ? `มี ${n.split} ชิ้น` : 'ยังไม่มีชิ้น')]];
// แบบที่ผู้ใช้ต้องการ อาจยังไม่มีชิ้นให้ใช้
VT.mouthWant = (m) => (m.settings.ready?.on ? 'ready' : m.settings.mouthKind || VT.mouthKindOf(m));
VT.mouthPick = () => {
  const app = VT.app, el = app.el, m = app.model; if (!m) return;
  const n = VT.mouthParts(m), want = VT.mouthWant(m), now = VT.mouthKindOf(m), name = (k) => KINDS.find((v) => v[0] === k)?.[1];
  const choose = (k) => { const s = m.settings; s.ready = { ...VT.readyOf(s), on: k === 'ready' }; if (k !== 'ready') s.mouthKind = k; app.changed(); app.rebuild(); app.renderSettings(); if (app.tab === 'parts') app.renderLists(); app.status(`ใช้ปาก${name(k) === 'สำเร็จรูป' ? 'สำเร็จรูป' : name(k)}`, 2500); };
  for (const spot of document.querySelectorAll('.mouth-kind')) {
    const cards = el('div', { className: 'kinds' }, ...KINDS.map(([k, t, sub]) => { const b = el('button', { type: 'button', className: k === want ? 'on' : '', onclick: () => choose(k) }, el('strong', { textContent: t }), el('small', { textContent: sub(n) })); b.setAttribute('aria-pressed', k === want); return b; }));
    const lack = want === 'pics' ? !n.pics : want === 'split' && !n.usable, both = (n.pics > 0) + (n.split > 0) + (want === 'ready') > 1;
    const say = lack ? `${want === 'split' && n.split ? 'ยังขาดเส้นปากหรือริมฝีปาก' : 'ยังไม่มีชิ้นของแบบนี้'} กำหนดได้ในแท็บชิ้นส่วน หมวดปาก${now ? ` ตอนนี้ใช้${name(now)}ไปก่อน` : ''}` : both ? 'ปากแบบอื่นซ่อนไว้ ไม่ได้ลบ กดสลับกลับได้' : '';
    spot.replaceChildren(el('h3', { textContent: 'ใช้ปากแบบไหน' }), cards, ...(say ? [el('p', { className: 'hint', textContent: say })] : []));
  }
};

/* ---------- ตัวเลือกในแท็บใช้งาน ---------- */
const TEETH = [['flat', 'เรียบ'], ['fang', 'มีเขี้ยว'], ['shark', 'ฉลาม']];
VT.readyMouth = {
  render() {
    const app = VT.app, el = app.el, box = document.querySelector('#readyBox'), s = app.model?.settings;
    if (!s) return;
    const c = VT.readyOf(s), put = (v) => { s.ready = { ...c, ...s.ready, ...v }; app.changed(); };
    VT.mouthPick();
    const rows = [];
    if (c.on) {
      const chips = el('div', { className: 'chips' }, el('span', { className: 'hint', textContent: 'ฟัน' }), ...TEETH.map(([k, t]) => el('button', { textContent: t, className: k === c.teeth ? 'on' : '', onclick: () => { put({ teeth: k }); this.render(); } })));
      const color = (label, key) => { const i = el('input', { type: 'color', value: c[key], oninput: () => put({ [key]: i.value }) }); i.setAttribute('aria-label', label); return el('label', { className: 'tone' }, i, el('span', { textContent: label })); };
      const slider = (label, key, min, max, move) => { const i = el('input', { type: 'range', min, max, step: 0.01 }); i.value = c[key]; i.oninput = () => { put({ [key]: +i.value }); if (move) app.rebuildSoon(); }; return el('label', { className: 'slider' }, el('span', { textContent: label }), i); };
      rows.push(el('div', { className: 'ready' }, chips,
        el('div', { className: 'tones' }, color('ลิ้น', 'tongue'), color('ในปาก', 'inside'), color('เส้น', 'line'), color('ฟัน', 'white')),
        slider('ขนาดปาก', 'size', 0.5, 2, true), slider('เลื่อน ↔', 'x', -0.4, 0.4, true), slider('เลื่อน ↕', 'y', -0.4, 0.4, true), slider('เส้น บาง–หนา', 'thick', 0.3, 3), slider('ฟันล่างสูงแค่ไหน', 'low', 0, 2),
        el('button', { className: 'wide', textContent: 'คืนค่าเริ่มต้น', onclick: () => { s.ready = { ...VT.READY, on: true }; app.changed(); app.rebuild(); this.render(); } })));
    }
    box.replaceChildren(...rows);
  },
};
})();
