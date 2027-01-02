'use strict';
// โครงสร้างโมเดล, อ่าน PSD, บันทึก/โหลดโปรเจกต์
(() => {
const VT = window.VT;
const MAX_SIDE = 2048;
let uid = 1;

VT.makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

// แคนวาสที่ต้องอ่านพิกเซลบ่อย: เก็บในแรมปกติ อ่านกลับมาได้ทันทีไม่ต้องรอการ์ดจอ
VT.layerCanvas = (w, h) => { const c = VT.makeCanvas(w, h); c.getContext('2d', { willReadFrequently: true }); return c; };
// จำผลที่คำนวณจากภาพของเลเยอร์ ภาพเปลี่ยนเมื่อไรค่อยคิดใหม่
const memos = new WeakMap();
let picture = 1;
function memoOf(l) {
  let m = memos.get(l.canvas);
  if (!m || m.version !== l.version) memos.set(l.canvas, (m = { version: l.version, id: picture++, map: new Map() }));
  return m;
}
VT.memo = (l, key, make) => { const { map } = memoOf(l); if (!map.has(key)) map.set(key, make()); return map.get(key); };
// แบบมีเงื่อนไข: เก็บแค่ผลล่าสุด คิดใหม่เมื่อ sig เปลี่ยน
VT.memoLast = (l, key, sig, make) => { const { map } = memoOf(l), old = map.get(key); if (old?.sig === sig) return old.value; const value = make(); map.set(key, { sig, value }); return value; };
VT.layerSig = (l) => [memoOf(l).id, l.x, l.y, l.dx, l.dy, l.w, l.h, l.scale, l.rot || 0].join();

VT.defaultSettings = () => ({
  physics: {
    hair_front: { segments: 3, softness: 0.45, bounce: 0.55, amount: 0.8 },
    hair_side:  { segments: 3, softness: 0.55, bounce: 0.6,  amount: 1.0 },
    hair_ear:   { segments: 3, softness: 0.6,  bounce: 0.55, amount: 0.9 },
    hair_back:  { segments: 4, softness: 0.65, bounce: 0.55, amount: 0.8 },
    ahoge:      { segments: 2, softness: 0.4,  bounce: 0.85, amount: 1.2 },
    ear:        { segments: 2, softness: 0.25, bounce: 0.75, amount: 0.5 },
    tail:       { segments: 4, softness: 0.6,  bounce: 0.6,  amount: 0.9 },
    skirt:      { segments: 2, softness: 0.5,  bounce: 0.5,  amount: 0.5 },
    charm:      { segments: 3, softness: 0.6,  bounce: 0.85, amount: 1 },
    cord:       { segments: 4, softness: 0.75, bounce: 0.7,  amount: 1 },
    cloth_back: { segments: 3, softness: 0.55, bounce: 0.4, amount: 0.45 },
    coat:       { segments: 4, softness: 0.65, bounce: 0.45, amount: 0.6 },
    wing:       { segments: 3, softness: 0.5,  bounce: 0.5,  amount: 0.6 },
  },
  light: {}, scene: {}, shows: [], tongue: {}, wear: { items: [], on: {} },
  weight: 1, bodyTilt: 1, neckSway: 0, swaySpeed: 0.5, tiltTurn: 1, wingFlap: 0.35, wingSpeed: 0.5,
  wind: 0.15, browThrough: true,
  turnX: 1, turnY: 1, tilt: 1, breath: 1,
  turnL: 1, turnR: 1, turnU: 1, turnD: 1, mouthSmooth: 0.5, jaw: 0.05, sway: 0.35, lidLevel: 0, lidBend: 0.3, lowerFollow: 1, pitchCurve: 0.5, irisBounce: 0.05, gazeL: 1, gazeR: 1, gazeU: 1, gazeD: 1, irisClip: true, lashFlick: 0.1,
  emotes: [
    { name: 'ช็อก', key: 'KeyJ', hold: false, iris: 0.5, blush: 0, eyes: 1.15, smile: 0, brow: 0.8, mouth: 'o', show: '' },
    { name: 'เขิน', key: 'KeyK', hold: false, iris: 1, blush: 1, eyes: 0.85, smile: 0.5, brow: 0.3, mouth: '', show: '' },
  ],
  bangRoot: 0.7, bangCurve: 0.7, bangShade: 0.8, tuftLift: 0.7, hairPuff: 0.13, mouthRest: 0.3, mouthBend: 1, mouthHeight: 1, mouthAt: {}, mouthKind: '', mouthTilt: 1, ready: { on: false }, catMouth: false, catCurve: 1, catGap: 0.5,
  neckX: 0, neckY: 0, joints: {}, glues: [], rods: [], cages: [], glueSoft: 0.6,
  view: { zoom: 1, x: 0, y: 0 },
  bg: '#00ff00',
});

// หาขอบเขตพิกเซลที่ไม่โปร่งใส
function alphaBounds(canvas) {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function crop(canvas, r) {
  const c = VT.layerCanvas(r.w, r.h);
  c.getContext('2d').drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  return c;
}

// สร้างเลเยอร์จาก canvas ที่วางอยู่ตำแหน่ง (left, top) บนเอกสาร
VT.newId = () => uid++;
VT.makeLayer = function (name, source, left = 0, top = 0, extra = {}) {
  const b = alphaBounds(source);
  if (!b) return null;
  const canvas = crop(source, b);
  return {
    id: uid++, name, canvas, x: left + b.x, y: top + b.y, w: b.w, h: b.h,
    part: VT.guessPart(name, extra.path), visible: true, opacity: 1,
    dx: 0, dy: 0, scale: 1, depthAdj: 0, version: 0, ...extra,
  };
};

VT.hitLayer = function (layer, px, py) {
  const { u, v } = VT.layerUV(layer, px, py);
  const x = Math.floor(u * layer.w), y = Math.floor(v * layer.h);
  if (x < 0 || y < 0 || x >= layer.w || y >= layer.h) return false;
  return layer.canvas.getContext('2d').getImageData(x, y, 1, 1).data[3] > 40;
};

VT.loadPSD = async function (buffer) {
  if (!window.VT_PSD) await new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), {
    src: 'vendor/ag-psd.js', onload: ok, onerror: () => fail(new Error('โหลดตัวอ่าน PSD ไม่ได้ กรุณาต่ออินเทอร์เน็ตแล้วลองใหม่')),
  })));
  const agPsd = window.VT_PSD;
  let skippedEmpty = 0;
  const layers = [];
  const size = (psd) => Math.min(1, MAX_SIDE / Math.max(psd.width, psd.height));
  // ย่อและตัดขอบทีละเลเยอร์ตอนอ่าน ไม่ถือภาพเต็มขนาดของทุกเลเยอร์พร้อมกัน (แท็บเล็ตแรมน้อยจะล่ม)
  const bytes = (d) => (d instanceof Uint8ClampedArray ? d : Uint8ClampedArray.from(d, d instanceof Uint16Array ? (v) => v / 257 : (v) => v * 255)); // ไฟล์ 16/32 บิต
  const onLayer = (node, img, psd) => {
    if (!img) return;
    const k = size(psd), W = img.width, H = img.height, d = bytes(img.data);
    const left = node.left || 0, top = node.top || 0;
    const xa = Math.max(0, -left), xz = Math.min(W, psd.width - left), ya = Math.max(0, -top), yz = Math.min(H, psd.height - top);
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = ya; y < yz; y++) for (let x = xa, i = (y * W + xa) * 4 + 3; x < xz; x++, i += 4) if (d[i] > 8) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; y1 = y;
    }
    const m = node.mask, mask = m?.imageData;
    if (m) delete m.imageData;
    if (node.realMask) delete node.realMask.imageData;
    if (x1 < 0) return;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const full = VT.makeCanvas(w, h);
    full.getContext('2d').putImageData(new ImageData(d, W, H), -x0, -y0, x0, y0, w, h);
    const X = Math.floor((left + x0) * k), Y = Math.floor((top + y0) * k);
    const out = VT.layerCanvas(Math.ceil((left + x1 + 1) * k) - X, Math.ceil((top + y1 + 1) * k) - Y), g = out.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, (left + x0) * k - X, (top + y0) * k - Y, w * k, h * k);
    full.width = full.height = 0; // คืนแรมทันที
    if (mask && !m.disabled) {
      // เลเยอร์มาสก์ของ PSD เป็นภาพเทา: ใช้ความสว่างเป็นค่าความทึบ
      const src = VT.makeCanvas(mask.width, mask.height), mc = VT.makeCanvas(out.width, out.height), mg = mc.getContext('2d', { willReadFrequently: true });
      src.getContext('2d').putImageData(new ImageData(bytes(mask.data), mask.width, mask.height), 0, 0);
      mg.fillStyle = (m.defaultColor ?? 0) > 127 ? '#fff' : '#000';
      mg.fillRect(0, 0, mc.width, mc.height);
      mg.drawImage(src, (m.left || 0) * k - X, (m.top || 0) * k - Y, mask.width * k, mask.height * k);
      src.width = src.height = 0;
      const md = mg.getImageData(0, 0, mc.width, mc.height).data, part = g.getImageData(0, 0, out.width, out.height);
      for (let i = 0; i < part.data.length; i += 4) part.data[i + 3] = (part.data[i + 3] * md[i]) / 255;
      g.putImageData(part, 0, 0);
    }
    node.canvas = out;
    node.at = [X, Y];
  };
  const psd = agPsd.readPsd(buffer, { skipThumbnail: true, skipCompositeImageData: true, skipLinkedFilesData: true, useImageData: true, onLayer });
  agPsd.freePool();
  const k = size(psd), width = Math.round(psd.width * k), height = Math.round(psd.height * k);

  // ชื่อโหมดของ PSD → ของโปรแกรม (โหมดที่ไม่รองรับจะแสดงแบบปกติ)
  const blendOf = (node) => ({ multiply: 'multiply', screen: 'screen', 'linear dodge': 'add', overlay: 'overlay', 'soft light': 'soft-light', 'hard light': 'hard-light', darken: 'darken', lighten: 'lighten', 'color dodge': 'color-dodge',
    // โหมดที่ไม่มีในโปรแกรม ใช้ตัวที่ใกล้ที่สุด ไม่งั้นแสงในตาจะกลายเป็นกล่องสีเทา
    'linear light': 'hard-light', 'vivid light': 'hard-light', 'pin light': 'hard-light', 'hard mix': 'hard-light', 'color burn': 'multiply', 'linear burn': 'multiply', 'darker color': 'darken', 'lighter color': 'lighten' })[node.blendMode];

  // children ของ ag-psd เรียงจากล่างสุด → บนสุด
  const walk = (children, path, hidden, opacity, group) => {
    for (const node of children || []) {
      const nodeHidden = hidden || !!node.hidden;
      const op = opacity * (node.opacity ?? 1);
      if (node.children) { walk(node.children, `${path} ${node.name || ''}`.trim(), nodeHidden, op, blendOf(node) || group); continue; }
      if (!node.canvas) { skippedEmpty++; continue; }
      // เก็บภาพเต็มเลเยอร์เสมอ การครอบตัดให้ผู้ใช้เลือกเองในแท็บเลเยอร์
      const layer = VT.makeLayer(node.name || 'layer', node.canvas, ...node.at, { path });
      node.canvas.width = node.canvas.height = 0;
      delete node.canvas;
      if (!layer) { skippedEmpty++; continue; }
      layer.visible = !nodeHidden;
      layer.opacity = op;
      const blend = blendOf(node) || group;
      if (blend) layer.blend = blend;
      // ปาก/ตาหลับที่ซ่อนไว้ใน PSD ยังต้องใช้ตอนขยับ
      if (nodeHidden && /^(mouth_|mp_|eye_|tongue_out)/.test(layer.part)) layer.visible = true;
      layers.push(layer);
    }
  };
  walk(psd.children, '', false, 1);
  if (!layers.length) throw new Error('ไม่พบเลเยอร์ที่มีภาพในไฟล์นี้ (ต้องเป็น PSD ที่แยกเลเยอร์ และเป็นโหมดสี RGB 8 บิต)');
  const made = { width, height, layers, settings: VT.defaultSettings(), skippedEmpty };
  VT.fixGrayShine(made);
  return made;
};

// โบว์ ริบบิ้น ฯลฯ ที่เดาว่าเป็นเครื่องประดับหัว แต่อยู่ต่ำกว่าคาง: เป็นของติดตัว
VT.sortDeco = function (model) {
  if (!model.layers.some((l) => l.part === 'face')) return;
  const head = VT.headFrame(model);
  for (const l of model.layers) if (l.part === 'accessory' && l.y + l.dy + l.h / 2 > head.cy + head.ry * 1.12) l.part = 'deco';
};

// เส้นผ่าซ้าย-ขวา: ยึดกลางจมูก ไม่มีจมูกใช้กลางตาทั้งสองข้าง แล้วค่อยใช้กลางใบหน้า
VT.noseLine = function (model) {
  const spot = (list) => {
    let sum = 0, n = 0;
    for (const l of list) {
      const { width: w, height: h } = l.canvas, d = l.canvas.getContext('2d').getImageData(0, 0, w, h).data;
      for (let i = 3, p = 0; i < d.length; i += 4, p++) if (d[i] > 40) { sum += VT.layerPoint(l, ((p % w) + 0.5) / w, (Math.floor(p / w) + 0.5) / h).x * d[i]; n += d[i]; }
    }
    return n ? sum / n : null;
  };
  const nose = spot(model.layers.filter((l) => l.part === 'nose'));
  if (nose !== null) return { x: nose, from: 'nose' };
  const eyes = VT.boundsOf(model.layers.filter((l) => l.visible && /^(eyewhite|iris|lash|lid_upper)$/.test(l.part)));
  return eyes ? { x: eyes.x + eyes.w / 2, from: 'eyes' } : { x: VT.headFrame(model).cx, from: 'face' };
};
// แบ่งหนึ่งเลเยอร์ตามเส้นตั้งที่ x (พิกัดเอกสาร) · เส้นที่ติดกันเป็นชิ้นเดียวอยู่ด้วยกัน ตัดตรงเส้นเฉพาะชิ้นที่พาดสองฝั่งจริง
// คืน null ถ้าเลเยอร์นี้มีข้างเดียว
VT.cutSides = function (l, x, dry = false) {
  const { width: W, height: H } = l.canvas, g = l.canvas.getContext('2d'), img = g.getImageData(0, 0, W, H), D = img.data;
  const o = VT.layerPoint(l, 0, 0).x, ax = (VT.layerPoint(l, 1, 0).x - o) / W, ay = (VT.layerPoint(l, 0, 1).x - o) / H;
  const right = (px, py) => o + ax * (px + 0.5) + ay * (py + 0.5) >= x;
  let L = 0, Rr = 0;
  for (let y = 0, i = 3; y < H; y++) for (let px = 0; px < W; px++, i += 4) if (D[i] > 24) right(px, y) ? Rr++ : L++;
  if (!L || !Rr || Math.min(L, Rr) / (L + Rr) < 0.1) return null;
  if (dry) return [];
  const side = new Uint8Array(W * H), seen = new Uint8Array(W * H), stack = new Int32Array(W * H); // 1 = ซ้าย 2 = ขวา
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || D[s * 4 + 3] <= 3) continue;
    let top = 0, end = 0, a = 0, b = 0; stack[end++] = s; seen[s] = 1;
    while (top < end) {
      const p = stack[top++], px = p % W, py = (p / W) | 0; right(px, py) ? b++ : a++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy, q = ny * W + nx;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[q] && D[q * 4 + 3] > 3) { seen[q] = 1; stack[end++] = q; }
      }
    }
    const whole = Math.min(a, b) / (a + b) < 0.12 ? (a > b ? 1 : 2) : 0;
    for (let i = 0; i < end; i++) { const p = stack[i]; side[p] = whole || (right(p % W, (p / W) | 0) ? 2 : 1); }
  }
  const made = [];
  for (const [n, suffix] of [[1, 'ซ้าย'], [2, 'ขวา']]) {
    const c = VT.makeCanvas(W, H), h = c.getContext('2d'), out = h.createImageData(W, H);
    for (let p = 0; p < W * H; p++) if (side[p] === n) for (let k = 0; k < 4; k++) out.data[p * 4 + k] = D[p * 4 + k];
    h.putImageData(out, 0, 0);
    const part = VT.makeLayer(`${l.name} ${suffix}`, c, l.x, l.y);
    if (!part) continue;
    const { id, name, canvas, x: X, y: Y, w, h: hh, dx, dy, version, key, lightMap, ...rest } = l;
    Object.assign(part, structuredClone(rest));
    // ชิ้นที่เคยย่อ หมุน หรือย้ายไว้ ต้องอยู่ที่เดิม
    const at = VT.layerPoint(l, (part.x - l.x + part.w / 2) / l.w, (part.y - l.y + part.h / 2) / l.h);
    part.dx = at.x - part.x - part.w / 2; part.dy = at.y - part.y - part.h / 2;
    made.push(part);
  }
  return made.length === 2 ? made : null;
};
// แบ่งหลายเลเยอร์พร้อมกัน ชิ้นที่ครอบตัดไว้ (เช่น ตาดำในตาขาว) ตามไปอยู่กับข้างที่ใกล้กว่า
VT.splitAt = function (model, list, x) {
  const halves = new Map(), cx = (l) => l.x + l.dx + l.w / 2, out = [];
  for (const l of model.layers) { const made = list.includes(l) ? VT.cutSides(l, x) : null; if (made) { halves.set(l.id, made); out.push(...made); } else out.push(l); }
  for (const l of out) { const made = halves.get(l.clip); if (made) l.clip = made.reduce((a, b) => (Math.abs(cx(a) - cx(l)) <= Math.abs(cx(b) - cx(l)) ? a : b)).id; }
  model.layers = out;
  return halves.size;
};
// ก๊อปตา-คิ้วข้างหนึ่งไปอีกข้างแบบกระจก โดยใช้เส้นตั้งที่ x เป็นกระจก · อีกข้างของเดิมถูกแทนที่
VT.flipShapes = (shapes) => Object.fromEntries(Object.entries(shapes).map(([k, s]) => {
  const pts = s.pts.map((p) => ({ ...p, u: 1 - p.u, dx: -p.dx })); if (s.axis === 'x') pts.reverse();
  return [{ left: 'right', right: 'left', left_half: 'right_half', right_half: 'left_half', tilt_l: 'tilt_r', tilt_r: 'tilt_l' }[k] || k, { ...s, pts }];
}));
// แสงในตาที่พื้นเป็นสีเทากลาง: วาดไว้สำหรับโหมดแสงจ้าใน PSD แต่โหมดหายไปตอนนำเข้า เลยเห็นเป็นกล่องเทา
VT.fixGrayShine = function (model) {
  let n = 0;
  for (const l of model.layers) {
    if (l.part !== 'eye_shine' || (l.blend && l.blend !== 'normal')) continue;
    const d = l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data, lum = []; let color = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { lum.push((d[i] + d[i + 1] + d[i + 2]) / 3); color += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); }
    if (lum.length < 9 || color / lum.length > 14) continue;
    lum.sort((a, b) => a - b); const low = lum[Math.floor(lum.length * 0.2)];
    if (low > 95 && low < 160 && lum[Math.floor(lum.length * 0.05)] > 85) { l.blend = 'hard-light'; n++; }
  }
  return n;
};
// ชนิดที่แยกละเอียดขึ้นภายหลัง: ไฟล์เก่ายังเป็นชนิดรวมอยู่ จัดใหม่ตามชื่อ
VT.refineEyes = function (model) {
  const was = { lid_upper: ['lash', 'other'], lid_lower: ['lash_lower', 'lash', 'other'], eye_shade: ['eyewhite', 'other'], lash_strand: ['lash', 'lash_lower'] };
  let n = 0;
  for (const l of model.layers) { const g = VT.guessPart(l.name, l.path); if (was[g]?.includes(l.part)) { l.part = g; n++; } }
  return n;
};
const middle = (l) => VT.layerPoint(l, 0.5, 0.5);
// ชิ้นของตาข้างหนึ่ง เรียงจากหน้าสุดไปหลังสุด: ชนิดตา-คิ้ว ชิ้นที่ครอบตัดอยู่ในนั้น และชิ้นไม่ระบุชนิดที่วางอยู่บนตา
VT.eyeSet = function (model, x, side) {
  const on = (l) => (middle(l).x < x ? 'L' : 'R') === side, set = model.layers.filter((l) => VT.isFacePair(l.part) && on(l)), ids = new Set(set.map((l) => l.id));
  const box = VT.boundsOf(set.filter((l) => l.part !== 'brow'));
  for (const l of model.layers) {
    if (ids.has(l.id) || !on(l)) continue;
    const p = middle(l), loose = l.part === 'other' && box && p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h && l.w * l.scale < box.w * 1.3 && l.h * l.scale < box.h * 1.3;
    if (ids.has(l.clip) || loose) { set.push(l); ids.add(l.id); }
  }
  return model.layers.filter((l) => ids.has(l.id)).reverse();
};
VT.mirrorEyes = function (model, x, side, keepShine = true, only = null) {
  const other = side === 'L' ? 'ขวา' : 'ซ้าย', mine = side === 'L' ? 'ซ้าย' : 'ขวา', from = VT.eyeSet(model, x, side).filter((l) => !only || only.has(l.id)).reverse();
  if (!from.length) return 0;
  const gone = new Set(VT.eyeSet(model, x, side === 'L' ? 'R' : 'L')), lost = new Set([...gone].map((l) => l.id)), twin = new Map(), plain = (n) => n.replace(/[\s_-]*\(?(ซ้าย|ขวา|left|right|[LR])\)?\s*$/i, '').trim() || n;
  // ประกายอิงกลางตาดำ ไม่มีตาดำค่อยอิงตาขาว
  const big = (k) => from.filter((l) => l.part === k).sort((a, b) => b.w * b.h - a.w * a.h)[0], pupil = big('iris') || big('eyewhite'), eye = pupil && middle(pupil);
  for (const l of from) {
    const { id, name, canvas, dx, dy, version, key, lightMap, bones, shapes, ...rest } = l, keep = keepShine && l.part === 'eye_shine' && eye;
    const c = VT.layerCanvas(canvas.width, canvas.height), g = c.getContext('2d');
    if (!keep) { g.translate(canvas.width, 0); g.scale(-1, 1); }
    g.drawImage(canvas, 0, 0);
    // ประกายตา: แสงมาทางเดียวกันทั้งสองข้าง จึงเลื่อนไปเฉย ๆ ไม่กลับด้าน
    const p = middle(l), to = keep ? p.x + 2 * (x - eye.x) : 2 * x - p.x;
    const copy = { ...structuredClone(rest), id: VT.newId(), name: `${plain(name)} ${other}`, canvas: c, version: 0, dx: to - l.x - l.w / 2, dy };
    if (!keep && l.rot) copy.rot = -l.rot;
    if (shapes) copy.shapes = keep ? structuredClone(shapes) : VT.flipShapes(shapes); // ทรงที่ดัดไว้ตามไปด้วยแบบกลับด้าน
    twin.set(l.id, copy); l.name = `${plain(name)} ${mine}`;
  }
  // ชิ้นที่ครอบตัดอยู่ในชิ้นของข้างเดิม ให้ครอบตัดในชิ้นเดียวกันของข้างใหม่
  for (const copy of twin.values()) if (copy.clip != null) copy.clip = twin.get(copy.clip)?.id ?? (from.some((l) => l.id === copy.clip) ? null : copy.clip);
  // วางทั้งชุดติดกันเหนือชิ้นบนสุดของข้างเดิมไม่ได้ ผมอาจคั่นอยู่: วางคู่กันทีละชิ้น ลำดับหน้า-หลังจึงเหมือนกันทั้งสองข้าง
  model.layers = model.layers.filter((l) => !gone.has(l)).flatMap((l) => (twin.has(l.id) ? [l, twin.get(l.id)] : [l]));
  for (const l of model.layers) if (lost.has(l.clip)) l.clip = null;
  return from.length;
};
VT.isFacePair = (part) => part === 'brow' || (VT.PARTS[part].group === 'eye' && VT.PAIRED.includes(part));

// ถ้าเลเยอร์ตา/คิ้ว/หู มีทั้งสองข้างในเลเยอร์เดียว ให้แยกเป็นซ้าย-ขวา
VT.splitPairs = function (model, only = null) {
  // ตาและคิ้ว: ยึดจมูกเป็นเส้นผ่า
  const face = model.layers.filter((l) => VT.isFacePair(l.part) && (!only || only(l.part)));
  let count = face.length ? VT.splitAt(model, face, VT.noseLine(model).x) : 0;
  const head = VT.headFrame(model);
  const out = [];
  const halves = new Map();
  for (const l of model.layers) {
    const pair = VT.PAIRED.includes(l.part) && !VT.isFacePair(l.part) && (!only || only(l.part));
    const mid = Math.round(head.cx - l.x - l.dx);
    if (pair && mid > l.w * 0.2 && mid < l.w * 0.8 && l.w > head.rx * (l.part === 'mp_corner' ? 0.12 : 0.9)) {
      const d = l.canvas.getContext('2d').getImageData(mid, 0, 1, l.h).data;
      let empty = true;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { empty = false; break; }
      if (empty || l.part === 'wing' || only) { // ปีกสองข้างที่โคนติดกัน ตัดตรงกลางได้ เพราะโคนแทบไม่ขยับ
        const made = [];
        halves.set(l.id, made);
        for (const [suffix, sx, sw] of [['ซ้าย', 0, mid], ['ขวา', mid, l.w - mid]]) {
          const part = VT.makeLayer(`${l.name} ${suffix}`, crop(l.canvas, { x: sx, y: 0, w: sw, h: l.h }), l.x + sx, l.y);
          if (!part) continue;
          Object.assign(part, { part: l.part, visible: l.visible, opacity: l.opacity, dx: l.dx, dy: l.dy, scale: l.scale });
          if (l.clip !== undefined) part.clip = l.clip;
          if (l.rot) part.rot = l.rot;
          if (l.blend) part.blend = l.blend;
          made.push(part);
          out.push(part);
        }
        count++;
        continue;
      }
    }
    out.push(l);
  }
  const cx = (l) => l.x + l.dx + l.w / 2;
  for (const l of out) {
    const made = halves.get(l.clip);
    if (made?.length) l.clip = made.reduce((a, b) => (Math.abs(cx(a) - cx(l)) <= Math.abs(cx(b) - cx(l)) ? a : b)).id;
  }
  model.layers = out;
  return count;
};

VT.boundsOf = function (layers) {
  if (!layers.length) return null;
  const pts = layers.flatMap((l) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => VT.layerPoint(l, u, v)));
  const x0 = Math.min(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y));
  const x1 = Math.max(...pts.map((p) => p.x)), y1 = Math.max(...pts.map((p) => p.y));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

// กรอบหัว: ใช้เลเยอร์ใบหน้า ถ้าไม่มีก็ประมาณจากตา/ปาก
VT.headFrame = function (model) {
  // เลเยอร์ว่างหรือจุดเล็ก ๆ ที่หลงอยู่มุมจอ ต้องไม่ทำให้กรอบหัวเพี้ยน: นับเฉพาะชิ้นที่ใหญ่พอเมื่อเทียบกับชิ้นใหญ่สุด
  const size = (l) => l.w * l.h * l.scale * l.scale, pick = (test) => { const list = model.layers.filter((l) => test(l.part)), top = Math.max(0, ...list.map(size)); return VT.boundsOf(list.filter((l) => size(l) >= top * 0.002 && (l.w > 2 || l.h > 2 || top <= 4))); };
  let b = VT.boundsOf(((list) => { const top = Math.max(0, ...list.map(size)); return list.filter((l) => size(l) >= top * 0.08); })(model.layers.filter((l) => l.part === 'face')));
  if (!b) {
    const f = pick((p) => /^(eye|iris|lash|brow|mouth|mp_|nose)/.test(p));
    if (f) b = { x: f.x - f.w * 0.25, y: f.y - f.h * 0.6, w: f.w * 1.5, h: f.h * 2 };
  }
  if (!b) b = { x: model.width * 0.3, y: model.height * 0.15, w: model.width * 0.4, h: model.height * 0.35 };
  const s = model.settings;
  return {
    cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2, r: Math.max(b.w, b.h) / 2,
    neckX: b.x + b.w / 2 + s.neckX * b.w, neckY: b.y + b.h * 0.92 + s.neckY * b.h,
  };
};

// บีบอัดเฉพาะชิ้นที่ภาพเปลี่ยน ทีละชิ้นและไม่ขวางการวาดภาพ
VT.encodeLayers = async function (model) {
  const todo = model.layers.filter((l) => !memoOf(l).map.has('png'));
  const one = async (l) => {
    const { map } = memoOf(l);
    // toBlob รอให้เครื่องว่างก่อน เครื่องช้าอาจรอนานมาก: เกินเวลาให้บีบอัดเองทันที งานจะได้ไม่หายถ้าปิดหน้าเร็ว
    const blob = await Promise.race([new Promise((ok) => l.canvas.toBlob(ok, 'image/png')), new Promise((ok) => setTimeout(ok, 350))]);
    if (memoOf(l).map !== map || map.has('png')) return; // ถูกวาดเพิ่มระหว่างรอ: ใช้ไม่ได้
    if (!blob) { map.set('png', l.canvas.toDataURL('image/png')); await new Promise((ok) => setTimeout(ok)); return; }
    const png = await new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
    if (memoOf(l).map === map) map.set('png', png);
  };
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(one));
};
VT.serialize = function (model) {
  const { layers, ...head } = {
    app: 'vtuber-maker', version: 1, charId: model.charId, width: model.width, height: model.height, settings: model.settings, layers: 0,
  };
  // ต่อข้อความเอง ไม่ให้ JSON ต้องไล่อ่านรูปทั้งหมดทุกครั้งที่เซฟ (base64 ไม่มีอักขระที่ต้องแปลง)
  const list = model.layers.map((l) => {
    const { canvas, id, version, clip, ...rest } = l, at = model.layers.findIndex((o) => o.id === clip);
    const text = JSON.stringify({ ...rest, ...(clip === undefined ? {} : { clip: at < 0 ? null : at }) });
    return `${text.slice(0, -1)}${text.length > 2 ? ',' : ''}"png":"${VT.memo(l, 'png', () => canvas.toDataURL('image/png'))}"}`;
  });
  return `${JSON.stringify(head).slice(0, -1)},"layers":[${list.join(',')}]}`;
};

// ตัดเลเยอร์ที่ไม่มีภาพเลยออก (เหลืออย่างน้อย 1 ชิ้น) คืนจำนวนที่ตัด
VT.dropEmpty = function (layers) {
  const blank = (l) => l.w <= 2 && l.h <= 2 && !l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data.some((v, i) => i % 4 === 3 && v > 8);
  let n = 0;
  for (let i = layers.length - 1; i >= 0 && layers.length > 1; i--) if (blank(layers[i])) { const [l] = layers.splice(i, 1); for (const o of layers) if (o.clip === l.id) o.clip = null; n++; }
  return n;
};
VT.deserialize = async function (text) {
  const data = JSON.parse(text);
  if (data.app !== 'vtuber-maker') throw new Error('ไฟล์นี้ไม่ใช่โปรเจกต์ของโปรแกรมนี้');
  const layers = await Promise.all(data.layers.map(async ({ png, ...l }) => {
    const img = new Image();
    img.src = png;
    await img.decode();
    const canvas = VT.layerCanvas(img.width, img.height);
    canvas.getContext('2d').drawImage(img, 0, 0);
    const layer = { ...l, canvas, id: uid++, version: 0 };
    VT.memo(layer, 'png', () => png); // เซฟครั้งต่อไปใช้รูปเดิมได้เลย
    return layer;
  }));
  for (const l of layers) if (typeof l.clip === 'number') l.clip = layers[l.clip]?.id ?? null;
  VT.dropEmpty(layers); // เลเยอร์ว่างที่โหมดวาดเคยทิ้งไว้
  const d = VT.defaultSettings();
  // ไฟล์เก่ามีแค่ความแรงหันรวม: ย้ายมาเป็นรายทิศ
  const old = data.settings;
  if (old.turnL === undefined) Object.assign(old, { turnL: old.turnX ?? 1, turnR: old.turnX ?? 1, turnU: old.turnY ?? 1, turnD: old.turnY ?? 1, turnX: 1, turnY: 1 });
  if (old.bodyTilt === undefined) old.bodyTilt = old.weight ?? 1; // เดิมแถบเดียวคุมทั้งหันและเอียงคอ
  VT.fixGlues(data.settings);
  return { width: data.width, height: data.height, charId: data.charId, layers, settings: { ...d, ...data.settings, physics: { ...d.physics, ...data.settings.physics } } };
};

const db = () => new Promise((res, rej) => {
  const r = indexedDB.open('vtuber-maker', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
VT.store = {
  async get(key) {
    const d = await db();
    return new Promise((res, rej) => {
      const r = d.transaction('p').objectStore('p').get(key);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  async put(key, value) {
    const d = await db();
    await new Promise((res, rej) => {
      const t = d.transaction('p', 'readwrite');
      if (value === undefined) t.objectStore('p').delete(key); else t.objectStore('p').put(value, key);
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  },
  remove(key) { return this.put(key, undefined); },
  // สำเนาของงานตอนเปิดครั้งล่าสุด ไว้กู้คืนถ้างานเสียหาย
  async backup(key) {
    const text = await this.get(key), old = await this.get('backup');
    if (text && old?.text !== text) await this.put('backup', { at: Date.now(), text });
  },
  async save(model, key = 'last') {
    await VT.encodeLayers(model);
    const text = VT.serialize(model), d = await db();
    await new Promise((res, rej) => {
      const t = d.transaction('p', 'readwrite');
      t.objectStore('p').put(text, key);
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  },
  async load(key = 'last') {
    const d = await db();
    const text = await new Promise((res, rej) => {
      const r = d.transaction('p').objectStore('p').get(key);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return text ? VT.deserialize(text) : null;
  },
};
})();
