'use strict';
// ฉากไลฟ์: จำชุด แสง พื้นหลัง และมุมกล้องรวมกันเป็นฉาก แล้วสลับด้วยปุ่มเดียว · เก็บในตัวละคร (settings.shows) ส่วนรูปพื้นหลังเก็บในเครื่อง
(() => {
const VT = window.VT, app = VT.app, el = app.el, { btn, hint, tick } = VT.ui, box = document.querySelector('#showBox'), bar = document.querySelector('#showBar');
const NAMES = ['เปิดไลฟ์', 'พักเบรก', 'คุยเล่น', 'จบไลฟ์'], KEYS = ['KeyB', 'KeyN', 'KeyM', 'KeyV', 'KeyG'];
const PARTS = [['wear', 'ชุดและของตกแต่ง'], ['light', 'แสง'], ['back', 'พื้นหลัง'], ['view', 'มุมกล้อง']];
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const list = () => { const s = app.model?.settings; return s ? (s.shows ||= []) : []; };
const keyName = (c) => (c ? c.replace(/^Key/, '') : 'ไม่มี'), pics = new Map();
let editing = null, waiting = false, now = null, glide = null, turn = 0;

async function snap(old = {}) {
  const m = app.model, s = m.settings, b = VT.backdrop.now, { data, ...place } = b;
  const keys = m.layers.map((l) => [VT.layerKey(l), l.visible]);
  const out = { all: keys.map((k) => k[0]), off: keys.filter((k) => !k[1]).map((k) => k[0]), on: copy(s.wear?.on || {}), light: copy(s.light || {}), scene: copy(s.scene || {}), bg: s.bg, back: { ...place, on: !!(place.on && data) }, view: copy(s.view) };
  if (out.back.on) {
    // รูปเดียวกันใช้ร่วมกันได้ทุกฉาก
    for (const [id, d] of pics) if (d === data) out.pic = id;
    if (!out.pic) { out.pic = newId(); await VT.store.put(`showpic:${out.pic}`, data); pics.set(out.pic, data); }
  }
  return out;
}
const picture = async (id) => { if (!id) return null; if (!pics.has(id)) pics.set(id, await VT.store.get(`showpic:${id}`).catch(() => null)); return pics.get(id); };

async function go(it) {
  const m = app.model, s = m?.settings, v = it?.snap, mine = ++turn;
  if (!v) return;
  const use = (k) => it.use?.[k] !== false, data = use('back') && v.back?.on ? await picture(v.pic) : null;
  if (app.model !== m || mine !== turn) return; // เปลี่ยนตัวหรือกดฉากอื่นระหว่างรอรูป
  if (use('wear')) {
    const known = new Set(v.all), off = new Set(v.off); // ชิ้นที่เพิ่มทีหลังไม่ถูกแตะ
    for (const l of m.layers) if (l.key && known.has(l.key)) l.visible = !off.has(l.key);
    if (s.wear?.items) s.wear.on = copy(v.on);
  }
  if (use('light')) { s.light = copy(v.light); s.scene = copy(v.scene); }
  if (use('back')) { app.setBg(v.bg, false); VT.backdrop.set(data ? { ...v.back, data, on: true } : { on: false }); }
  now = it.id;
  if (use('wear')) { app.rebuild(); app.renderLists(); }
  app.renderSettings(); app.changed(); render();
  if (use('view')) glide = { from: copy(s.view), to: copy(v.view), at: performance.now(), view: s.view };
  app.status(`ฉาก “${it.name}”` + (use('back') && v.back?.on && !data ? ' · ไม่พบรูปพื้นหลังในเครื่องนี้' : ''), 1800);
}
// มุมกล้องค่อย ๆ เลื่อนไป ไม่กระโดด · ลากหรือซูมเองระหว่างทาง = หยุดเลื่อน
app.hooks.frame.add(() => {
  if (!glide) return;
  const v = app.model?.settings.view, g = glide;
  if (v !== g.view || (g.last && (v.x !== g.last.x || v.y !== g.last.y || v.zoom !== g.last.zoom))) { glide = null; return; }
  const t = Math.min(1, (performance.now() - g.at) / 550), e = t * t * (3 - 2 * t);
  for (const k of ['x', 'y']) v[k] = g.from[k] + (g.to[k] - g.from[k]) * e;
  v.zoom = g.from.zoom * (g.to.zoom / g.from.zoom) ** e;
  g.last = { x: v.x, y: v.y, zoom: v.zoom };
  if (t >= 1) { glide = null; app.changed(); }
});
const taken = (code) => list().some((x) => x.key === code) || (app.model.settings.emotes || []).some((x) => x.key === code) || (app.model.settings.wear?.items || []).some((x) => x.key === code);
async function add() {
  const L = list(), name = NAMES.find((n) => !L.some((x) => x.name === n)) || `ฉาก ${L.length + 1}`;
  try {
    const it = { id: newId(), name, key: KEYS.find((k) => !taken(k)) || '', use: {}, snap: await snap() };
    L.push(it); now = it.id; editing = it.id; app.changed(); render();
    app.status(`เซฟฉาก “${name}” แล้ว จัดหน้าตาใหม่แล้วเซฟเพิ่มได้เลย`, 4000);
  } catch (err) { console.error(err); app.status('เซฟฉากไม่สำเร็จ พื้นที่ในเบราว์เซอร์อาจเต็ม', 7000); }
}
function editor(it) {
  const name = el('input', { type: 'text', value: it.name, maxLength: 24, onchange: () => { it.name = name.value.trim() || it.name; app.changed(); render(); } });
  name.setAttribute('aria-label', 'ชื่อฉาก');
  return el('fieldset', {}, name,
    btn(waiting ? 'กดปุ่มที่ต้องการ …' : `ปุ่มลัด: ${keyName(it.key)} (กดเพื่อเปลี่ยน)`, () => { waiting = !waiting; render(); }),
    btn('อัปเดตฉากนี้เป็นหน้าจอตอนนี้', async () => { it.snap = await snap(); now = it.id; app.changed(); render(); app.status(`อัปเดต “${it.name}” แล้ว`); }),
    el('p', { className: 'lead', textContent: 'ตอนสลับมาฉากนี้ ให้เปลี่ยน' }),
    ...PARTS.map(([k, t]) => tick(t, it.use?.[k] !== false, (v) => { it.use = { ...it.use, [k]: v }; app.changed(); })),
    el('div', { className: 'row' }, btn('ลบฉาก', () => { const L = list(); L.splice(L.indexOf(it), 1); editing = null; waiting = false; if (now === it.id) now = null; app.changed(); render(); }, ''), btn('เสร็จ', () => { editing = null; waiting = false; render(); }, 'primary')));
}
const chip = (it, keys) => { const b = el('button', { type: 'button', className: it.id === now ? 'on' : '', onclick: () => go(it) }, el('span', { textContent: it.name })); if (keys && it.key) b.append(' ', el('kbd', { textContent: keyName(it.key) })); return b; };
function render() {
  if (!app.model) return;
  const L = list(), it = L.find((x) => x.id === editing);
  if (!L.some((x) => x.id === now)) now = null;
  box.replaceChildren(
    ...(L.length ? [el('div', { className: 'shows' }, ...L.map((x) => el('div', { className: 'show' }, chip(x, true), el('button', { type: 'button', textContent: 'แก้', title: `ตั้งค่า ${x.name}`, onclick: () => { editing = editing === x.id ? null : x.id; waiting = false; render(); } }))))] : []),
    ...(it ? [editor(it)] : []),
    btn(L.length ? '+ เซฟหน้าจอตอนนี้เป็นฉากใหม่' : 'เซฟหน้าจอตอนนี้เป็นฉาก “เปิดไลฟ์”', add, 'wide' + (L.length ? '' : ' primary')),
    hint(L.length ? 'ในโหมดสตรีม แตะจอ 2 ครั้งจะมีปุ่มสลับฉากขึ้นมา' : 'จัดชุด แสง พื้นหลัง และซูมให้พร้อม แล้วกดเซฟ ทำอีกฉากไว้ตอนพักเบรก สลับด้วยปุ่มเดียว'));
  bar.replaceChildren(...L.map((x) => chip(x, false)));
}
window.addEventListener('keydown', (e) => {
  if (!app.model) return;
  if (waiting && editing) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') { waiting = false; return render(); }
    if (!/^Key[A-Z]$/.test(e.code) || /^Key[QEZCT]$/.test(e.code)) return app.status('ใช้ได้เฉพาะตัวอักษร ยกเว้น Q E Z C T');
    const it = list().find((x) => x.id === editing), s = app.model.settings;
    for (const o of [...list(), ...(s.emotes || []), ...(s.wear?.items || [])]) if (o.key === e.code) o.key = '';
    it.key = e.code; waiting = false; app.changed(); return app.renderSettings();
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || app.tab === 'paint' || e.target.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select')) return;
  const it = app.model.settings.shows?.find((x) => x.key && x.key === e.code), s = app.model.settings;
  if (!it || (s.emotes || []).some((x) => x.key === e.code) || (s.wear?.items || []).some((x) => x.key === e.code)) return;
  e.preventDefault(); go(it);
}, true);
VT.shows = { go, add, render, get now() { return now; } };
(VT.extras ||= []).push(render);
render();
})();
