'use strict';
// เซฟตัวละครที่แก้แล้วออกเป็น PSD แยกเลเยอร์: ภาพที่วาดเพิ่ม ตำแหน่ง ขนาด มุม ลำดับ ชื่อ ซ่อน/แสดง ความทึบ โหมดผสม และการครอบตัด
(() => {
const VT = window.VT, app = VT.app, el = app.el, { btn, hint } = VT.ui;
const MODES = { multiply: 'multiply', screen: 'screen', add: 'linear dodge', overlay: 'overlay', 'soft-light': 'soft light', 'hard-light': 'hard light', darken: 'darken', lighten: 'lighten', 'color-dodge': 'color dodge' };
const lib = () => (window.VT_PSD_WRITE ? Promise.resolve() : new Promise((ok, fail) => document.head.append(el('script', { src: 'vendor/ag-psd-write.js', onload: ok, onerror: (e) => { e.target.remove(); fail(new Error('โหลดตัวเขียน PSD ไม่ได้ ลองเช็กอินเทอร์เน็ต')); } }))));

// ภาพของเลเยอร์ตามที่จัดไว้จริง · ไม่ได้ย่อหรือหมุนก็ใช้พิกเซลเดิม ไม่เบลอ
function bake(l) {
  const b = VT.boundsOf([l]), plain = l.scale === 1 && !l.rot && l.w === l.canvas.width && l.h === l.canvas.height;
  const left = plain ? Math.round(l.x + l.dx) : Math.floor(b.x), top = plain ? Math.round(l.y + l.dy) : Math.floor(b.y);
  const w = plain ? l.w : Math.max(1, Math.ceil(b.x + b.w) - left), h = plain ? l.h : Math.max(1, Math.ceil(b.y + b.h) - top);
  const c = VT.makeCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (plain) g.drawImage(l.canvas, 0, 0); else { g.translate(-left, -top); VT.drawLayer(g, l); g.setTransform(1, 0, 0, 1, 0, 0); }
  const img = g.getImageData(0, 0, w, h); c.width = c.height = 0;
  return { left, top, imageData: img };
}
// เลเยอร์มาสก์จากความทึบของอีกชิ้น
function maskFrom(base, at) {
  const { width: w, height: h } = at.imageData, c = VT.makeCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.translate(-at.left, -at.top); VT.drawLayer(g, base);
  const img = g.getImageData(0, 0, w, h), d = img.data; c.width = c.height = 0;
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = d[i + 3]; d[i + 3] = 255; }
  return { left: at.left, top: at.top, defaultColor: 0, imageData: img };
}
// ชื่อเลเยอร์: ถ้าเดาชนิดจากชื่อไม่ได้ ใส่ชื่อชิ้นส่วนต่อท้าย เปิดกลับมาจะได้ไม่ต้องระบุใหม่
function nameOf(l, path) {
  const name = l.name || 'เลเยอร์', label = l.part === 'body' ? 'ลำตัว' : VT.PARTS[l.part]?.label;
  if (!label || l.part === 'other' || VT.guessPart(name, path) === l.part) return name;
  return [`${name} (${label})`, `${label} ${name}`, label].find((n) => VT.guessPart(n, path) === l.part) || name;
}
// ปากและตาหลายแบบที่โปรแกรมสลับให้ตอนขยับ: ใน PSD แสดงแค่แบบหน้าปกติ ที่เหลือซ่อนไว้ ไม่งั้นซ้อนกันหมด
function resting(layers) {
  const shown = new Set(layers.filter((l) => l.visible).map((l) => l.part)), mouth = ['mouth_smile_closed', 'mouth_grin', 'mouth_frown_closed', 'mouth_smile_open', 'mouth_o'].find((p) => shown.has(p));
  const line = /closed|grin/.test(mouth || '') || ['mp_line_upper', 'mp_line_lower', 'mp_lip_upper'].some((p) => shown.has(p)); // มีปากปิดอยู่แล้ว: ซ่อนของในปากทั้งหมด
  const open = ['eyewhite', 'iris', 'lash'].some((p) => shown.has(p));
  return (l) => !(/^mouth_/.test(l.part) && (line ? l.part !== mouth || !/closed|grin/.test(mouth) : l.part !== mouth)) && !(line && /^mp_(inside|tongue|teeth|molar)/.test(l.part)) && !(/^eye_(closed|smile)$/.test(l.part) && open) && l.part !== 'tongue_out';
}

VT.toPSD = function (model, rig) {
  const { width, height } = model, rest = resting(model.layers), byId = new Map(model.layers.map((l) => [l.id, l]));
  const auto = new Map((rig?.items || []).filter((it) => it.layer && !it.virtual && it.def?.group === 'eye').map((it) => [it.layer.id, it.clipTo]));
  const whole = VT.makeCanvas(width, height), G = whole.getContext('2d', { willReadFrequently: true });
  const flat = [];
  let base = null; // ชิ้นล่างสุดของชุดครอบตัดที่ต่อกันอยู่
  for (const l of model.layers) {
    if (l.w <= 1 && l.h <= 1) continue;
    const at = bake(l), path = l.path || '', node = { name: '', path, from: l, ...at, hidden: !l.visible || !rest(l), opacity: l.opacity ?? 1, blendMode: MODES[l.blend] || 'normal' };
    const own = byId.get(l.clip), to = own || (l.clip === undefined ? byId.get(auto.get(l.id)) : null);
    let cut = null;
    if (to && base?.l === to && base.node.path === path && (to.visible || !l.visible)) { node.clipping = true; cut = to; }
    else {
      if (own && own.visible) { node.mask = maskFrom(own, at); cut = own; } else if (own) node.hidden = true;
      base = { l, node };
    }
    if (!node.hidden) {
      const c = VT.makeCanvas(at.imageData.width, at.imageData.height), g = c.getContext('2d');
      g.putImageData(at.imageData, 0, 0);
      if (cut) { g.globalCompositeOperation = 'destination-in'; g.translate(-at.left, -at.top); VT.drawLayer(g, cut); }
      G.globalAlpha = node.opacity; G.globalCompositeOperation = VT.blendOp(l); G.drawImage(c, at.left, at.top); c.width = c.height = 0;
    }
    flat.push(node);
  }
  if (!flat.length) throw new Error('ยังไม่มีเลเยอร์ให้เซฟ');
  // คืนกลุ่มเดิมจากไฟล์ต้นฉบับ เฉพาะเลเยอร์ที่ยังอยู่ติดกัน
  const children = [];
  for (let i = 0; i < flat.length;) {
    let j = i + 1; while (j < flat.length && flat[j].path === flat[i].path) j++;
    const run = flat.slice(i, j), name = run.length > 1 ? flat[i].path : '';
    for (const n of run) { n.name = nameOf(n.from, name); delete n.path; delete n.from; }
    if (name) children.push({ name, opened: true, blendMode: 'pass through', children: run }); else children.push(...run);
    i = j;
  }
  const psd = { width, height, children, imageData: G.getImageData(0, 0, width, height) }; whole.width = whole.height = 0;
  return window.VT_PSD_WRITE.writePsd(psd, { noBackground: true });
};

let busy = false;
async function save() {
  if (busy) return;
  if (!app.model) return app.status('ยังไม่มีตัวละครให้เซฟ');
  busy = true;
  try {
    app.status('กำลังทำไฟล์ PSD … ตัวละครเลเยอร์เยอะใช้เวลาสักครู่', 0);
    await lib(); await new Promise((ok) => setTimeout(ok, 60));
    const blob = new Blob([VT.toPSD(app.model, app.rig)], { type: 'image/vnd.adobe.photoshop' });
    await VT.saveFile(`ตัวละคร-${new Date().toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', '')}.psd`, blob);
  } catch (e) { console.error(e); app.status('เซฟ PSD ไม่ได้: ' + (e.message || e), 8000); } finally { busy = false; }
}
VT.savePSD = save;

const NOTE = 'ได้ภาพที่วาดและจัดเลเยอร์ไว้ เปิดแก้ต่อใน Photoshop หรือ Clip Studio ได้ · กระดูก ฟิสิก กาว และทรงที่ดัดไว้ ไม่อยู่ใน PSD ให้เก็บไฟล์ .vtm ไว้ด้วย';
const box = () => el('div', { className: 'psd-out' }, btn('เซฟเป็น PSD แยกเลเยอร์', save, 'wide'), hint(NOTE));
VT.psdBox = box;
document.querySelector('#earHairBtn').after(box());
document.querySelector('#paintPanel').append(box());
})();
