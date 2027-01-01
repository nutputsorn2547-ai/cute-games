'use strict';
// ปากกาแก้แสง: เลือกส่วนของตัวละครก่อน แล้วระบายว่าตรงไหนของส่วนนั้นโดนแสงหรือไม่โดน
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, { range, tick, btn, hint } = VT.ui, { state, touch } = VT.lightMap;
const canvas = el('canvas', { id: 'lightGrip', hidden: true });
app.canvas.after(canvas);
const PENS = { add: ['เติมแสง', '#ff0000', '#ffb02e'], cut: ['ลบแสง', '#00ff00', '#3b6cff'], plain: ['สีเดิม', '#0000ff', '#2fa866'], auto: ['ลบรอยปากกา', '#000000', '#888888'] };
const pen = { kind: 'add', size: 0.25, soft: 0.6, power: 0.8, veil: true, show: false, all: { add: false, cut: true, plain: false, auto: true } };
let on = false, picking = false, raf = 0, part = '', one = 0, work = [], last = null, mouse = null, veil = null, veilAt = '', model = null, held = new Set();

const ctx = (c) => c.getContext('2d', { willReadFrequently: true });
// ชิ้นที่รับแสงได้ (ตาและปากไม่รับ เพราะเป็นส่วนเล็กที่ขยับตลอด)
const usable = (l) => l.visible && !l.clip && !['eye', 'mouth'].includes(VT.PARTS[l.part].group) && (!l.blend || l.blend === 'normal') && l.part !== 'tongue_out';
const layers = () => app.model.layers.filter(usable);
// ส่วนที่เลือก กับชิ้นที่ปากกาโดนจริง (ปากกาลบข้ามรอยต่อได้)
const target = () => (pen.all[pen.kind] ? layers() : chosen());
const chosen = () => layers().filter((l) => l.part === part && (!one || l.id === one));
function hold(l) {
  const m = state(l), c = l.canvas, k = Math.min(1, 640 / Math.max(c.width, c.height)), w = Math.max(8, Math.round(c.width * k)), h = Math.max(8, Math.round(c.height * k));
  if (m.hold) return m;
  const n = VT.makeCanvas(w, h), g = ctx(n); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const text = l.lightMap || '';
  if (text && m.canvas && m.text === text) g.drawImage(m.canvas, 0, 0, w, h);
  else if (text) { const i = new Image(); i.onload = () => { if (m.hold && m.canvas === n && m.text === text) { g.drawImage(i, 0, 0, w, h); touch(m); } }; i.src = text; }
  Object.assign(m, { canvas: n, text, hold: true, loading: '' }); touch(m); held.add(l);
  return m;
}
function drop() { for (const l of held) { const m = state(l); m.hold = false; if (!l.lightMap) m.canvas = null; } held.clear(); }
function start() {
  if (!app.model || on) return;
  const o = VT.lightOf(app.model.settings);
  if (!o.on) { if (o.preset) VT.light.put('light', { on: true }); else VT.light.use('golden'); }
  const has = new Set(layers().map((l) => l.part));
  if (!has.has(part)) part = ['hair_front', 'hair_side', 'body', 'torso_upper'].find((k) => has.has(k)) || [...has][0] || '';
  one = 0; picking = false; model = app.model; on = true; canvas.hidden = false;
  cancelAnimationFrame(raf); draw(); VT.light.render();
}
function stop() {
  if (!on) return;
  on = picking = false; canvas.hidden = true; work = []; veil = null; veilAt = ''; drop();
  cancelAnimationFrame(raf); VT.light.render(); VT.light.samples();
}
function keep(list) {
  for (const l of list) {
    const m = state(l), c = m.canvas, d = ctx(c).getImageData(0, 0, c.width, c.height).data;
    let any = false; for (let i = 0; i < d.length && !any; i += 4) any = d[i] > 3 || d[i + 1] > 3 || d[i + 2] > 3;
    m.text = any ? c.toDataURL('image/png') : '';
    if (any) l.lightMap = m.text; else delete l.lightMap;
  }
  app.changed();
}
function fill(list, color) { for (const l of list) { const m = hold(l), g = ctx(m.canvas); g.globalAlpha = 1; g.fillStyle = color; g.fillRect(0, 0, m.canvas.width, m.canvas.height); touch(m); } keep(list); }
function choose(k, id = 0) { part = k; one = id; picking = false; VT.light.render(); }

/* ---------- ระบาย ---------- */
const at = (e) => { const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, v = app.view; return { x: ((e.clientX - r.left) * k - v.x) / v.scale, y: ((e.clientY - r.top) * k - v.y) / v.scale }; };
const radius = () => app.rig.head.r * pen.size;
function dab(p, force) {
  const R = radius() * (0.35 + 0.65 * force);
  for (const w of work) {
    const { u, v } = VT.layerUV(w.l, p.x, p.y), W = w.m.canvas.width, H = w.m.canvas.height, r = Math.max(0.8, (R * W) / (w.l.w * w.l.scale)), x = u * W, y = v * H;
    if (x < -r || y < -r || x > W + r || y > H + r) continue;
    const g = ctx(w.stroke), f = g.createRadialGradient(x, y, 0, x, y, r);
    // ไล่ขอบแบบโค้งนุ่ม และทับกันด้วยค่ามากสุด รอยลากจะไม่เป็นริ้ว
    const from = clamp(1 - pen.soft, 0, 0.96); f.addColorStop(0, '#fff');
    for (let i = 0; i <= 8; i++) { const t = i / 8, c = Math.round(255 * (1 - t * t * (3 - 2 * t))); f.addColorStop(from + (1 - from) * t, `rgb(${c},${c},${c})`); }
    g.globalCompositeOperation = 'lighten'; g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
    w.hit = w.dirty = true;
  }
}
// รวมเส้นที่กำลังลากกับรอยก่อนเริ่มเส้น
function blend() {
  for (const w of work) if (w.dirty) {
    const c = w.m.canvas, t = w.tint, h = ctx(t), g = ctx(c);
    const v = Math.round(255 * (pen.kind === 'add' ? pen.power : 1)), W = c.width, H = c.height;
    // ผล = ของเดิม × (1 − เส้น) + สีปากกา × เส้น · เส้นเก็บเป็นขาวดำทึบ
    h.globalCompositeOperation = 'copy'; h.drawImage(w.stroke, 0, 0);
    h.globalCompositeOperation = 'multiply'; h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(0, 0, W, H);
    g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(t, 0, 0);
    g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; g.drawImage(w.base, 0, 0);
    h.fillStyle = PENS[pen.kind][1]; h.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.drawImage(t, 0, 0); g.globalCompositeOperation = 'source-over';
    touch(w.m); w.dirty = false;
  }
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  const p = at(e);
  mouse = p;
  if (picking) {
    const hit = VT.partsAt(p).find(usable);
    if (hit) { const many = layers().filter((l) => l.part === hit.part).length > 1; pen.all[pen.kind] = false; choose(hit.part, many ? hit.id : 0); app.status(`เลือก “${VT.PARTS[hit.part].label}”${many ? ' เฉพาะชิ้นที่แตะ' : ''} แล้ว ระบายได้เลย`, 3000); } else app.status('ตรงนี้ไม่มีส่วนที่รับแสงได้ ลองแตะผม แขน หรือเสื้อ', 3000);
    return;
  }
  work = target().map((l) => { const m = hold(l), make = () => VT.makeCanvas(m.canvas.width, m.canvas.height), base = make(); ctx(base).drawImage(m.canvas, 0, 0); const stroke = make(), q = ctx(stroke); q.fillStyle = '#000'; q.fillRect(0, 0, stroke.width, stroke.height); return { l, m, base, stroke, tint: make(), hit: false, dirty: false }; });
  const force = (ev) => (ev.pointerType === 'pen' ? clamp(ev.pressure, 0.05, 1) : 1);
  last = p; dab(p, force(e)); blend();
  canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (ev) => {
    const list = ev.getCoalescedEvents?.() || [];
    for (const q of list.length ? list : [ev]) {
      const n = at(q), d = Math.hypot(n.x - last.x, n.y - last.y), gap = Math.max(0.5, radius() * 0.08), N = Math.min(400, Math.floor(d / gap));
      for (let i = 1; i <= N; i++) dab({ x: last.x + ((n.x - last.x) * i) / N, y: last.y + ((n.y - last.y) * i) / N }, force(q));
      if (N) last = n; mouse = n;
    }
    blend();
  };
  const end = (save) => {
    canvas.onpointermove = hover; canvas.onpointerup = canvas.onpointercancel = null;
    const hit = work.filter((w) => w.hit);
    if (save) { if (hit.length) keep(hit.map((w) => w.l)); else app.status('ตรงนี้ไม่ใช่ส่วนที่เลือกไว้ เลือกส่วนใหม่ หรือกด “จิ้มเลือก”', 3500); }
    else for (const w of hit) { const g = ctx(w.m.canvas); g.globalAlpha = 1; g.drawImage(w.base, 0, 0); touch(w.m); }
    work = [];
  };
  canvas.onpointerup = () => end(true);
  canvas.onpointercancel = () => end(false); // เปลี่ยนเป็นซูมสองนิ้ว
};
const hover = (e) => { mouse = at(e); };
canvas.onpointermove = hover;
canvas.onpointerleave = () => { if (!work.length) mouse = null; };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true })); }, { passive: false });

// ม่านจางบนส่วนที่ไม่ได้เลือก และสีบอกรอยที่ระบาย
function makeVeil() {
  const list = target(), key = [pen.all[pen.kind], canvas.width, canvas.height, app.view.x, app.view.y, app.view.scale, pen.veil, pen.show, picking, part, one, pen.show ? list.map((l) => state(l).version).join() : ''].join('|');
  if (veilAt === key) return;
  veilAt = key;
  veil ||= VT.makeCanvas(8, 8);
  veil.width = canvas.width; veil.height = canvas.height;
  const g = veil.getContext('2d'), v = app.view, doc = () => g.setTransform(v.scale, 0, 0, v.scale, v.x, v.y);
  if (pen.veil && !picking) {
    doc(); for (const l of app.model.layers) if (l.visible) VT.drawLayer(g, l);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1b1426'; g.fillRect(0, 0, veil.width, veil.height);
    g.globalCompositeOperation = 'destination-out'; doc(); for (const l of list) VT.drawLayer(g, l);
    g.globalCompositeOperation = 'source-over';
  }
  if (pen.show) for (const l of list) {
    const m = state(l); if (!m.canvas) continue;
    const c = m.canvas, d = ctx(c).getImageData(0, 0, c.width, c.height), D = d.data; // ส้ม = เติม ฟ้า = ลบ เขียว = สีเดิม
    for (let i = 0; i < D.length; i += 4) { const a = D[i], b = D[i + 1], n = D[i + 2], s = a + b + n || 1; D[i + 3] = Math.max(a, b, n); D[i] = (255 * a + 59 * b + 47 * n) / s; D[i + 1] = (150 * a + 108 * b + 200 * n) / s; D[i + 2] = (20 * a + 255 * b + 102 * n) / s; }
    const t = VT.makeCanvas(c.width, c.height), h = t.getContext('2d'); h.putImageData(d, 0, 0); h.globalCompositeOperation = 'destination-in'; h.drawImage(l.canvas, 0, 0, c.width, c.height);
    doc(); VT.drawLayer(g, { ...l, canvas: t });
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function draw() {
  if (!on) return;
  if (app.tab !== 'live' || document.body.classList.contains('clean') || model !== app.model) return stop();
  raf = requestAnimationFrame(draw);
  if (app.canvas.width !== canvas.width || app.canvas.height !== canvas.height) { canvas.width = app.canvas.width; canvas.height = app.canvas.height; }
  const g = canvas.getContext('2d'), v = app.view, k = canvas.width / (canvas.clientWidth || 1);
  g.clearRect(0, 0, canvas.width, canvas.height);
  makeVeil();
  g.globalAlpha = 0.5; g.drawImage(veil, 0, 0); g.globalAlpha = 1;
  canvas.style.cursor = picking ? 'pointer' : 'none';
  if (mouse && !picking) for (const [w, c] of [[4, '#ffffffcc'], [2, PENS[pen.kind][2]]]) { g.lineWidth = w * k; g.strokeStyle = c; g.beginPath(); g.arc(mouse.x * v.scale + v.x, mouse.y * v.scale + v.y, Math.max(3, radius() * v.scale), 0, 7); g.stroke(); }
}
function controls(box) {
  const again = () => controls(box), o = VT.lightOf(app.model.settings), all = layers(), kinds = Object.keys(VT.PARTS).filter((k) => all.some((l) => l.part === k)), mine = all.filter((l) => l.part === part);
  const chip = (text, now, run) => { const b = el('button', { type: 'button', textContent: text, className: now ? 'on' : '', onclick: run }); b.setAttribute('aria-pressed', !!now); return b; };
  const dot = (list) => (list.some((l) => l.lightMap) ? ' •' : '');
  const which = el('select', {}, ...kinds.map((k) => { const list = all.filter((l) => l.part === k); return el('option', { value: k, textContent: VT.PARTS[k].label + (list.length > 1 ? ` (${list.length} ชิ้น)` : '') + dot(list) }); })); which.value = part; which.onchange = () => choose(which.value); which.setAttribute('aria-label', 'ส่วนที่จะแก้แสง');
  const single = el('select', {}, el('option', { value: 0, textContent: 'ทุกชิ้นของส่วนนี้' }), ...mine.map((l) => el('option', { value: l.id, textContent: l.name + dot([l]) }))); single.value = one; single.onchange = () => choose(part, +single.value); single.setAttribute('aria-label', 'เลือกทีละชิ้น');
  box.replaceChildren(el('fieldset', { id: 'penBox' }, el('legend', { textContent: 'ปากกาแก้แสง' }),
    tick('ปิดแสงและเงาที่ระบบสร้าง เหลือเฉพาะที่ฉันระบาย', !o.auto, (v) => { VT.light.put('light', { auto: !v }); if (v) pen.kind = 'add'; again(); }),
    el('p', { className: 'lead', textContent: '1. เลือกส่วน' }), which, ...(mine.length > 1 ? [single] : []), btn(picking ? 'แตะส่วนที่ต้องการบนตัวละคร …' : 'จิ้มเลือกบนตัวละคร', () => { picking = !picking; again(); }),
    el('p', { className: 'lead', textContent: '2. ระบาย' }), el('div', { className: 'chips' }, ...Object.entries(PENS).map(([k, [t]]) => chip(t, pen.kind === k, () => { pen.kind = k; picking = false; again(); }))),
    hint({ add: 'ระบายจุดที่ส่วนนี้ควรโดนแสง', cut: 'ระบายจุดที่แสงเข้าผิด ลากผ่านรอยต่อได้เลย ลบทุกชิ้นที่ปากกาโดน', plain: 'ลบทั้งแสงและเงาที่ระบบสร้าง กลับเป็นสีที่วาดมา', auto: 'ลบสิ่งที่ระบายไว้ตรงนั้น กลับเป็นแสงของระบบ' }[pen.kind] + ' · สองนิ้วหรือล้อเมาส์เพื่อซูม'),
    tick('ระบายข้ามได้ทุกส่วนที่ปากกาโดน', pen.all[pen.kind], (v) => { pen.all[pen.kind] = v; }),
    range('ขนาดปากกา', pen.size, 0.03, 1, 0.01, (v) => { pen.size = v; }), range('ขอบคม–ฟุ้ง', pen.soft, 0, 1, 0.02, (v) => { pen.soft = v; }), ...(pen.kind !== 'add' ? [] : [range('น้ำหนัก เบา–แรง', pen.power, 0.1, 1, 0.02, (v) => { pen.power = v; })]),
    range('แรงแสงที่ระบาย', o.paint, 0, 1.2, 0.02, (v) => VT.light.put('light', { paint: v })),
    tick('จางส่วนอื่นไว้', pen.veil, (v) => { pen.veil = v; }), tick('โชว์รอยที่ระบาย (ส้ม = เติม ฟ้า = ลบ เขียว = สีเดิม)', pen.show, (v) => { pen.show = v; }),
    btn('เอาแสงออกจากส่วนนี้', () => { fill(chosen(), '#00ff00'); pen.kind = 'add'; again(); }), btn('ใช้สีเดิมทั้งส่วนนี้ (ไม่มีแสงและเงา)', () => { fill(chosen(), '#0000ff'); pen.kind = 'add'; again(); }), btn('ล้างรอยของส่วนนี้', () => { fill(chosen(), '#000000'); again(); }), btn('ล้างรอยทุกส่วน', () => { fill(app.model.layers.filter((l) => l.lightMap), '#000000'); again(); }),
    btn('เสร็จแล้ว', stop, 'wide primary')));
}
VT.lightPen = {
  start, stop, controls, pen, choose,
  get on() { return on; }, get part() { return part; },
  used: () => !!app.model?.layers.some((l) => l.lightMap),
  // ระหว่างระบายให้ยืนหน้าตรง รอยจะได้ตรงกับภาพ
  pose() { if (!on) return null; const t = VT.neutralParams(); if (app.rig.mouthSet) t.mouthForm = app.model.settings.mouthRest; return t; },
};
// ย้อนกลับ/ทำซ้ำระหว่างระบาย: ปล่อยของเดิม แล้วอ่านรอยของขั้นนั้น
(VT.extras ||= []).push(() => { if (on && model === app.model && [...held].some((l) => (l.lightMap || '') !== state(l).text)) drop(); });
window.addEventListener('vt-seg', stop);
VT.light.render();
})();
