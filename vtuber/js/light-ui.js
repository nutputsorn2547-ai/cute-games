'use strict';
// หน้าจอแสงบนตัวละคร (หมวดแสง) และฉากแสง (หมวดพื้นหลัง) แยกกันคนละส่วน
(() => {
const VT = window.VT, app = VT.app, el = app.el, { range, tick, btn, hint } = VT.ui, $ = (q) => document.querySelector(q);
const lightBox = $('#lightBox'), sceneBox = $('#sceneBox');
// rays: 1 แสงแดด 2 ไฟเวที 3 ม่านออโรรา 4 วงแหวน 5 ใต้น้ำ 6 แสงผ่านหน้าต่าง · motes: 1 ฝุ่น 2 โบเก้ 3 ดาว 4 สะเก็ดไฟ 5 กลีบดอก 6 ฟอง 7 หิมะ
// แต่ละแบบมีสองส่วนที่เข้าคู่กัน: แสงบนตัว (หมวดแสง) และฉาก (หมวดพื้นหลัง)
const cut = (v, keys) => Object.fromEntries(Object.keys(keys).filter((k) => k in v).map((k) => [k, v[k]]));
const P = (id, name, place, v) => { v = { two: false, move: '', ...v }; return { id, name, place, v: { ...cut(v, VT.LIGHT), kind: 'rim', face: true, inner: true, deep: 0 }, s: cut(v, VT.SCENE) }; };
// แสงใกล้ตัว: สว่างกลางตัว ขอบมืด
const N = (id, name, place, v, s) => ({ id, name, place, v: { two: false, size: 0.3, inner: false, face: true, color2: '#ff6f91', ...v, kind: 'near' }, s: { two: false, move: '', ...s } });
const PRESETS = [
  N('candle', 'แสงเทียน', 'ห้องแสงเทียน', { x: 0, y: -0.5, color: '#ffb35c', power: 1, deep: 0.36, shade: 0.95, shadeColor: '#1c0d12', move: 'fire' }, { color: '#ff9a3c', color2: '#ffd08a', x: 0, y: -0.6, sky1: '#0e0709', sky2: '#3d1d10', glow: 0.35, rays: 0, rayPower: 0, motes: 2, moteCount: 0.35, move: 'fire' }),
  N('lantern', 'โคมไฟอุ่นจากด้านบน', 'ตลาดกลางคืน', { x: 0.1, y: 0.35, color: '#ffc98a', power: 0.9, deep: 0.5, shade: 0.88, shadeColor: '#1d1428', move: '' }, { color: '#ffb35c', color2: '#ff6f5c', x: 0.3, y: 0.8, sky1: '#15102a', sky2: '#3c2033', glow: 0.3, rays: 0, rayPower: 0, motes: 2, moteCount: 0.7 }),
  N('screen', 'แสงจอในห้องมืด', 'ห้องมืด', { x: 0, y: -0.55, color: '#8fc6ff', power: 0.9, deep: 0.36, shade: 0.93, shadeColor: '#0d1228', move: 'breathe' }, { color: '#4f86d8', color2: '#8f6fff', x: 0, y: -0.7, sky1: '#070912', sky2: '#16213f', glow: 0.3, rays: 0, rayPower: 0, motes: 1, moteCount: 0.3, move: 'breathe' }),
  N('magic', 'พลังเวทกลางตัว', 'ห้องเวทมนตร์', { x: 0, y: -0.75, color: '#d79bff', power: 1.1, deep: 0.4, shade: 0.9, shadeColor: '#160e33', move: 'breathe' }, { color: '#b070ff', color2: '#6fe0ff', x: 0, y: 0.05, sky1: '#0c0820', sky2: '#341a5c', glow: 0.5, rays: 4, rayPower: 0.3, motes: 3, moteCount: 0.6, move: 'breathe' }),
  P('golden', 'แสงเย็นสีทอง', 'ฟ้ายามเย็น', { x: 0.62, y: 0.55, color: '#ffb257', color2: '#ff7f8e', power: 0.95, size: 0.55, shade: 0.42, shadeColor: '#7d5a86', sky1: '#f2a27e', sky2: '#ffd9a0', glow: 0.75, rays: 1, rayPower: 0.5, motes: 1, moteCount: 0.6 }),
  P('moon', 'แสงจันทร์', 'คืนพระจันทร์', { x: -0.5, y: 0.72, color: '#a9ccff', color2: '#7f8cff', power: 0.95, size: 0.4, shade: 0.62, shadeColor: '#46588f', sky1: '#131c46', sky2: '#3a4d8c', glow: 0.5, rays: 1, rayPower: 0.18, motes: 3, moteCount: 0.55 }),
  P('neon', 'นีออนสองสี', 'นีออน', { x: 0.85, y: 0.2, color: '#ff3fa4', color2: '#27d8ff', two: true, power: 1.1, size: 0.5, shade: 0.58, shadeColor: '#4b3f8f', sky1: '#170f35', sky2: '#3a1a5e', glow: 0.7, rays: 0, rayPower: 0.4, motes: 2, moteCount: 0.5 }),
  P('stage', 'ไฟเวที', 'เวทีคอนเสิร์ต', { x: 0.1, y: 0.9, color: '#fff0c9', color2: '#b07cff', power: 1, size: 0.45, shade: 0.45, shadeColor: '#55478c', sky1: '#120c2a', sky2: '#4a2a72', glow: 0.35, rays: 2, rayPower: 0.75, motes: 1, moteCount: 0.7 }),
  P('window', 'แสงเช้านุ่ม ๆ', 'ห้องแสงเช้า', { x: -0.7, y: 0.6, color: '#fff1cf', color2: '#ffd6b0', power: 0.75, size: 0.65, shade: 0.2, shadeColor: '#a08fa8', sky1: '#d9c7b4', sky2: '#f3e3cc', glow: 0.5, rays: 6, rayPower: 0.42, motes: 1, moteCount: 0.45 }),
  P('heaven', 'แสงจากฟ้า', 'สวรรค์', { x: 0, y: 0.85, color: '#fff3c4', color2: '#ffffff', power: 1, size: 0.6, shade: 0.16, shadeColor: '#9a93c0', sky1: '#fbe9b4', sky2: '#b9d3f2', glow: 0.8, rays: 1, rayPower: 0.7, motes: 3, moteCount: 0.5, move: 'breathe' }),
  P('fire', 'แสงไฟจากด้านล่าง', 'กองไฟยามค่ำ', { x: 0.45, y: -0.75, color: '#ff8a34', color2: '#ffcf5c', power: 1.1, size: 0.55, shade: 0.6, shadeColor: '#5a4270', sky1: '#141329', sky2: '#5c2a22', glow: 0.7, rays: 0, rayPower: 0.3, motes: 4, moteCount: 0.7, move: 'fire' }),
  P('aurora', 'เขียวม่วงออโรรา', 'ออโรรา', { x: -0.25, y: 0.8, color: '#4dffb0', color2: '#9a6bff', two: true, power: 0.95, size: 0.5, shade: 0.55, shadeColor: '#3f5a8a', sky1: '#071430', sky2: '#17365a', glow: 0.25, rays: 3, rayPower: 0.7, motes: 3, moteCount: 0.5 }),
  P('sakura', 'ชมพูหวาน', 'ซากุระ', { x: 0.55, y: 0.65, color: '#ffb7cf', color2: '#fff0f4', power: 0.85, size: 0.6, shade: 0.22, shadeColor: '#a583b0', sky1: '#bfe0f5', sky2: '#ffe0ea', glow: 0.55, rays: 1, rayPower: 0.25, motes: 5, moteCount: 0.6 }),
  P('sea', 'ฟ้าใต้น้ำ', 'ใต้ทะเล', { x: 0.15, y: 0.9, color: '#8ff5ff', color2: '#5ab8ff', power: 0.9, size: 0.5, shade: 0.48, shadeColor: '#3f86a8', sky1: '#2fa6c6', sky2: '#0b2f5c', glow: 0.35, rays: 5, rayPower: 0.6, motes: 6, moteCount: 0.5 }),
  P('rainbow', 'สีรุ้งเปลี่ยนเอง', 'รุ้งเปลี่ยนสี', { x: 0.75, y: 0.4, color: '#ff5f9e', color2: '#4fd8ff', two: true, power: 1.05, size: 0.55, shade: 0.35, shadeColor: '#6a5a9c', sky1: '#2a1f4f', sky2: '#4c3a78', glow: 0.65, rays: 1, rayPower: 0.35, motes: 2, moteCount: 0.6, move: 'hue' }),
  P('eclipse', 'ขอบสว่างรอบตัว', 'สุริยุปราคา', { x: 0, y: 0.05, color: '#ffae5e', color2: '#ff5a3c', power: 1.15, size: 0.45, shade: 0.66, shadeColor: '#4a3560', sky1: '#0c0a1c', sky2: '#2c1630', glow: 0.25, rays: 4, rayPower: 0.75, motes: 1, moteCount: 0.5, move: 'breathe' }),
  P('crimson', 'แดงม่วงดุดัน', 'ห้องบอส', { x: 0.7, y: -0.35, color: '#ff2f45', color2: '#7a2bff', two: true, power: 1.15, size: 0.45, shade: 0.68, shadeColor: '#452a4f', sky1: '#12060f', sky2: '#4d0f1f', glow: 0.55, rays: 1, rayPower: 0.3, motes: 4, moteCount: 0.5 }),
  P('snow', 'ขาวนุ่มหน้าหนาว', 'หิมะยามเช้า', { x: -0.6, y: 0.6, color: '#fff6ea', color2: '#cfe4ff', power: 0.8, size: 0.6, shade: 0.24, shadeColor: '#8097c4', sky1: '#a9c6e8', sky2: '#eef4fb', glow: 0.55, rays: 1, rayPower: 0.18, motes: 7, moteCount: 0.8 }),
];
const RAYS = ['ไม่มี', 'แสงแดด', 'ไฟเวที', 'ม่านออโรรา', 'วงแหวนหลังหัว', 'แสงใต้น้ำ', 'ลอดหน้าต่าง'], MOTES = ['ไม่มี', 'ฝุ่นแสง', 'โบเก้', 'ดาวระยิบ', 'สะเก็ดไฟ', 'กลีบดอกไม้', 'ฟองน้ำ', 'หิมะ'];
const MOVES = [['', 'นิ่ง'], ['breathe', 'สว่างขึ้นลงช้า ๆ'], ['fire', 'วูบไหวแบบไฟ'], ['orbit', 'วนรอบตัว'], ['hue', 'เปลี่ยนสีเอง']];
const MODES = [['scene', 'ฉากเต็ม'], ['glow', 'แสงซ้อนบนพื้นเดิม']], KEYED = ['#00ff00', '#0000ff', '#ff00ff'];
const of = (k) => (k === 'light' ? VT.lightOf : VT.sceneOf)(app.model.settings);
function put(k, v, again) { of(k); app.model.settings[k] = { ...app.model.settings[k], ...v }; app.changed(); if (again) render(); }
const byId = (id) => PRESETS.find((p) => p.id === id);
const here = () => { const c = app.canvas; if (!app.rig || !c.width || !c.height) return null; const s = VT.sceneSpot(app.rig, app.view, c.width, c.height), r3 = (v) => Math.round(v * 1000) / 1000; return { x: r3(s.x), y: r3(s.y), r: r3(s.r) }; };
function useLight(p) { put('light', { ...p.v, preset: p.id, on: true }, true); }
function useScene(p) {
  const s = app.model.settings, first = !s.scene?.preset, mode = first ? (s.bg === 'transparent' || !$('#bgPic').hidden ? 'glow' : 'scene') : s.scene.mode || 'scene';
  put('scene', { ...p.s, preset: p.id, on: true, mode, at: here() }, true);
  if (first && KEYED.includes((s.bg || '').toLowerCase())) app.status('ใส่ฉากแล้ว ถ้าใช้พื้นเขียวตัดพื้นหลังใน OBS ให้ปิดฉากนี้ แสงบนตัวละครยังอยู่', 7000);
}

/* ---------- หน้าปัดทิศ ---------- */
function dial(k, o, label) {
  const knob = el('i', {}), pad = el('div', { className: 'sunpad', tabIndex: 0 }, el('span', { textContent: 'ตัวละคร' }), knob);
  pad.setAttribute('role', 'slider'); pad.setAttribute('aria-label', label + ' ใช้ปุ่มลูกศรได้'); pad.setAttribute('aria-valuemin', '-180'); pad.setAttribute('aria-valuemax', '180');
  const show = (x, y) => { knob.style.left = 50 + x * 42 + '%'; knob.style.top = 50 - y * 42 + '%'; knob.style.background = of(k).color; pad.setAttribute('aria-valuenow', Math.round((Math.atan2(x, y) * 180) / Math.PI)); };
  const set = (x, y) => { const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } if (d < 0.1) x = y = 0; put(k, { x: +x.toFixed(3), y: +y.toFixed(3) }); show(x, y); };
  const at = (e) => { const b = pad.getBoundingClientRect(); set(((e.clientX - b.left) / b.width - 0.5) / 0.42, -((e.clientY - b.top) / b.height - 0.5) / 0.42); };
  pad.onpointerdown = (e) => { e.preventDefault(); pad.focus({ preventScroll: true }); pad.setPointerCapture(e.pointerId); at(e); };
  pad.onpointermove = (e) => { if (e.buttons) at(e); };
  pad.onkeydown = (e) => { const m = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); const c = of(k); set(c.x + m[0], c.y + m[1]); };
  show(o.x, o.y);
  return pad;
}

/* ---------- ภาพตัวอย่าง: วาดจากตัวละครที่เปิดอยู่ ---------- */
const groups = { light: $('#lightGroup'), scene: $('#sceneGroup') }, pics = { light: new Map(), scene: new Map() }, drawnFor = {};
let due = 0;
function samples() {
  clearTimeout(due);
  due = setTimeout(() => {
    const R = app.renderer, rig = app.rig, c = app.canvas, want = ['light', 'scene'].filter((k) => groups[k].open && groups[k].offsetParent && drawnFor[k] !== app.model);
    if (!want.length || app.tab !== 'live' || !rig || R.lost || R.dark || !c.clientWidth) return;
    const old = [c.width, c.height], H = rig.head, W = 200, h = 200, s = app.model.settings, was = [s.light, s.scene], out = VT.makeCanvas(W, h), g = out.getContext('2d'), held = R.hold;
    R.hold = true; c.width = W; c.height = h;
    try {
      for (const k of want) {
        const z = W / (H.r * (k === 'light' ? 3.9 : 6)), view = { scale: z, x: W / 2 - H.cx * z, y: h * (k === 'light' ? 0.48 : 0.56) - H.cy * z };
        for (const p of PRESETS) {
          s.light = k === 'light' ? { ...p.v, on: true } : {}; s.scene = k === 'scene' ? { ...p.s, on: true, mode: 'scene', moteCount: Math.min(0.4, p.s.moteCount) } : {};
          R.draw(rig, view, null); g.fillStyle = '#4a4560'; g.fillRect(0, 0, W, h); g.drawImage(c, 0, 0);
          pics[k].set(p.id, out.toDataURL('image/jpeg', 0.85));
        }
        drawnFor[k] = app.model;
      }
    } finally { [s.light, s.scene] = was; R.hold = held; [c.width, c.height] = old; R.draw(rig, app.view, null); }
    for (const i of document.querySelectorAll('[data-look]')) { const [k, id] = i.dataset.look.split(':'); if (pics[k].has(id)) i.src = pics[k].get(id); }
  }, 250);
}
for (const g of Object.values(groups)) g.addEventListener('toggle', () => { if (g.open) samples(); });
window.addEventListener('vt-seg', () => samples());

const open = {};
function parts(k) {
  const o = of(k), D = k === 'light' ? VT.LIGHT : VT.SCENE;
  return {
    o,
    ink: (label, n) => { const i = el('input', { type: 'color', value: o[n] }); i.oninput = () => { put(k, { [n]: i.value }); if (n === 'color') { const b = i.closest('#lightBox, #sceneBox')?.querySelector('.sunpad i'); if (b) b.style.background = i.value; } }; return el('label', { className: 'tone' }, i, el('span', { textContent: label })); },
    pick: (label, list, n) => { const s = el('select', {}, ...list.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = o[n]; s.onchange = () => put(k, { [n]: typeof D[n] === 'number' ? +s.value : s.value }, true); return el('label', { className: 'slider' }, el('span', { textContent: label }), s); },
    row: (label, n, a = 0, b = 1) => range(label, o[n], a, b, 0.01, (v) => put(k, { [n]: v })),
    fold: (id, title, ...kids) => { const d = el('details', { className: 'fold', open: !!open[id] }, el('summary', { textContent: title }), ...kids); d.ontoggle = () => { open[id] = d.open; }; return d; },
    grid: (label, run) => el('div', { className: 'wears lights' }, ...PRESETS.map((p) => { const on = o.on && o.preset === p.id, i = el('img', { alt: '' }); i.dataset.look = `${k}:${p.id}`; if (pics[k].has(p.id)) i.src = pics[k].get(p.id); const b = el('button', { type: 'button', className: on ? 'on' : '', onclick: () => run(p) }, i, el('span', { textContent: p[label] })); b.setAttribute('aria-pressed', on); return b; })),
  };
}
function render() {
  if (!app.model || VT.obsPage) return;
  const aside = lightBox.closest('aside'), top = aside?.scrollTop, strips = [lightBox, sceneBox].map((b) => b.querySelector('.lights')?.scrollLeft ?? -1);
  {
    const { o, ink, pick, row, fold, grid } = parts('light');
    const near = o.kind === 'near';
    if (VT.lightPen?.on) VT.lightPen.controls(lightBox); else lightBox.replaceChildren(
      ...(o.preset ? [tick('เปิดแสงบนตัวละคร', o.on, (v) => put('light', { on: v }, true))] : []),
      grid('name', useLight),
      ...(o.preset && o.on ? [
        el('div', { className: 'tones' }, ink('สีแสง', 'color'), ...(o.two && !near ? [ink('แสงอีกฝั่ง', 'color2')] : []), ink(near ? 'สีขอบมืด' : 'สีเงา', 'shadeColor')),
        row('แรงแสง', 'power', 0, 1.6), row(near ? 'ขอบมืดน้อย–มาก' : 'เงาด้านในอ่อน–เข้ม', 'shade'),
        el('p', { className: 'lead', textContent: near ? 'ตำแหน่งดวงไฟ' : 'ทิศของแสง' }), dial('light', o, near ? 'ตำแหน่งดวงไฟหน้าตัวละคร' : 'ทิศของแสงบนตัวละคร'), hint(near ? 'ลากดวงไฟ ตรงที่วางจะสว่างที่สุด แล้วค่อย ๆ มืดไปถึงขอบ' : 'ลากดวงไฟไปรอบตัวละคร ตรงกลางคือแสงจากหลังพอดี'),
        btn(VT.lightPen?.used() ? 'ปากกาแก้แสง (ระบายไว้แล้ว กดเพื่อแก้)' : 'ปากกาแก้แสง: เลือกส่วน แล้วระบาย', () => VT.lightPen.start(), 'wide primary'),
        fold('shade', 'ปรับละเอียด',
          ...(near ? [row('แสงแคบ–กว้าง', 'deep')] : [tick('เพิ่มแสงอีกฝั่ง (สองสี)', o.two, (v) => put('light', { two: v }, true)), row('เส้นขอบบาง–หนา', 'size'), row('แสงลึกเข้ามา', 'deep')]),
          pick('การเคลื่อนไหว', MOVES, 'move'), ...(VT.lightPen?.used() ? [row('แรงแสงที่ระบาย', 'paint', 0, 1.2)] : []),
          tick('ใช้แสงและเงาที่ระบบสร้าง', o.auto, (v) => put('light', { auto: v })),
          ...(near ? [] : [tick('แสงและเงาโดนใบหน้าด้วย', o.face, (v) => put('light', { face: v })), tick('มีเส้นแสงที่ขอบแขนและผมด้านใน', o.inner, (v) => put('light', { inner: v }))]),
          btn('คืนค่าเดิมของแสงนี้', () => put('light', { ...byId(o.preset).v }, true))),
      ] : []),
      hint('แสงอยู่บนตัวละครเท่านั้น พื้นหลังไม่เปลี่ยน ใช้กับพื้นเขียวได้ · ฉากอยู่ในหมวด “พื้นหลัง”'));
  }
  {
    const { o, ink, pick, row, fold, grid } = parts('scene'), lit = of('light');
    sceneBox.replaceChildren(
      el('p', { className: 'lead', textContent: 'ฉากแสง' }),
      ...(o.preset ? [tick('เปิดฉากแสง', o.on, (v) => put('scene', { on: v }, true))] : []),
      grid('place', useScene),
      ...(o.preset && o.on ? [
        el('div', { className: 'chips' }, ...MODES.map(([v, t]) => el('button', { type: 'button', textContent: t, className: o.mode === v ? 'on' : '', onclick: () => put('scene', { mode: v }, true) }))),
        hint(o.mode === 'glow' ? 'เห็นสีพื้นหรือรูปของคุณเหมือนเดิม แล้วมีลำแสงกับละอองซ้อนทับ ไม่เหมาะกับพื้นเขียว' : 'ฉากนี้บังสีพื้นและรูปพื้นหลังเดิม'),
        ...(lit.on && lit.preset === o.preset ? [] : [btn('ใช้แสงบนตัวที่เข้ากับฉากนี้', () => { useLight(byId(o.preset)); app.status('ใส่แสงบนตัวละครให้เข้ากับฉากแล้ว ปรับต่อได้ในหมวดแสง', 4000); }, 'wide primary')]),
        btn('ย้ายฉากมาอยู่ตรงกับตัวละครตอนนี้', () => { put('scene', { at: here() }); app.status('จัดฉากแล้ว ฉากจะล็อกอยู่ตรงนี้', 3000); }), hint('ฉากล็อกอยู่กับที่ เลื่อนหรือย่อขยายตัวละครแล้วฉากไม่ขยับตาม'),
        fold('scene', 'ปรับฉาก', dial('scene', o, 'ตำแหน่งแสงในฉาก'), el('div', { className: 'tones' }, ink('สีแสง', 'color'), ink('สีที่สอง', 'color2'), ...(o.mode === 'scene' ? [ink('ฉากด้านบน', 'sky1'), ink('ฉากด้านล่าง', 'sky2')] : [])),
          pick('ลำแสง', RAYS.map((t, i) => [i, t]), 'rays'), row('ลำแสงชัด', 'rayPower'), row('แสงฟุ้ง', 'glow'), pick('ละออง', MOTES.map((t, i) => [i, t]), 'motes'), row('ละอองน้อย–มาก', 'moteCount'), tick('ละอองลอยผ่านหน้าตัวละครด้วย', o.front, (v) => put('scene', { front: v })), pick('การเคลื่อนไหว', MOVES, 'move'),
          btn('คืนค่าเดิมของฉากนี้', () => put('scene', { ...byId(o.preset).s }, true))),
      ] : []),
      el('p', { className: 'lead', textContent: 'รูปของคุณ' }));
  }
  [lightBox, sceneBox].forEach((b, n) => { const d = b.querySelector('.lights'), on = d?.querySelector('.on'); if (!d) return; if (strips[n] >= 0) d.scrollLeft = strips[n]; else if (on) d.scrollLeft = on.offsetLeft - 20; });
  if (top) aside.scrollTop = top;
  samples();
}
// ฉากที่เลือกไว้ก่อนมีการล็อก: ล็อกตรงที่ตัวละครยืนอยู่ตอนเปิด
app.hooks.frame.add(() => { const s = app.model?.settings.scene; if (s?.on && !s.at && !VT.obsPage && !app.renderer.hold) s.at = here() || undefined; });
// เลือกสีพื้นหรือใส่รูปเอง แปลว่าอยากเห็นพื้นนั้น: เก็บฉากที่บังอยู่
const uncover = () => { if (app.model && of('scene').on && of('scene').mode === 'scene') put('scene', { on: false }, true); };
$('#bgs').addEventListener('click', (e) => e.target.dataset.bg && uncover());
$('#bgColor').addEventListener('input', uncover);
$('#bgBox').addEventListener('change', (e) => e.target.type === 'file' && uncover(), true);
VT.light = { PRESETS, samples: () => { delete drawnFor.light; samples(); }, use: (id) => useLight(byId(id)), scene: (id) => useScene(byId(id)), put, render };
(VT.extras ||= []).push(render);
render();
})();
