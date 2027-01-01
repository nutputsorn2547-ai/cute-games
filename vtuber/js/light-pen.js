'use strict';
// ปากกาแสง: ระบายให้ส่วนไหนโดนแสง ลบส่วนที่ไม่อยากให้โดน หรือคืนเป็นแสงตามขอบเอง
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, { range, tick, btn, hint } = VT.ui, live = VT.lightMark.live;
const canvas = el('canvas', { id: 'lightGrip', hidden: true });
app.canvas.after(canvas);
const PENS = { add: ['เติมแสง', '#ff0000', '#ffb02e'], cut: ['ลบแสง', '#00ff00', '#3b6cff'], auto: ['คืนเดิม', '#000000', '#888888'] };
const pen = { kind: 'add', size: 0.3, soft: 0.6, power: 0.7, inside: true, show: false };
let on = false, raf = 0, base = null, stroke = null, clip = null, last = null, mouse = null, tint = null, tintAt = -1;

const ctx = (c) => c.getContext('2d', { willReadFrequently: true });
const blank = (w, h) => { const c = VT.makeCanvas(w, h), g = ctx(c); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); return c; };
const scale = () => live.canvas.width / app.model.width; // เอกสาร → แผนที่
async function start() {
  const m = app.model;
  if (!m || on) return;
  if (!VT.lightOf(m.settings).on) { const p = m.settings.light?.preset; if (p) VT.light.put('light', { on: true }); else VT.light.use('golden'); }
  await ready(m);
  if (app.model !== m) return;
  on = true; canvas.hidden = false;
  cancelAnimationFrame(raf); draw(); VT.light.render();
}
// เตรียมแผนที่ไว้เขียน (โหลดของเดิมถ้ามี)
async function ready(m) {
  const text = m.settings.lightMask || '', k = Math.min(1, 720 / Math.max(m.width, m.height)), c = blank(Math.round(m.width * k), Math.round(m.height * k));
  if (text) try { const i = new Image(); i.src = text; await i.decode(); ctx(c).drawImage(i, 0, 0, c.width, c.height); } catch { /* เริ่มใหม่ */ }
  Object.assign(live, { text, canvas: c, version: live.version + 1, loading: '', hold: m });
}
function stop() {
  if (!on) return;
  on = false; canvas.hidden = true; live.hold = null; stroke = base = clip = tint = null;
  cancelAnimationFrame(raf); VT.light.render(); VT.light.samples();
}
function keep() {
  const c = live.canvas, d = ctx(c).getImageData(0, 0, c.width, c.height).data;
  let any = false; for (let i = 0; i < d.length && !any; i += 4) any = d[i] > 3 || d[i + 1] > 3;
  live.text = app.model.settings.lightMask = any ? c.toDataURL('image/png') : '';
  app.changed();
}
function fill(color) { const g = ctx(live.canvas); g.globalAlpha = 1; g.fillStyle = color; g.fillRect(0, 0, live.canvas.width, live.canvas.height); live.version++; keep(); }

/* ---------- ระบาย ---------- */
const at = (e) => { const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, v = app.view; return { x: ((e.clientX - r.left) * k - v.x) / v.scale, y: ((e.clientY - r.top) * k - v.y) / v.scale, sx: (e.clientX - r.left) * k, sy: (e.clientY - r.top) * k }; };
const radius = () => app.rig.head.r * pen.size;
function dab(p, force) {
  const g = ctx(stroke), k = scale(), r = Math.max(1, radius() * k * (0.35 + 0.65 * force)), x = p.x * k, y = p.y * k, f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, '#fff'); f.addColorStop(clamp(1 - pen.soft, 0, 0.98), '#fff'); f.addColorStop(1, '#fff0');
  g.globalCompositeOperation = 'lighten'; g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
}
// รวมเส้นที่กำลังลากกับแผนที่ก่อนเริ่มเส้น
function blend() {
  const c = live.canvas, t = VT.makeCanvas(c.width, c.height), h = ctx(t), g = ctx(c);
  h.drawImage(stroke, 0, 0); h.globalCompositeOperation = 'destination-in'; if (clip) h.drawImage(clip, 0, 0);
  h.globalCompositeOperation = 'source-in'; h.fillStyle = PENS[pen.kind][1]; h.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 1; g.drawImage(base, 0, 0); g.globalAlpha = pen.kind === 'auto' ? 1 : pen.power; g.drawImage(t, 0, 0); g.globalAlpha = 1;
  live.version++;
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  const p = at(e), c = live.canvas;
  mouse = p;
  base = VT.makeCanvas(c.width, c.height); ctx(base).drawImage(c, 0, 0);
  stroke = VT.makeCanvas(c.width, c.height); clip = null;
  if (pen.inside) {
    const hit = VT.partsAt(p)[0];
    if (hit) { clip = VT.makeCanvas(c.width, c.height); const g = ctx(clip), k = scale(); g.setTransform(k, 0, 0, k, 0, 0); VT.drawLayer(g, hit); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(clip, 0, 0); g.drawImage(clip, 0, 0); } // ซ้ำให้ขอบจาง ๆ เต็ม
  }
  const force = (ev) => (ev.pointerType === 'pen' ? clamp(ev.pressure, 0.05, 1) : 1);
  last = p; dab(p, force(e)); blend();
  canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (ev) => {
    for (const q of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) {
      const n = at(q), d = Math.hypot(n.x - last.x, n.y - last.y), gap = Math.max(0.5, radius() * 0.15), N = Math.min(200, Math.floor(d / gap));
      for (let i = 1; i <= N; i++) dab({ x: last.x + ((n.x - last.x) * i) / N, y: last.y + ((n.y - last.y) * i) / N }, force(q));
      if (N) last = n; mouse = n;
    }
    blend();
  };
  const end = (save) => { canvas.onpointermove = hover; canvas.onpointerup = canvas.onpointercancel = null; if (save) keep(); else { const g = ctx(live.canvas); g.globalAlpha = 1; g.drawImage(base, 0, 0); live.version++; } base = stroke = clip = null; };
  canvas.onpointerup = () => end(true);
  canvas.onpointercancel = () => end(false); // เปลี่ยนเป็นซูมสองนิ้ว
};
const hover = (e) => { mouse = at(e); };
canvas.onpointermove = hover;
canvas.onpointerleave = () => { if (!stroke) mouse = null; };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true })); }, { passive: false });

function draw() {
  if (!on) return;
  if (app.tab !== 'live' || document.body.classList.contains('clean') || live.hold !== app.model) return stop();
  raf = requestAnimationFrame(draw);
  if (app.canvas.width !== canvas.width || app.canvas.height !== canvas.height) { canvas.width = app.canvas.width; canvas.height = app.canvas.height; }
  const g = canvas.getContext('2d'), v = app.view, k = canvas.width / (canvas.clientWidth || 1);
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (pen.show) {
    if (tintAt !== live.version) { // ส้ม = เติม ฟ้า = ลบ
      const c = live.canvas, d = ctx(c).getImageData(0, 0, c.width, c.height), D = d.data;
      for (let i = 0; i < D.length; i += 4) { const a = D[i], b = D[i + 1], s = a + b || 1; D[i + 3] = Math.max(a, b) * 0.55; D[i] = (255 * a + 59 * b) / s; D[i + 1] = (150 * a + 108 * b) / s; D[i + 2] = (20 * a + 255 * b) / s; }
      tint = VT.makeCanvas(c.width, c.height); tint.getContext('2d').putImageData(d, 0, 0); tintAt = live.version;
    }
    g.drawImage(tint, v.x, v.y, app.model.width * v.scale, app.model.height * v.scale);
  }
  if (mouse) for (const [w, c] of [[4, '#ffffffcc'], [2, PENS[pen.kind][2]]]) { g.lineWidth = w * k; g.strokeStyle = c; g.beginPath(); g.arc(mouse.x * v.scale + v.x, mouse.y * v.scale + v.y, Math.max(3, radius() * v.scale), 0, 7); g.stroke(); }
}
function controls(box) {
  const again = () => controls(box), o = VT.lightOf(app.model.settings);
  box.replaceChildren(el('fieldset', { id: 'penBox' }, el('legend', { textContent: 'ปากกาแสง' }),
    el('div', { className: 'chips' }, ...Object.entries(PENS).map(([k, [t]]) => { const b = el('button', { type: 'button', textContent: t, className: pen.kind === k ? 'on' : '', onclick: () => { pen.kind = k; again(); } }); b.setAttribute('aria-pressed', pen.kind === k); return b; })),
    hint({ add: 'ระบายตรงที่อยากให้แสงสะท้อน', cut: 'ระบายตรงที่ไม่อยากให้โดนแสงเลย', auto: 'ลบรอยปากกาตรงนั้น กลับเป็นแสงตามขอบเอง' }[pen.kind] + ' · สองนิ้วหรือล้อเมาส์เพื่อซูม'),
    range('ขนาดปากกา', pen.size, 0.03, 1, 0.01, (v) => { pen.size = v; }), range('ขอบคม–ฟุ้ง', pen.soft, 0, 1, 0.02, (v) => { pen.soft = v; }), ...(pen.kind === 'auto' ? [] : [range('น้ำหนัก เบา–แรง', pen.power, 0.1, 1, 0.02, (v) => { pen.power = v; })]),
    tick('ไม่ให้เลยขอบชิ้นที่เริ่มแตะ', pen.inside, (v) => { pen.inside = v; }), tick('โชว์รอยที่ระบาย (ส้ม = เติม ฟ้า = ลบ)', pen.show, (v) => { pen.show = v; }),
    range('แรงแสงที่ระบาย', o.paint, 0, 1.2, 0.02, (v) => VT.light.put('light', { paint: v })),
    btn('เริ่มจากไม่มีแสง แล้วระบายเองทั้งหมด', () => { fill('#00ff00'); pen.kind = 'add'; again(); }), btn('ล้างรอยปากกาทั้งหมด', () => { fill('#000000'); again(); }),
    btn('เสร็จแล้ว', stop, 'wide primary')));
}
VT.lightPen = {
  start, stop, controls, pen,
  get on() { return on; },
  // ระหว่างระบายให้ยืนหน้าตรง รอยจะได้ตรงกับภาพ
  pose() { if (!on) return null; const t = VT.neutralParams(); if (app.rig.mouthSet) t.mouthForm = app.model.settings.mouthRest; return t; },
};
// ย้อนกลับ/ทำซ้ำระหว่างระบาย: โหลดแผนที่ของขั้นนั้น
(VT.extras ||= []).push(() => { if (on && live.hold === app.model && (app.model.settings.lightMask || '') !== live.text) ready(app.model); });
VT.light.render();
})();
