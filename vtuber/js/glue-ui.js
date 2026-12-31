'use strict';
// หน้าจอกาว: แตะเลือกสองชิ้น แล้วใช้พู่กันทาบริเวณที่ควรเชื่อมกัน
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const COLOR = [[0.18, 0.5, 1], [1, 0.5, 0.1]], CSS = ['#2f80ff', '#ff801a'];
let pair = [null, null], step = 0, tool = 'brush', size = 22, mix = 0.5, hover = null; // size = พิกเซลบนจอ
const blot = document.createElement('canvas');

const glues = () => (app.model.settings.glues ||= []);
const layerOf = (id) => app.model.layers.find((l) => l.id === id);
const itemOf = (id) => app.rig.items.find((it) => it.layer.id === id);
const chosen = () => pair.map(layerOf);
const ready = () => chosen().every(Boolean);
function glue() {
  const [a, b] = chosen();
  return a && b ? glues().find((g) => { const [x, y] = VT.glueLayers(app.model, g); return (x === a && y === b) || (x === b && y === a); }) : null;
}
const saved = () => glues().map((g) => ({ g, ls: VT.glueLayers(app.model, g) })).filter((x) => x.ls[0] && x.ls[1]);

/* ---------- เลือกชิ้น ---------- */
const under = (p) => VT.partsAt(p);
function choose(i, id) {
  pair[i] = id;
  if (pair[0] === pair[1]) pair[1 - i] = null;
  step = pair[0] === null ? 0 : pair[1] === null ? 1 : 2;
  const g = glue();
  mix = !g ? 0.5 : VT.glueLayers(app.model, g)[0].id === pair[0] ? g.mix : 1 - g.mix;
}
function tap(p, render) {
  const list = under(p).filter((l) => step === 0 || l.id !== pair[0]);
  if (!list.length) return app.status('แตะบนชิ้นส่วนของตัวละคร', 3000);
  const l = list[0];
  choose(step, l.id);
  app.status(step === 1 ? `ชิ้นที่ 1: ${l.name} · แตะชิ้นที่ 2 ต่อเลย` : `ชิ้นที่ 2: ${l.name} · ใช้พู่กันทาตรงที่ควรเชื่อมกัน`, 6000);
  render();
}

/* ---------- พู่กัน ---------- */
// จุดบนจอ (ตัวละครอยู่ท่าปกติ) ↔ ตำแหน่งบนภาพต้นฉบับ
function toRest(p) {
  for (const id of pair) {
    const it = itemOf(id), at = it && VT.meshFind(it, p.x, p.y);
    if (at) return VT.layerPoint(it.layer, at.u, at.v);
  }
  return null;
}
function toPosed(q) {
  for (const id of pair) {
    const it = itemOf(id);
    if (!it) continue;
    const { u, v } = VT.layerUV(it.layer, q.x, q.y);
    if (u >= 0 && v >= 0 && u <= 1 && v <= 1) return VT.meshAt(it, u, v);
  }
  return q;
}
function dab(p, radius) {
  const q = toRest(p);
  if (!q) return;
  let g = glue();
  if (tool === 'erase') {
    if (!g) return;
    const [a] = VT.glueLayers(app.model, g);
    g.dots = g.dots.filter((d) => { const o = VT.layerPoint(a, d.u, d.v); return Math.hypot(o.x - q.x, o.y - q.y) > radius * 0.9; });
    return;
  }
  if (!g) { const [a, b] = chosen(); g = { a: VT.layerKey(a), b: VT.layerKey(b), mix, dots: [] }; glues().push(g); }
  const [a] = VT.glueLayers(app.model, g), r = radius / app.rig.head.r;
  if (g.dots.length >= 600) return app.status('รอยกาวเยอะเกินไป ใช้แปรงใหญ่ขึ้น');
  if (g.dots.some((d) => { const o = VT.layerPoint(a, d.u, d.v); return d.r > r * 0.8 && Math.hypot(o.x - q.x, o.y - q.y) < radius * 0.4; })) return;
  g.dots.push({ ...VT.layerUV(a, q.x, q.y), r });
}

function finish(render) {
  app.model.settings.glues = glues().filter((g) => g.dots.length);
  app.rebuild();
  app.changed();
  render();
}

VT.glueUI = {
  reset() { hover = null; if (!ready()) { pair = [null, null]; step = 0; } },

  down(e, overlay, toDoc, render) {
    const start = toDoc(e);
    if (step < 2) {
      // เลือกตอนยกนิ้ว เผื่อเป็นการซูมสองนิ้ว
      overlay.onpointerup = (ev) => { overlay.onpointerup = null; const p = toDoc(ev); if (Math.hypot(p.x - start.x, p.y - start.y) * app.view.scale < 16 * start.dpr) tap(start, render); };
      overlay.onpointercancel = () => { overlay.onpointerup = null; };
      return;
    }
    overlay.setPointerCapture(e.pointerId);
    const before = JSON.stringify(glues()), radius = (size * start.dpr) / app.view.scale;
    let last = start;
    dab(start, radius);
    overlay.onpointermove = (ev) => {
      for (const one of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) {
        const p = toDoc(one), n = Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (radius * 0.45));
        for (let i = 1; i <= n; i++) dab({ x: last.x + ((p.x - last.x) * i) / n, y: last.y + ((p.y - last.y) * i) / n }, radius);
        if (n) last = p;
      }
      hover = { x: ev.clientX, y: ev.clientY };
    };
    const end = () => { overlay.onpointermove = overlay.onpointerup = overlay.onpointercancel = null; };
    overlay.onpointerup = () => {
      end();
      if (JSON.stringify(glues()) === before && tool === 'brush') app.status('ทาบนชิ้นที่เลือกไว้ ตรงที่สองชิ้นซ้อนหรือชิดกัน', 4000);
      finish(render);
    };
    overlay.onpointercancel = () => { end(); app.model.settings.glues = JSON.parse(before); };
  },

  draw(g, dpr, overlay) {
    // ชิ้นที่เลือกเด่นขึ้นมา ชิ้นอื่นจางลง
    const marks = { rest: { tint: [1, 1, 1], glow: 0, alpha: ready() ? 0.22 : 1 } };
    const order = pair.filter((id) => id !== null).sort((a, b) => app.model.layers.indexOf(layerOf(b)) - app.model.layers.indexOf(layerOf(a)));
    pair.forEach((id, i) => { if (id !== null) marks[id] = { tint: COLOR[i], glow: 0.45, alpha: ready() && id === order[0] ? 0.72 : 1 }; });
    app.highlight = marks;
    const now = glue();
    if (now) {
      if (blot.width !== overlay.width || blot.height !== overlay.height) { blot.width = overlay.width; blot.height = overlay.height; }
      const b = blot.getContext('2d'), [a] = VT.glueLayers(app.model, now);
      b.clearRect(0, 0, blot.width, blot.height);
      b.fillStyle = '#e5173f';
      for (const d of now.dots) {
        const p = toPosed(VT.layerPoint(a, d.u, d.v));
        b.beginPath();
        b.arc(p.x * app.view.scale + app.view.x, p.y * app.view.scale + app.view.y, d.r * app.rig.head.r * app.view.scale, 0, 7);
        b.fill();
      }
      g.globalAlpha = 0.6; g.drawImage(blot, 0, 0); g.globalAlpha = 1;
    }
    if (step === 2 && hover) {
      const r = overlay.getBoundingClientRect();
      g.beginPath(); g.arc((hover.x - r.left) * dpr, (hover.y - r.top) * dpr, size * dpr, 0, 7);
      g.lineWidth = 3 * dpr; g.strokeStyle = '#ffffffcc'; g.stroke();
      g.lineWidth = 1.5 * dpr; g.strokeStyle = tool === 'erase' ? '#d4351c' : '#17131f'; g.stroke();
    }
  },

  panel({ render, sway, toggleTest }) {
    const pick = (i) => {
      const s = VT.partPicker({ key: `glue${i}`, fold: true, layers: app.model.layers.filter((l) => l.visible), value: pair[i], onPick: (id) => { choose(i, id); render(); },
        empty: step === i ? `แตะบนตัวละครเพื่อเลือกชิ้นที่ ${i + 1}` : `ชิ้นที่ ${i + 1}: ยังไม่เลือก` });
      const box = el('div', { className: 'glue-pick' + (step === i ? ' now' : '') }, el('i'), s);
      box.style.setProperty('--g', CSS[i]);
      return box;
    };
    const range = (label, value, min, max, stepBy, fn) => {
      const input = el('input', { type: 'range', min, max, step: stepBy });
      input.value = value;
      input.oninput = () => fn(+input.value);
      return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
    };
    const button = (textContent, onclick, more = {}) => el('button', { textContent, onclick, ...more });
    const now = glue(), all = saved();
    const out = [el('p', { className: 'hint', textContent: step < 2 ? '1. แตะเลือกสองชิ้นบนตัวละคร  2. ใช้พู่กันทาตรงที่ควรเชื่อมกัน' : 'ทาสีแดงตรงที่สองชิ้นควรติดกัน · ข้อที่งอได้ เช่น ศอก เข่า ให้ทาเล็ก ๆ ตรงกลางข้อ' }), pick(0), pick(1)];
    if (ready()) {
      out.push(
        el('div', { className: 'row' },
          button('🖌 พู่กันกาว', () => { tool = 'brush'; render(); }, { className: tool === 'brush' ? 'on' : '' }),
          button('ยางลบ', () => { tool = 'erase'; render(); }, { className: tool === 'erase' ? 'on' : '' })),
        range('ขนาดพู่กัน', size, 5, 80, 1, (v) => (size = v)),
        range('ใครขยับตาม (ซ้าย = ฟ้า ขวา = ส้ม)', mix, 0, 1, 0.05, (v) => { mix = v; const g = glue(); if (g) { g.mix = VT.glueLayers(app.model, g)[0].id === pair[0] ? v : 1 - v; app.changed(); } }),
        el('div', { className: 'row' },
          button('ลบกาวคู่นี้', () => { app.model.settings.glues = glues().filter((g) => g !== now); finish(render); }, { disabled: !now }),
          button('+ คู่ใหม่', () => { pair = [null, null]; step = 0; render(); })));
    }
    if (all.length) {
      const list = el('select');
      list.append(el('option', { value: '', textContent: `กาวที่ติดไว้ ${all.length} คู่ — เลือกเพื่อแก้` }));
      all.forEach((x, i) => list.append(el('option', { value: i, textContent: `${x.ls[0].name} + ${x.ls[1].name}` })));
      list.value = now ? all.findIndex((x) => x.g === now) : '';
      list.onchange = () => { const x = all[+list.value]; if (list.value === '' || !x) return; pair = x.ls.map((l) => l.id); step = 2; mix = x.g.mix; render(); };
      out.push(list);
    }
    if (all.length) out.push(range('ความฟุ้งของรอยต่อ (ทุกคู่)', app.model.settings.glueSoft ?? 0.6, 0, 1, 0.05, (v) => { app.model.settings.glueSoft = v; app.changed(); }));
    out.push(
      el('div', { className: 'row' },
        button(sway ? 'หยุดทดลอง' : 'ทดลองขยับ', toggleTest, { className: sway ? 'on' : '', disabled: !all.length }),
        button('เดาข้อต่อร่างกายให้', () => {
          const has = new Set(glues().map((g) => [g.a, g.b].sort().join()));
          const fresh = VT.guessGlues(app.model).filter((g) => !has.has([g.a, g.b].sort().join()));
          glues().push(...fresh);
          if (fresh.length) finish(render);
          app.status(fresh.length ? `ติดกาวข้อต่อร่างกายให้ ${fresh.length} คู่` : 'ไม่เจอข้อต่อใหม่ของคอ ลำตัว แขน ขา', 5000);
        })));
    if (all.length > 1) out.push(button('ลบกาวทั้งหมด', () => { if (confirm('ลบกาวทุกคู่')) { app.model.settings.glues = []; finish(render); } }, { className: 'wide' }));
    return out;
  },
};
document.querySelector('#overlay').addEventListener('pointermove', (e) => { hover = { x: e.clientX, y: e.clientY }; });
document.querySelector('#overlay').addEventListener('pointerleave', () => { hover = null; });
document.querySelector('#overlay').addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') hover = null; });
})();
