'use strict';
// สองแถบ: จอกว้างแยกไอคอนและเครื่องมือ (data-tray) ไปไว้แถบซ้าย รายการและค่าละเอียดอยู่แถบขวา · จอแคบรวมกลับเป็นแถบเดียว
(() => {
const VT = window.VT, app = VT.app, el = app.el, $ = (s) => document.querySelector(s), { keep } = VT.ui;
const tray = $('#tray'), btn = $('#trayBtn'), wide = matchMedia('(min-width:1200px) and (min-height:560px)');
const NAME = { parts: 'ชิ้นส่วน', layers: 'จัดวางชิ้นที่เลือก', paint: 'เครื่องมือวาด', rig: 'จุด ข้อต่อ และการขยับ' };
let want = keep.get('vtm-tray') !== 0, two = false, opened = false;
if (VT.obsPage) return;

// เตรียมที่ลงของแต่ละแท็บ และจำที่เดิมไว้
const homes = [...document.querySelectorAll('aside [data-tray]')].map((node) => {
  const tab = node.closest('.panel').dataset.panel, seg = node.closest('.seg')?.dataset.seg, mark = document.createComment('');
  node.before(mark);
  let panel = tray.querySelector(`.panel[data-panel="${tab}"]`);
  if (!panel) { panel = el('div', { className: 'panel' }); panel.dataset.panel = tab; if (NAME[tab]) panel.append(el('h2', { textContent: NAME[tab] })); tray.append(panel); }
  let to = panel;
  if (seg) { to = panel.querySelector(`.seg[data-seg="${seg}"]`); if (!to) { to = el('div', { className: 'seg' }); to.dataset.seg = seg; panel.append(to); } }
  return { node, mark, to };
});
function place() {
  const next = want && wide.matches;
  btn.hidden = !wide.matches; btn.setAttribute('aria-pressed', want);
  if (next !== two) {
    two = next; document.body.classList.toggle('two', two);
    for (const { node, mark, to } of homes) if (two) to.append(node); else mark.after(node);
    if (two && !opened) { opened = true; for (const d of document.querySelectorAll('[data-wide-open]')) d.open = true; }
  }
  sync();
}
let last = '';
function sync() {
  for (const p of tray.querySelectorAll('.panel')) p.classList.toggle('on', p.dataset.panel === app.tab);
  for (const d of tray.querySelectorAll('.seg')) d.classList.toggle('on', d.dataset.seg === VT.segments.now);
  tray.hidden = !two || !tray.querySelector('.panel.on');
  const key = `${app.tab}/${VT.segments.now}`; if (key !== last) { last = key; tray.scrollTop = 0; }
}
btn.onclick = () => { want = !want; keep.set('vtm-tray', want ? 1 : 0); place(); app.status(want ? 'แยกเป็นสองแถบแล้ว' : 'รวมเป็นแถบเดียวแล้ว', 2500); };
wide.addEventListener('change', place);
window.addEventListener('vt-seg', sync);

// มือถือ แท็บชิ้นส่วน: สลับดูไอคอนหรือรายการ ไม่ต้องเลื่อนยาว
const parts = $('aside .panel[data-panel="parts"]'), sees = parts.querySelectorAll('[data-see]');
function see(name) { parts.classList.toggle('see-list', name === 'list'); for (const b of sees) { const on = b.dataset.see === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
for (const b of sees) b.onclick = () => see(b.dataset.see);
see('icons');
VT.tray = { sync, see, place, get two() { return two; } };
place();
})();
