'use strict';
// อีโมทคีย์ลัดสำหรับสตรีม: ผู้ใช้ตั้งชื่อ ปุ่ม และหน้าตาเองได้ (เก็บใน settings.emotes)
(() => {
const VT = window.VT, app = VT.app, el = app.el;
const box = document.querySelector('#emotes');
const active = new Set();
let editing = null, waiting = false;
// ปุ่มที่โปรแกรมใช้อยู่แล้ว
const RESERVED = /^(Digit|Numpad)\d$|^(KeyQ|KeyE|KeyZ|KeyC|Escape|Space|Tab|Enter|Arrow.*)$/;

// ค่าที่ปรับได้: [คีย์, ชื่อ, ต่ำสุด, สูงสุด] · ค่าที่ไม่ได้ติ๊กจะตามกล้อง/เมาส์ตามปกติ
const GROUPS = [
  ['ตา', [['eyeL', 'ลืมตา (ซ้ายจอ)', 0, 1.3], ['eyeR', 'ลืมตา (ขวาจอ)', 0, 1.3], ['smileL', 'ตายิ้ม (ซ้ายจอ)', 0, 1], ['smileR', 'ตายิ้ม (ขวาจอ)', 0, 1],
    ['irisScale', 'ขนาดตาดำ', 0.3, 1.4], ['gazeX', 'มองซ้าย–ขวา', -1, 1], ['gazeY', 'มองบน–ล่าง', -1, 1]]],
  ['คิ้ว', [['browL', 'คิ้วซ้ายจอ ลง–ขึ้น', -1, 1], ['browR', 'คิ้วขวาจอ ลง–ขึ้น', -1, 1], ['angry', 'คิ้วโกรธ', 0, 1], ['sad', 'คิ้วเศร้า', 0, 1]]],
  ['ปาก', [['mouthOpen', 'อ้าปาก', 0, 1], ['mouthForm', 'คว่ำ–ยิ้ม', -1, 1], ['mouthO', 'ปากจู๋ตัวโอ', 0, 1], ['grin', 'ยิ้มกว้างหุบปาก', 0, 1], ['mouthTilt', 'ยิ้มมุมปาก ซ้าย–ขวา', -1, 1], ['mouthCat', 'ปากแมว (ปากแยกชิ้น)', 0, 1]]],
  ['หน้าและหัว', [['blush', 'แก้มแดง', 0, 1], ['angleX', 'หันซ้าย–ขวา', -1, 1], ['angleY', 'ก้ม–เงย', -1, 1], ['angleZ', 'เอียงคอ', -1, 1]]],
  ['ลิ้น', [['tongue', 'แลบลิ้น', 0, 1], ['tongueX', 'ชี้ซ้าย–ขวา', -1, 1], ['tongueWag', 'ส่าย', 0, 1], ['tongueRoll', 'ห่อลิ้น', 0, 1], ['tongueCurl', 'ม้วนปลาย ลง–ขึ้น', -1, 1], ['tongueTwist', 'กลิ้งลิ้น', -1, 1]]],
  ['ปีก', [['flap', 'กระพือปีกแรง', 0, 1]]],
];
const FIELDS = GROUPS.flatMap(([, f]) => f.map(([key]) => key));

// อีโมทแบบเก่า (ค่ารวมสองข้าง) → แบบใหม่ที่ปรับแยกได้
function upgrade(e) {
  if (e.set) return e;
  const set = {};
  if (e.iris !== 1) set.irisScale = e.iris;
  if (e.blush > 0) set.blush = e.blush;
  if (e.eyes !== 1) set.eyeL = set.eyeR = e.eyes;
  if (e.smile) set.smileL = set.smileR = e.smile;
  if (e.brow) set.browL = set.browR = e.brow;
  if (e.mouth === 'o') Object.assign(set, { mouthO: 1, mouthOpen: 0.45 });
  if (e.mouth === 'open') set.mouthOpen = 0.7;
  if (e.mouth === 'grin') Object.assign(set, { grin: 1, mouthForm: 1, mouthOpen: 0 });
  if (e.mouth === 'sad') Object.assign(set, { mouthForm: -1, sad: 1 });
  for (const k of ['iris', 'blush', 'eyes', 'smile', 'brow', 'mouth']) delete e[k];
  e.set = set;
  return e;
}
const list = () => (app.model?.settings.emotes || []).map(upgrade);
const raw = () => app.model?.settings.emotes || [];
const keyName = (code) => (code ? code.replace(/^(Key|Digit)/, '') : 'ไม่มีปุ่ม');

function toggle(e, on = !active.has(e)) {
  if (on) active.add(e); else active.delete(e);
  for (const b of box.querySelectorAll('[data-i]')) b.classList.toggle('on', active.has(list()[+b.dataset.i]));
}

function commit() { app.changed(); app.rebuild(); render(); }

function field(e, [key, label, min, max]) {
  const base = VT.neutralParams()[key];
  const on = el('input', { type: 'checkbox', checked: key in e.set });
  const input = el('input', { type: 'range', min, max, step: 0.05 });
  input.value = e.set[key] ?? base;
  const row = el('label', { className: 'efield' + (on.checked ? '' : ' off') }, on, el('span', { textContent: label }), input);
  input.oninput = () => { e.set[key] = +input.value; on.checked = true; row.classList.remove('off'); app.changed(); };
  on.onchange = () => {
    if (on.checked) e.set[key] = +input.value; else { delete e.set[key]; input.value = base; }
    row.classList.toggle('off', !on.checked);
    app.changed();
  };
  return row;
}

function choice(label, value, options, onPick) {
  const sel = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t })));
  sel.value = value;
  sel.onchange = () => onPick(sel.value);
  return el('label', { className: 'slider' }, el('span', { textContent: label }), sel);
}

function close() {
  if (list()[editing]) toggle(list()[editing], false);
  editing = null;
  waiting = false;
  render();
}

function editor(e) {
  const name = el('input', { type: 'text', value: e.name });
  name.onchange = () => { e.name = name.value.trim() || e.name; commit(); };
  const key = el('button', { className: 'wide', textContent: waiting ? 'กดปุ่มที่ต้องการ …' : `ปุ่มลัด: ${keyName(e.key)} (กดเพื่อเปลี่ยน)`, onclick: () => { waiting = true; render(); } });
  return el('fieldset', {}, name, key,
    choice('การกด', e.hold ? '1' : '', [['', 'กดเปิด กดอีกทีปิด'], ['1', 'กดค้างไว้']], (v) => { e.hold = !!v; commit(); }),
    el('p', { className: 'hint', textContent: 'กำลังแสดงตัวอย่างบนโมเดล เลื่อนแถบแล้วเห็นทันที · ติ๊กถูก = อีโมทกำหนดค่านั้น · ไม่ติ๊ก = ตามกล้องตามปกติ' }),
    ...GROUPS.flatMap(([title, fields]) => [el('h4', { textContent: title }), ...fields.map((f) => field(e, f))]),
    choice('แสดงเลเยอร์', e.show || '', [['', 'ไม่มี'], ...[...app.model.layers].reverse().map((l) => [l.name, l.name])], (v) => { e.show = v; commit(); }),
    el('p', { className: 'hint', textContent: 'เลเยอร์ที่เลือก (เช่น เหงื่อ น้ำตา) จะแสดงเฉพาะตอนใช้อีโมทนี้' }),
    el('div', { className: 'row' },
      el('button', { textContent: 'ลบอีโมท', onclick: () => { raw().splice(raw().indexOf(e), 1); active.delete(e); editing = null; commit(); } }),
      el('button', { textContent: 'เสร็จ', className: 'primary', onclick: () => close() })));
}

function open(i) {
  const again = editing === i;
  close();
  if (again) return;
  editing = i;
  toggle(list()[i], true);
  render();
}

function render() {
  if (!app.model) return;
  for (const e of active) if (!list().includes(e)) active.delete(e);
  if (editing !== null && !list()[editing]) editing = null;
  const rows = list().map((e, i) => {
    const run = el('button', { textContent: `${e.name} [${keyName(e.key)}]`, className: active.has(e) ? 'on' : '', onclick: () => toggle(e) });
    run.dataset.i = i;
    return el('span', { className: 'emote' }, run, el('button', { textContent: 'แก้', title: 'ตั้งค่าอีโมท', onclick: () => open(i) }));
  });
  box.replaceChildren(el('div', { className: 'chips' }, ...rows),
    el('button', { className: 'wide', textContent: '+ เพิ่มอีโมท', onclick: () => { close(); raw().push({ name: `อีโมท ${raw().length + 1}`, key: '', hold: false, set: {}, show: '' }); commit(); open(raw().length - 1); } }),
    ...(editing === null ? [] : [editor(list()[editing])]),
    el('p', { className: 'hint', textContent: 'ปุ่มลัดใช้ได้เมื่อหน้าต่างโปรแกรมถูกเลือกอยู่' }));
}

window.addEventListener('keydown', (ev) => {
  if (waiting) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (ev.code === 'Escape') { waiting = false; return render(); }
    if (RESERVED.test(ev.code)) return app.status('ปุ่มนี้โปรแกรมใช้อยู่แล้ว เลือกปุ่มอื่น');
    const e = list()[editing];
    if (!e) return;
    for (const other of list()) if (other.key === ev.code) other.key = '';
    e.key = ev.code;
    waiting = false;
    return commit();
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || app.tab === 'paint' || ev.target.matches?.('input[type=text], textarea, select')) return;
  const e = list().find((x) => x.key === ev.code);
  if (e) toggle(e, e.hold ? true : !active.has(e));
}, true);
window.addEventListener('keyup', (ev) => { for (const e of list()) if (e.hold && e.key === ev.code) toggle(e, false); });
window.addEventListener('blur', () => { for (const e of list()) if (e.hold) toggle(e, false); });

VT.emotes = {
  render,
  // ปรับค่าท่าทางตามอีโมทที่เปิดอยู่ แล้วคืนชื่อเลเยอร์ที่ต้องแสดง
  apply(t) {
    const shown = new Set();
    // ตอนปรับแต่ง: หน้าเป็นท่าปกติ + ค่าของอีโมทนี้เท่านั้น จะได้เห็นผลตรง ๆ
    const preview = editing !== null && app.tab === 'live' && box.offsetParent !== null ? list()[editing] : null;
    if (preview) {
      const n = VT.neutralParams();
      for (const k of FIELDS) t[k] = n[k];
    }
    for (const e of preview ? [preview] : list()) {
      if (!preview && !active.has(e)) continue;
      Object.assign(t, e.set);
      if (e.show) shown.add(e.show);
    }
    return shown;
  },
};
render();
})();
