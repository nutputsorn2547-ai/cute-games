'use strict';
// ริกอัตโนมัติ: mesh ต่อเลเยอร์ + การหันหัว + กระดูกร่างกาย + ฟิสิกแบบกำหนดจุด
(() => {
const VT = window.VT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const TILT = Math.PI / 4; // เอียงคอสุด 45 องศา
const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

VT.neutralParams = () => ({
  angleX: 0, angleY: 0, angleZ: 0, eyeL: 1, eyeR: 1, smileL: 0, smileR: 0,
  gazeX: 0, gazeY: 0, browL: 0, browR: 0, angry: 0, sad: 0, grin: 0,
  mouthOpen: 0, mouthForm: 1, mouthO: 0, mouthTilt: 0, mouthCat: 0, posX: 0, posY: 0,
  irisScale: 1, blush: 0, flap: 0, tongue: 0, tongueX: 0, tongueWag: 0, tongueRoll: 0, tongueCurl: 0, tongueTwist: 0, lean: 0, armLs: 0, armLe: 0, armLw: 0, curlL: 0, armRs: 0, armRe: 0, armRw: 0, curlR: 0, legL: 0, legR: 0,
});

/* ---------- เมทริกซ์ 2 มิติ [a b c d e f] ---------- */
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const move = (x, y) => [1, 0, 0, 1, x, y];
const rotAt = (p, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, -s, c, p.x - p.x * c + p.y * s, p.y - p.x * s - p.y * c];
};
const apply = (m, P) => {
  for (let i = 0; i < P.length; i += 2) {
    const x = P[i], y = P[i + 1];
    P[i] = m[0] * x + m[2] * y + m[4];
    P[i + 1] = m[1] * x + m[3] * y + m[5];
  }
};

/* ---------- ตำแหน่งเลเยอร์บนเอกสาร ---------- */
// u,v = สัดส่วนภายในกรอบเลเยอร์ (0..1) ↔ พิกัดเอกสาร
VT.layerPoint = (l, u, v) => {
  const x = (u - 0.5) * l.w * l.scale, y = (v - 0.5) * l.h * l.scale;
  const a = ((l.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: l.x + l.dx + l.w / 2 + x * c - y * s, y: l.y + l.dy + l.h / 2 + x * s + y * c };
};
VT.layerUV = (l, x, y) => {
  const px = x - l.x - l.dx - l.w / 2, py = y - l.y - l.dy - l.h / 2;
  const a = ((l.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { u: (px * c + py * s) / (l.w * l.scale) + 0.5, v: (py * c - px * s) / (l.h * l.scale) + 0.5 };
};
// วาดเลเยอร์ลงแคนวาส 2D ตามตำแหน่ง ขนาด และมุมหมุน
VT.drawLayer = (g, l) => {
  g.save();
  g.translate(l.x + l.dx + l.w / 2, l.y + l.dy + l.h / 2);
  g.rotate(((l.rot || 0) * Math.PI) / 180);
  g.drawImage(l.canvas, (-l.w * l.scale) / 2, (-l.h * l.scale) / 2, l.w * l.scale, l.h * l.scale);
  g.restore();
};

// จุดกึ่งกลางของพิกเซลในแถบแนวนอน [v0, v1] ของเลเยอร์
const bandCentre = (layer, v0, v1) => VT.memo(layer, `band${v0},${v1}`, () => findBandCentre(layer, v0, v1));
function findBandCentre(layer, v0, v1) {
  const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.w, layer.h).data;
  let sx = 0, n = 0;
  const y0 = Math.floor(v0 * (layer.h - 1)), y1 = Math.ceil(v1 * (layer.h - 1));
  for (let y = y0; y <= y1; y++) for (let x = 0; x < layer.w; x++) {
    const a = d[(y * layer.w + x) * 4 + 3];
    sx += a * x; n += a;
  }
  return n ? sx / n / Math.max(1, layer.w - 1) : 0.5;
}

// แบบเดียวกันแต่เป็นแถบแนวตั้ง [u0, u1]: สีอยู่สูงแค่ไหน
const columnCentre = (layer, u0, u1) => VT.memo(layer, `column${u0},${u1}`, () => {
  const { width: w, height: h } = layer.canvas, d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let sy = 0, n = 0;
  for (let x = Math.floor(u0 * (w - 1)); x <= Math.ceil(u1 * (w - 1)); x++) for (let y = 0; y < h; y++) { const a = d[(y * w + x) * 4 + 3]; sy += a * y; n += a; }
  return n ? sy / n / Math.max(1, h - 1) : 0.5;
});

// จุดฟิสิกเริ่มต้น (โคน → ปลาย) ที่ระบบเดาให้
VT.autoBones = function (layer, segments, cx = layer.x + layer.dx) {
  // ปีก: โคนอยู่ขอบด้านที่ติดตัว ไล่ออกไปตามแนวเนื้อปีกจนถึงปลาย
  if (layer.part === 'wing') {
    const right = layer.x + layer.dx + layer.w / 2 >= cx, out = [];
    for (let i = 0; i <= segments; i++) {
      const t = lerp(0.03, 0.97, i / segments), u = right ? t : 1 - t, half = 0.06;
      out.push({ u, v: columnCentre(layer, clamp(u - half, 0, 1), clamp(u + half, 0, 1)), w: 1 });
    }
    return out;
  }
  let root, tip;
  const part = layer.part;
  if (part === 'ahoge' || VT.physType(part) === 'ear' || part === 'tail') {
    root = { u: bandCentre(layer, 0.88, 1), v: VT.physType(part) === 'ear' ? 0.82 : 0.94 };
    tip = { u: bandCentre(layer, 0, 0.12), v: 0.02 };
  } else {
    if (part === 'cord') { // เชือก: จุดไล่ตามเส้นที่วาดจริง โค้งมาก็แกว่งตามโค้ง
      return Array.from({ length: segments + 1 }, (_, i) => { const v = lerp(0.02, 0.98, i / segments); return { u: bandCentre(layer, clamp(v - 0.03, 0, 1), clamp(v + 0.03, 0, 1)), v, w: 1 }; });
    }
    const t0 = part === 'coat' ? 0.3 : part === 'cloth_back' ? 0.4 : part === 'hair_front' ? 0.3 : part === 'hair_back' ? 0.35 : part === 'skirt' ? 0.08 : part === 'charm' ? 0.03 : 0.18;
    root = { u: part === 'charm' ? bandCentre(layer, 0, 0.06) : 0.5, v: t0 }; // ของห้อย: ห้อยจากจุดบนสุดของภาพ
    tip = { u: part === 'charm' ? bandCentre(layer, 0.94, 1) : 0.5, v: 1 };
  }
  const out = [];
  for (let i = 0; i <= segments; i++) out.push({ u: lerp(root.u, tip.u, i / segments), v: lerp(root.v, tip.v, i / segments), w: 1 });
  return out;
};

/* ---------- ข้อต่อร่างกาย ---------- */
const CHAIN = { waist: 'hips', chest: 'waist', shoulder: 'chest', upperarm: 'shoulder', forearm: 'upperarm', hand: 'forearm', thigh: 'hips', shin: 'thigh', foot: 'shin' };
VT.JOINT_NAMES = { waist: 'เอว', chest: 'อก', shoulder: 'ไหล่', upperarm: 'หัวไหล่', forearm: 'ข้อศอก', hand: 'ข้อมือ', thigh: 'สะโพก', shin: 'เข่า', foot: 'ข้อเท้า' };
const SIDED = ['shoulder', 'upperarm', 'forearm', 'hand', 'finger', 'thigh', 'shin', 'foot'];

// ชิ้นหลักของหูแต่ละข้าง: ชิ้นที่ผู้ใช้กำหนดจุดไว้ → พื้นหลัง → ขอบ → ผนังใน → หูแบบสำเร็จ → ขนปุย
VT.earLead = (model, side, cx = VT.headFrame(model).cx) => {
  const mine = model.layers.filter((l) => /^ear(_|$)/.test(l.part) && VT.sideOf(l, cx) === side);
  const find = (part) => mine.find((l) => l.part === part);
  return (mine.find((l) => l.part.startsWith('ear_') && l.bones) || find('ear_back') || find('ear_rim') || find('ear_inner') || find('ear') || find('ear_fluff'))?.id;
};

// ฝั่งจากชื่อ: L R left right คั่นด้วยช่องว่าง _ - . ( ) หรือติดท้ายคำเป็นตัวใหญ่ (EyeL, ขนตาR) · ไม่นับตัวอักษรในคำ เช่น bright, hair
function sideWord(text) {
  const thai = [/ซ้าย/.test(text), /ขวา/.test(text)];
  if (thai[0] !== thai[1]) return { side: thai[0] ? 'L' : 'R', thai: true };
  const has = (one, word) => new RegExp(`(^|[^a-z])(${one}|${word})(?![a-z])`, 'i').test(text)
    || new RegExp(`[a-z\\u0e00-\\u0e7f](${one.toUpperCase()}|${word[0].toUpperCase()}${word.slice(1)})(?![a-z])`).test(text) || new RegExp(`(^|[^a-z])${word}(?=[A-Z])`).test(text);
  const l = has('l', 'left'), r = has('r', 'right');
  return l !== r ? { side: l ? 'L' : 'R', thai: false } : null;
}
const named = (layer) => sideWord(layer.name) || (layer.path ? sideWord(layer.path) : null);
const onScreen = (layer, cx) => (layer.x + layer.dx + layer.w / 2 < cx ? 'L' : 'R');
// บางคนตั้ง L = ซ้ายของจอ บางคนตั้ง L = ซ้ายของตัวละคร (อยู่ขวาของจอ) ดูจากตำแหน่งจริงของชิ้นส่วนใหญ่
VT.nameFlip = false;
const byPlace = new WeakSet();
VT.readSides = (model, cx) => {
  let same = 0, other = 0;
  for (const l of model.layers) {
    const n = VT.PAIRED.includes(l.part) && Math.abs(l.x + l.dx + l.w / 2 - cx) > l.w * 0.15 ? named(l) : null;
    if (n && !n.thai) n.side === onScreen(l, cx) ? same++ : other++;
  }
  VT.nameFlip = other > same;
  // ก๊อปข้างหนึ่งไปพลิกแล้วลืมแก้ชื่อ (ชื่อ R ทั้งคู่แต่อยู่คนละฝั่ง): ชนิดนั้นดูจากตำแหน่งแทน
  for (const part of VT.PAIRED) {
    const set = model.layers.filter((l) => l.part === part && named(l)), many = (list) => new Set(list).size > 1;
    const wrong = set.length > 1 && !many(set.map((l) => named(l).side)) && many(set.map((l) => onScreen(l, cx)));
    for (const l of set) wrong ? byPlace.add(l) : byPlace.delete(l);
  }
};
// ในโปรแกรม L = ซ้ายของจอเสมอ
VT.sideOf = (layer, cx) => {
  // ตา คิ้ว หู อยู่ข้างใครข้างมันเสมอ ดูจากตำแหน่งแม่นกว่าชื่อ
  if (/^(eye|iris|lash|lid|brow|ear|blush)/.test(layer.part) && Math.abs(layer.x + layer.dx + layer.w / 2 - cx) > layer.w * 0.15) return onScreen(layer, cx);
  const n = byPlace.has(layer) ? null : named(layer);
  if (!n) return onScreen(layer, cx);
  return n.thai || !VT.nameFlip ? n.side : n.side === 'L' ? 'R' : 'L';
};

// ตำแหน่งข้อต่อ: เดาจากรูป ถ้าผู้ใช้ลากเองจะใช้ค่าที่ลาก
VT.joints = function (model) {
  const head = VT.headFrame(model), out = {};
  const groups = {};
  for (const l of model.layers) {
    const bone = (VT.PARTS[l.part] || {}).bone;
    if (!bone || bone === 'finger' || bone === 'hips' || VT.OUTER.includes(l.part)) continue; // ผ้าคลุมและผ้าฝั่งหลังไม่ใช่ตัวบอกข้อต่อ
    const key = SIDED.includes(bone) ? `${bone}_${VT.sideOf(l, head.cx)}` : bone;
    if (!groups[key] || l.w * l.h > groups[key].w * groups[key].h) groups[key] = l;
  }
  for (const [key, l] of Object.entries(groups)) {
    const [bone, side] = key.split('_');
    let p;
    if (bone === 'waist' || bone === 'chest') p = VT.layerPoint(l, 0.5, 0.92);
    else if (bone === 'shoulder') p = VT.layerPoint(l, side === 'L' ? 0.85 : 0.15, 0.5);
    else {
      const inset = clamp((Math.min(l.w, l.h) * 0.35) / l.h, 0.04, 0.25);
      p = VT.layerPoint(l, bandCentre(l, 0, inset), inset);
    }
    out[key] = model.settings.joints[key] || p;
  }
  return out;
};

/* ---------- mesh ---------- */
function buildMesh(layer, dense) {
  const soft = VT.isSoft(layer.part);
  // ขนตาแบ่งช่องถี่ ให้ขอบโค้งตามกันได้แนบ
  const fine = /^(lash|lid|mp_)/.test(layer.part);
  const cols = /^mp_(line|lip|inside)/.test(layer.part) ? 48 : fine ? clamp(Math.round(layer.w / 7), 12, 32) : clamp(Math.round(layer.w / 24), 6, soft ? 20 : 16);
  const rows = clamp(Math.round(layer.h / 24), 6, soft ? 32 : 16);
  if (dense) return grid(layer, clamp(Math.round(layer.w / 13), 8, 40), clamp(Math.round(layer.h / 13), 8, 48)); // ชิ้นที่ติดกาวใช้ช่องถี่ กาวจะแนบสนิท
  return grid(layer, cols, rows);
}
function grid(layer, cols, rows) {
  const n = (cols + 1) * (rows + 1);
  const base = new Float32Array(n * 2), pos = new Float32Array(n * 2), uv = new Float32Array(n * 2);
  const idx = new Uint16Array(cols * rows * 6);
  let i = 0;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++, i += 2) {
    uv[i] = c / cols; uv[i + 1] = r / rows;
    const p = VT.layerPoint(layer, uv[i], uv[i + 1]);
    base[i] = p.x; base[i + 1] = p.y;
  }
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
    idx.set([a, b, d, b, e, d], k); k += 6;
  }
  return { base, pos, uv, idx, cols, rows, x0: base[0], y0: base[1], x1: base[n * 2 - 2], y1: base[n * 2 - 1] };
}

// ผูกจุดบน mesh เข้ากับเส้นกระดูก (ผสมสองท่อนที่ใกล้สุด เส้นโค้งจะไม่ฉีก)
function bindBones(mesh, B) {
  const n = mesh.base.length / 2, segs = B.length - 1;
  const bind = new Array(n);
  for (let i = 0; i < n; i++) {
    const x = mesh.base[i * 2], y = mesh.base[i * 2 + 1];
    const near = [];
    for (let k = 0; k < segs; k++) {
      const dx = B[k + 1].x - B[k].x, dy = B[k + 1].y - B[k].y;
      const raw = ((x - B[k].x) * dx + (y - B[k].y) * dy) / (dx * dx + dy * dy || 1);
      const f = clamp(raw, 0, 1);
      const qx = B[k].x + dx * f, qy = B[k].y + dy * f;
      const d2 = (x - qx) ** 2 + (y - qy) ** 2;
      near.push({ k, f, ox: x - qx, oy: y - qy, behind: k === 0 && raw <= 0, w: 1 / (d2 * d2 + 1), d2 });
    }
    near.sort((a, b) => a.d2 - b.d2);
    const two = near.slice(0, 2);
    const total = two.reduce((s, t) => s + t.w, 0);
    two.forEach((t) => (t.w /= total));
    bind[i] = two;
  }
  return bind;
}

// ความสูงเฉลี่ยของเส้นขนตาในแต่ละคอลัมน์ (พิกัดเอกสาร)
const dome = (d2) => (d2 < 4 ? (1 - d2 / 4) ** 2 : 0);

// เป็น "ลายเส้น" ทึบหรือไม่ (สีฟุ้ง ๆ เช่น อายแชโดว์ เงาใต้ตา ไม่นับเป็นขอบขนตา)
const inkCache = new WeakMap();
function isInk(layer) {
  if (!inkCache.has(layer.canvas)) {
    const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.w, layer.h).data;
    let painted = 0, solid = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { painted++; if (d[i] > 220) solid++; }
    inkCache.set(layer.canvas, solid > painted * 0.5);
  }
  return inkCache.get(layer.canvas);
}
// ขนตาล่างมักวาดเส้นบางหรือแปรงนุ่ม ความทึบไม่ถึงเกณฑ์ข้างบน ดูความคมของเส้นแทน (เส้นมีขอบเยอะเมื่อเทียบกับเนื้อสี ส่วนเงาไล่สีแทบไม่มีขอบ)
const strokeCache = new WeakMap();
function isLowerInk(layer) {
  if (isInk(layer)) return true;
  if (!strokeCache.has(layer.canvas)) {
    const w = layer.canvas.width, h = layer.canvas.height, d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let edge = 0, sum = 0, x0 = w, x1 = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4 + 3, a = d[i];
      if (a > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      sum += a; edge += Math.hypot(d[i + 4] - a, d[i + w * 4] - a);
    }
    strokeCache.set(layer.canvas, sum > 0 && (edge / sum) * (x1 - x0) > 14);
  }
  return strokeCache.get(layer.canvas);
}
const inkOnly = (layers) => (layers.some(isInk) ? layers.filter(isInk) : layers);

// ขอบล่างของลายเส้น แบ่งเป็นช่องตามแนวนอน (ช่องว่างเติมจากข้าง ๆ แล้วเกลี่ยให้เรียบ)
function edgeOf(layers, e, minAlpha, fallback) {
  const N = 24;
  const raw = new Array(N).fill(null);
  for (const layer of layers) {
    const low = VT.memo(layer, `low${minAlpha}`, () => {
      const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.w, layer.h).data;
      return Int32Array.from({ length: Math.ceil(layer.w / 2) }, (_, k) => {
        let y = layer.h - 1;
        while (y >= 0 && d[(y * layer.w + k * 2) * 4 + 3] < minAlpha) y--;
        return y;
      });
    });
    for (let x = 0; x < layer.w; x += 2) {
      const y = low[x / 2];
      if (y < 0) continue;
      const q = VT.layerPoint(layer, (x + 0.5) / layer.w, (y + 1) / layer.h);
      const i = Math.round(((q.x - e.x) / e.w) * (N - 1));
      if (i >= 0 && i < N && (raw[i] === null || q.y > raw[i])) raw[i] = q.y;
    }
  }
  if (raw.every((v) => v === null)) raw.fill(fallback);
  return Object.assign(fillGaps(raw, 1), { x0: e.x, w: e.w });
}
function fillGaps(raw, radius) {
  const N = raw.length;
  for (let i = 1; i < N; i++) if (raw[i] === null) raw[i] = raw[i - 1];
  for (let i = N - 2; i >= 0; i--) if (raw[i] === null) raw[i] = raw[i + 1];
  return raw.map((_, i) => {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += raw[clamp(i + k, 0, N - 1)];
    return sum / (radius * 2 + 1);
  });
}
// ช่องตา = ตาขาวส่วนที่ยังมองเห็น ขอบบนของช่องคือขอบล่างของขนตาบน ขอบล่างของช่องคือขอบบนของขนตาล่าง
const hasInk = (layer) => VT.memo(layer, 'ink', () => findInk(layer));
function findInk(layer) {
  const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.w, layer.h).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 60 && ++n > 20) return true;
  return false;
}
function openingOf(whites, uppers, lowers) {
  if (!whites.length) return null;
  return VT.memoLast(whites[0], 'open', [whites, uppers, lowers].map((a) => a.map(VT.layerSig).join('|')).join('/'), () => findOpening(whites, uppers, lowers));
}
function findOpening(whites, uppers, lowers) {
  const b = VT.boundsOf([...whites, ...uppers, ...lowers]);
  const x0 = Math.floor(b.x), y0 = Math.floor(b.y), W = Math.ceil(b.w) + 1, H = Math.ceil(b.h) + 1;
  const mask = (layers) => {
    const c = VT.layerCanvas(W, H), g = c.getContext('2d');
    for (const l of layers) {
      const o = VT.layerPoint(l, 0, 0), px = VT.layerPoint(l, 1, 0), py = VT.layerPoint(l, 0, 1);
      g.setTransform((px.x - o.x) / l.w, (px.y - o.y) / l.w, (py.x - o.x) / l.h, (py.y - o.y) / l.h, o.x - x0, o.y - y0);
      g.drawImage(l.canvas, 0, 0, l.w, l.h);
    }
    const d = g.getImageData(0, 0, W, H).data;
    return (x, y) => d[(y * W + x) * 4 + 3] >= 128;
  };
  const white = mask(whites), up = mask(uppers), low = mask(lowers);
  const top = new Array(W).fill(null), bottom = new Array(W).fill(null);
  for (let x = 0; x < W; x++) {
    let first = -1, last = -1;
    for (let y = 0; y < H; y++) if (white(x, y) && !up(x, y) && !low(x, y)) { if (first < 0) first = y; last = y; }
    if (first < 0) continue;
    // จากกลางช่องตา ไล่ขึ้นหาขนตาบน ไล่ลงหาขนตาล่าง (ถ้าไม่มีขนตา ใช้ขอบตาขาว)
    const mid = (first + last) >> 1;
    let a = mid, z = mid;
    while (a >= 0 && !up(x, a)) a--;
    while (z < H && !low(x, z)) z++;
    top[x] = y0 + (a >= 0 ? a + 1 : first);
    bottom[x] = y0 + (z < H ? z : last + 1);
  }
  if (top.every((v) => v === null)) return null;
  const edge = (raw) => Object.assign(fillGaps(raw, 2), { x0, w: W - 1 });
  const box = VT.boundsOf(whites);
  if (top.some((v) => v !== null && (v < box.y - box.h * 0.5 || v > box.y + box.h))) return null;
  return { upper: edge(top), lower: edge(bottom) };
}
function edgeAt(edge, e, x) {
  const f = clamp((x - edge.x0) / edge.w, 0, 1) * (edge.length - 1);
  const k = Math.min(Math.floor(f), edge.length - 2);
  return lerp(edge[k], edge[k + 1], f - k);
}

const isLowerLash = (it, e) => it.layer.part === 'lash_lower' || it.layer.part === 'lid_lower' || (it.layer.part === 'lash' && (it.mesh.y0 + it.mesh.y1) / 2 > e.y + e.h * 0.68);

let blushCanvas = null;
VT.buildMesh = (layer) => buildMesh(layer);

VT.Rig = class {
  constructor(model) {
    this.model = model;
    this.chains = {};
    this.items = [];
    this.anchor = null;
    this.mouthLevel = 0;
    this.time = 0;
    this.rebuild();
  }

  rebuild() {
    const model = this.model;
    this.head = VT.headFrame(model);
    VT.readSides(model, this.head.cx);
    this.body = VT.boundsOf(model.layers.filter((l) => l.part === 'body')) || { x: 0, y: this.head.neckY, w: model.width, h: model.height - this.head.neckY };
    this.full = model.layers.some((l) => /^(torso_|thigh|shin|foot)/.test(l.part));
    this.joints = VT.joints(model);
    // จุดกลางสะโพก และปลายขาแต่ละข้าง (ข้อเท้า ถ้าไม่ได้แยกเท้าใช้ขอบล่างของขา)
    const legs = ['L', 'R'].map((side) => this.joints[`thigh_${side}`]).filter(Boolean), low = this.joints.waist;
    this.pelvis = legs.length ? { x: legs.reduce((n, q) => n + q.x, 0) / legs.length, y: legs[0].y } : low || { x: this.head.neckX, y: this.head.neckY };
    this.soles = {};
    for (const side of ['L', 'R']) {
      const leg = VT.boundsOf(model.layers.filter((l) => /^(thigh|shin)$/.test(l.part) && VT.sideOf(l, this.head.cx) === side));
      this.soles[side] = this.joints[`foot_${side}`] || (leg && { x: leg.x + leg.w / 2, y: leg.y + leg.h });
    }
    const sticky = new Set((model.settings.glues || []).flatMap((g) => [g.a, g.b]));
    this.items = model.layers.map((layer) => {
      const def = VT.PARTS[layer.part] || VT.PARTS.other;
      const mesh = buildMesh(layer, sticky.has(layer.key));
      const item = { layer, def, mesh, side: VT.sideOf(layer, this.head.cx), alpha: 1 };
      if (layer.part === 'wing') item.def = this.full ? { ...def, bone: 'chest' } : { ...def, group: 'body' };
      if (VT.OUTER.includes(layer.part)) {
        if (!this.full && (def.bone !== 'forearm' || !model.layers.some((l) => l.part === 'forearm'))) item.def = { ...def, group: 'body' };
        else if (layer.part === 'cloth_back' && this.joints.waist && (mesh.y0 + mesh.y1) / 2 > this.joints.waist.y) item.def = { ...def, bone: 'hips' };
      }
      if (VT.isSoft(layer.part)) this.setBones(item);
      if (def.bone === 'finger') item.pivot = VT.layerPoint(layer, bandCentre(layer, 0, 0.2), 0.12);
      return item;
    });
    this.prepareHands?.();
    this.prepareRods?.();
    this.joinEars();
    for (const it of this.items) if (VT.isHang(it.layer.part)) this.hangOn(it); else if (it.layer.part === 'deco') this.stickOn(it);
    const hair = this.items.filter((it) => /^(hair_|ahoge)/.test(it.layer.part));
    const mid = (l) => l.x + l.dx + l.w / 2;
    // ชนิดเดียวกันเรียงซ้ายไปขวาแล้วสลับทิศ (เช่น ผมข้างซ้ายกับขวาสวนกัน)
    for (const [type, first] of [['hair_front', 1], ['hair_side', 1], ['hair_ear', -1], ['hair_back', -1], ['ahoge', -1]]) {
      hair.filter((it) => it.layer.part === type).sort((a, b) => mid(a.layer) - mid(b.layer)).forEach((it, i) => (it.sway = i % 2 ? -first : first));
    }
    // กรอบตาแต่ละข้าง ใช้ตาขาวเป็นหลัก
    this.eyes = {};
    for (const side of ['L', 'R']) {
      const of = (parts) => VT.boundsOf(this.items.filter((it) => it.side === side && parts.includes(it.layer.part)).map((it) => it.layer));
      this.eyes[side] = of(['eyewhite']) || of(['iris', 'lash', 'lid_upper']) || of(['eye_closed', 'eye_smile']);
      const e = this.eyes[side];
      if (e) {
        const mine = (part) => model.layers.filter((l) => l.visible && l.part === part && VT.sideOf(l, this.head.cx) === side);
        const low = (l) => l.y + l.dy + l.h / 2 > e.y + e.h * 0.68;
        // เปลือกตาเป็นผิว ไม่ใช่ขอบช่องตา ใช้แทนขนตาเฉพาะไฟล์ที่ไม่มีขนตาแยกมา
        const lashes = mine('lash').length ? mine('lash') : mine('lid_upper');
        e.lidOnly = !mine('lash').length;
        e.bottom = edgeOf(mine('eyewhite'), e, 40, e.y + e.h);
        const upper = inkOnly(lashes.filter((l) => !low(l) && (l.w > e.w * 0.3 || l.h > e.h * 0.35)));
        const under = [...mine('lash_lower'), ...lashes.filter(low)], below = under.length ? under : mine('lid_lower'), lower = below.some(isLowerInk) ? below.filter(isLowerInk) : below;
        e.open = openingOf(mine('eyewhite'), upper, lower);
        // สีฟุ้งใต้ตา (เงา) อยู่กับที่ ไม่ดัดตามขนตา
        for (const it of this.items) if (it.side === side && (it.layer.part === 'lash' || it.layer.part === 'lash_lower')) it.soft = !(isLowerLash(it, e) ? isLowerInk : isInk)(it.layer); else if (it.side === side && it.layer.part === 'lid_lower') it.soft = true;
      }
    }
    // ให้ขนตาล่างวาดก่อนขนตาบน ตอนหลับตาขอบบนจะได้ซ่อนอยู่ข้างใต้
    for (const side of ['L', 'R']) {
      const e = this.eyes[side];
      if (!e) continue;
      const under = this.items.filter((it) => it.side === side && !it.layer.clip && it.layer.part !== 'lid_lower' && isLowerLash(it, e) && isLowerInk(it.layer));
      const upperInk = (o) => o.side === side && o.layer.part === 'lash' && !isLowerLash(o, e) && isInk(o.layer);
      const top = this.items.findIndex(upperInk);
      for (const it of under) {
        const at = this.items.indexOf(it);
        const first = this.items.findIndex(upperInk);
        if (top >= 0 && at > first) { this.items.splice(at, 1); this.items.splice(first, 0, it); }
      }
      // ขนตาล่างต้องอยู่หน้าตาขาวเสมอ ไม่งั้นครึ่งบนของเส้นหรือลายจะหายไปหลังตาขาว
      const inEye = (o) => o.side === side && ['eyewhite', 'eye_shade', 'iris'].includes(o.layer.part);
      for (const it of under) {
        const at = this.items.indexOf(it), white = this.items.findLastIndex((o) => o.side === side && o.layer.part === 'eyewhite');
        if (white > at) { const last = this.items.findLastIndex(inEye); this.items.splice(at, 1); this.items.splice(last, 0, it); }
      }
    }
    for (const it of this.items) {
      const e = it.layer.part === 'lash_strand' && this.eyes[it.side];
      if (!e) continue;
      const B = it.mesh.base, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
      const r = Array.from({ length: B.length / 2 }, (_, i) => Math.hypot((B[i * 2] - cx) / (e.w / 2), (B[i * 2 + 1] - cy) / (e.h / 2)));
      const lo = Math.min(...r), hi = Math.max(...r);
      it.tip = r.map((v) => ((v - lo) / (hi - lo || 1)) ** 2);
    }
    this.have = new Set(model.layers.filter((l) => l.visible).map((l) => l.part));
    this.prepareIris();
    this.prepareMouth();
    this.prepareTongue();
    this.prepareFang();
    this.prepareGlue();
    this.prepareShapes();
    for (const side of ['L', 'R']) {
      const e = this.eyes[side];
      if (!e) continue;
      e.drawn = new Set(model.layers.filter((l) => {
        if (!l.visible || l.opacity < 0.1 || (l.part !== 'eye_closed' && l.part !== 'eye_smile')) return false;
        const b = VT.boundsOf([l]);
        return b && b.x < e.x + e.w && b.x + b.w > e.x && b.y < e.y + e.h * 1.8 && b.y + b.h > e.y - e.h * 0.8 && hasInk(l);
      }).map((l) => l.part));
    }
    this.addBlush();
    this.prepareTwist();
    this.prepareBangs();
  }

  // แก้มแดงสำหรับอีโมท วาดเพิ่มเหนือใบหน้า (ไม่ได้เป็นเลเยอร์ของโมเดล)
  addBlush() {
    const eyes = ['L', 'R'].map((s) => this.eyes[s]).filter(Boolean);
    if (!eyes.length) return;
    const canvas = blushCanvas ||= VT.makeCanvas(128, 64), g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 128, 64);
    const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fill.addColorStop(0, 'rgba(255,80,110,0.75)');
    fill.addColorStop(1, 'rgba(255,80,110,0)');
    g.setTransform(1, 0, 0, 0.5, 0, 0);
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    const face = this.items.map((it) => it.layer.part).lastIndexOf('face');
    const at = face >= 0 ? face + 1 : Math.max(0, this.items.findIndex((it) => it.def.group === 'eye'));
    const made = eyes.map((e, i) => {
      const w = e.w * 1.15, h = e.h * 0.75;
      const layer = { id: -1 - i, name: '', canvas, x: e.x + e.w / 2 - w / 2, y: e.y + e.h * 1.45 - h / 2, w, h, dx: 0, dy: 0, scale: 1, depthAdj: 0, opacity: 1, visible: true, part: 'blush' };
      return { layer, def: VT.PARTS.blush, mesh: buildMesh(layer), side: VT.sideOf(layer, this.head.cx), alpha: 0, virtual: true };
    });
    this.items.splice(at, 0, ...made);
  }

  // โคนหน้าม้า: หาแนวขอบบนของหน้าม้า แล้วให้ช่วงใกล้ขอบจมลึกเข้าหากลางหัว พร้อมเงาไล่ที่โคน
  prepareBangs() {
    this.casts = [];
    this.bangBox = null;
    const fronts = this.items.filter((it) => it.layer.part === 'hair_front' && it.layer.visible);
    const box = VT.boundsOf(fronts.map((it) => it.layer));
    if (!box) return;
    this.bangBox = box;
    const pixels = (l) => l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data;
    const N = 48, raw = new Array(N).fill(null);
    for (const { layer: l } of fronts) {
      const w = l.canvas.width, h = l.canvas.height;
      const high = VT.memo(l, 'high', () => {
        const d = pixels(l);
        return Int32Array.from({ length: Math.ceil(w / 2) }, (_, k) => { let y = 0; while (y < h && d[(y * w + k * 2) * 4 + 3] < 128) y++; return y; });
      });
      for (let x = 0; x < w; x += 2) {
        const y = high[x / 2];
        if (y >= h) continue;
        const q = VT.layerPoint(l, x / w, y / h), i = clamp(Math.round(((q.x - box.x) / box.w) * (N - 1)), 0, N - 1);
        if (raw[i] === null || q.y < raw[i]) raw[i] = q.y;
      }
    }
    if (raw.every((v) => v === null)) return;
    const edge = Object.assign(fillGaps(raw, 2), { x0: box.x, w: box.w });
    const near = (x, y, span) => { const t = clamp(1 - (y - edgeAt(edge, null, x)) / span, 0, 1); return t * t * (3 - 2 * t); };
    // หน้าม้าโค้งหุ้มหน้าผาก: ตรงกลางโป่งออกมา โคนกับปลายแนบกลับ ด้านข้างโอบไปด้านหลัง
    const midX = box.x + box.w / 2;
    const bulge = (x, y) => {
      const u = (x - midX) / (box.w / 2), t = clamp((y - edgeAt(edge, null, x)) / (box.h * 0.85), 0, 1);
      const f = 1 - 1.5 * u * u;
      return f > 0 ? 0.42 * f * Math.sin(Math.PI * t) ** 0.8 : 0.16 * f;
    };
    // เงาใช้ขอบที่เกลี่ยเรียบกว่า จะได้ฟุ้งเนียน ไม่เป็นขีดตามปอยผม
    const calm = Object.assign(fillGaps([...edge], 6), { x0: box.x, w: box.w });
    const soft = (x, y, span) => { const t = clamp(1 - (y - edgeAt(calm, null, x)) / span, 0, 1); return t * t * (3 - 2 * t); };
    // ปอยกลางและกิ๊บที่อยู่บนหน้าม้าต้องจมตามกัน ไม่งั้นจะหลุดจากกัน (ผมชี้ที่ตั้งพ้นหัวไม่นับ)
    const onBangs = (it) => {
      const m = it.mesh, cx = (m.x0 + m.x1) / 2, cy = (m.y0 + m.y1) / 2;
      return cx > box.x && cx < box.x + box.w && cy < box.y + box.h && cy > edgeAt(edge, null, cx) + box.h * 0.08;
    };
    const shaded = [];
    for (const it of this.items) {
      const part = it.layer.part, B = it.mesh.base;
      const hair = part === 'hair_front' || (part === 'ahoge' && onBangs(it));
      if (!hair && part !== 'face' && !(part === 'accessory' && onBangs(it))) continue;
      it.root = Float32Array.from({ length: B.length / 2 }, (_, i) => {
        const u = clamp((B[i * 2] - midX) / (box.w / 2), -1, 1); // ริมสองข้างจมน้อยกว่ากลาง ไม่ให้เกิดช่องโหว่ตอนหันสุด
        return near(B[i * 2], B[i * 2 + 1], box.h * 0.55) * (1 - 0.6 * u * u);
      });
      if (part !== 'face') it.bulge = Float32Array.from({ length: B.length / 2 }, (_, i) => bulge(B[i * 2], B[i * 2 + 1]));
      if (part === 'ahoge') {
        // หงอน: ติดอยู่แค่โคน ที่เหลือดีดลอยขึ้นจากหน้าม้า
        const base = this.tuftRoot(it), size = it.mesh.y1 - it.mesh.y0;
        it.tuft = Float32Array.from({ length: B.length / 2 }, (_, i) => Math.hypot(B[i * 2] - base.x, B[i * 2 + 1] - base.y) / size);
        const free = (r) => { const t = clamp(r / 0.45, 0, 1); return t * t * (3 - 2 * t); };
        it.free = it.tuft.map(free);
        it.tuftBase = base; it.tuftSize = size;
        it.root = it.root.map((v, i) => v * (1 - it.free[i]));
      }
      // กิ๊บเป็นของแข็ง ขยับทั้งชิ้นเท่ากัน ไม่บิดตามผม
      if (part === 'accessory') for (const a of [it.root, it.bulge]) a.fill(a.reduce((m, v) => m + v, 0) / a.length);
      if (hair && it.layer.visible) shaded.push(it);
    }
    // สีเงา: สีผมหลังช่วงบน ถ้าไม่มีใช้สีหน้าม้าเข้มลง
    const mean = (l, part) => VT.memo(l, `mean${part}`, () => {
      const d = pixels(l), n = Math.floor(l.canvas.height * part) * l.canvas.width * 4, s = [0, 0, 0, 0];
      for (let i = 0; i < n; i += 16) if (d[i + 3] > 230) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; }
      return s[3] ? s.slice(0, 3).map((v) => v / s[3]) : null;
    });
    const front = mean(fronts.at(-1).layer, 1) || [120, 80, 50], light = (c) => c[0] + c[1] + c[2];
    const back = this.items.find((it) => it.layer.part === 'hair_back' && it.layer.visible);
    let ink = back && mean(back.layer, 0.12);
    if (!ink || light(ink) > light(front) * 0.8) ink = front.map((v) => v * 0.55);
    shaded.forEach((src, k) => {
      const l = src.layer, w = Math.ceil(l.canvas.width / 2), h = Math.ceil(l.canvas.height / 2);
      const canvas = VT.memoLast(l, 'shade', [VT.layerSig(l), box.x, box.y, box.w, box.h, calm, ink, src.tuft ? [src.tuftBase.x, src.tuftBase.y, src.tuftSize] : ''].join(), () => {
      const canvas = VT.layerCanvas(w, h), g = canvas.getContext('2d');
      g.drawImage(l.canvas, 0, 0, w, h);
      const img = g.getImageData(0, 0, w, h), d = img.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (!d[i + 3]) continue;
        const q = VT.layerPoint(l, x / w, y / h);
        // ด้านข้างที่โอบไปหลังหัวเข้มลงด้วย จะได้เห็นเป็นทรงโค้ง
        const u = Math.abs((q.x - midX) / (box.w / 2)), side = clamp((u - 0.45) / 0.55, 0, 1) ** 1.5 * 0.55;
        const root = src.tuft ? clamp(1 - Math.hypot(q.x - src.tuftBase.x, q.y - src.tuftBase.y) / (src.tuftSize * 0.4), 0, 1) ** 1.5 : soft(q.x, q.y, box.h * 0.5);
        d[i + 3] *= src.tuft ? root : 1 - (1 - root) * (1 - side);
        d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2];
      }
      g.putImageData(img, 0, 0);
      return canvas;
      });
      const layer = { ...l, id: -100 - k, name: '', canvas, opacity: 1, clip: null, blend: 'normal' };
      const item = { layer, def: src.def, mesh: { ...src.mesh }, side: src.side, alpha: 0, virtual: true, shadeOf: src };
      this.items.splice(this.items.indexOf(src) + 1, 0, item);
    });
    // เงาหน้าม้าตกบนหน้าผาก ตัดตามรูปใบหน้า (ย่อภาพเล็ก ๆ แล้วขยาย ขอบเงาจะฟุ้งเอง)
    const face = this.faceItem;
    if (!face || !face.layer.visible) return;
    const skin = mean(face.layer, 1) || [255, 225, 205], tone = [skin[0] * 0.74, skin[1] * 0.52, skin[2] * 0.44];
    // หงอนมีเงาตกบนหน้าม้าด้วย ยิ่งดีดสูงเงายิ่งห่าง
    const jobs = shaded.filter((src) => !src.tuft).map((src) => [src, face, tone]); // เงาหงอนไม่ลงหน้า จะเป็นขีด
    for (const src of shaded) if (src.tuft) jobs.push([src, fronts.at(-1), ink]);
    jobs.forEach(([src, under, tone], k) => {
      const l = src.layer, pad = 2, w = Math.ceil(l.canvas.width / 10), h = Math.ceil(l.canvas.height / 10);
      const canvas = VT.memoLast(l, 'cast', tone.join(), () => {
      const canvas = VT.makeCanvas(w + pad * 2, h + pad * 2), g = canvas.getContext('2d');
      g.imageSmoothingQuality = 'high';
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { g.globalAlpha = 0.36; g.drawImage(l.canvas, pad + ox, pad + oy, w, h); }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = `rgb(${tone.map(Math.round).join(',')})`;
      g.fillRect(0, 0, canvas.width, canvas.height);
      // ไล่จางที่ขอบเลเยอร์ เงาที่ชนขอบจะได้ไม่ขาดเป็นเส้นตรง
      const im = g.getImageData(0, 0, canvas.width, canvas.height), D = im.data;
      for (let y = 0, i = 3; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++, i += 4) { const q = clamp((Math.min(x - pad, pad + w - 1 - x, pad + h - 1 - y) + 0.2) / 3.2, 0, 1); D[i] *= q * q * (3 - 2 * q); }
      g.putImageData(im, 0, 0);
      return canvas;
      });
      const uv = src.mesh.uv.map((v, i) => (i % 2 ? (v * h + pad) / canvas.height : (v * w + pad) / canvas.width));
      const layer = { ...l, id: -200 - k, name: '', canvas, opacity: 1, clip: under.layer.id, blend: 'normal' };
      const item = { layer, def: src.def, mesh: { ...src.mesh, uv, pos: new Float32Array(src.mesh.pos.length) }, side: src.side, alpha: 0, virtual: true, castOf: src };
      this.items.splice(under === face ? this.items.indexOf(face) + 1 : this.items.indexOf(src), 0, item);
      this.casts.push(item);
    });
  }

  // โคนหงอน: ถ้าปลายบนข้างหนึ่งเป็นตะขอสั้น ๆ (โคนม้วน) ใช้ตรงนั้น ไม่งั้นใช้จุดโคนของฟิสิก
  tuftRoot(item) {
    const at = VT.memo(item.layer, 'hook', () => this.findHook(item.layer));
    return at ? VT.layerPoint(item.layer, at.u, at.v) : item.bones[0];
  }
  findHook(l) {
    const w = l.canvas.width, h = l.canvas.height;
    const d = l.canvas.getContext('2d').getImageData(0, 0, w, h).data, on = (x, y) => d[(y * w + x) * 4 + 3] >= 128;
    let a = w, z = -1;
    for (let y = 0; y < h * 0.1; y++) for (let x = 0; x < w; x++) if (on(x, y)) { a = Math.min(a, x); z = Math.max(z, x); }
    const run = (x) => { let y = 0; while (y < h && !on(x, y)) y++; const top = y; while (y < h && on(x, y)) y++; return { x, mid: (top + y) / 2, n: (y - top) / h }; };
    if (z > a) {
      const ends = [run(Math.round(a + (z - a) * 0.08)), run(Math.round(z - (z - a) * 0.08))].sort((p, q) => p.n - q.n);
      if (ends[0].n < 0.16 && ends[1].n > ends[0].n * 1.8) return { u: ends[0].x / w, v: ends[0].mid / h };
    }
    return null;
  }

  // ปอยข้างที่อยู่หน้าใบหน้า: จำขอบใบหน้าและขอบปอยไว้ ใช้บิดปอยไปข้างแก้มตอนหันหน้า
  prepareTwist() {
    const at = this.items.findIndex((it) => it.layer.part === 'face');
    this.faceItem = at < 0 ? null : this.items[at];
    this.locks = [];
    if (at < 0) return;
    // ช่วงทึบ [ซ้ายสุด, ขวาสุด] ของแต่ละแถวภาพ (เป็นสัดส่วน 0..1)
    const spans = (layer, count, band) => VT.memo(layer, `span${count},${band}`, () => {
      const { width: w, height: h } = layer.canvas;
      const d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data;
      return Array.from({ length: count + 1 }, (_, r) => {
        const y = (r / count) * (h - 1), from = Math.max(0, Math.floor(y - band * h)), to = Math.min(h - 1, Math.ceil(y + band * h));
        let a = w, z = -1;
        for (let j = from; j <= to; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] >= 128) { a = Math.min(a, i); z = Math.max(z, i); }
        return z < 0 ? null : [a / w, (z + 1) / w];
      });
    });
    this.faceRows = spans(this.faceItem.layer, 48, 0);
    for (const it of this.items.slice(at + 1)) {
      const part = it.layer.part;
      if (part !== 'hair_side' && part !== 'hair_ear') continue;
      const l = it.layer, dir = l.x + l.dx + l.w / 2 < this.head.cx ? -1 : 1; // -1 = ปอยฝั่งซ้ายของจอ
      this.locks.push({ item: it, dir, spans: spans(l, it.mesh.rows, 0.5 / it.mesh.rows) });
    }
  }

  // หันไปทางไหน ปอยฝั่งนั้นค่อย ๆ บีบแคบและเลื่อนออกข้าง (เหมือนหมุนรอบทรงกระบอก) จนไม่บังหน้า ไม่ใช้การจาง
  twistLocks(p) {
    const face = this.faceItem;
    if (!face || !this.locks.length) return;
    const F = face.mesh, rows = this.faceRows, n = rows.length - 1;
    // ตำแหน่งบนจอของจุด (u, v) ของใบหน้าหลังขยับแล้ว
    const at = (u, v) => {
      const fx = clamp(u, 0, 1) * F.cols, fy = v * F.rows, c = Math.min(F.cols - 1, Math.floor(fx)), r = Math.min(F.rows - 1, Math.floor(fy));
      const tx = fx - c, ty = fy - r, a = (r * (F.cols + 1) + c) * 2, b = a + 2, d = a + (F.cols + 1) * 2, e = d + 2, P = F.pos;
      const mix = (k) => lerp(lerp(P[a + k], P[b + k], tx), lerp(P[d + k], P[e + k], tx), ty);
      return { x: mix(0), y: mix(1) };
    };
    for (const { item, dir, spans } of this.locks) {
      const t = clamp((p.angleX * dir - 0.02) / 0.55, 0, 1), k = t * t * (3 - 2 * t);
      if (!k) { item.over = null; continue; }
      const edge = [];
      rows.forEach((s, i) => s && edge.push(at(dir < 0 ? s[0] : s[1], i / n)));
      const edgeAtY = (y) => {
        for (let i = 1; i < edge.length; i++) {
          const a = edge[i - 1], b = edge[i];
          if (y >= a.y && y <= b.y) return lerp(a.x, b.x, (y - a.y) / Math.max(1e-6, b.y - a.y));
        }
        return null;
      };
      const M = item.mesh, P = M.pos, W = M.cols + 1;
      // ต่อแถว: ปอยซ้อนทับหน้าเข้ามาเท่าไร
      const info = spans.map((s, r) => {
        if (!s) return null;
        const px = (u) => {
          const f = u * M.cols, c = Math.min(M.cols - 1, Math.floor(f)), a = (r * W + c) * 2;
          return { x: lerp(P[a], P[a + 2], f - c), y: lerp(P[a + 1], P[a + 3], f - c) };
        };
        const inner = px(dir < 0 ? s[1] : s[0]), outer = px(dir < 0 ? s[0] : s[1]);
        const ex = edgeAtY(inner.y);
        return { x: inner.x, width: Math.abs(outer.x - inner.x), over: ex === null ? 0 : Math.max(0, (ex - inner.x) * dir) };
      });
      // เกลี่ยระหว่างแถว เส้นผมจะได้โค้งเนียน ไม่หยัก
      const R = info.length, high = Math.hypot(P[(R - 1) * W * 2] - P[0], P[(R - 1) * W * 2 + 1] - P[1]) / Math.max(1, R - 1);
      const calm = (get, span) => info.map((_, r) => {
        let sum = 0, num = 0;
        for (let j = Math.max(0, r - span); j <= Math.min(R - 1, r + span); j++) if (info[j]) { const w = span + 1 - Math.abs(j - r); sum += get(info[j]) * w; num += w; }
        return num ? sum / num : 0;
      });
      const first = calm((o) => o.over, 3);
      // ค่อย ๆ เบนตั้งแต่เหนือแนวหน้าผาก ไม่เบนกะทันหันที่ขอบหน้า (ผมจะหักเป็นมุม) และโคนผมต้องอยู่ที่เดิม
      const eased = first.map((_, r) => Math.min(Math.max(...first.map((v, j) => v - Math.abs(j - r) * high * 0.3)), r * high * 0.45));
      const span = Math.max(3, Math.round(R / 7));
      const raw = eased.map((_, r) => {
        let sum = 0, num = 0;
        for (let j = r - span; j <= r + span; j++) { const w = span + 1 - Math.abs(j - r); sum += eased[clamp(j, 0, R - 1)] * w; num += w; }
        return Math.max(0, sum / num) * clamp(r / 2, 0, 1);
      });
      const inner = calm((o) => o.x, span), widths = calm((o) => o.width, span);
      const ease = 1 - Math.exp(-(this.dt || 0.016) * 7);
      if (item.over?.length !== raw.length) item.over = raw.slice();
      const over = raw.map((v, r) => (item.over[r] += (v - item.over[r]) * ease));
      for (let r = 0; r < info.length; r++) {
        if (!over[r] || !widths[r]) continue;
        const move = over[r] * k, width = Math.max(1, widths[r]);
        const squeeze = Math.max(0.38, 1 - (move * 0.6) / width);
        for (let c = 0; c < W; c++) {
          const i = (r * W + c) * 2;
          P[i] = inner[r] + dir * move + (P[i] - inner[r]) * squeeze;
        }
      }
    }
  }

  // ของห้อย: ดูว่าปลายบนแตะชิ้นไหน แล้วขยับตามชิ้นนั้น (หมวก ต่างหู คอเสื้อ เอว มือ …)
  hangOn(item) {
    const at = item.bones[0], order = this.items.indexOf(item), step = Math.max(2, this.head.r * 0.03);
    const solid = (o) => o !== item && o.layer.visible && !VT.isHang(o.layer.part) && o.def.group !== 'static' && o.def.group !== 'eye' && o.def.group !== 'mouth';
    const near = (o) => [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [0, -2.5]].some(([x, y]) => VT.hitLayer(o.layer, at.x + x * step, at.y + y * step));
    const host = this.items.slice(0, order).reverse().find((o) => solid(o) && near(o)) || this.items.slice(order + 1).find((o) => solid(o) && near(o));
    let def = host?.def, side = host?.side;
    if (!def) def = at.y < this.head.neckY ? { group: 'head', depth: 0.2 } : this.full ? VT.PARTS[at.y > (this.joints.waist?.y ?? Infinity) ? 'torso_lower' : 'torso_upper'] : VT.PARTS.body;
    if (def.group === 'neck') def = this.full ? VT.PARTS.torso_upper : VT.PARTS.body;
    item.host = host || null;
    item.def = ['head', 'hair'].includes(def.group) ? { ...VT.PARTS.charm, depth: def.depth + (host?.layer.depthAdj || 0) + 0.02 } : { ...def, bone: def.bone === 'finger' ? 'hand' : def.bone };
    if (side) item.side = side;
  }

  // เครื่องประดับติดตัว: ดูว่าวางทับชิ้นไหนมากที่สุด แล้วขยับ หมุน ตามชิ้นนั้นทั้งชิ้น
  stickOn(item) {
    const order = this.items.indexOf(item), l = item.layer, votes = new Map();
    const solid = (o) => o !== item && o.layer.visible && o.layer.opacity > 0.1 && !['charm', 'cord', 'deco'].includes(o.layer.part) && !['static', 'eye', 'mouth'].includes(o.def.group);
    const under = this.items.slice(0, order).reverse().filter(solid), over = this.items.slice(order + 1).filter(solid);
    const at = VT.layerPoint(l, 0.5, 0.5), dots = [];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const q = VT.layerPoint(l, (i + 0.5) / 7, (j + 0.5) / 7); if (VT.hitLayer(l, q.x, q.y)) dots.push(q); }
    for (const list of [under, over]) {
      if (votes.size) break;
      for (const q of dots) { const o = list.find((x) => VT.hitLayer(x.layer, q.x, q.y)); if (o) votes.set(o, (votes.get(o) || 0) + 1); }
    }
    const host = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
    item.host = host || null;
    if (!host) { // ไม่ทับอะไรเลย: ขยับไปกับส่วนที่อยู่ระดับเดียวกัน
      item.def = at.y < this.head.neckY ? { group: 'head', depth: 0.2 } : this.full ? VT.PARTS[at.y > (this.joints.waist?.y ?? Infinity) ? 'torso_lower' : 'torso_upper'] : VT.PARTS.body;
      return;
    }
    item.side = host.side;
    // จุดบนชิ้นที่ติดอยู่ แถวใต้เครื่องประดับ ใช้อ่านว่าตรงนั้นเลื่อนและหมุนไปเท่าไร
    const B = host.mesh.base, size = Math.hypot(item.mesh.x1 - item.mesh.x0, item.mesh.y1 - item.mesh.y0) / 2, all = [];
    for (let i = 0; i < B.length; i += 2) all.push([Math.hypot(B[i] - at.x, B[i + 1] - at.y), i]);
    all.sort((a, b) => a[0] - b[0]);
    const reach = Math.max(size * 0.7, all[Math.min(11, all.length - 1)][0]) * 1.01, near = all.filter(([d]) => d <= reach).map(([d, i]) => [i, 1 - (d / reach) * 0.8]);
    let n = 0, x = 0, y = 0;
    for (const [i, w] of near) { n += w; x += B[i] * w; y += B[i + 1] * w; }
    item.stick = { near, n, x: x / n, y: y / n };
  }

  followHost(item) {
    const { near, n, x: cx, y: cy } = item.stick, B = item.host.mesh.base, Q = item.host.mesh.pos, P = item.mesh.pos;
    let x = 0, y = 0, a = 0, b = 0, q = 0;
    for (const [i, w] of near) { x += Q[i] * w; y += Q[i + 1] * w; }
    x /= n; y /= n;
    for (const [i, w] of near) {
      const u = B[i] - cx, v = B[i + 1] - cy, s = Q[i] - x, t = Q[i + 1] - y;
      a += w * (u * s + v * t); b += w * (u * t - v * s); q += w * (u * u + v * v);
    }
    a /= q || 1; b /= q || 1;
    const size = Math.hypot(a, b) || 1, k = clamp(size, 0.8, 1.2) / size;
    a *= k; b *= k;
    for (let i = 0; i < P.length; i += 2) { const u = P[i] - cx, v = P[i + 1] - cy; P[i] = x + u * a - v * b; P[i + 1] = y + u * b + v * a; }
    item.turn = Math.atan2(b, a);
    item.alpha *= item.host.alpha;
  }

  // หูสัตว์แยกชิ้น: ทุกชิ้นข้างเดียวกันผูกกับกระดูกของชิ้นหลัก จะได้ขยับเป็นหูเดียว
  joinEars() {
    for (const side of ['L', 'R']) {
      const parts = this.items.filter((it) => it.side === side && it.layer.part.startsWith('ear_'));
      if (!parts.length) continue;
      const lead = VT.earLead(this.model, side, this.head.cx), main = this.items.find((it) => it.layer.id === lead);
      const back = parts.find((it) => it.layer.part === 'ear_back' && it.layer.visible);
      for (const it of parts) {
        if (it !== main) {
          it.lead = main;
          it.segments = main.segments;
          it.bones = main.bones;
          it.bind = bindBones(it.mesh, main.bones);
        }
        // ผนังด้านในอยู่ลึกสุด: ตัดไม่ให้โผล่พ้นใบหูตอนหัน (เฉพาะเมื่อวาดอยู่ในกรอบใบหู)
        const a = it.mesh, b = back?.mesh, m = b ? (b.x1 - b.x0) * 0.04 : 0;
        if (it.layer.part === 'ear_inner' && b && a.x0 > b.x0 - m && a.x1 < b.x1 + m && a.y0 > b.y0 - m && a.y1 < b.y1 + m) it.clipTo = back.layer.id;
      }
    }
  }

  setBones(item) {
    const { layer } = item;
    const custom = layer.bones && layer.bones.length > 1;
    const list = custom ? layer.bones : VT.autoBones(layer, this.model.settings.physics[VT.physType(layer.part)].segments, this.head.cx);
    item.segments = list.length - 1;
    item.bones = list.map((b) => ({ ...VT.layerPoint(layer, b.u, b.v), w: b.w ?? 1 }));
    item.bind = bindBones(item.mesh, item.bones);
  }

  mouthChoice(p) {
    // มีฮิสเทอรีซิสกันปากกระพริบสลับไปมา
    const v = p.mouthOpen, lv = this.mouthLevel;
    if (lv === 0 && v > 0.07) this.mouthLevel = v > 0.66 ? 2 : 1;
    else if (lv === 1) this.mouthLevel = v < 0.04 ? 0 : v > 0.66 ? 2 : 1;
    else if (lv === 2 && v < 0.56) this.mouthLevel = v < 0.04 ? 0 : 1;
    const form = p.mouthForm < -0.25 ? 'frown' : 'smile';
    const size = ['closed', 'open', 'wide'][this.mouthLevel];
    const sizes = { closed: ['closed', 'open', 'wide'], open: ['open', 'wide', 'closed'], wide: ['wide', 'open', 'closed'] }[size];
    const wish = [];
    if (p.grin > 0.5 && this.mouthLevel === 0 && form === 'smile') wish.push('mouth_grin');
    for (const f of [form, form === 'smile' ? 'frown' : 'smile']) for (const s of sizes) wish.push(`mouth_${f}_${s}`);
    wish.push('mouth_o', 'mouth_grin');
    return wish.find((w) => this.have.has(w));
  }

  // ปากค่อย ๆ เปิด และหดเป็นทรงตัวโอ แทนการสลับภาพทันที
  shapeMouth(item, p, mouth) {
    const part = item.layer.part, m = item.mesh, P = m.pos;
    const v = p.mouthOpen, open = this.mouthLevel > 0;
    const o = v > 0.04 ? clamp(p.mouthO, 0, 1) : 0, t = o * o * (3 - 2 * o);
    const isO = part === 'mouth_o';
    if (!mouth || (part !== mouth && !(isO && t > 0.35))) return; // ใช้ปากแยกชิ้นอยู่ ปากเต็มรูปไม่ต้องขยับ
    const boxOf = (mesh, k, anchor) => {
      const cy = mesh.y0 + (mesh.y1 - mesh.y0) * anchor;
      return { x0: mesh.x0, x1: mesh.x1, y0: cy + (mesh.y0 - cy) * k, y1: cy + (mesh.y1 - cy) * k };
    };
    const main = this.items.find((it) => it.layer.part === mouth);
    let k = 1;
    if (open && mouth !== 'mouth_o') k = this.mouthLevel === 1 ? lerp(0.25, 1.08, clamp((v - 0.04) / 0.58, 0, 1)) : lerp(0.8, 1.12, clamp((v - 0.56) / 0.44, 0, 1));
    const a = boxOf(main.mesh, k, 0.25);
    const own = boxOf(m, 1, 0);
    let T = a;
    if (t > 0) {
      const round = this.items.find((it) => it.layer.part === 'mouth_o');
      const cx = (a.x0 + a.x1) / 2, w = (a.x1 - a.x0) * 0.28, h = a.y1 - a.y0;
      const b = round ? boxOf(round.mesh, lerp(0.55, 1.08, clamp(v / 0.6, 0, 1)), 0.5) : { x0: cx - w, x1: cx + w, y0: a.y0, y1: a.y0 + h * 1.2 };
      T = { x0: lerp(a.x0, b.x0, t), x1: lerp(a.x1, b.x1, t), y0: lerp(a.y0, b.y0, t), y1: lerp(a.y1, b.y1, t) };
      if (round) item.alpha = isO ? clamp((t - 0.35) / 0.35, 0, 1) : 1 - clamp((t - 0.6) / 0.3, 0, 1);
    }
    if (!open && t === 0) return;
    this.mouthNow = T; // กรอบปากตอนนี้ ใช้เป็นจุดกลางตอนย้าย/ย่อขยาย
    const sx = (T.x1 - T.x0) / Math.max(1, own.x1 - own.x0), sy = (T.y1 - T.y0) / Math.max(1, own.y1 - own.y0);
    for (let i = 0; i < P.length; i += 2) {
      P[i] = T.x0 + (P[i] - own.x0) * sx;
      P[i + 1] = T.y0 + (P[i + 1] - own.y0) * sy;
    }
  }

  stepPhysics(dt, p) {
    const s = this.model.settings;
    const theta = p.lean * 0.25; // เอียงคอ: ผมลู่ลงด้วย hairAt แทน ทุกเลเยอร์จะได้ลู่ไปด้วยกัน ไม่บิดแยกชิ้น
    const ax = (p.angleX * 0.42 * s.turnX * 0.75 + theta * 0.9 + p.angleZ * TILT * s.tilt * 0.35) + p.posX * 1.2 + p.lean * 1.4; // หน่วย ≈ รัศมีหัว
    if (this.anchor === null) this.anchor = { x: ax, y: p.angleY, v: 0, vy: 0 };
    const a = this.anchor;
    const k = 1 - Math.exp(-dt * 12);
    a.v += ((ax - a.x) / Math.max(dt, 1e-3) - a.v) * k;
    a.vy += ((p.angleY - a.y) / Math.max(dt, 1e-3) - a.vy) * k;
    a.x = ax; a.y = p.angleY;

    this.time += dt;
    const hard = clamp(p.flap || 0, 0, 1);
    this.wingBeat = (this.wingBeat || 0) + dt * Math.PI * 2 * s.wingSpeed * lerp(1, 3.2, hard);
    this.wingPower = lerp(s.wingFlap * 0.42, 0.5 + 0.2 * s.wingFlap, hard);
    if (this.rawMouth) this.wingPower = 0; // ตอนจัดเลเยอร์/วาด ปีกอยู่ท่าที่วาดมา
    const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
    for (const item of this.items) {
      if (!item.bones || item.lead) continue;
      const type = VT.physType(item.layer.part), id = item.layer.id;
      const cfg = s.physics[type];
      let c = this.chains[id];
      if (!c || c.a.length !== item.segments) c = this.chains[id] = { a: new Array(item.segments).fill(0), v: new Array(item.segments).fill(0) };
      const stiff = lerp(240, 35, cfg.softness) * (item.sway === -1 ? 1 + s.sway * 0.7 : 1);
      const ratio = lerp(0.85, 0.22, cfg.bounce);
      // ของห้อยหนักที่ปลาย: สิ่งที่ห้อยอยู่เอียงไปทางไหน ตัวมันยังห้อยดิ่งลง
      const plumb = VT.isHang(type) ? clamp((item.turn || 0) / (0.55 * Math.max(0.2, cfg.amount)), -7, 7) : null, most = plumb === null ? 1.2 : 7;
      const rooted = type === 'ahoge' || type === 'ear' || type === 'tail' || type === 'wing';
      for (let n = 0; n < steps; n++) {
        for (let i = 0; i < c.a.length; i++) {
          const ki = stiff * (1 + i * 0.9); // ข้อปลายถี่กว่าข้อโคน กันการสั่นพ้องสะสม
          const damp = 2 * Math.sqrt(ki) * ratio;
          let idle = Math.sin(this.time * 1.7 + i * 0.9 + id) * s.wind * 0.06;
          // ปอยข้างกันและข้อที่ติดกันแกว่งสวนทางกัน
          if (item.sway) idle += item.sway * Math.sin(this.time * 1.6 - i * Math.PI * 0.8) * s.sway * 0.14;
          if (type === 'tail') idle += Math.sin(this.time * 2.1 - i * 0.8) * 0.09;
          // หูกระดิกเป็นพัก ๆ
          if (type === 'ear' && (this.time + id * 1.3) % 6 < 0.18) idle += item.side === 'L' ? -0.3 : 0.3;
          const drag = clamp(-a.v * 0.16 + (type === 'hair_side' ? a.vy * 0.02 : 0), -0.7, 0.7);
          const target = (i === 0 ? (plumb !== null ? plumb : rooted ? 0 : theta * 0.7) + drag * (plumb !== null ? 1.1 : 0.7) : c.a[i - 1] + drag * 0.45) + idle;
          c.v[i] += (ki * (target - c.a[i]) - damp * c.v[i]) * h;
          c.a[i] = clamp(c.a[i] + c.v[i] * h, -most, most);
        }
      }
    }
  }

  // ปีก: กระพือขึ้นลงจากโคน ปลายตามหลังโคนเป็นคลื่น บวกกับแรงเหวี่ยงตอนตัวขยับ
  flapWing(item, P) {
    if (VT.lightPen?.on) return; // กำลังระบายแสง: ปีกอยู่นิ่งตามภาพ
    const B = item.bones, out = B.at(-1).x >= B[0].x ? 1 : -1, amount = this.model.settings.physics.wing.amount;
    const chain = this.chains[item.layer.id], n = item.segments;
    const beat = (lag) => { const v = Math.sin(this.wingBeat - lag); return v > 0 ? v : v * 0.55; }; // ยกสูงกว่ากดลง
    const ang = Array.from({ length: n }, (_, i) => (out * this.wingPower * beat(i * 0.55) * (0.55 + (0.75 * (i + 1)) / n) + chain.a[i] * amount * 0.4) * B[i + 1].w);
    const fold = 1 - 0.3 * this.wingPower * (1 - Math.cos(this.wingBeat * 2 - 0.5)) * 0.5; // มุมเฉียงเข้าหาคนดู ปีกจึงดูแคบลง
    this.bendBy(item, P, ang);
    for (let i = 0; i < P.length; i += 2) P[i] = B[0].x + (P[i] - B[0].x) * ((P[i] - B[0].x) * out > 0 ? fold : 1);
  }

  bend(item, P) {
    if (item.layer.part === 'wing') return this.flapWing(item, P);
    const B = item.bones, chain = this.chains[(item.lead || item).layer.id];
    const cfg = this.model.settings.physics[VT.physType(item.layer.part)];
    const ang = [];
    for (let i = 0; i < item.segments; i++) {
      const dx = B[i + 1].x - B[i].x, dy = B[i + 1].y - B[i].y;
      const dir = dy >= -0.3 * Math.hypot(dx, dy) ? 1 : -1; // ท่อนที่ชี้ขึ้นต้องกลับทิศ
      ang.push(chain.a[i] * cfg.amount * 0.55 * B[i + 1].w * dir);
    }
    this.bendBy(item, P, ang);
  }

  // งอตามมุมของแต่ละท่อน
  bendBy(item, P, ang) {
    const B = item.bones, Q = [{ x: B[0].x, y: B[0].y }];
    for (let i = 0; i < item.segments; i++) {
      const dx = B[i + 1].x - B[i].x, dy = B[i + 1].y - B[i].y, c = Math.cos(ang[i]), s = Math.sin(ang[i]);
      Q.push({ x: Q[i].x + dx * c + dy * s, y: Q[i].y - dx * s + dy * c });
    }
    for (let v = 0; v < item.bind.length; v++) {
      let x = 0, y = 0;
      for (const t of item.bind[v]) {
        if (t.behind) { x += P[v * 2] * t.w; y += P[v * 2 + 1] * t.w; continue; }
        const a = lerp(t.k ? ang[t.k - 1] : 0, ang[t.k], t.f), c = Math.cos(a), s = Math.sin(a);
        x += (lerp(Q[t.k].x, Q[t.k + 1].x, t.f) + t.ox * c + t.oy * s) * t.w;
        y += (lerp(Q[t.k].y, Q[t.k + 1].y, t.f) - t.ox * s + t.oy * c) * t.w;
      }
      P[v * 2] = x; P[v * 2 + 1] = y;
    }
  }

  // ยก/ลดทั้งคิ้ว และเอียง: โมโห = หัวคิ้วกดลง, เศร้า = หัวคิ้วยกขึ้น
  deformBrow(item, p) {
    const { mesh, side } = item;
    const H = this.head, P = mesh.pos;
    const lift = side === 'L' ? p.browL : p.browR;
    for (let i = 0; i < P.length; i += 2) {
      const across = clamp((mesh.base[i] - mesh.x0) / (mesh.x1 - mesh.x0), 0, 1);
      const inner = side === 'L' ? across : 1 - across; // 0 = หางคิ้ว, 1 = หัวคิ้ว
      P[i + 1] += H.ry * (-lift * 0.11 + p.angry * (inner * 0.2 - 0.06) - p.sad * (inner * 0.15 - 0.06));
    }
  }

  // ระยะเลื่อนของเปลือกตาเป็นเส้นโค้งเรียบเส้นเดียวตลอดขนตา (ไม่ดัดทีละช่วง หัว-หางขนตาจะได้ไม่หัก)
  // want(x) = ระยะที่อยากได้ · bend = 0 เลื่อนทั้งเส้นเท่ากัน … 1 โค้งตามเส้นหลับตาเต็มที่
  // sink = 1 ให้กลางเส้นลงถึงที่พอดี (หลับตา) · 0 ให้ทั้งเส้นลงเท่าค่าเฉลี่ย (ตายิ้ม)
  lidSlide(e, want, bend, sink) {
    const N = 16, x0 = e.open.upper.x0, w = e.open.upper.w, mid = x0 + w / 2;
    let s0 = 0, s1 = 0, s2 = 0, uu = 0, u4 = 0;
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, d = want(mid + (u * w) / 2);
      s0 += d; s1 += d * u; s2 += d * u * u; uu += u * u; u4 += u * u * u * u;
    }
    const n = N + 1, m = uu / n, mean = s0 / n, tilt = s1 / uu, curve = (s2 - m * s0) / (u4 - m * uu);
    return (x) => { const u = clamp((x - mid) / (w / 2), -1.4, 1.4); return lerp(mean + bend * curve * (u * u - m), mean - curve * m + bend * curve * u * u, sink) + bend * tilt * u; };
  }

  // ตาดำ (และประกายตา) อยู่ในตาขาวเสมอ แม้มองไปไกล · ถ้าตาขาววาดมาไม่เต็มใต้ตาดำ ไม่ตัด เพราะตาดำจะแหว่ง
  prepareIris() {
    for (const it of this.items) {
      const l = it.layer;
      if (!['iris', 'eye_shine', 'eye_shade'].includes(l.part) || l.clip || it.virtual || !l.visible) continue;
      const white = this.items.filter((o) => o.layer.part === 'eyewhite' && o.side === it.side && o.layer.visible && !o.virtual).sort((a, b) => b.layer.w * b.layer.h - a.layer.w * a.layer.h)[0];
      if (!white) continue;
      it.white = VT.memoLast(l, 'inwhite', `${VT.layerSig(l)}|${VT.layerSig(white.layer)}`, () => {
        let n = 0, inside = 0;
        for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
          const q = VT.layerPoint(l, (x + 0.5) / 20, (y + 0.5) / 20);
          if (!VT.hitLayer(l, q.x, q.y)) continue;
          n++;
          if (VT.hitLayer(white.layer, q.x, q.y)) inside++;
        }
        return n > 0 && inside / n;
      }) >= (l.part === 'eye_shade' ? 0.3 : 0.85) ? white.layer.id : null;
    }
  }

  deformEye(item, p) {
    const { layer, mesh, side } = item;
    const e = this.eyes[side];
    if (!e) return;
    if (item.white) item.clipTo = this.model.settings.irisClip || layer.part === 'eye_shade' ? item.white : null;
    const open = clamp(side === 'L' ? p.eyeL : p.eyeR, 0, 1.15);
    const smile = clamp(side === 'L' ? p.smileL : p.smileR, 0, 1);
    // ยิ้มแล้วตาหยีลงเล็กน้อย
    const squint = 1 - 0.2 * smile;
    const mid = e.x + e.w / 2, P = mesh.pos;
    // ตอนโมโห เปลือกตาด้านหัวตากดต่ำลง
    const lid = (u) => open * squint * (1 - 0.45 * clamp(p.angry, 0, 1) * (side === 'L' ? (1 + u) / 2 : (1 - u) / 2));
    const closedY = (u) => e.y + e.h * (lerp(0.66 + 0.16 * (1 - u * u), 0.9 - 0.3 * (1 - u * u), smile) + this.model.settings.lidLevel);
    const drawing = smile > 0.5 && e.drawn.has('eye_smile') ? 'eye_smile' : e.drawn.has('eye_closed') && smile <= 0.5 ? 'eye_closed' : null;
    const useDrawing = drawing && open < 0.18;

    if (layer.part === 'eye_closed' || layer.part === 'eye_smile') {
      item.alpha = useDrawing && layer.part === drawing ? 1 : 0;
      return;
    }
    // แสงในตา: ระบุเอง หรือจุดกลมเล็กกลางตาที่ถูกจัดเป็นขนตา
    const l = layer, cx = (mesh.x0 + mesh.x1) / 2, cyl = (mesh.y0 + mesh.y1) / 2, bw = mesh.x1 - mesh.x0, bh = mesh.y1 - mesh.y0;
    // ประกายที่วางคาบขอบตาล่าง (คู่กับขนตาล่าง) ขยับตามขนตาล่าง
    const sill = l.part === 'eye_shine' && !l.clip && cyl > e.y + e.h * 0.88 && bh < e.h * 0.35;
    const shine = (l.part === 'eye_shine' && !sill) || (l.part === 'lash' && bw < e.w * 0.3 && bh < e.h * 0.35 && bw < bh * 2 && bh < bw * 2
      && cx > e.x + e.w * 0.15 && cx < e.x + e.w * 0.85 && cyl > e.y && cyl < e.y + e.h);
    if (shine) {
      // ไม่กระพริบหาย: อยู่คู่ตาดำตลอด แค่พองยุบช้า ๆ และเล็กลงตามตาที่หรี่
      if (useDrawing) { item.alpha = 0; return; }
      const near = clamp(open * squint, 0, 1), calm = 1 + 0.05 * Math.sin(this.time * 1.7) + (this.bounce?.[side].x || 0) * 0.8;
      const sx = calm * lerp(0.8, 1, near), sy = calm * (layer.clip ? lerp(0.8, 1, near) : lerp(0.15, 1, clamp(near * 1.5, 0, 1)));
      const ox = cx + p.gazeX * e.w * 0.14, y0 = cyl + p.gazeY * e.h * 0.115, mid = closedY(0), oy = layer.clip || near >= 1 ? y0 : mid + (y0 - mid) * lid(0);
      for (let i = 0; i < P.length; i += 2) { P[i] = ox + (P[i] - cx) * sx; P[i + 1] = oy + (P[i + 1] - cyl) * sy; }
      item.alpha = clamp((open - 0.04) / 0.1, 0, 1);
      return;
    }
    if (useDrawing) { item.alpha = 0; return; }

    if (layer.part === 'iris') {
      for (let i = 0; i < P.length; i += 2) {
        P[i] += p.gazeX * e.w * 0.16;
        P[i + 1] += p.gazeY * e.h * 0.13;
      }
      item.alpha = clamp((open - 0.04) / 0.1, 0, 1);
      const jig = this.bounce?.[side].x || 0;
      if (p.irisScale !== 1 || jig) {
        const sx = p.irisScale * (1 - jig * 0.5), sy = p.irisScale * (1 + jig);
        const ix = (mesh.x0 + mesh.x1) / 2 + p.gazeX * e.w * 0.16, iy = (mesh.y0 + mesh.y1) / 2 + p.gazeY * e.h * 0.13;
        for (let i = 0; i < P.length; i += 2) {
          P[i] = ix + (P[i] - ix) * sx;
          P[i + 1] = iy + (P[i + 1] - iy) * sy;
        }
      }
      if (!layer.clip && open * squint < 1) {
        const cy = closedY(0);
        for (let i = 1; i < P.length; i += 2) P[i] = cy + (P[i] - cy) * lid(0);
      }
      return;
    }
    const strand = layer.part === 'lash_strand';
    const lower = sill || strand ? sill || (mesh.y0 + mesh.y1) / 2 > e.y + e.h * 0.68 : isLowerLash(item, e);
    // ขนตาเส้นสะบัดตอนลืมตา: ปลายขยับมาก โคนติดอยู่กับที่
    const flick = strand ? (this.flick?.[side].x || 0) * this.model.settings.lashFlick * e.h : 0;
    // ขนตาบนเลื่อนลงมาทับขนตาล่าง โดยคงทรงที่วาดไว้
    let slide = null, rise = null;
    if (e.open) {
      const s = this.model.settings, sink = 1 - smile, bend = clamp(s.lidBend * lerp(2.2, 1, smile), 0, 1), at = (x) => clamp((x - mid) / (e.w / 2), -1, 1);
      slide = this.lidSlide(e, (x) => {
        const meet = lerp(edgeAt(e.open.lower, e, x), closedY(at(x)), s.lowerFollow);
        return clamp(meet + e.h * 0.01 - edgeAt(e.open.upper, e, x), 0, e.h);
      }, bend, sink);
      rise = this.lidSlide(e, (x) => clamp(closedY(at(x)) - edgeAt(e.open.lower, e, x), -e.h, e.h * 0.25), bend, sink);
    }
    for (let i = 0; i < P.length; i += 2) {
      const u = clamp((P[i] - mid) / (e.w / 2), -1, 1);
      const cy = closedY(u);
      if (lower && item.soft) {
        // เงา/ถุงใต้ตา: อยู่กับที่ตอนกระพริบ แต่ตอนตายิ้มแก้มดันขึ้นเป็นโค้ง
        P[i + 1] -= smile * e.h * 0.4 * (1 - u * u * 0.9);
      } else if (lower) {
        // ขอบบนของขนตาล่าง (ตามขอบตาขาว) เข้าหาเส้นหลับตาตลอดทั้งเส้น
        const yb = edgeAt(e.bottom, e, P[i]), half = e.y + e.h * 0.5;
        const top = e.open ? edgeAt(e.open.lower, e, mesh.base[i]) : yb;
        const goal = rise ? top + rise(mesh.base[i]) : cy - e.h * 0.01;
        const push = smile * e.h * 0.48 * (1 - u * u * 0.92) * Math.max(0, (yb - half) / (e.h * 0.5));
        P[i + 1] += clamp(goal + (top - push - goal) * lid(u) - top, -e.h, e.h * 0.25) * this.model.settings.lowerFollow;
      } else if (layer.part === 'eyewhite' || layer.part === 'eye_shade') {
        let y = P[i + 1];
        if (slide) {
          // ช่องตาขาวหดตามขอบขนตาบน-ล่างที่เลื่อนจริง จะได้ไม่โผล่พ้นขนตา
          const x = mesh.base[i], A = edgeAt(e.open.upper, e, x), Z = Math.max(A + 1, edgeAt(e.open.lower, e, x)), k = 1 - lid(u);
          const push = smile * e.h * 0.48 * (1 - u * u * 0.92) * Math.max(0, (Z - e.y - e.h * 0.5) / (e.h * 0.5));
          const a = A + slide(x) * k, z = Math.max(a, Z + (rise(x) * k - push * lid(u)) * this.model.settings.lowerFollow);
          P[i + 1] = y < A ? Math.min(y + (a - A), a) : y > Z ? z + (y - Z) * Math.max(0, lid(u)) : a + ((y - A) / (Z - A)) * (z - a);
          continue;
        }
        const half = e.y + e.h * 0.5;
        if (y > half) y -= smile * e.h * 0.48 * (1 - u * u * 0.92) * ((y - half) / (e.h * 0.5));
        P[i + 1] = cy + (y - cy) * lid(u);
      } else if (!e.open) {
        P[i + 1] += clamp(cy - e.y, 0, e.h) * (1 - lid(u));
      } else {
        // ขอบล่างของขนตาบน (ตามขอบตาขาว) ลงมาบรรจบขอบบนของขนตาล่าง
        // เปลือกตาบน: ขอบล่างลงตามขนตา ขอบบนลงน้อยกว่า เหมือนผิวที่ยืดออก
        const pull = layer.part === 'lid_upper' && !e.lidOnly ? lerp(0.3, 1, clamp((mesh.base[i + 1] - mesh.y0) / (mesh.y1 - mesh.y0 || 1), 0, 1)) : 1;
        P[i + 1] += slide(mesh.base[i]) * (1 - lid(u)) * pull;
      }
    }
    // ตายิ้ม/หลับสนิท: ขนตาบนทับแล้ว เส้นขนตาล่างจึงจางหายไป ไม่เห็นเป็นสองเส้น
    if (lower && !item.soft && slide) item.alpha = 1 - clamp((1 - open * squint - 0.7) / 0.28, 0, 1);
    if (flick) for (let i = 0; i < item.tip.length; i++) P[i * 2 + 1] -= flick * item.tip[i];
    if (layer.part === 'eyewhite' || layer.part === 'eye_shade') item.alpha = clamp((open - 0.04) / 0.1, 0, 1);
  }

  // เมทริกซ์ของกระดูกแต่ละชิ้น (ลูกตามพ่อ)
  pose(p, shiftX, shiftY, breath) {
    const s = this.model.settings, J = this.joints, H = this.head;
    const M = {};
    const W = this.sway?.x || 0, lag = clamp(this.sway?.v || 0, -4, 4);
    // ทิ้งน้ำหนัก: สะโพกเลื่อนไปฝั่งที่หัน ข้างที่รับน้ำหนักยกขึ้นเล็กน้อย
    M.hips = this.full ? mul(move(shiftX * 0.25 + W * H.r * 0.15, Math.abs(W) * H.r * 0.016), rotAt(this.pelvis, -W * 0.03)) : move(shiftX, shiftY);
    if (this.full) this.plantLegs(M, p, W);
    const twist = this.full ? W * 0.075 + Math.sign(W) * Math.max(0, Math.abs(W) - 1) * 0.06 : 0;
    const lean = this.full ? p.lean * 0.16 + p.angleX * 0.012 * Math.min(1, s.weight) + p.angleZ * 0.03 * s.tilt * Math.min(1, s.bodyTilt) : 0;
    const angle = (bone, side) => {
      const sign = side === 'L' ? 1 : -1;
      const q = (name) => p[`arm${side}${name}`] || 0;
      if (bone === 'waist') return lean * 0.6 + twist * 0.6;
      if (bone === 'chest') return lean * 0.4 + twist * 0.4;
      // แขนห้อยตามน้ำหนัก: ข้างที่ไม่ได้รับน้ำหนักกางออกนิดหน่อย และแกว่งตามหลังตัว
      const free = Math.max(0, W * sign), loose = 1 - 0.8 * clamp(Math.abs(q('s')), 0, 1);
      if (bone === 'shoulder') return sign * (q('s') * 0.18 + breath * 0.008);
      if (bone === 'upperarm') return sign * (q('s') * 2.4 + breath * 0.01 + free * 0.07 * loose) + (lag * 0.03 - W * 0.025) * loose;
      if (bone === 'forearm') return sign * (q('e') * 2.3 + free * 0.1 * loose) + lag * 0.02 * loose;
      if (bone === 'hand') return sign * (q('w') * 1.1 + free * 0.05 * loose) + lag * 0.02 * loose;
      if (bone === 'thigh') return sign * (side === 'L' ? p.legL : p.legR) * 0.5;
      return 0;
    };
    const get = (bone, side) => {
      const key = side && SIDED.includes(bone) ? `${bone}_${side}` : bone;
      if (M[key]) return M[key];
      const parent = CHAIN[bone];
      if (!parent) return M.hips;
      let m = get(parent, side);
      if (J[key]) m = mul(m, rotAt(J[key], angle(bone, side)));
      return (M[key] = m);
    };
    const chest = get('chest');
    // หัวตามอกแบบแข็ง ๆ (ไม่หมุนซ้ำ)
    const nx = chest[0] * H.neckX + chest[2] * H.neckY + chest[4], ny = chest[1] * H.neckX + chest[3] * H.neckY + chest[5];
    const head = this.full ? move(nx - H.neckX + shiftX * 0.75, ny - H.neckY + shiftY) : move(shiftX, shiftY);
    return { get, head };
  }

  // ขายืนอยู่กับที่: เท้าไม่ไถลตามสะโพก ขาข้างที่ไม่ได้รับน้ำหนักงอเข่าออกเล็กน้อย
  plantLegs(M, p, W) {
    const J = this.joints;
    for (const side of ['L', 'R']) {
      const top = J[`thigh_${side}`], hip = top || J[`shin_${side}`], end = this.soles[side];
      if (!hip && J[`foot_${side}`]) M[`foot_${side}`] = move(0, 0);
      if (!hip || !end) continue;
      const sign = side === 'L' ? 1 : -1, knee = top && J[`shin_${side}`], stand = rotAt(hip, sign * (side === 'L' ? p.legL : p.legR) * 0.5);
      const K = knee ? rotAt(knee, -sign * 0.2 * Math.max(0, W * sign)) : null; // ปลายขาหุบเข้า เข่าจึงกางออก
      const at = (m, q) => ({ x: m[0] * q.x + m[2] * q.y + m[4], y: m[1] * q.x + m[3] * q.y + m[5] });
      // หมุน (และยืดหดไม่ถึงสองเปอร์เซ็นต์) ให้โคนขาติดสะโพก ปลายขาอยู่ที่เดิม
      const a = at(M.hips, hip), b = at(stand, end), f = K ? at(K, end) : end;
      const ux = f.x - hip.x, uy = f.y - hip.y, vx = b.x - a.x, vy = b.y - a.y, d = ux * ux + uy * uy || 1;
      const c = (ux * vx + uy * vy) / d, s = (ux * vy - uy * vx) / d;
      const leg = [c, s, -s, c, a.x - c * hip.x + s * hip.y, a.y - s * hip.x - c * hip.y];
      M[`thigh_${side}`] = leg;
      M[`shin_${side}`] = K ? mul(leg, K) : leg;
      if (J[`foot_${side}`]) M[`foot_${side}`] = stand;
    }
  }

  // น้ำหนักตัวย้ายตามหน้าแบบหน่วง ๆ: หันก่อน แล้วตัวค่อยตามไป
  stepSway(dt, p) {
    const w = (this.sway ||= { x: 0, v: 0 }), s = this.model.settings;
    const n = (this.neckRock ||= { x: 0, v: 0 });
    if (this.rawMouth) { w.x = w.v = n.x = n.v = 0; return; }
    const want = clamp(clamp(p.angleX + p.lean * 0.5, -1.2, 1.2) * s.weight + p.angleZ * 0.45 * s.bodyTilt, -3, 3);
    const quick = 2 ** ((s.swaySpeed - 0.5) * 3), stiff = 26 * quick, damp = 7.5 * Math.sqrt(quick); // ตามช้า-ไว
    for (let t = Math.min(dt, 0.1); t > 1e-6; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      w.v += (stiff * (want - w.x) - damp * w.v) * h;
      w.x += w.v * h;
      n.v += (70 * (p.angleX * s.neckSway - n.x) - 12 * n.v) * h; // คอโยกตามฝั่งที่หัน
      n.x += n.v * h;
    }
  }

  stepBounce(dt, p) {
    const amp = this.model.settings.irisBounce;
    this.bounce ||= { L: { x: 0, v: 0, shut: false }, R: { x: 0, v: 0, shut: false } };
    for (const side of ['L', 'R']) {
      const b = this.bounce[side], open = side === 'L' ? p.eyeL : p.eyeR;
      if (!b.shut && open < 0.5) b.shut = true;
      else if (b.shut && open > 0.65) { b.shut = false; b.v = amp * 34; }
      for (let t = Math.min(dt, 0.05); t > 1e-6; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240);
        b.v += (-420 * b.x - 11 * b.v) * h;
        b.x += b.v * h;
      }
    }
  }

  // สปริงของขนตาเส้น: โดนดีดตอนเปลือกตาเปิดขึ้น แล้วแกว่งเบาลงจนนิ่ง
  stepFlick(dt, p) {
    this.flick ||= { L: { x: 0, v: 0, shut: false }, R: { x: 0, v: 0, shut: false } };
    for (const side of ['L', 'R']) {
      const b = this.flick[side], open = side === 'L' ? p.eyeL : p.eyeR;
      if (!b.shut && open < 0.5) b.shut = true;
      else if (b.shut && open > 0.65) { b.shut = false; b.v = 24; }
      for (let t = Math.min(dt, 0.05); t > 1e-6; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240);
        b.v += (-260 * b.x - 7 * b.v) * h;
        b.x += b.v * h;
      }
    }
  }

  // ผมพอง–ยุบแบบแมงกะพรุน: ลงแล้วผมบาน ขึ้นแล้วผมหุบ ปลายผมตามหลังโคนนิดหน่อยเป็นคลื่น
  stepPuff(dt, p) {
    const f = (this.puff ||= { at: null, v: 0, a: 0, va: 0, b: 0, vb: 0, c: 0, vc: 0 }), up = p.angleY * 0.7 - p.posY;
    if (f.at === null) f.at = up;
    f.v += ((up - f.at) / Math.max(dt, 1e-3) - f.v) * (1 - Math.exp(-dt * 14));
    f.at = up;
    const want = Math.tanh(-f.v * 0.75), lean = p.angleZ * TILT * this.model.settings.tilt;
    f.d ??= lean; f.vd ??= 0;
    for (let t = Math.min(dt, 0.25); t > 1e-6; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      f.va += (70 * (want - f.a) - 8.5 * f.va) * h; f.a = clamp(f.a + f.va * h, -1.15, 1.15);
      f.vd += (55 * (lean - f.d) - 8 * f.vd) * h; f.d += f.vd * h;
      f.vc += (150 * (want - f.c) - 6.5 * f.vc) * h; f.c = clamp(f.c + f.vc * h, -1.3, 1.3); // หน้าม้าเบา เด้งหลายทีก่อนนิ่ง
      f.vb += (110 * (f.a - f.b) - 11 * f.vb) * h; f.b = clamp(f.b + f.vb * h, -1.15, 1.15);
    }
  }
  // ระยะที่จุดนี้ของผมต้องเลื่อน (ทุกชิ้นใช้สนามเดียวกัน ผมหลายเลเยอร์จึงไม่แยกจากกัน)
  hairAt(x, y) {
    const out = this.model.settings.hairPuff > 0 ? this.puffAt(x, y) : [0, 0], H = this.head, a = this.puff.d, hang = y - (H.cy - H.ry * 0.05);
    if (hang <= 0 || Math.abs(a) < 0.004) return out;
    // เอียงคอ: โคนหมุนไปกับหัว ปลายค่อย ๆ ลู่ลงตามแรงโน้มถ่วง ฝั่งที่จะพาดเข้าหน้าลู่น้อยกว่า
    const side = clamp(((x - H.cx) * Math.sign(a)) / (H.rx * 1.3), -1, 1), bend = a * 0.8 * smoother(hang / (H.ry * 2.4)) * lerp(0.55, 1, (side + 1) / 2);
    return [out[0] + hang * Math.sin(bend), out[1] + hang * (Math.cos(bend) - 1)];
  }
  // หน้าม้าเด้งตอนพยักหน้า: ก้มแล้วปลายบานลอยขึ้น เงยแล้วลู่แนบหน้าผาก โคนอยู่กับที่
  bangAt(x, y) {
    const b = this.bangBox, q = this.puff.c * this.model.settings.hairPuff * 0.5; // หน้าม้าเด้งครึ่งเดียว
    if (!b || !q) return [0, 0];
    const t = clamp((y - b.y) / b.h, 0, 1), g = t * t * (3 - 2 * t);
    return [(x - b.x - b.w / 2) * q * g * 0.5, -b.h * q * g * (q > 0 ? 1 : 0.45)];
  }
  puffAt(x, y) {
    const H = this.head, s = this.model.settings.hairPuff, f = this.puff, t = clamp((y - (H.cy - H.ry)) / (H.ry * 2.5), 0, 1), g = t * t * (3 - 2 * t);
    const q = lerp(f.a, f.b, t) * s;
    // ตอนหุบ ผมที่อยู่หน้าใบหน้าไม่ต้องเบียดเข้ามามาก
    const near = q < 0 ? 0.5 + 0.5 * clamp((Math.abs(x - H.cx) / H.rx - 0.7) / 0.8, 0, 1) : 1;
    return [(x - H.cx) * q * g * near * (q < 0 ? 1.6 : 1.1), -Math.max(0, y - H.cy) * q * g * 0.3];
  }

  // เก็บไว้บอกผู้ใช้ครั้งเดียวต่อชิ้น
  report(name, err) {
    const text = `${name}: ${err.message}`;
    if ((this.told ||= new Set()).has(text)) return;
    this.told.add(text);
    this.trouble = text;
    console.error(name, err);
  }

  update(dt, p) {
    const s = this.model.settings, H = this.head, felt = p;
    p = { ...p, angleX: p.angleX * (p.angleX < 0 ? s.turnL : s.turnR), angleY: p.angleY * (p.angleY > 0 ? s.turnU : s.turnD),
      gazeX: p.gazeX * (p.gazeX < 0 ? s.gazeL : s.gazeR), gazeY: p.gazeY * (p.gazeY < 0 ? s.gazeU : s.gazeD) };
    // เอียงคอแล้วยังหันได้แค่ไหน (tiltTurn 1 = หันเต็มที่ 0 = แทบไม่หัน)
    const steady = 1 - 0.75 * (1 - s.tiltTurn) * smoother(Math.abs(p.angleZ) / 0.8);
    p.angleX *= steady; p.angleY *= steady;
    const emoteOnly = new Set(s.emotes.map((e) => e.show).filter(Boolean));
    const jawTop = H.cy + H.ry * 0.4, jawDrop = s.jaw * H.ry * 2 * clamp(p.mouthOpen, 0, 1);
    this.dt = dt;
    this.stepPhysics(dt, p);
    this.stepBounce(dt, p);
    this.stepHands?.(dt);
    this.stepSway(dt, felt);
    this.stepFlick(dt, p);
    this.stepPuff(dt, p);
    const puffing = Math.abs(this.puff.a) + Math.abs(this.puff.b) + Math.abs(this.puff.c) + Math.abs(this.puff.d) > 0.002;
    // มีปากแยกชิ้นครบพอใช้: ใช้แทนปากแบบเต็มรูป
    const mouth = this.mouthSet ? null : this.mouthChoice(p);
    this.poseMouth(p);
    this.stepTongue(dt, p);
    const yaw = p.angleX * 0.42 * s.turnX, pitch = p.angleY * 0.3 * s.turnY, theta = p.angleZ * TILT * s.tilt + this.neckRock.x * 0.3;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(theta), sr = Math.sin(theta);
    const breath = Math.sin(this.time * 1.9) * s.breath;
    const moveX = p.posX * H.r * 0.5, moveY = p.posY * H.r * 0.35;
    const more = Math.sign(this.sway.x) * Math.max(0, Math.abs(this.sway.x) - 1); // เลื่อนแถบเกินกลาง: โยกแรงขึ้นชัด ๆ
    const bodyShiftX = moveX + p.angleX * H.r * 0.035 * Math.min(1, s.weight) + p.angleZ * H.r * 0.03 * Math.min(1, s.bodyTilt) + (this.full ? 0 : (this.sway.x * 0.06 + more * 0.13) * H.r);
    const headBob = -breath * H.r * 0.006 + moveY;
    const bottom = this.body.y + this.body.h;
    const bones = this.pose(p, bodyShiftX, headBob, breath);
    // จุดบนลำตัวตรงนี้เลื่อนไปไหน (โคนของเส้นกระดูกเกาะอยู่ตรงนั้น)
    const trunk = (q) => {
      if (this.full) { const m = bones.get(q.y > this.pelvis.y - H.r * 0.3 ? 'hips' : 'chest'); return { x: m[0] * q.x + m[2] * q.y + m[4], y: m[1] * q.x + m[3] * q.y + m[5] }; }
      return { x: q.x + bodyShiftX * clamp((bottom - q.y) / Math.max(1, bottom - H.neckY), 0, 1), y: q.y + moveY - breath * H.r * 0.012 * clamp((bottom - q.y) / Math.max(1, this.body.h), 0, 1) };
    };
    if (this.rods?.length) this.poseRods(p, bones, trunk);

    // ชิ้นไหนผิดพลาดให้อยู่นิ่งตามที่วาด ไม่ทำให้ทั้งตัวค้าง
    for (const item of this.items) try {
      const { layer, def, mesh } = item;
      let P = mesh.pos;
      // เงาโคนใช้ mesh ร่วมกับหน้าม้าที่เพิ่งขยับไปแล้ว
      if (item.shadeOf) { item.alpha = item.shadeOf.alpha * item.shadeOf.layer.opacity * s.bangShade; continue; }
      if (item.castOf) continue; // คำนวณท้ายสุด หลังหน้าม้าขยับเสร็จ
      P.set(mesh.base);
      item.alpha = item.virtual ? p.blush : 1;
      const part = layer.part;

      if (part === 'tongue_out') this.shapeTongue(item, mouth);
      else if (part === 'fang') this.shapeFang(item, mouth, p);
      else if (part.startsWith('mp_')) { this.shapeMouthPart(item); if (part === 'mp_tongue' && !this.rawMouth && VT.tongueUse(s) === 'none') item.alpha = 0; }
      else if (def.group === 'mouth') {
        item.alpha = part === mouth ? 1 : 0;
        const cx = (mesh.x0 + mesh.x1) / 2;
        // ไม่ได้วาดปากยิ้มกว้าง: ยืดปากยิ้มปิดให้แทน
        if (part === mouth && part === 'mouth_smile_closed' && p.grin > 0 && !this.have.has('mouth_grin')) {
          for (let i = 0; i < P.length; i += 2) {
            const u = (P[i] - cx) / Math.max(1, (mesh.x1 - mesh.x0) / 2);
            P[i] = cx + (P[i] - cx) * (1 + 0.45 * p.grin);
            P[i + 1] -= u * u * p.grin * (mesh.y1 - mesh.y0) * 0.35;
          }
        }
        this.shapeMouth(item, p, mouth);
      }
      if (def.group === 'mouth' && part !== 'tongue_out') this.placeMouth(item, mouth);
      if (def.group === 'eye') this.deformEye(item, p);
      if (part === 'brow') this.deformBrow(item, p);
      if (item.bones && (!item.rod || item.rodMixed)) this.bend(item, P);
      if (part === 'ear_fluff') {
        // ขนปุย: ปลายขนไหวตามหลังหูนิดหน่อย
        const c = this.chains[(item.lead || item).layer.id], push = clamp((c.v[0] || 0) * 0.02 + Math.sin(this.time * 2.3 + (item.side === 'L' ? 0 : 1)) * s.wind * 0.06, -0.12, 0.12) * (mesh.y1 - mesh.y0);
        for (let i = 0; i < P.length; i += 2) P[i] += push * clamp((mesh.y1 - mesh.base[i + 1]) / (mesh.y1 - mesh.y0), 0, 1) ** 1.5;
      }
      if (item.tuft && s.tuftLift) {
        // ดีดขึ้น: งัดรอบโคน ช่วงใกล้โคนงัดมาก ปลายค่อย ๆ โค้งตกกลับ (หมุนอย่างเดียว ลายเส้นไม่ยับ)
        const c = item.tuftBase, dir = (mesh.x0 + mesh.x1) / 2 >= c.x ? 1 : -1, grow = 1 + 0.12 * s.tuftLift;
        for (let i = 0; i < item.tuft.length; i++) {
          const t = clamp((item.tuft[i] - 0.25) / 0.75, 0, 1);
          const a = dir * s.tuftLift * 1.25 * (1 - 0.72 * t * t * (3 - 2 * t)), ca = Math.cos(a) * grow, sa = Math.sin(a) * grow;
          const dx = P[i * 2] - c.x, dy = P[i * 2 + 1] - c.y;
          P[i * 2] = c.x + dx * ca + dy * sa;
          P[i * 2 + 1] = c.y - dx * sa + dy * ca;
        }
      }
      if (puffing && !item.rod) {
        if (part.startsWith('hair_')) {
          const bang = part === 'hair_front';
          for (let i = 0; i < P.length; i += 2) {
            const [x, y] = this.hairAt(P[i], P[i + 1]), [u, v] = bang ? this.bangAt(P[i], P[i + 1]) : [0, 0];
            P[i] += x + u; P[i + 1] += y + v;
          }
        }
        else if ((part === 'accessory' && item.bulge) || (VT.isHang(part) && item.host?.layer.part.startsWith('hair_'))) {
          // กิ๊บและของห้อยบนผม: เลื่อนทั้งชิ้นตามผมตรงที่ติดอยู่
          const c = VT.isHang(part) ? item.bones[0] : { x: (mesh.x0 + mesh.x1) / 2, y: (mesh.y0 + mesh.y1) / 2 }, [x0, y0] = this.hairAt(c.x, c.y), [u, v] = part === 'accessory' || item.host?.layer.part === 'hair_front' ? this.bangAt(c.x, c.y) : [0, 0], x = x0 + u, y = y0 + v;
          for (let i = 0; i < P.length; i += 2) { P[i] += x; P[i + 1] += y; }
        }
      }
      if (emoteOnly.has(layer.name) && !this.shown?.has(layer.name)) item.alpha = 0;
      // อ้าปากแล้วคางยืดลง: ส่วนล่าง 30% ของใบหน้า
      if (jawDrop && (part === 'face' || part === 'face_item' || def.group === 'mouth')) {
        for (let i = 1; i < P.length; i += 2) P[i] += jawDrop * clamp((P[i] - jawTop) / (H.ry * 0.6), 0, 1);
      }
      if (item.stick) item.turn = 0; // ตั้งใหม่ใน followHost
      if (item.rodBind && !item.rodMixed && item.alpha > 0) { this.bendRod(item); continue; }
      if (item.still && def.group === 'static' && item.rod[0].pts[0].y > H.neckY) { const r = item.rod[0].pts[0]; if (this.full) apply(bones.get(r.y > this.pelvis.y ? 'hips' : 'chest'), P); else { const q = trunk(r); for (let i = 0; i < P.length; i += 2) { P[i] += q.x - r.x; P[i + 1] += q.y - r.y; } } continue; }
      if (def.group === 'static' || item.alpha <= 0) continue;

      if (['head', 'eye', 'mouth', 'hair'].includes(def.group)) {
        const depth = def.depth + layer.depthAdj;
        const sphere = part === 'hair_back' || part === 'hair_ear' ? 0 : 1;
        const root = item.root, sink = s.bangRoot * 0.55;
        // ของห้อย: คิดแค่จุดที่ห้อย แล้วพาไปทั้งชิ้น รูปทรงจะได้ไม่ถูกบีบตามความโค้งของหัว
        const hang = VT.isHang(part) ? { x: item.bones[0].x, y: item.bones[0].y } : null, all = P;
        if (hang) P = Float32Array.of(hang.x, hang.y);
        for (let i = 0; i < P.length; i += 2) {
          const dx = P[i] - H.cx, dy = P[i + 1] - H.cy;
          const nx = dx / (H.rx * 1.2), ny = dy / (H.ry * 1.2);
          const deep = (root ? root[i / 2] * sink : 0) - (item.bulge ? item.bulge[i / 2] * s.bangCurve : 0) - (item.free ? item.free[i / 2] * s.tuftLift * 0.22 : 0);
          const z = (dome(nx * nx + ny * ny) * 0.55 * sphere + depth * 0.45 - deep) * H.r;
          const x1 = (dx * cyaw + z * syaw) * (1 + sp * Math.tanh(ny) * 0.16);
          // ก้ม-เงยใช้ความโค้งแนวนอนแค่บางส่วน แล้วช่วยด้วยการหดมุมบน/ล่างแทน
          const zFlat = (dome(ny * ny) * 0.55 * sphere + depth * 0.45 - deep) * H.r;
          const zp = lerp(zFlat, z, s.pitchCurve);
          const y1 = dy * cp - (zp * cyaw - dx * syaw) * sp;
          const x = H.cx + x1 + syaw * H.r * 0.1, y = H.cy + y1 - sp * H.r * 0.06;
          const rx = x - H.neckX, ry = y - H.neckY;
          P[i] = H.neckX + rx * cr - ry * sr;
          P[i + 1] = H.neckY + rx * sr + ry * cr;
        }
        if (hang) {
          const [tx, ty] = P;
          for (let i = 0; i < all.length; i += 2) {
            const x = all[i] - hang.x, y = all[i + 1] - hang.y;
            all[i] = tx + x * cr - y * sr; all[i + 1] = ty + x * sr + y * cr;
          }
          P = all;
        }
        apply(bones.head, P);
        item.turn = theta;
      } else if (def.group === 'neck') {
        for (let i = 0; i < P.length; i += 2) {
          const x = P[i], y = P[i + 1];
          const top = clamp((mesh.y1 - y) / Math.max(1, mesh.y1 - mesh.y0), 0, 1);
          const rx = x - H.neckX, ry = y - H.neckY;
          P[i] = x + (rx * (cr - 1) - ry * sr + syaw * H.r * 0.12) * top;
          P[i + 1] = y + (rx * sr + ry * (cr - 1) - sp * H.r * 0.08) * top;
        }
        apply(bones.head, P);
      } else if (def.group === 'limb') {
        let m = bones.get(item.rodMixed && /^(shoulder|upperarm|forearm|hand|finger)$/.test(def.bone) ? 'chest' : def.bone === 'finger' ? 'hand' : def.bone, item.side);
        if (def.bone === 'finger') {
          const curl = clamp(item.side === 'L' ? p.curlL : p.curlR, 0, 1), c = item.pivot;
          for (let i = 1; i < P.length; i += 2) P[i] = c.y + (P[i] - c.y) * (1 - curl * 0.55);
          m = mul(m, rotAt(c, (item.side === 'L' ? -1 : 1) * curl * 0.5));
        }
        // ลำตัวบนขยายตามลมหายใจ
        if (def.bone === 'chest') {
          const cx = (mesh.x0 + mesh.x1) / 2;
          for (let i = 0; i < P.length; i += 2) P[i] = cx + (P[i] - cx) * (1 + breath * 0.006);
        }
        apply(m, P);
        item.turn = Math.atan2(m[1], m[0]);
      } else {
        // โมเดลครึ่งตัวแบบเลเยอร์ลำตัวเดียว
        for (let i = 0; i < P.length; i += 2) {
          const x = P[i], y = P[i + 1];
          P[i] = x + bodyShiftX * clamp((bottom - y) / Math.max(1, bottom - H.neckY), 0, 1);
          P[i + 1] = y + moveY - breath * H.r * 0.012 * clamp((bottom - y) / Math.max(1, this.body.h), 0, 1);
        }
      }
      if (item.rodBind && item.rodMixed) this.bendRod(item);
      // ปกหลังคออยู่ลึกกว่าคอ: ขอบบนเลื่อนสวนทางที่หันนิดหน่อย ส่วนฐานติดเสื้อ
      if (part === 'collar_back') {
        const h = Math.max(1, mesh.y1 - mesh.y0), B = mesh.base;
        for (let i = 0; i < P.length; i += 2) { const k = clamp((mesh.y1 - B[i + 1]) / h, 0, 1) * H.r; P[i] -= syaw * 0.05 * k; P[i + 1] += sp * 0.05 * k; }
      }
    } catch (err) {
      item.mesh.pos.set(item.mesh.base);
      this.report(item.layer.name || item.layer.part, err);
    }
    for (const [what, run] of [['ผมข้าง', () => this.twistLocks(p)], ['ปรับทรงเอง', () => this.applyShapes(felt)], ['เครื่องประดับ', () => { for (const it of this.items) if (it.stick && it.alpha > 0) this.followHost(it); }], ['กาว', () => this.applyGlue()]]) try { run(); } catch (err) { this.report(what, err); }
    // เงาตกลงล่างเล็กน้อย และเลื่อนสวนทางที่หัน เพราะหน้าม้าลอยอยู่หน้าหน้าผาก
    for (const it of this.casts) {
      const from = it.castOf, P = it.mesh.pos, F = from.mesh.pos, high = from.tuft ? s.tuftLift : 0;
      const sx = -syaw * H.r * (0.07 + high * 0.2), sy = H.r * (0.055 + sp * 0.05 + high * 0.16), ox = sx * cr - sy * sr, oy = sx * sr + sy * cr; // เงาหมุนไปกับหัว
      it.alpha = from.alpha * from.layer.opacity * s.bangShade * 0.7;
      for (let i = 0; i < P.length; i += 2) { P[i] = F[i] + ox; P[i + 1] = F[i + 1] + oy; }
    }
  }
};
})();
