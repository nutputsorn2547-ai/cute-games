'use strict';
// หน้าจอโหมดแสง: ชุดแสงสำเร็จรูป หน้าปัดทิศแสง สี และฉาก
(() => {
const VT = window.VT, app = VT.app, el = app.el, { range, tick, btn, hint } = VT.ui, box = document.querySelector('#lightBox');
const clamp = app.clamp;
// rays: 1 แสงแดด 2 ไฟเวที 3 ม่านออโรรา 4 วงแหวน 5 ใต้น้ำ 6 แสงผ่านหน้าต่าง · motes: 1 ฝุ่น 2 โบเก้ 3 ดาว 4 สะเก็ดไฟ 5 กลีบดอก 6 ฟอง 7 หิมะ
const P = (id, name, v) => ({ id, name, v: { two: false, move: '', ...v } });
const PRESETS = [
  P('golden', 'แสงเย็นสีทอง', { x: 0.62, y: 0.55, color: '#ffb257', color2: '#ff7f8e', power: 0.95, size: 0.55, shade: 0.42, shadeColor: '#7d5a86', sky1: '#f2a27e', sky2: '#ffd9a0', glow: 0.75, rays: 1, rayPower: 0.5, motes: 1, moteCount: 0.6 }),
  P('moon', 'แสงจันทร์', { x: -0.5, y: 0.72, color: '#a9ccff', color2: '#7f8cff', power: 0.95, size: 0.4, shade: 0.62, shadeColor: '#46588f', sky1: '#131c46', sky2: '#3a4d8c', glow: 0.5, rays: 1, rayPower: 0.18, motes: 3, moteCount: 0.55 }),
  P('neon', 'นีออนสองสี', { x: 0.85, y: 0.2, color: '#ff3fa4', color2: '#27d8ff', two: true, power: 1.1, size: 0.5, shade: 0.58, shadeColor: '#4b3f8f', sky1: '#170f35', sky2: '#3a1a5e', glow: 0.7, rays: 0, rayPower: 0.4, motes: 2, moteCount: 0.5 }),
  P('stage', 'ไฟเวทีคอนเสิร์ต', { x: 0.1, y: 0.9, color: '#fff0c9', color2: '#b07cff', power: 1, size: 0.45, shade: 0.45, shadeColor: '#55478c', sky1: '#120c2a', sky2: '#4a2a72', glow: 0.35, rays: 2, rayPower: 0.75, motes: 1, moteCount: 0.7 }),
  P('window', 'แสงเช้าริมหน้าต่าง', { x: -0.7, y: 0.6, color: '#fff1cf', color2: '#ffd6b0', power: 0.75, size: 0.65, shade: 0.2, shadeColor: '#a08fa8', sky1: '#d9c7b4', sky2: '#f3e3cc', glow: 0.5, rays: 6, rayPower: 0.42, motes: 1, moteCount: 0.45 }),
  P('heaven', 'แสงสวรรค์', { x: 0, y: 0.85, color: '#fff3c4', color2: '#ffffff', power: 1, size: 0.6, shade: 0.16, shadeColor: '#9a93c0', sky1: '#fbe9b4', sky2: '#b9d3f2', glow: 0.8, rays: 1, rayPower: 0.7, motes: 3, moteCount: 0.5, move: 'breathe' }),
  P('fire', 'กองไฟยามค่ำ', { x: 0.45, y: -0.75, color: '#ff8a34', color2: '#ffcf5c', power: 1.1, size: 0.55, shade: 0.6, shadeColor: '#5a4270', sky1: '#141329', sky2: '#5c2a22', glow: 0.7, rays: 0, rayPower: 0.3, motes: 4, moteCount: 0.7, move: 'fire' }),
  P('aurora', 'ออโรรา', { x: -0.25, y: 0.8, color: '#4dffb0', color2: '#9a6bff', two: true, power: 0.95, size: 0.5, shade: 0.55, shadeColor: '#3f5a8a', sky1: '#071430', sky2: '#17365a', glow: 0.25, rays: 3, rayPower: 0.7, motes: 3, moteCount: 0.5 }),
  P('sakura', 'ซากุระ', { x: 0.55, y: 0.65, color: '#ffb7cf', color2: '#fff0f4', power: 0.85, size: 0.6, shade: 0.22, shadeColor: '#a583b0', sky1: '#bfe0f5', sky2: '#ffe0ea', glow: 0.55, rays: 1, rayPower: 0.25, motes: 5, moteCount: 0.6 }),
  P('sea', 'ใต้ทะเล', { x: 0.15, y: 0.9, color: '#8ff5ff', color2: '#5ab8ff', power: 0.9, size: 0.5, shade: 0.48, shadeColor: '#3f86a8', sky1: '#2fa6c6', sky2: '#0b2f5c', glow: 0.35, rays: 5, rayPower: 0.6, motes: 6, moteCount: 0.5 }),
  P('rainbow', 'รุ้งเปลี่ยนสี', { x: 0.75, y: 0.4, color: '#ff5f9e', color2: '#4fd8ff', two: true, power: 1.05, size: 0.55, shade: 0.35, shadeColor: '#6a5a9c', sky1: '#2a1f4f', sky2: '#4c3a78', glow: 0.65, rays: 1, rayPower: 0.35, motes: 2, moteCount: 0.6, move: 'hue' }),
  P('eclipse', 'สุริยุปราคา', { x: 0, y: 0.05, color: '#ffae5e', color2: '#ff5a3c', power: 1.15, size: 0.45, shade: 0.66, shadeColor: '#4a3560', sky1: '#0c0a1c', sky2: '#2c1630', glow: 0.25, rays: 4, rayPower: 0.75, motes: 1, moteCount: 0.5, move: 'breathe' }),
  P('crimson', 'บอสสีเลือด', { x: 0.7, y: -0.35, color: '#ff2f45', color2: '#7a2bff', two: true, power: 1.15, size: 0.45, shade: 0.68, shadeColor: '#452a4f', sky1: '#12060f', sky2: '#4d0f1f', glow: 0.55, rays: 1, rayPower: 0.3, motes: 4, moteCount: 0.5 }),
  P('snow', 'หิมะยามเช้า', { x: -0.6, y: 0.6, color: '#fff6ea', color2: '#cfe4ff', power: 0.8, size: 0.6, shade: 0.24, shadeColor: '#8097c4', sky1: '#a9c6e8', sky2: '#eef4fb', glow: 0.55, rays: 1, rayPower: 0.18, motes: 7, moteCount: 0.8 }),
];
const RAYS = ['ไม่มี', 'แสงแดด', 'ไฟเวที', 'ม่านออโรรา', 'วงแหวนหลังหัว', 'แสงใต้น้ำ', 'ลอดหน้าต่าง'], MOTES = ['ไม่มี', 'ฝุ่นแสง', 'โบเก้', 'ดาวระยิบ', 'สะเก็ดไฟ', 'กลีบดอกไม้', 'ฟองน้ำ', 'หิมะ'];
const MOVES = [['', 'นิ่ง'], ['breathe', 'สว่างขึ้นลงช้า ๆ'], ['fire', 'วูบไหวแบบไฟ'], ['orbit', 'แสงวนรอบตัว'], ['hue', 'เปลี่ยนสีเอง']];
const BACKS = [['scene', 'ฉากเต็ม'], ['glow', 'เฉพาะแสงฟุ้ง'], ['none', 'แต่งเฉพาะตัวละคร']];
const KEYED = ['#00ff00', '#0000ff', '#ff00ff'];
const now = () => VT.lightOf(app.model.settings);
function put(v, again) { app.model.settings.light = { ...app.model.settings.light, ...v }; app.changed(); if (again) render(); }
function use(p) {
  const s = app.model.settings, first = !s.light?.back;
  // ครั้งแรก: มีรูปพื้นหลังหรือพื้นใสอยู่แล้ว เก็บฉากเดิมไว้ ใส่แค่แสงฟุ้ง
  const back = first ? (s.bg === 'transparent' || !document.querySelector('#bgPic').hidden ? 'glow' : 'scene') : s.light.back;
  put({ ...p.v, preset: p.id, on: true, back }, true);
  if (first && back === 'scene' && KEYED.includes((s.bg || '').toLowerCase())) app.status('ใส่ฉากแสงแล้ว ถ้าใช้พื้นเขียวตัดพื้นหลังใน OBS ให้เลือก “แต่งเฉพาะตัวละคร”', 7000);
}

/* ---------- หน้าปัดทิศแสง ---------- */
function dial(o) {
  const knob = el('i', {}), pad = el('div', { className: 'sunpad', tabIndex: 0 }, el('span', { textContent: 'ตัวละคร' }), knob);
  pad.setAttribute('role', 'slider'); pad.setAttribute('aria-label', 'ทิศของแสง ใช้ปุ่มลูกศรได้'); pad.setAttribute('aria-valuemin', '-180'); pad.setAttribute('aria-valuemax', '180');
  const show = (x, y) => { knob.style.left = 50 + x * 42 + '%'; knob.style.top = 50 - y * 42 + '%'; knob.style.background = now().color; pad.setAttribute('aria-valuenow', Math.round((Math.atan2(x, y) * 180) / Math.PI)); };
  const set = (x, y) => { const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } if (d < 0.1) x = y = 0; put({ x: +x.toFixed(3), y: +y.toFixed(3) }); show(x, y); };
  const at = (e) => { const b = pad.getBoundingClientRect(); set(((e.clientX - b.left) / b.width - 0.5) / 0.42, -((e.clientY - b.top) / b.height - 0.5) / 0.42); };
  pad.onpointerdown = (e) => { e.preventDefault(); pad.focus({ preventScroll: true }); pad.setPointerCapture(e.pointerId); at(e); };
  pad.onpointermove = (e) => { if (e.buttons) at(e); };
  pad.onkeydown = (e) => { const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); const c = now(); set(c.x + k[0], c.y + k[1]); };
  show(o.x, o.y);
  return pad;
}

/* ---------- ภาพตัวอย่าง: วาดตัวละครที่เปิดอยู่ใต้แสงแต่ละแบบ ---------- */
const group = document.querySelector('#lightGroup'), pics = new Map();
let due = 0, drawnFor = null;
function samples() {
  clearTimeout(due);
  due = setTimeout(() => {
    const R = app.renderer, rig = app.rig, c = app.canvas;
    if (!group.open || app.tab !== 'live' || !rig || R.lost || R.dark || !c.clientWidth) return;
    const old = [c.width, c.height], H = rig.head, W = 200, h = 200, z = W / (H.r * 4.4), view = { scale: z, x: W / 2 - H.cx * z, y: h * 0.46 - H.cy * z }, s = app.model.settings, keep = s.light, out = VT.makeCanvas(W, h), g = out.getContext('2d'), held = R.hold;
    R.hold = true; c.width = W; c.height = h;
    try {
      for (const p of PRESETS) {
        s.light = { ...p.v, on: true, back: 'scene', moteCount: Math.min(0.4, p.v.moteCount) };
        R.draw(rig, view, null); g.clearRect(0, 0, W, h); g.drawImage(c, 0, 0);
        pics.set(p.id, out.toDataURL('image/jpeg', 0.85));
      }
      drawnFor = app.model;
    } finally { s.light = keep; if (keep === undefined) delete s.light; R.hold = held; [c.width, c.height] = old; R.draw(rig, app.view, null); }
    for (const i of box.querySelectorAll('[data-light]')) i.src = pics.get(i.dataset.light);
  }, 250);
}
group.addEventListener('toggle', () => { if (group.open) samples(); });

const open = { color: false, back: false };
function render() {
  if (!app.model || VT.obsPage) return;
  const o = now(), has = !!app.model.settings.light?.preset, top = box.closest('aside')?.scrollTop;
  const ink = (label, k) => { const i = el('input', { type: 'color', value: o[k] }); i.oninput = () => { put({ [k]: i.value }); if (k === 'color') { const n = box.querySelector('.sunpad i'); if (n) n.style.background = i.value; } }; return el('label', { className: 'tone' }, i, el('span', { textContent: label })); };
  const pick = (label, list, k) => { const s = el('select', {}, ...list.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = o[k]; s.onchange = () => put({ [k]: typeof VT.LIGHT[k] === 'number' ? +s.value : s.value }, true); return el('label', { className: 'slider' }, el('span', { textContent: label }), s); };
  const row = (label, k, a = 0, b = 1) => range(label, o[k], a, b, 0.01, (v) => put({ [k]: v }));
  const fold = (id, title, ...kids) => { const d = el('details', { className: 'fold', open: open[id] }, el('summary', { textContent: title }), ...kids); d.ontoggle = () => { open[id] = d.open; }; return d; };
  box.replaceChildren(
    ...(has ? [tick('เปิดแสง', o.on, (v) => put({ on: v }, true))] : []),
    el('div', { className: 'wears lights' }, ...PRESETS.map((p) => { const on = o.on && has && o.preset === p.id, i = el('img', { alt: '' }); i.dataset.light = p.id; if (pics.has(p.id)) i.src = pics.get(p.id); const b = el('button', { type: 'button', className: on ? 'on' : '', onclick: () => use(p) }, i, el('span', { textContent: p.name })); b.setAttribute('aria-pressed', on); return b; })),
    ...(has && o.on ? [
      el('p', { className: 'lead', textContent: 'ทิศของแสง' }), dial(o), hint('ลากดวงไฟไปรอบตัวละคร วางตรงกลางคือแสงจากหลังพอดี'),
      el('div', { className: 'tones' }, ink('สีแสง', 'color'), ...(o.two ? [ink('แสงอีกฝั่ง', 'color2')] : [])),
      tick('เพิ่มแสงอีกฝั่ง (สองสี)', o.two, (v) => put({ two: v }, true)),
      row('แรงแสง', 'power', 0, 1.6), row('ขอบบาง–หนา', 'size'), row('เงาบนตัว', 'shade', 0, 0.9), pick('การเคลื่อนไหว', MOVES, 'move'),
      el('p', { className: 'lead', textContent: 'ด้านหลังตัวละคร' }),
      el('div', { className: 'chips' }, ...BACKS.map(([k, t]) => el('button', { type: 'button', textContent: t, className: o.back === k ? 'on' : '', onclick: () => put({ back: k }, true) }))),
      hint({ scene: 'ฉากนี้บังสีพื้นและรูปพื้นหลังเดิม', glow: 'เห็นสีพื้นหรือรูปพื้นหลังเดิม ไม่เหมาะกับพื้นเขียว เพราะแสงจะปนสีเขียว', none: 'พื้นหลังไม่ถูกแตะเลย ใช้ตัดพื้นเขียวได้' }[o.back]),
      ...(o.back !== 'none' ? [fold('back', 'ปรับลำแสง ละออง และสีฉาก', pick('ลำแสง', RAYS.map((t, i) => [i, t]), 'rays'), row('ลำแสงชัด', 'rayPower'), row('แสงฟุ้ง', 'glow'), pick('ละออง', MOTES.map((t, i) => [i, t]), 'motes'), row('ละอองน้อย–มาก', 'moteCount'), ...(o.back === 'scene' ? [el('div', { className: 'tones' }, ink('ฉากด้านบน', 'sky1'), ink('ฉากด้านล่าง', 'sky2'))] : []))] : []),
      fold('color', 'สีของเงาบนตัว', el('div', { className: 'tones' }, ink('สีเงา', 'shadeColor'))),
      btn('คืนค่าเดิมของชุดนี้', () => { const p = PRESETS.find((x) => x.id === o.preset); if (p) put({ ...p.v }, true); }),
    ] : [hint('แตะแบบที่ชอบ แล้วปรับทิศกับสีต่อได้')]));
  if (top) box.closest('aside').scrollTop = top;
  if (drawnFor !== app.model) samples();
}
VT.light = { PRESETS, use: (id) => use(PRESETS.find((p) => p.id === id)), put, samples, render };
(VT.extras ||= []).push(render);
render();
})();
