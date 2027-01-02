'use strict';
// เลือกชิ้นส่วน: รายการแบบมีรูป และหาชิ้นที่อยู่ใต้จุดที่แตะบนตัวละคร
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const folded = {}, scrolled = {};

VT.thumbOf = (l) => VT.memo(l, 'thumb', () => {
  const c = VT.layerCanvas(72, 72), k = Math.min(66 / l.canvas.width, 66 / l.canvas.height, 2), w = l.canvas.width * k, h = l.canvas.height * k, g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(l.canvas, (72 - w) / 2, (72 - h) / 2, w, h);
  return c.toDataURL('image/png');
});

// ชิ้นที่มองเห็นใต้จุดนี้ เรียงจากหน้าไปหลัง (p = พิกัดเอกสารของท่าที่กำลังแสดง)
VT.partsAt = (p, any) => { // any = เจอชิ้นเดียวก็พอ
  const out = [];
  for (const it of [...app.rig.items].reverse()) {
    if (it.virtual || !it.layer.visible || it.alpha * it.layer.opacity <= 0.02) continue;
    const at = VT.meshFind(it, p.x, p.y);
    if (!at) continue;
    const c = it.layer.canvas, x = clamp(Math.floor(at.u * c.width), 0, c.width - 1), y = clamp(Math.floor(at.v * c.height), 0, c.height - 1);
    if (c.getContext('2d').getImageData(x, y, 1, 1).data[3] > 40) { const l = it.source || it.layer; if (!out.includes(l)) out.push(l); if (any) return out; }
  }
  return out;
};

// key = ชื่อรายการ (จำตำแหน่งเลื่อนและการพับ) · peek(id|null) = ชี้แล้วให้ชิ้นนั้นเด่นบนตัวละคร
VT.partPicker = ({ key, layers, value, onPick, peek = () => {}, empty = 'ยังไม่ได้เลือก', fold = false, mark = () => false }) => {
  if (!(key in folded)) folded[key] = fold;
  const now = layers.find((l) => l.id === value);
  const face = (l) => [el('img', { src: VT.thumbOf(l), alt: '', draggable: false }), el('span', {}, el('b', { textContent: (mark(l) ? '● ' : '') + l.name }), el('small', { textContent: VT.PARTS[l.part].label }))];
  const head = el('button', { type: 'button', className: 'pick-now', title: 'กดเพื่อเปิด/พับรายการ' }, ...(now ? face(now) : [el('span', {}, el('b', { textContent: empty }))]), el('i', { textContent: '▾' }));
  const grid = el('div', { className: 'pick-grid' }, ...[...layers].reverse().map((l) => {
    const b = el('button', { type: 'button', className: l.id === value ? 'on' : '', title: `${l.name} (${VT.PARTS[l.part].label})` }, ...face(l));
    b.dataset.id = l.id;
    b.onclick = () => { peek(null); if (fold) folded[key] = true; onPick(l.id); };
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') peek(l.id); };
    b.onpointerleave = () => peek(null);
    return b;
  }));
  const box = el('div', { className: 'pick' }, head, grid);
  const show = () => { box.classList.toggle('open', !folded[key]); };
  // จำที่เลื่อนไว้ แต่ถ้าเพิ่งเลือกชิ้นใหม่ให้เลื่อนไปหา
  const settle = () => {
    const on = grid.querySelector('.on'), last = scrolled[key];
    if (last && last.value === value) grid.scrollTop = last.top;
    else if (on) grid.scrollTop = on.offsetTop - grid.clientHeight / 2 + on.offsetHeight / 2;
    scrolled[key] = { value, top: grid.scrollTop };
  };
  grid.onscroll = () => { scrolled[key] = { value, top: grid.scrollTop }; };
  head.onclick = () => { folded[key] = !folded[key]; show(); if (!folded[key]) settle(); };
  show();
  requestAnimationFrame(settle);
  return box;
};
})();
