'use strict';
// แบ่งฝั่งอัตโนมัติ: เลเยอร์ที่วาดสองข้างรวมกัน แบ่งเป็นซ้าย-ขวาโดยยึดจมูก ลากเส้นปรับเองได้
(() => {
const VT = window.VT, app = VT.app, el = app.el, $ = (s) => document.querySelector(s), box = $('#cutBox'), line = $('#cutLine'), { btn, hint } = { btn: (t, f, c = 'wide') => el('button', { type: 'button', textContent: t, onclick: f, className: c }), hint: (t) => el('p', { className: 'hint', textContent: t }) };
const EXTRA = /^(blush|ear|charm|hair_side|hair_ear|shoulder|upperarm|forearm|hand|other)/;
const FROM = { nose: 'ยึดกลางจมูกให้แล้ว', eyes: 'ไม่มีเลเยอร์จมูก เลยยึดกลางระหว่างตา', face: 'ไม่มีเลเยอร์จมูก เลยยึดกลางใบหน้า' };
let on = false, x = 0, from = '', list = [], off = new Set(), model = null, wait = 0;
const two = () => app.model.layers.filter((l) => l.visible && (VT.isFacePair(l.part) || EXTRA.test(l.part)) && VT.cutSides(l, x, true));
function scan() { list = two(); render(); }
function start() {
  if (!app.model) return;
  ({ x, from } = VT.noseLine(app.model)); model = app.model; on = true; off = new Set();
  list = two(); for (const l of list) if (!VT.isFacePair(l.part)) off.add(l.id); // ตาและคิ้วเลือกไว้ให้ อย่างอื่นให้ติ๊กเอง
  for (const l of app.model.layers) if (!VT.isFacePair(l.part)) off.add(l.id);
  line.hidden = box.hidden = false; render();
}
function stop() { on = false; line.hidden = box.hidden = true; }
function go() {
  const use = list.filter((l) => !off.has(l.id)), n = VT.splitAt(app.model, use, x);
  stop(); app.rebuild(); app.renderLists(); app.changed();
  app.status(n ? `แบ่ง ${n} เลเยอร์เป็นซ้าย-ขวาแล้ว · ไม่ถูกใจกดย้อนกลับได้` : 'ไม่มีเลเยอร์ที่ต้องแบ่ง', 6000);
}
function render() {
  const n = list.filter((l) => !off.has(l.id)).length, eyes = list.some((l) => VT.isFacePair(l.part));
  box.replaceChildren(el('strong', { textContent: 'แบ่งซ้าย-ขวา' }), hint(`${FROM[from] || 'ใช้เส้นที่ลากเอง'} · ลากเส้นบนภาพเพื่อปรับได้`),
    ...(eyes ? [] : [hint('ตาและคิ้วแยกข้างครบแล้ว' + (list.length ? ' ข้างล่างคือชิ้นอื่นที่แบ่งเพิ่มได้' : ' ไม่มีเลเยอร์ที่ต้องแบ่ง'))]),
    el('div', { className: 'cuts' }, ...list.map((l) => { const c = el('input', { type: 'checkbox', checked: !off.has(l.id), onchange: () => { c.checked ? off.delete(l.id) : off.add(l.id); render(); } }); return el('label', {}, c, el('span', { textContent: l.name }), el('small', { textContent: VT.PARTS[l.part].label })); })),
    el('div', { className: 'row' }, btn('ยกเลิก', stop, ''), Object.assign(btn(`แบ่ง ${n} เลเยอร์`, go, 'primary'), { disabled: !n })));
}
function move(nx) { x = Math.max(0, Math.min(app.model.width, nx)); from = ''; clearTimeout(wait); wait = setTimeout(scan, 120); }
line.onpointerdown = (e) => {
  e.preventDefault(); e.stopPropagation(); line.setPointerCapture(e.pointerId);
  const r = app.canvas.getBoundingClientRect(), k = app.canvas.width / r.width, grab = x - ((e.clientX - r.left) * k - app.view.x) / app.view.scale;
  line.onpointermove = (ev) => move(((ev.clientX - r.left) * k - app.view.x) / app.view.scale + grab);
  line.onpointerup = line.onpointercancel = () => { line.onpointermove = null; };
};
line.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); move(x + d * (e.shiftKey ? 10 : 2)); } if (e.key === 'Escape') stop(); };
app.hooks.frame.add(() => {
  if (!on) return;
  if (app.tab !== 'parts' || model !== app.model) return stop();
  line.style.left = `${((x * app.view.scale + app.view.x) / app.canvas.width) * 100}%`; line.setAttribute('aria-valuenow', Math.round(x));
});
$('#cutBtn').onclick = () => (on ? stop() : start());
VT.cutTool = { start, stop, go, move, get x() { return x; }, get list() { return list; } };
})();
