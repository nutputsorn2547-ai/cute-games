'use strict';
// ปากแบบแยกชิ้น: เส้นบน/ล่าง มุมปาก ริมฝีปาก ด้านในปาก ลิ้น ฟัน ฟันกราม
// วาดเส้นตรงมาชุดเดียว โปรแกรมดัดเป็นยิ้ม คว่ำ อ้า และตัวโอให้เอง
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// ปรับตำแหน่งปาก: settings.mouthAt[ทั้งปาก 'all' หรือชนิดชิ้น] = { x, y (เท่าของรัศมีหัว), w, h (เท่า), r (องศา), d (อ้าลงล่าง เท่า ใช้กับทั้งปาก) }
VT.MOUTH_AT = { x: 0, y: 0, w: 1, h: 1, r: 0, d: 1 };
VT.mouthAtWeight = (open, o = 0) => smooth(open / lerp(0.5, 0.35, o)); // ค่าตอนอ้า: ปากหุบ = ไม่มีผล ค่อย ๆ มีผลเต็มที่เมื่ออ้าครึ่งหนึ่ง
// ปากเอียงยกมุมเดียว: ระยะที่ยกขึ้น ณ ตำแหน่ง t (-1 = มุมซ้าย, 1 = มุมขวา) มุมที่ยิ้มงอนขึ้นมากกว่า อีกมุมแค่ลดลงนิดเดียว
const lift = (T, t) => { const up = Math.max(0, t * Math.sign(T)); return T * 0.16 * t + Math.abs(T) * 0.3 * up * up; };
const liftSlope = (T, t) => T * 0.16 + T * 0.6 * Math.max(0, t * Math.sign(T));
// ปากแมว (ω): โค้งสองลูกต่อกันตรงกลาง ค่า 1 = ยอดกลางและมุมปาก, 0 = ก้นโค้ง · g = ก้นโค้งห่างจากกลางแค่ไหน
const omega = (t, g) => { const u = Math.min(1, Math.abs(t)); return 1 - Math.sin((Math.PI / 2) * (u < g ? u / g : (1 - u) / (1 - g))); };
const INNER = ['mp_molar_upper', 'mp_molar_lower', 'mp_tongue', 'mp_teeth_upper', 'mp_teeth_lower'];

// แนวบน กลาง ล่าง ของภาพในแต่ละช่วงแนวนอน (พิกัดเอกสาร)
function profile(layer) {
  const N = 40, w = layer.canvas.width, h = layer.canvas.height, box = VT.boundsOf([layer]);
  const d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const top = new Array(N).fill(null), bottom = new Array(N).fill(null), sum = new Array(N).fill(0), n = new Array(N).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = d[(y * w + x) * 4 + 3];
    if (a < 90) continue;
    const q = VT.layerPoint(layer, (x + 0.5) / w, (y + 0.5) / h), i = clamp(Math.floor(((q.x - box.x) / box.w) * N), 0, N - 1);
    if (top[i] === null || q.y < top[i]) top[i] = q.y;
    if (bottom[i] === null || q.y > bottom[i]) bottom[i] = q.y;
    sum[i] += q.y * a; n[i] += a;
  }
  const mid = sum.map((v, i) => (n[i] ? v / n[i] : null));
  const curve = (raw) => {
    const known = raw.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
    if (!known.length) return () => box.y + box.h / 2;
    const full = raw.map((v, i) => v ?? raw[known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]);
    const even = full.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 2); k <= Math.min(N - 1, i + 2); k++) { s += full[k]; c++; } return s / c; });
    return (x) => { const f = clamp(((x - box.x) / box.w) * N - 0.5, 0, N - 1), i = Math.min(Math.floor(f), N - 2); return lerp(even[i], even[i + 1], f - i); };
  };
  return { box, cx: box.x + box.w / 2, top: curve(top), bottom: curve(bottom), mid: curve(mid) };
}

// ปากมี 3 แบบ: ready สำเร็จรูป · pics ภาพเต็มรูป · split แยกส่วน · ผู้ใช้เลือกที่ settings.mouthKind ไม่ได้เลือก = ดูจากชิ้นที่มี
const KEY_PART = /^mp_(line|lip)_/;
VT.mouthParts = (model) => { const L = model.layers.filter((l) => l.visible), pics = L.filter((l) => /^mouth_/.test(l.part)).length, split = L.filter((l) => l.part.startsWith('mp_')).length; return { pics, split, usable: L.some((l) => KEY_PART.test(l.part)) }; };
VT.mouthKindOf = (model) => {
  const s = model.settings; if (s.ready?.on) return 'ready';
  const n = VT.mouthParts(model); // แบบที่เลือกไม่มีชิ้นให้ใช้: ใช้แบบที่มีไปก่อน
  if (s.mouthKind === 'pics' && n.pics) return 'pics';
  return n.usable ? 'split' : n.pics ? 'pics' : '';
};
Object.assign(VT, { mouthProfile: profile, mouthLift: lift, mouthOmega: omega });

Object.assign(VT.Rig.prototype, {
  prepareMouth() {
    this.mouthSet = null;
    this.mouthKind = VT.mouthKindOf(this.model);
    if (this.mouthKind !== 'split') return;
    const all = this.items.filter((it) => it.layer.part.startsWith('mp_') && it.layer.visible);
    const of = (part) => all.filter((it) => it.layer.part === part);
    if (!['mp_line_upper', 'mp_line_lower', 'mp_lip_upper', 'mp_lip_lower'].some((p) => of(p).length)) return;
    for (const it of all) it.shape = profile(it.layer);
    const first = (part) => of(part)[0]?.shape;
    const up = first('mp_line_upper'), low = first('mp_line_lower'), lipU = first('mp_lip_upper'), lipL = first('mp_lip_lower');
    const main = up || lipU || low || lipL, cx = main.cx, W = Math.max(4, main.box.w / 2);
    const restU = up ? up.mid : lipU ? lipU.bottom : (x) => (low ? low.mid(x) : lipL.top(x));
    const wide = (s) => s && s.box.w > W * 1.65;
    const restL = low && wide(low) ? low.mid : lipL ? lipL.top : restU;
    // วาดเส้นบน-ล่างห่างกันมา (ท่าอ้าปาก): ตอนหุบให้มาเจอกันใกล้เส้นบน
    const cy = restU(cx) + clamp(restL(cx) - restU(cx), 0, W * 2) * 0.3;

    // ไม่ได้วาดด้านในปากมา: เติมสีให้
    if (!of('mp_inside').length) {
      const canvas = VT.makeCanvas(16, 16), g = canvas.getContext('2d');
      g.fillStyle = '#7b2a2f';
      g.fillRect(0, 0, 16, 16);
      const layer = { id: -300, name: '', part: 'mp_inside', canvas, x: cx - W, y: cy, w: 2 * W, h: 2 * W, dx: 0, dy: 0, scale: 1, depthAdj: 0, opacity: 1, visible: true, version: 0 };
      const item = { layer, def: VT.PARTS.mp_inside, mesh: VT.buildMesh(layer), side: 'L', alpha: 0, virtual: true, shape: profile(layer) };
      this.items.splice(Math.min(...all.map((it) => this.items.indexOf(it))), 0, item);
      all.push(item);
    }
    const inside = of('mp_inside')[0] || all.at(-1), hole = inside.shape;

    // ลำดับวาด: ด้านในปาก → ลิ้น/ฟัน → ริมฝีปาก → เส้นและมุมปาก (ในกลุ่มเดียวกันคงลำดับของผู้ใช้)
    const rank = (it) => (it.layer.part === 'mp_inside' ? 0 : INNER.includes(it.layer.part) ? 1 : it.layer.part.startsWith('mp_lip') ? 2 : 3);
    const slots = this.items.map((it, i) => (all.includes(it) ? i : -1)).filter((i) => i >= 0);
    const sorted = slots.map((i) => this.items[i]).sort((a, b) => rank(a) - rank(b));
    slots.forEach((at, i) => (this.items[at] = sorted[i]));

    const span = clamp(inside.virtual ? W * 1.15 : hole.box.h, W * 0.5, W * 2);
    for (const it of all) {
      const part = it.layer.part, B = it.mesh.base, s = it.shape, n = B.length / 2;
      const a = (it.along = new Float32Array(n)), b = (it.off = new Float32Array(n));
      // ชิ้นที่ยาวเกือบเต็มปากให้ปลายตรงมุมปากพอดี ชิ้นสั้นคงสัดส่วนที่วาด
      const line = part.startsWith('mp_line'), fit = part === 'mp_inside' || (line && wide(s));
      const mid = fit ? s.cx : cx, half = fit ? s.box.w / 2 : W;
      const gap = line && !fit && part === 'mp_line_lower' ? clamp(s.mid(s.cx) - restU(cx), 0, W * 0.8) : 0;
      for (let i = 0; i < n; i++) {
        const x = B[i * 2], y = B[i * 2 + 1];
        a[i] = (x - mid) / half;
        if (line) b[i] = y - s.mid(x) + gap;
        else if (part === 'mp_lip_upper') b[i] = y - (up ? up.mid(x) : s.bottom(x));
        else if (part === 'mp_lip_lower') b[i] = y - (low && wide(low) ? low.mid(x) : s.top(x));
        else if (part === 'mp_inside') { const t = s.top(x), h = Math.max(s.bottom(x) - t, s.box.h * 0.12); b[i] = clamp((y - t) / h, -0.25, 1.25); }
      }
      if (part === 'mp_teeth_upper' || part === 'mp_molar_upper') it.gap = inside.virtual ? 0 : clamp(s.box.y - hole.top(cx), -s.box.h * 0.6, span * 0.3);
      if (part === 'mp_teeth_lower' || part === 'mp_molar_lower' || part === 'mp_tongue') it.gap = inside.virtual ? 0 : clamp(hole.bottom(cx) - (s.box.y + s.box.h), -s.box.h * 0.6, span * 0.3);
      if (INNER.includes(part)) it.clipTo = inside.layer.id;
    }
    // ขอบคางของใบหน้า: ปากอ้าได้ไม่เกินนี้ และไม่วาดล้ำออกนอกหน้า
    const faces = this.items.filter((it) => it.layer.part === 'face' && it.layer.visible && it.layer.opacity > 0.5).sort((a, b) => b.layer.w * b.layer.h - a.layer.w * a.layer.h);
    // ตัวที่ใช้ครอบตัดต้องมีสีเต็มตรงปากจริง ถ้าเป็นเลเยอร์เส้นขอบหน้าหรือเงา ปากจะหายทั้งปาก · ไม่มีชิ้นไหนเต็มเลย = ไม่ครอบ
    const solid = (l, x, y) => { const q = VT.layerUV(l, x, y), c = l.canvas, i = Math.floor(q.u * c.width), j = Math.floor(q.v * c.height); return i >= 0 && j >= 0 && i < c.width && j < c.height && c.getContext('2d').getImageData(i, j, 1, 1).data[3] > 215; };
    const skin = faces.find((it) => [-0.8, 0, 0.8].every((u) => [0, 0.35].every((v) => solid(it.layer, cx + u * W, cy + v * W)))), face = skin || faces[0];
    const jaw = face && VT.memoLast(face.layer, 'jaw', VT.layerSig(face.layer), () => profile(face.layer)).bottom, inFace = jaw && cy < jaw(cx) - this.head.ry * 0.08;
    if (inFace && skin) for (const it of all) if (!INNER.includes(it.layer.part)) it.clipTo = skin.layer.id;
    this.mouthSet = { cx, cy, W, span, endY: [restU(cx - W), restU(cx + W)], chin: inFace ? (x) => jaw(x) - this.head.ry * 0.075 : null };
  },

  // เส้นขอบปากของเฟรมนี้
  poseMouth(p) {
    const M = this.mouthSet, s = this.model.settings;
    // ค่าที่ผู้ใช้ปรับไว้ คูณตามที่ปากอ้าอยู่
    // ปากโอมีค่าของตัวเอง ('o:' นำหน้า) ถ้ายังไม่ได้ปรับให้ใช้ค่าเดียวกับปากปกติ
    const oh = smooth(p.mouthO) * clamp(p.mouthOpen / 0.12, 0, 1), k = VT.mouthAtWeight(p.mouthOpen, oh), R = this.head.r;
    // 'g:' = ทุกตอนพร้อมกัน · 'c:' = ตอนปิดปาก · ไม่มีคำนำหน้า = ตอนอ้า · 'o:' = ปากโอ
    const at = (key) => {
      const S = s.mouthAt, a = S?.[key], b = S?.['o:' + key], c = S?.['c:' + key], g = S?.['g:' + key];
      if (!g && (!c || k >= 0.999) && ((!a && !(b && oh > 0)) || k <= 0.001)) return null;
      const D = VT.MOUTH_AT, mix = (n) => { const u = a?.[n] ?? D[n], v = b ? lerp(u, b[n] ?? D[n], oh) : u; return lerp(c?.[n] ?? D[n], v, k); }, sum = (n) => mix(n) + (g?.[n] ?? 0), size = (n) => mix(n) * (g?.[n] ?? 1);
      return { x: sum('x') * R, y: sum('y') * R, w: size('w'), h: size('h'), d: size('d'), r: (sum('r') * Math.PI) / 180 };
    };
    this.mouthNow = null;
    this.mouthAt = at;
    this.mouthTilt = clamp(p.mouthTilt || 0, -1, 1) * s.mouthTilt;
    if (!M) return;
    const T = this.mouthTilt, all = at('all') || { x: 0, y: 0, w: 1, h: 1, d: 1 }, cx = M.cx + all.x + T * M.W * 0.1, cy = M.cy + all.y;
    const v = smooth((p.mouthOpen - 0.03) / 0.97) * 0.6 + clamp((p.mouthOpen - 0.03) / 0.97, 0, 1) * 0.4;
    const o = smooth(p.mouthO) * clamp(p.mouthOpen / 0.12, 0, 1), f = clamp(p.mouthForm, -1, 1) * (1 - o);
    let h = v * M.span * s.mouthHeight * all.h * (1 + 0.15 * o);
    const grin = p.grin || 0;
    const w = M.W * (1 + 0.1 * Math.max(0, f) + 0.28 * grin) * (1 - 0.1 * v * (1 - Math.max(0, f))) * (1 - 0.52 * o) * all.w;
    // ปากแมวหายไปตอนคว่ำหรือทำปากโอ
    const cat = clamp(Math.max(s.catMouth ? 1 : 0, p.mouthCat || 0), 0, 1) * (1 - o) * (1 - smooth(-f / 0.5));
    const deep = M.W * 0.36 * s.catCurve * cat, gap = clamp(s.catGap, 0.2, 0.8);
    const bend = M.W * 0.42 * s.mouthBend * (f + 0.25 * grin) * (1 - 0.75 * cat);
    const share = lerp(lerp(f > 0 ? lerp(0.22, 0.08, f) : lerp(0.22, 0.42, -f), 0.42, o), 0.04, cat);
    const plain = (t) => cy + bend * (0.5 - t * t) - lift(T, t) * M.W;
    const rest = deep ? (t) => plain(t) + deep * (0.5 - omega(t, gap)) : plain;
    // ตอนอ้า ปากบนยังเป็นรูปแมว ส่วนปากล่างคลายเป็นโค้งเดียว
    const loose = smooth(v / 0.35), under = deep ? (t) => plain(t) + deep * (0.5 - lerp(omega(t, gap), t ** 4, loose)) : rest;
    const round = (t) => (1 - t * t) ** lerp(0.85, 0.55, Math.max(o, v * 0.35));
    if (M.chin) for (const t of [0, 0.35, -0.35, 0.65, -0.65]) h = Math.min(h, Math.max(M.span * 0.12 * v, (M.chin(cx + t * w) - under(t)) / ((1 - share) * all.d * round(t))));
    this.lips = {
      v, h: h * (share + (1 - share) * all.d), w, o, bend, cx, T, cat, sink: deep * 0.4,
      upper: (t) => { t = clamp(t, -1, 1); return rest(t) - h * share * round(t); },
      lower: (t) => { t = clamp(t, -1, 1); return under(t) + h * (1 - share) * all.d * round(t); },
      tilt: Math.atan2(-2 * bend - (deep * Math.PI * 0.35) / (1 - gap), w), // ความชันของเส้นที่มุมปาก
    };
  },

  // เลื่อน ย่อขยาย หมุน ทีละชิ้นและทั้งปาก หลังดัดรูปปากเสร็จ
  placeMouth(item, mouth) {
    if (this.rawMouth || item.alpha <= 0) return;
    const P = item.mesh.pos, L = this.mouthSet && this.lips;
    const turn = (a, cx, cy) => {
      const c = Math.cos(a.r), q = Math.sin(a.r);
      for (let i = 0; i < P.length; i += 2) {
        const x = (P[i] - cx) * a.w, y = (P[i + 1] - cy) * a.h;
        P[i] = cx + a.x + x * c - y * q; P[i + 1] = cy + a.y + x * q + y * c;
      }
    };
    const main = L ? null : this.mouthNow || (this.items.find((it) => it.layer.part === mouth) || item).mesh;
    if (main && this.mouthTilt) {
      const cx = (main.x0 + main.x1) / 2, half = Math.max(1, (main.x1 - main.x0) / 2), T = this.mouthTilt;
      for (let i = 0; i < P.length; i += 2) { P[i + 1] -= lift(T, clamp((P[i] - cx) / half, -1.3, 1.3)) * half; P[i] += T * half * 0.1; }
    }
    const own = this.mouthAt(item.layer.part), all = this.mouthAt('all');
    if (own) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      turn(own, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    if (!all) return;
    // ปากแยกชิ้น: ตำแหน่งและขนาดคิดไปแล้วใน poseMouth (ฟันกับลิ้นจึงขนาดเท่าเดิม และปากไม่เลยคาง) เหลือแค่หมุน
    if (L) { if (all.r) turn({ x: 0, y: 0, w: 1, h: 1, r: all.r }, L.cx, (L.upper(0) + L.lower(0)) / 2); return; }
    // ภาพปากเต็มรูป: ยืดหดเฉพาะส่วนใต้แนวปากบน
    const top = main.y0 + (main.y1 - main.y0) * 0.25;
    if (all.d !== 1) for (let i = 1; i < P.length; i += 2) if (P[i] > top) P[i] = top + (P[i] - top) * all.d;
    turn(all, (main.x0 + main.x1) / 2, (main.y0 + main.y1) / 2);
  },

  shapeMouthPart(item) {
    const M = this.mouthSet, part = item.layer.part, P = item.mesh.pos;
    // ตอนจัดเลเยอร์/วาด ให้เห็นภาพตามที่วาดมา
    if (this.rawMouth) { item.alpha = item.virtual ? 0 : 1; return; }
    item.alpha = 1;
    if (!M) { if (this.mouthKind === 'pics') item.alpha = 0; return; } // ใช้ปากแบบภาพ: ชิ้นแยกส่วนไม่แสดง
    if (!item.along) { item.alpha = 0; return; } // ชิ้นที่ซ่อนไว้ ไม่ได้เตรียมรูปปาก
    const L = this.lips, a = item.along, b = item.off, n = a.length, box = item.shape.box;
    if (part === 'mp_inside' || INNER.includes(part)) item.alpha = clamp(L.v / 0.03, 0, 1);
    if (part === 'mp_corner') {
      for (let i = 0; i < n; i++) {
        const side = P[i * 2] < M.cx ? -1 : 1, x0 = M.cx + side * M.W, y0 = M.endY[side < 0 ? 0 : 1];
        const r = side * L.tilt * 0.7 - Math.atan((liftSlope(L.T, side) * M.W) / L.w) * 0.7, c = Math.cos(r), s = Math.sin(r), dx = P[i * 2] - x0, dy = P[i * 2 + 1] - y0;
        P[i * 2] = L.cx + side * L.w + dx * c - dy * s;
        P[i * 2 + 1] = L.upper(side) + dx * s + dy * c;
      }
      return;
    }
    const thin = 1 - 0.18 * L.v;
    // ส่วนที่อยู่ใต้เส้นปากล่าง (สีผิว เงา) บีบให้หยุดก่อนถึงเส้นคาง ไม่ดันล้ำออกไป
    const below = (t, off) => {
      const y = L.lower(t);
      if (!M.chin || off <= 0) return y + off;
      const half = Math.max(1, M.chin(L.cx + t * L.w) - y) / 2;
      return y + (off <= half ? off : half + half * Math.tanh((off - half) / half));
    };
    for (let i = 0; i < n; i++) {
      const t = a[i], y = P[i * 2 + 1];
      P[i * 2] = L.cx + t * L.w;
      if (L.cat && part.startsWith('mp_line') && Math.abs(t) < 1) {
        // โค้งชัน: ขยายความหนาไปตามแนวตั้งฉากของเส้น เส้นจะหนาเท่ากันตลอด
        const edge = part === 'mp_line_upper' ? L.upper : L.lower, e = 0.02, k = Math.atan((edge(t + e) - edge(t - e)) / (2 * e * L.w)) * L.cat;
        P[i * 2] -= b[i] * Math.sin(k);
        P[i * 2 + 1] = edge(t) + b[i] * Math.cos(k);
      } else if (part === 'mp_line_upper') P[i * 2 + 1] = L.upper(t) + b[i];
      else if (part === 'mp_line_lower') P[i * 2 + 1] = below(t, b[i]);
      else if (part === 'mp_lip_upper') P[i * 2 + 1] = L.upper(t) + b[i] * thin;
      else if (part === 'mp_lip_lower') P[i * 2 + 1] = below(t, b[i] * thin);
      else if (part === 'mp_inside') P[i * 2 + 1] = lerp(L.upper(t), L.lower(t), b[i]);
      else {
        // ฟันบนติดขอบบน ฟันล่างและลิ้นติดขอบล่าง โค้งตามขอบปากบางส่วน และเตี้ยลงเมื่อปากแคบ
        const upper = part.endsWith('_upper'), tongue = part === 'mp_tongue';
        // ขนาดคงเดิมเสมอ ปากแคบลงก็แค่โดนขอบปากบัง: เลื่อนหลบเข้าไปหลังริมฝีปากแทนการหด
        const show = L.h * (tongue ? 0.6 : 0.42), hide = Math.max(0, box.h + item.gap - show);
        const at = (upper ? L.upper(0) + L.sink : L.lower(0)) - L.bend * t * t * (tongue ? 0.2 : 0.6) - lift(L.T, t) * M.W * (tongue ? 0.5 : 1);
        P[i * 2] = L.cx + t * M.W;
        P[i * 2 + 1] = upper ? at + (y - box.y + item.gap) - hide : at - (box.y + box.h - y + item.gap) + hide;
      }
    }
  },
});
})();
