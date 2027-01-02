'use strict';
// ตัวกรองในแท็บ "ชิ้นส่วน": หาเลเยอร์จากหมวด ชนิดที่กำหนดไว้ หรือชื่อ
(() => {
const VT = window.VT, app = VT.app, el = app.el;
const box = document.querySelector('#partFilter'), list = document.querySelector('#assignList');
const CATS = [
  ['hair', 'ผม', (k) => /^hair|^ahoge$/.test(k)], ['eye', 'ตา-คิ้ว', (k) => k === 'brow' || VT.PARTS[k].group === 'eye'], ['mouth', 'ปาก', (k) => VT.PARTS[k].group === 'mouth'],
  ['ear', 'หู', (k) => /^ear/.test(k)], ['deco', 'หมวก-ของประดับ', (k) => /^(accessory|hat|hat_back|charm|cord|deco|face_item|stage_item)$/.test(k)],
  ['body', 'ตัว-แขนขา', (k) => ['limb', 'body', 'neck'].includes(VT.PARTS[k].group)], ['none', 'ยังไม่กำหนด', (k) => k === 'other'], ['face', 'ใบหน้า', () => true],
];
const catOf = (part) => CATS.find(([, , is]) => is(part))[0];
let cat = '', part = '', text = '', from = null;

const words = () => text.trim().toLowerCase().split(/\s+/).filter(Boolean);
function match(l) {
  if (cat && catOf(l.part) !== cat) return false;
  if (part && l.part !== part) return false;
  const hay = `${l.name} ${VT.PARTS[l.part].label}`.toLowerCase();
  return words().every((w) => hay.includes(w));
}

const search = el('input', { type: 'text', placeholder: 'ค้นหาชื่อเลเยอร์หรือชิ้นส่วน', oninput: () => { text = search.value; apply(); } });
search.setAttribute('aria-label', 'ค้นหาชิ้นส่วน');
const chips = el('div', { className: 'chips' }), kinds = el('select'), foot = el('div', { className: 'row' }), empty = el('p', { className: 'hint', hidden: true, textContent: 'ไม่มีชิ้นที่ตรงกับตัวกรอง' });
kinds.setAttribute('aria-label', 'เลือกชิ้นส่วนที่กำหนดไว้');
kinds.onchange = () => { part = kinds.value; render(); };
box.append(el('strong', { textContent: 'หาชิ้นที่กำหนดไว้' }), search, chips, kinds, foot, empty);

function clear() { cat = part = text = ''; search.value = ''; render(); }

// ซ่อนแถวที่ไม่ตรง ไม่สร้างรายการใหม่ พิมพ์ค้นหาจะได้ไม่สะดุด
function apply() {
  const byId = new Map(app.model.layers.map((l) => [l.id, l])), active = !!(cat || part || words().length);
  let n = 0;
  for (const li of list.children) { const l = byId.get(+li.dataset.id), ok = !!l && match(l); li.hidden = !ok; if (ok) n++; }
  empty.hidden = n > 0;
  foot.replaceChildren(el('span', { className: 'hint', textContent: active ? `พบ ${n} จาก ${app.model.layers.length} ชิ้น` : `ทั้งหมด ${n} ชิ้น` }),
    ...(active ? [el('button', { textContent: 'เลือกที่พบทั้งหมด', disabled: !n, onclick: () => { VT.multi.add(app.model.layers.filter(match)); app.status(`เลือก ${n} ชิ้นแล้ว กำหนดหรือซ่อนพร้อมกันได้ที่แถบด้านบน`, 4000); } }), el('button', { textContent: 'ล้างตัวกรอง', onclick: clear })] : []));
}

function render() {
  if (!app.model) return;
  if (from !== app.model) { from = app.model; cat = part = text = ''; search.value = ''; } // เปิดตัวละครอื่น เริ่มใหม่
  const num = {}, per = {};
  for (const l of app.model.layers) { const c = catOf(l.part); num[c] = (num[c] || 0) + 1; per[l.part] = (per[l.part] || 0) + 1; }
  if (part && !per[part]) part = '';
  if (cat && !num[cat]) cat = '';
  const chip = (key, label, n) => el('button', { textContent: `${label} ${n}`, className: cat === key && (key || !part) ? 'on' : '', onclick: () => { cat = cat === key ? '' : key; part = ''; render(); } });
  const order = ['none', 'face', 'eye', 'mouth', 'hair', 'ear', 'deco', 'body'];
  chips.replaceChildren(chip('', 'ทั้งหมด', app.model.layers.length), ...order.filter((k) => num[k]).map((k) => chip(k, CATS.find((c) => c[0] === k)[1], num[k])));
  kinds.replaceChildren(el('option', { value: '', textContent: 'ทุกชนิดชิ้นส่วน' }), ...Object.keys(VT.PARTS).filter((k) => per[k] && (!cat || catOf(k) === cat)).map((k) => el('option', { value: k, textContent: `${VT.PARTS[k].label} (${per[k]})` })));
  kinds.value = part;
  apply();
}

VT.partFilter = {
  render,
  // ชิ้นนี้แสดงอยู่ในรายการหรือไม่ (แท็บอื่นไม่กรอง)
  has: (l) => app.tab !== 'parts' || match(l),
  only(key) { VT.tray?.see('list'); cat = key; part = text = search.value = ''; render(); box.scrollIntoView({ block: 'start' }); },
  show(key) {
    const n = app.model.layers.filter((l) => l.part === key).length;
    if (!n) return app.status(`ยังไม่มีชิ้นที่กำหนดเป็น "${VT.PARTS[key].label}" ลากกรอบไปวางบนตัวละครได้เลย`, 4000);
    VT.tray?.see('list');
    cat = ''; text = search.value = ''; part = key;
    render();
    box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  },
};
document.querySelector('#findPart').onclick = () => box.scrollIntoView({ block: 'start', behavior: 'smooth' });
if (app.tab === 'parts') render();
})();
