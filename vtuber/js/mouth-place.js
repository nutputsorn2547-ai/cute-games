'use strict';
// จัดตำแหน่งปาก: ลากบนตัวละครหรือใช้แถบเลื่อน ทั้งปากหรือทีละชิ้น เลือกได้ว่าทุกตอน ตอนปิด ตอนอ้า หรือปากโอ
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const box = document.querySelector('#mouthPlace');
const canvas = el('canvas', { id: 'mouthGrip', hidden: true });
app.canvas.after(canvas);
// when = กำลังจัดตอนไหน: g ทุกตอนพร้อมกัน · c ปิดปาก · n อ้าปาก · o ปากโอ
const WHEN = [['g', 'ทุกตอนพร้อมกัน', 0], ['c', 'ตอนปิดปาก', 0], ['n', 'ตอนอ้าปาก', 1], ['o', 'ปากโอ', 0.6]], HEAD = { g: 'g:', c: 'c:', n: '', o: 'o:' };
let on = false, when = 'g', part = 'all', open = 0, raf = 0;
const id = (p = part) => HEAD[when] + p;

const LIMIT = { x: [-1, 1], y: [-1, 1], w: [0.2, 3], h: [0.2, 3], r: [-90, 90], d: [0.1, 3] };
const items = () => (app.rig?.items || []).filter((it) => it.def.group === 'mouth' && it.layer.visible && (app.rig.readyItem ? it === app.rig.readyItem : !it.virtual) && it.layer.part !== 'tongue_out' && it.layer.part !== 'fang');
// ชิ้นที่ปรับแยกได้: ปากแยกชิ้นทุกชิ้น หรือภาพปากที่ใช้ตอนอ้า
const parts = () => { const has = new Set(items().map((it) => it.layer.part)); return Object.keys(VT.PARTS).filter((k) => has.has(k) && (app.rig.readyItem ? false : app.rig.mouthSet ? k.startsWith('mp_') : (when === 'g' ? /^mouth_/ : when === 'c' ? /_(closed|grin)$/ : when === 'n' ? /_(open|wide)$/ : /_o$/).test(k))); };
// ปากโอที่ยังไม่เคยปรับ เริ่มจากค่าของปากปกติ
const get = (p = part) => { const all = app.model.settings.mouthAt || {}; return { ...VT.MOUTH_AT, ...(all[id(p)] || (when === 'o' && all[p])) }; };
function put(v) {
  const all = (app.model.settings.mouthAt ||= {}), next = get();
  for (const [n, x] of Object.entries(v)) next[n] = Math.round(clamp(x, ...LIMIT[n]) * 1000) / 1000;
  if (when !== 'o' && Object.keys(next).every((n) => next[n] === VT.MOUTH_AT[n])) delete all[part]; else all[id()] = next;
}
const weight = () => { if (when === 'g') return 1; const k = VT.mouthAtWeight(open, when === 'o' ? 1 : 0); return Math.max(0.05, when === 'c' ? 1 - k : k); };

function pick(k) {
  part = k;
  if (/_wide$/.test(k)) open = 1; else if (/^mouth_.*_open$/.test(k)) open = 0.5; else if (k === 'mouth_o') open = 0.6; else if (/_(closed|grin)$/.test(k) || when === 'c') open = 0;
  else if (open < 0.3 && (when !== 'g' || /inside|teeth|tongue|molar/.test(k))) open = when === 'o' ? 0.6 : 1;
  render();
}
function mode(o) { when = o; open = WHEN.find((w) => w[0] === o)[2]; if (!app.rig.mouthSet) part = 'all'; render(); }
function start() { on = true; render(); canvas.hidden = false; cancelAnimationFrame(raf); draw(); }
function stop() { on = false; canvas.hidden = true; cancelAnimationFrame(raf); render(); }

let rows = {};
// ปากแมว: มีเฉพาะปากแบบแยกชิ้น
function renderCat() {
  const s = app.model.settings, spot = document.querySelector('#catBox');
  if (!app.rig?.mouthSet) return spot.replaceChildren();
  const slider = (label, key, min, max) => {
    const input = el('input', { type: 'range', min, max, step: 0.01 });
    input.value = s[key];
    input.oninput = () => { s[key] = +input.value; app.changed(); };
    return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
  };
  const tick = el('input', { type: 'checkbox', checked: s.catMouth, onchange: () => { s.catMouth = tick.checked; app.changed(); renderCat(); } });
  spot.replaceChildren(el('label', { className: 'check' }, tick, ' ปากแมว (ω)'), ...(s.catMouth ? [
    slider('ความโค้ง น้อย–มาก', 'catCurve', 0.2, 2), slider('สองโค้ง ชิด–ห่าง', 'catGap', 0.25, 0.75),
  ] : []));
}

function render() {
  if (!app.model) return;
  VT.fangTool?.render();
  VT.readyMouth?.render();
  renderCat();
  const list = parts();
  if (!items().length) { on = false; canvas.hidden = true; return box.replaceChildren(); }
  if (!on) return box.replaceChildren(el('button', { className: 'wide', textContent: 'จัดตำแหน่งปาก (ตอนปิดและตอนอ้า)', onclick: start }));
  if (part !== 'all' && !list.includes(part)) part = 'all';
  const v = get();
  rows = {};
  const slider = (label, value, min, max, step, run, name) => {
    const input = el('input', { type: 'range', min, max, step });
    input.value = value;
    input.oninput = () => run(+input.value);
    if (name) rows[name] = input;
    return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
  };
  const row = (label, name, min, max, step) => slider(label, v[name], min, max, step, (x) => { put({ [name]: x }); app.changed(); }, name);
  const modes = el('div', { className: 'chips' }, ...WHEN.map(([o, t]) => { const b = el('button', { type: 'button', textContent: t, className: o === when ? 'on' : '', onclick: () => mode(o) }); b.setAttribute('aria-pressed', o === when); return b; }));
  const shut = when === 'c', flatLine = shut && app.rig.mouthSet, name = WHEN.find((w) => w[0] === when)[1];
  const chips = el('div', { className: 'chips' });
  for (const k of ['all', ...list]) chips.append(el('button', { textContent: k === 'all' ? 'ทั้งปาก' : VT.PARTS[k].label, className: k === part ? 'on' : '', onclick: () => pick(k) }));
  box.replaceChildren(el('fieldset', {}, el('legend', { textContent: 'จัดตำแหน่งปาก' }),
    el('p', { className: 'hint', textContent: `ลากกรอบบนตัวละคร = ย้าย · ลากมุม = ย่อขยาย · ลากปุ่มกลม = หมุน${shut ? '' : ' · ลากปุ่มล่าง = อ้าลงมาก–น้อย'}${when === 'g' ? '' : ` · ตอนนี้ปรับเฉพาะ${name}`}` }),
    modes, ...(list.length ? [chips] : []),
    ...(shut ? [] : [slider('ลองอ้าปาก', open, 0, 1, 0.02, (x) => (open = x))]),
    row('เลื่อน ↔', 'x', -0.5, 0.5, 0.005), row('เลื่อน ↕', 'y', -0.5, 0.5, 0.005),
    row('กว้าง', 'w', 0.3, 2.5, 0.01), ...(flatLine ? [] : [row('สูง', 'h', 0.3, 2.5, 0.01)]), ...(part === 'all' && !shut ? [row('อ้าลงล่าง น้อย–มาก', 'd', 0.1, 2.5, 0.01)] : []), row('หมุน', 'r', -60, 60, 1),
    el('button', { className: 'wide', textContent: `คืนค่าเดิม: ${part === 'all' ? 'ทั้งปาก' : VT.PARTS[part].label} (${name})`, onclick: () => { put(VT.MOUTH_AT); app.changed(); render(); } }),
    el('button', { className: 'wide', textContent: 'คืนค่าเดิมทุกชิ้น ทุกตอน', onclick: () => { app.model.settings.mouthAt = {}; app.changed(); render(); } }),
    el('button', { className: 'wide primary', textContent: 'เสร็จแล้ว', onclick: stop })));
}
const sync = () => { const v = get(); for (const n in rows) rows[n].value = v[n]; };

/* ---------- กรอบบนตัวละคร ---------- */
const dpr = () => canvas.width / canvas.getBoundingClientRect().width || 1;
function frame() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of app.rig.items) {
    if (it.def.group !== 'mouth' || it.layer.part === 'tongue_out' || it.alpha <= 0.05 || (part === 'all' ? /teeth|molar|tongue/.test(it.layer.part) : it.layer.part !== part)) continue;
    const P = it.mesh.pos;
    for (let i = 0; i < P.length; i += 2) {
      if (it.tight && !it.tight(i)) continue;
      x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  }
  if (x0 > x1) return null;
  const v = app.view, pad = 6 * dpr(), a = { x: x0 * v.scale + v.x - pad, y: y0 * v.scale + v.y - pad }, b = { x: x1 * v.scale + v.x + pad, y: y1 * v.scale + v.y + pad };
  return { a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, knob: { x: (a.x + b.x) / 2, y: a.y - 28 * dpr() }, chin: part === 'all' && when !== 'c' && open > 0.15 ? { x: (a.x + b.x) / 2, y: b.y } : null, corners: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }] };
}
function draw() {
  if (!on) return;
  if (app.tab !== 'live' || document.body.classList.contains('clean')) return stop();
  raf = requestAnimationFrame(draw);
  if (app.canvas.width !== canvas.width || app.canvas.height !== canvas.height) { canvas.width = app.canvas.width; canvas.height = app.canvas.height; }
  const g = canvas.getContext('2d'), k = dpr(), f = frame();
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (!f) return;
  for (const [w, c] of [[4, '#fff'], [2, '#b8500f']]) {
    g.lineWidth = w * k; g.strokeStyle = c;
    g.strokeRect(f.a.x, f.a.y, f.b.x - f.a.x, f.b.y - f.a.y);
    g.beginPath(); g.moveTo(f.mid.x, f.a.y); g.lineTo(f.knob.x, f.knob.y); g.stroke();
  }
  g.fillStyle = '#fff';
  for (const p of f.corners) { g.beginPath(); g.rect(p.x - 6 * k, p.y - 6 * k, 12 * k, 12 * k); g.fill(); g.stroke(); }
  for (const p of [f.knob, f.chin]) if (p) { g.beginPath(); g.arc(p.x, p.y, 8 * k, 0, 7); g.fill(); g.stroke(); }
}
const point = (e) => { const r = canvas.getBoundingClientRect(), k = dpr(); return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  const s = point(e), f = frame(), k = dpr(), near = (p) => Math.hypot(p.x - s.x, p.y - s.y) < 18 * k;
  const slack = 12 * k, kind = !f ? 'pan' : near(f.knob) ? 'turn' : f.corners.some(near) ? 'size' : f.chin && near(f.chin) ? 'down' : s.x > f.a.x - slack && s.x < f.b.x + slack && s.y > f.a.y - slack && s.y < f.b.y + slack ? 'move' : 'pan';
  const old = get(), w = weight(), view = app.model.settings.view, from = { x: view.x, y: view.y }, unit = app.view.scale * app.rig.head.r * w;
  // ภาพปากที่ถูกขยายทั้งปากอยู่ ชิ้นย่อยขยับตามสัดส่วนนั้น หารออกให้ตรงกับนิ้ว
  const grow = (n) => (part === 'all' || app.rig.mouthSet ? 1 : app.rig.mouthAt('all')?.[n] ?? 1);
  let moved = false;
  canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (ev) => {
    if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return;
    moved = true;
    const p = point(ev);
    if (kind === 'pan') { view.x = from.x + (ev.clientX - e.clientX) / canvas.clientWidth; view.y = from.y + (ev.clientY - e.clientY) / canvas.clientHeight; return; }
    if (kind === 'move') put({ x: old.x + (p.x - s.x) / unit / grow('w'), y: old.y + (p.y - s.y) / unit / grow('h') });
    else if (kind === 'size') {
      const q = Math.hypot(p.x - f.mid.x, p.y - f.mid.y) / Math.max(1, Math.hypot(s.x - f.mid.x, s.y - f.mid.y)), size = (v) => 1 + ((1 + (v - 1) * w) * q - 1) / w;
      put({ w: size(old.w), h: size(old.h) });
    } else if (kind === 'down') {
      const top = f.a.y + (f.b.y - f.a.y) * 0.25, q = Math.max(0.02, (p.y - top) / Math.max(1, s.y - top));
      put({ d: 1 + ((1 + (old.d - 1) * w) * q - 1) / w });
    } else {
      let a = ((Math.atan2(p.y - f.mid.y, p.x - f.mid.x) - Math.atan2(s.y - f.mid.y, s.x - f.mid.x)) * 180) / Math.PI;
      a = ((a + 540) % 360) - 180;
      put({ r: Math.round(old.r + a / w) });
    }
    sync();
  };
  canvas.onpointerup = () => { canvas.onpointermove = null; if (moved) app.changed(); };
  // เปลี่ยนเป็นซูมสองนิ้ว: คืนค่าก่อนลาก
  canvas.onpointercancel = () => { canvas.onpointermove = null; if (moved && kind !== 'pan') { put(old); sync(); } };
};
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true }));
}, { passive: false });

VT.mouthPlace = {
  render,
  // ท่าที่ค้างไว้ระหว่างจัด
  pose() {
    if (!on) return null;
    const t = VT.neutralParams();
    t.mouthOpen = open;
    if (app.rig.mouthSet) t.mouthForm = app.model.settings.mouthRest;
    if (part.startsWith('mouth_frown')) t.mouthForm = -1;
    if (when === 'o' || part === 'mouth_o') t.mouthO = 1;
    if (part === 'mouth_grin') t.grin = 1;
    return t;
  },
};
render();
document.querySelector('#tabs').addEventListener('click', () => { if (app.tab === 'live') render(); });
})();
