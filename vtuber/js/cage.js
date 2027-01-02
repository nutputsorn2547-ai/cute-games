'use strict';
// ปรับทรงหลายชิ้นพร้อมกัน: จุดชุดเดียวคลุมทั้งกลุ่ม ลากแล้วทุกชิ้นในกลุ่มขยับไปด้วยกัน ทรงที่ปรับไว้ทีละชิ้นยังอยู่ครบ
// settings.cages = [{ id, keys: [รหัสเลเยอร์], shapes: { ช่วง: { pts: [{ x, y, dx, dy }] } } }]  x,y = พิกัดเอกสารของท่าปกติ
(() => {
const VT = window.VT, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = Number.isFinite;
const good = (s) => s && Array.isArray(s.pts) && s.pts.length > 0 && s.pts.length <= 24 && s.pts.every((p) => p && num(p.x) && num(p.y) && num(p.dx) && num(p.dy));
VT.cagesOf = (model) => (Array.isArray(model.settings.cages) ? model.settings.cages : []).filter((c) => c && typeof c.id === 'string' && Array.isArray(c.keys) && c.keys.length && c.shapes && typeof c.shapes === 'object');
VT.cageLayers = (model, cage) => model.layers.filter((l) => l.key && cage.keys.includes(l.key));
const mine = (rig, cage) => rig.items.filter((it) => !it.virtual && cage.keys.includes((it.source || it.layer).key));

// จุดเริ่มต้น: ตารางคลุมทุกชิ้น ยาวด้านไหนก็แบ่งด้านนั้นถี่ขึ้น
VT.autoCage = (layers) => {
  const b = VT.boundsOf(layers), k = b.w / Math.max(1, b.h), nx = k > 1.6 ? (k > 3 ? 7 : 5) : k < 0.35 ? 2 : 3, ny = k > 3 ? 2 : k < 0.6 ? (k < 0.35 ? 7 : 5) : 3, pts = [];
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) pts.push({ x: Math.round(b.x + b.w * (0.04 + (0.92 * c) / (nx - 1))), y: Math.round(b.y + b.h * (0.04 + (0.92 * r) / (ny - 1))), dx: 0, dy: 0 });
  return { pts };
};
VT.cageAt = (shape, x, y) => { const w = VT.spreadPoints(shape.pts, null)({ x, y }); return { dx: w.reduce((s, k, i) => s + k * shape.pts[i].dx, 0), dy: w.reduce((s, k, i) => s + k * shape.pts[i].dy, 0) }; };

// รวมเข้ากับทรงรายชิ้น (เรียกจาก prepareShapes)
VT.addCages = (rig, add) => { for (const cage of VT.cagesOf(rig.model)) for (const [key, shape] of Object.entries(cage.shapes)) if (Object.hasOwn(VT.SHAPE_KEYS, key) && good(shape)) for (const it of mine(rig, cage)) add(it, key, shape, cage.id); };

// จุดอยู่ตรงไหนบนภาพตอนนี้: เกาะชิ้นที่ใกล้ที่สุดในกลุ่มที่แสดงอยู่
VT.cagePoints = function (rig, cage, key, shape) {
  const items = mine(rig, cage).filter((it) => it.alpha > 0.01 && it.layer.visible);
  if (!items.length) return [];
  return shape.pts.map((p) => {
    let best = null;
    for (const it of items) { const l = it.layer, q = VT.layerUV(l, p.x, p.y), u = clamp(q.u, 0, 1), v = clamp(q.v, 0, 1), o = VT.layerPoint(l, u, v), d = Math.hypot(p.x - o.x, p.y - o.y); if (!best || d < best.d) best = { it, u, v, d, ox: p.x - o.x, oy: p.y - o.y }; }
    const { it, u, v } = best, turn = it.turn || 0, c = Math.cos(turn), s = Math.sin(turn), at = VT.meshAt(it, u, v), row = rig.shaped?.find((r) => r.item === it && r.cage === cage.id && r.key === key), w = row ? row.weight || 0 : 1;
    // หักระยะที่กลุ่มนี้ดึงชิ้นไปแล้วออกก่อน แล้วค่อยบวกระยะของจุดเอง
    let gx = 0, gy = 0;
    if (row) for (const [k, m] of VT.meshPin(it.mesh, u, v)) shape.pts.forEach((q, j) => { const t = row.table[k * shape.pts.length + j] * m; gx += t * q.dx; gy += t * q.dy; });
    const x = best.ox + (p.dx - gx) * w, y = best.oy + (p.dy - gy) * w;
    return { x: at.x + x * c - y * s, y: at.y + x * s + y * c, turn };
  });
};
// แตะบนชิ้นในกลุ่ม → พิกัดเอกสารของท่าปกติ
VT.cageFind = (rig, cage, x, y) => { for (const it of mine(rig, cage).reverse()) { if (it.alpha <= 0.01) continue; const at = VT.meshFind(it, x, y); if (at) return VT.layerPoint(it.layer, at.u, at.v); } return null; };
})();
