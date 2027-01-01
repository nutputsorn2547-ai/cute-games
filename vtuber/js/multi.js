'use strict';
// เลือกหลายเลเยอร์: ใช้ร่วมกันในแท็บ "เลเยอร์" และ "ชิ้นส่วน"
(() => {
const VT = window.VT, app = VT.app, el = app.el;
const ids = new Set();
let on = false, last = null, busy = false;

const layers = () => (app.model ? app.model.layers.filter((l) => ids.has(l.id)) : []);
const bars = () => document.querySelectorAll('.multi-bar');

function paint() {
  for (const li of document.querySelectorAll('#layerList li, #assignList li')) {
    const has = on && ids.has(+li.dataset.id), box = li.querySelector('.tick');
    li.classList.toggle('picked', has);
    if (box) { box.hidden = !on; box.checked = has; }
  }
  for (const b of bars()) b.replaceChildren(...content());
  if (app.tab === 'layers') VT.transform?.render(true);
}
function setOn(next, seed) {
  on = next;
  if (on && seed != null) ids.add(seed);
  if (!on) ids.clear();
  last = seed ?? null;
  paint();
}
function toggle(id, force) {
  if (force ?? !ids.has(id)) ids.add(id); else ids.delete(id);
  last = id;
  paint();
}
// คลิกแถว: Ctrl/⌘ = เพิ่มทีละชิ้น · Shift = เลือกเป็นช่วง · โหมดเลือกหลายชิ้น = แตะเฉย ๆ ก็พอ (คืน true ถ้าจัดการแล้ว)
function click(id, e, seed) {
  const add = e?.ctrlKey || e?.metaKey, range = e?.shiftKey;
  if (!on && !add && !range) { last = id; return false; }
  if (!on) { on = true; const from = seed ?? last; if (from != null && from !== id) ids.add(from); if (from != null) last = from; }
  if (range && last != null) {
    const all = app.model.layers.filter((l) => VT.partFilter?.has(l) ?? true), a = all.findIndex((l) => l.id === last), b = all.findIndex((l) => l.id === id);
    if (a >= 0 && b >= 0) { for (let i = Math.min(a, b); i <= Math.max(a, b); i++) ids.add(all[i].id); paint(); return true; }
  }
  toggle(id);
  return true;
}

function update(text) {
  app.rebuild();
  app.renderLists();
  app.changed();
  if (text) app.status(text, 4000);
}
function setPart(part) {
  const n = layers().length;
  app.assignMany(layers(), part);
  app.status(`กำหนด ${n} ชิ้นเป็น "${VT.PARTS[part].label}" แล้ว`, 4000);
}
function setClip(value) {
  const list = layers();
  if (value === 'none') { for (const l of list) l.clip = null; return update(`ยกเลิกครอบตัด ${list.length} ชิ้นแล้ว`); }
  const base = app.model.layers.find((l) => l.id === +value);
  // ฐานที่ครอบตัดอยู่ในชิ้นที่เลือกเอง จะวนกันเป็นวง
  for (let b = base, n = 0; b && n < 99; b = app.model.layers.find((l) => l.id === b.clip), n++) {
    if (ids.has(b.id)) return app.status(`"${base.name}" ครอบตัดอยู่ใน "${b.name}" ที่เลือกไว้ ใช้เป็นฐานไม่ได้`, 5000);
  }
  for (const l of list) l.clip = base.id;
  update(`ครอบตัด ${list.length} ชิ้นไว้ใน "${base.name}" แล้ว`);
}
// ลบเลเยอร์ ชิ้นที่เคยครอบตัดอยู่ในชิ้นที่ลบจะแสดงเต็มภาพแทน
function erase(list) {
  const gone = new Set(list.map((l) => l.id)), m = app.model;
  if (!gone.size) return;
  if (gone.size >= m.layers.length) return app.status('ลบทุกเลเยอร์ไม่ได้ ต้องเหลืออย่างน้อย 1 ชิ้น', 5000);
  m.layers = m.layers.filter((l) => !gone.has(l.id));
  let free = 0; for (const l of m.layers) if (gone.has(l.clip)) { l.clip = null; free++; }
  for (const id of gone) ids.delete(id);
  last = null;
  update();
  app.status(`ลบ ${gone.size === 1 ? `"${list[0].name}"` : `${gone.size} ชิ้น`}แล้ว · กดย้อนกลับ ↶ เพื่อเอาคืน${free ? ` · ${free} ชิ้นที่เคยครอบตัดอยู่ข้างในจะแสดงเต็มภาพ` : ''}`, 7000);
}
function order(dir) {
  const all = app.model.layers, list = [...all.keys()];
  for (const i of dir > 0 ? list.reverse() : list) {
    const j = i + dir;
    if (ids.has(all[i].id) && all[j] && !ids.has(all[j].id)) [all[i], all[j]] = [all[j], all[i]];
  }
  update();
}

function content() {
  const list = layers(), n = list.length;
  const button = (textContent, onclick, more = {}) => el('button', { type: 'button', textContent, onclick, disabled: !n, ...more });
  const head = el('div', { className: 'row' },
    button(on ? `เลือกแล้ว ${n} ชิ้น · เลิกเลือก` : 'เลือกหลายชิ้น', () => setOn(!on, on ? null : VT.transform?.current?.()), { className: on ? 'on' : '', disabled: !app.model }));
  if (!on) return [head];
  const menu = (first, options, pick) => {
    const s = el('select', { disabled: !n }, el('option', { value: '', textContent: first }), ...options.map(([value, textContent]) => el('option', { value, textContent })));
    s.onchange = () => { if (s.value) pick(s.value); s.value = ''; };
    return s;
  };
  const shown = list.some((l) => l.visible);
  return [head,
    el('p', { className: 'hint', textContent: app.tab === 'layers' ? 'แตะชิ้นในรายการหรือบนตัวละครเพื่อเลือกเพิ่ม แตะซ้ำเพื่อเอาออก แล้วลากย้ายพร้อมกันได้' : 'แตะชิ้นในรายการเพื่อเลือกเพิ่ม แล้วลากกรอบชิ้นส่วนมาวางที่ชิ้นไหนก็ได้ที่เลือกไว้' }),
    menu('กำหนดชิ้นส่วนทั้งหมดเป็น…', Object.entries(VT.PARTS).map(([k, p]) => [k, p.label]), setPart),
    menu('ครอบตัดทั้งหมดใน…', [['none', 'ไม่ครอบตัด (แสดงเต็มภาพ)'], ...[...app.model.layers].reverse().filter((l) => !ids.has(l.id)).map((l) => [l.id, l.name])], setClip),
    el('div', { className: 'row' },
      button('↑ มาหน้า', () => order(1)), button('↓ ไปหลัง', () => order(-1)),
      button(shown ? 'ซ่อน' : 'แสดง', () => { for (const l of list) l.visible = !shown; update(); })),
    button(`ลบ ${n} ชิ้นที่เลือก`, () => erase(layers()), { className: 'wide danger' })];
}

VT.multi = {
  get on() { return on; },
  has: (id) => on && ids.has(id),
  layers: () => (on ? layers() : []),
  toggle, click, paint, erase,
  add(list) { on = true; for (const l of list) ids.add(l.id); paint(); },
  start(seed) { setOn(true, seed); },
  // เติมช่องติ๊กให้แถวในรายการ
  decorate(li, layer) {
    const box = el('input', { type: 'checkbox', className: 'tick', hidden: !on, checked: on && ids.has(layer.id), title: 'เลือกหลายชิ้น' });
    box.onclick = (e) => { e.stopPropagation(); toggle(layer.id, box.checked); };
    li.prepend(box);
    li.classList.toggle('picked', on && ids.has(layer.id));
  },
  refresh() {
    if (busy) return;
    busy = true;
    for (const id of [...ids]) if (!app.model?.layers.some((l) => l.id === id)) ids.delete(id);
    for (const b of bars()) b.replaceChildren(...content());
    busy = false;
  },
};
// ปุ่ม Delete บนคีย์บอร์ด (แท็บเลเยอร์และชิ้นส่วน)
window.addEventListener('keydown', (e) => {
  if ((e.key !== 'Delete' && e.key !== 'Backspace') || !app.model || e.repeat || !['layers', 'parts'].includes(app.tab) || e.target.matches?.('input:not([type=checkbox]), textarea, select')) return;
  if (document.querySelector('#chars:not([hidden]), #guide:not([hidden]), #capShow:not([hidden]), .party-sheet:not([hidden])')) return;
  const one = app.tab === 'layers' && app.model.layers.find((l) => l.id === VT.transform?.current?.()), list = on ? layers() : one ? [one] : [];
  if (!list.length) return;
  e.preventDefault(); erase(list);
});
VT.multi.refresh();
})();
