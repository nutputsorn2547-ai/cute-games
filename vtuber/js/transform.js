'use strict';
// จัดตำแหน่งเลเยอร์ในแท็บ "เลเยอร์": ลากเพื่อย้าย มุมเพื่อย่อขยาย ปุ่มกลมด้านบนเพื่อหมุน
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const canvas = document.querySelector('#xform');
const panel = document.querySelector('#xformPanel');
let id = null, on = false, raf = 0, pending = false, sliders = null;

const current = () => app.model?.layers.find((l) => l.id === id);
const dpr = () => canvas.width / canvas.getBoundingClientRect().width;
const toScreen = (p) => ({ x: p.x * app.view.scale + app.view.x, y: p.y * app.view.scale + app.view.y });
function toDoc(e) {
  const r = canvas.getBoundingClientRect(), k = dpr();
  return { x: ((e.clientX - r.left) * k - app.view.x) / app.view.scale, y: ((e.clientY - r.top) * k - app.view.y) / app.view.scale };
}
const centre = (l) => VT.layerPoint(l, 0.5, 0.5);
// ชิ้นที่กำลังจัดอยู่: หลายชิ้นถ้าเลือกไว้หลายชิ้น ไม่งั้นชิ้นเดียว
const targets = () => { const many = VT.multi.on ? VT.multi.layers() : []; if (VT.multi.on) return many; const l = current(); return l ? [l] : []; };
// กรอบรวมของทุกชิ้น ใช้แทนเลเยอร์เดียวได้ (ปุ่มจับและจุดหมุนอยู่กลางกรอบ)
function frame() {
  const list = targets();
  if (list.length < 2) return list[0] || null;
  const b = VT.boundsOf(list);
  return { ...b, dx: 0, dy: 0, scale: 1, rot: 0 };
}
// มุมทั้งสี่ (พิกัดจอ) และปุ่มหมุนเหนือขอบบน
function handles(l) {
  const c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => toScreen(VT.layerPoint(l, u, v)));
  const top = { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2 }, mid = toScreen(centre(l));
  const d = Math.hypot(top.x - mid.x, top.y - mid.y) || 1, out = 28 * dpr();
  return { corners: c, top, knob: { x: top.x + ((top.x - mid.x) / d) * out, y: top.y + ((top.y - mid.y) / d) * out } };
}

// สร้างริกใหม่ไม่เกินเฟรมละครั้ง
function refresh() {
  app.rebuildSoon();
}
function done() { refresh(); app.changed(); sync(); }

function select(next) {
  id = next;
  for (const li of document.querySelectorAll('#layerList li')) li.classList.toggle('sel', +li.dataset.id === id);
  render();
}

function sync() {
  const l = current();
  if (!l || !sliders || VT.multi.on) return;
  sliders.scale.value = l.scale;
  sliders.rot.value = l.rot || 0;
}

function render() {
  for (const li of document.querySelectorAll('#layerList li')) li.classList.toggle('sel', +li.dataset.id === id);
  const many = VT.multi.on ? VT.multi.layers() : null;
  if (many) {
    sliders = null;
    panel.replaceChildren(...(many.length ? [
      el('strong', { textContent: many.length === 1 ? many[0].name : `กำลังจัด ${many.length} ชิ้นพร้อมกัน` }),
      el('p', { className: 'hint', textContent: 'ลากมุมกรอบ = ย่อขยาย · ลากปุ่มกลม = หมุน' }),
      el('button', { className: 'wide', textContent: 'คืนตำแหน่งเดิมทุกชิ้นที่เลือก', onclick: () => { for (const l of VT.multi.layers()) Object.assign(l, { dx: 0, dy: 0, scale: 1, rot: 0 }); done(); } })] : []));
    return;
  }
  const l = current();
  if (!l) {
    sliders = null;
    panel.replaceChildren(el('p', { className: 'hint', textContent: 'คลิกเลเยอร์ (ในรายการหรือบนภาพ) เพื่อย้าย หมุน หรือย่อขยาย' }));
    return;
  }
  const slider = (label, min, max, step, value, key) => {
    const input = el('input', { type: 'range', min, max, step });
    input.value = value;
    input.oninput = () => { l[key] = +input.value; refresh(); };
    input.onchange = done;
    return { input, row: el('label', { className: 'slider' }, el('span', { textContent: label }), input) };
  };
  const size = slider('ขนาด', 0.1, 10, 0.01, l.scale, 'scale');
  const turn = slider('หมุน', -180, 180, 1, l.rot || 0, 'rot');
  sliders = { scale: size.input, rot: turn.input };
  panel.replaceChildren(
    el('strong', { textContent: l.name }),
    el('p', { className: 'hint', textContent: 'บนภาพ: ลากในกรอบ = ย้าย · ลากมุม = ย่อขยาย · ลากปุ่มกลม = หมุน · ปุ่มลูกศร = ขยับทีละนิด' }),
    size.row, turn.row,
    el('button', { className: 'wide', textContent: 'คืนตำแหน่งเดิม', onclick: () => { Object.assign(l, { dx: 0, dy: 0, scale: 1, rot: 0 }); done(); } }));
}

function draw() {
  if (!on) return;
  raf = requestAnimationFrame(draw);
  if (app.canvas.width !== canvas.width || app.canvas.height !== canvas.height) { canvas.width = app.canvas.width; canvas.height = app.canvas.height; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  const l = frame(), list = targets();
  if (!l) return;
  if (list.length > 1) {
    // ขอบของแต่ละชิ้นที่เลือกไว้
    g.setLineDash([5 * dpr(), 4 * dpr()]); g.lineWidth = 1.5 * dpr(); g.strokeStyle = '#b8500f';
    for (const o of list) { g.beginPath(); handles(o).corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke(); }
    g.setLineDash([]);
  }
  const k = dpr(), h = handles(l);
  const path = () => {
    g.beginPath();
    h.corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.moveTo(h.top.x, h.top.y); g.lineTo(h.knob.x, h.knob.y);
  };
  g.lineWidth = 4 * k; g.strokeStyle = '#fff'; path(); g.stroke();
  g.lineWidth = 2 * k; g.strokeStyle = '#b8500f'; path(); g.stroke();
  g.fillStyle = '#fff';
  for (const p of h.corners) { g.beginPath(); g.rect(p.x - 6 * k, p.y - 6 * k, 12 * k, 12 * k); g.fill(); g.stroke(); }
  g.beginPath(); g.arc(h.knob.x, h.knob.y, 8 * k, 0, 7); g.fill(); g.stroke();
}

function inside(l, p) {
  const { u, v } = VT.layerUV(l, p.x, p.y);
  return u >= 0 && u <= 1 && v >= 0 && v <= 1;
}

canvas.onpointerdown = (e) => {
  if (!app.model || e.button !== 0) return;
  const at = toDoc(e), k = dpr(), s = toScreen(at);
  const near = (p) => Math.hypot(p.x - s.x, p.y - s.y) < 14 * k;
  const box = frame(), hits = [...app.model.layers].reverse().filter((o) => o.visible && VT.hitLayer(o, at.x, at.y));
  const scrollTo = (o) => document.querySelector(`#layerList li[data-id="${o.id}"]`)?.scrollIntoView({ block: 'nearest' });
  let kind = null, tap = null, added = null; // tap = แตะเฉย ๆ ไม่ลาก ค่อยสลับการเลือกตอนยกนิ้ว
  if (box) {
    const h = handles(box);
    if (near(h.knob)) kind = 'rot';
    else if (h.corners.some(near)) kind = 'scale';
    else if (!VT.multi.on && !(e.ctrlKey || e.metaKey || e.shiftKey) && inside(box, at)) kind = 'move';
  }
  if (!kind) {
    const o = hits[0];
    if (o && (VT.multi.on || e.ctrlKey || e.metaKey || e.shiftKey)) {
      if (!VT.multi.on) VT.multi.start(id);
      // ลากจากตรงที่มีชิ้นที่เลือกไว้อยู่ (แม้มีชิ้นอื่นบัง) = ย้ายกลุ่มเดิม ไม่เผลอเพิ่มชิ้นที่บังอยู่
      if (hits.some((q) => VT.multi.has(q.id))) tap = o; else { added = o.id; VT.multi.toggle(o.id, true); scrollTo(o); }
      kind = 'move';
    } else if (VT.multi.on) kind = 'pan';
    else {
      select(o?.id ?? null);
      kind = o ? 'move' : 'pan';
      if (o) scrollTo(o);
    }
  }
  const view = app.model.settings.view;
  const start = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }, now = kind === 'pan' ? null : frame();
  const olds = now ? targets().map((l) => ({ l, c: centre(l), dx: l.dx, dy: l.dy, scale: l.scale, rot: l.rot || 0 })) : [];
  if (now) Object.assign(start, { at, c: centre(now) });
  let moved = false;
  canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (ev) => {
    if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return;
    moved = true;
    if (kind === 'pan') {
      view.x = start.vx + (ev.clientX - start.x) / app.canvas.clientWidth;
      view.y = start.vy + (ev.clientY - start.y) / app.canvas.clientHeight;
      return;
    }
    const p = toDoc(ev), c = start.c;
    if (kind === 'move') {
      const mx = Math.round(p.x - start.at.x), my = Math.round(p.y - start.at.y);
      for (const o of olds) { o.l.dx = o.dx + mx; o.l.dy = o.dy + my; }
    } else if (kind === 'scale') {
      const from = Math.hypot(start.at.x - c.x, start.at.y - c.y) || 1;
      let f = Math.hypot(p.x - c.x, p.y - c.y) / from;
      for (const o of olds) f = clamp(f, 0.1 / o.scale, 10 / o.scale); // ทุกชิ้นต้องย่อขยายเท่ากัน
      for (const o of olds) { o.l.scale = o.scale * f; o.l.dx = o.dx + (o.c.x - c.x) * (f - 1); o.l.dy = o.dy + (o.c.y - c.y) * (f - 1); }
    } else {
      const one = olds.length === 1 ? olds[0].rot : 0;
      let deg = one + ((Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(start.at.y - c.y, start.at.x - c.x)) * 180) / Math.PI;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      deg = Math.round(deg) - one;
      const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      for (const o of olds) {
        const x = o.c.x - c.x, y = o.c.y - c.y;
        o.l.rot = (((o.rot + deg + 180) % 360) + 360) % 360 - 180;
        o.l.dx = o.dx + x * ca - y * sa - x; o.l.dy = o.dy + x * sa + y * ca - y;
      }
    }
    refresh();
  };
  canvas.onpointerup = () => {
    canvas.onpointermove = null;
    if (moved) done();
    else if (tap) { VT.multi.toggle(tap.id); scrollTo(tap); }
  };
  // ถูกยกเลิก (เช่นเปลี่ยนเป็นซูมสองนิ้ว): คืนเลเยอร์กลับที่เดิม
  canvas.onpointercancel = () => {
    canvas.onpointermove = null;
    if (added !== null) VT.multi.toggle(added, false);
    if (moved && olds.length) { for (const { l, dx, dy, scale, rot } of olds) Object.assign(l, { dx, dy, scale, rot }); refresh(); }
  };
};
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true }));
}, { passive: false });
window.addEventListener('keydown', (e) => {
  const list = on ? targets() : [];
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!list.length || !step || e.target.matches('input, select, textarea')) return;
  e.preventDefault();
  const n = e.shiftKey ? 10 : 1;
  for (const l of list) { l.dx += step[0] * n; l.dy += step[1] * n; }
  done();
});

VT.transform = {
  get editing() { return on && targets().length > 0; },
  render,
  current: () => id,
  select,
  open() {
    if (on) return render();
    on = true;
    canvas.hidden = false;
    render();
    draw();
  },
  close() {
    on = false;
    canvas.hidden = true;
    cancelAnimationFrame(raf);
  },
};
})();
