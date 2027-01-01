'use strict';
// แผงเขี้ยว และการลากมุมสามเหลี่ยมบนตัวละคร
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, { btn, hint, range, tick } = VT.ui, box = document.querySelector('#fangBox');
const canvas = el('canvas', { id: 'fangGrip', hidden: true }); app.canvas.after(canvas);
const LOOKS = [['เล็กน่ารัก', { pts: [[-0.5, 0], [0.5, 0], [0.08, 1.05]], round: 0.35, size: 0.72 }], ['มน', { pts: [[-0.55, 0], [0.55, 0], [0.02, 0.95]], round: 0.85, size: 0.75 }], ['แหลมคม', { pts: [[-0.42, 0], [0.42, 0], [0.12, 1.35]], round: 0.05, size: 0.8 }], ['จิ๋ว', { pts: [[-0.5, 0], [0.5, 0], [0.05, 0.9]], round: 0.4, size: 0.5 }], ['แวมไพร์', { pts: [[-0.45, 0], [0.45, 0], [0.05, 1.9]], round: 0.15, size: 0.95 }]];
let on = false, raf = 0, grab = null, home = null, model = null;
const get = () => VT.fangOf(app.model.settings);
function put(v, build) { const s = app.model.settings; s.fang = { ...get(), ...v }; app.changed(); if (build) app.rebuildSoon(); }
const same = (v, c) => JSON.stringify([v.pts, v.round, v.size]) === JSON.stringify([c.pts, c.round, c.size]);
function render() {
  const s = app.model?.settings; if (!s) return;
  const c = get(), mine = app.model.layers.some((l) => l.part === 'fang' && l.visible), rows = [];
  if (mine) rows.push(el('strong', { textContent: 'เขี้ยวเล็กที่ปาก' }), hint('ใช้เขี้ยวที่วาดเองอยู่ ขยับตามริมฝีปากบนให้แล้ว ถ้าอยากใช้แบบของโปรแกรม ให้ซ่อนหรือลบเลเยอร์นั้น'), tick('โชว์เฉพาะตอนอ้าปาก', c.only, (v) => put({ only: v })));
  else {
    rows.push(tick('เขี้ยวเล็กที่ปาก', c.on, (v) => { if (!v) stop(); put({ on: v }, true); render(); }));
    if (c.on) {
      const chip = (t, now, run) => { const b = el('button', { type: 'button', textContent: t, className: now ? 'on' : '', onclick: run }); b.setAttribute('aria-pressed', !!now); return b; };
      const ink = (label, key, value) => { const i = el('input', { type: 'color', value, oninput: () => put({ [key]: i.value }) }); i.setAttribute('aria-label', label); return el('label', { className: 'tone' }, i, el('span', { textContent: label })); };
      rows.push(el('div', { className: 'chips' }, ...LOOKS.map(([t, v]) => chip(t, same(v, c), () => { put(structuredClone(v)); render(); }))),
        el('div', { className: 'chips' }, ...[['L', 'ซ้าย'], ['R', 'ขวา'], ['both', 'สองข้าง']].map(([k, t]) => chip(t, c.side === k, () => { put({ side: k }, true); render(); }))),
        btn(on ? 'เสร็จแล้ว' : 'ลากมุมเขี้ยวบนภาพ', on ? stop : start, 'wide primary'));
      if (on) rows.push(hint('จับจุดที่มุมทั้งสามเพื่อปรับทรง · จับตรงกลางเพื่อเลื่อนตามปาก · สองนิ้วหรือล้อเมาส์เพื่อซูม'));
      rows.push(range('ขนาด', c.size, 0.3, 3, 0.02, (v) => put({ size: v })), range('กลางปาก–มุมปาก', c.t, 0, 1, 0.01, (v) => put({ t: v })), range('ขึ้น–ลง', c.y, -0.8, 0.8, 0.01, (v) => put({ y: v })),
        range('ปลายแหลม–มน', c.round, 0, 1, 0.02, (v) => put({ round: v })), tick('มีเส้นขอบ', c.edge, (v) => { put({ edge: v }); render(); }), ...(c.edge ? [range('เส้นขอบบาง–หนา', c.thick, 0.1, 3, 0.05, (v) => put({ thick: v }))] : [range('เงาจาง ๆ รอบเขี้ยว', c.shade, 0, 1, 0.02, (v) => put({ shade: v }))]),
        el('div', { className: 'tones' }, ink('สีเขี้ยว', 'color', c.color), ...(c.edge ? [ink('สีเส้น', 'line', c.line || app.rig.fangLine || '#5a3238')] : [])), tick('โชว์เฉพาะตอนอ้าปาก', c.only, (v) => put({ only: v })),
        btn('คืนค่าเริ่มต้น', () => { app.model.settings.fang = { ...structuredClone(VT.FANG), on: true }; app.changed(); app.rebuild(); render(); }));
    }
  }
  box.replaceChildren(el('div', { className: 'fang' }, ...rows));
}

/* ---------- ลากมุม ---------- */
const items = () => (app.rig.fangs || []).filter((it) => it.fang?.made);
// แผนที่จากพิกัดของเขี้ยวไปพิกัดจอ ใช้ตำแหน่งจริงหลังหัวขยับแล้ว
function mapOf(it) {
  const c = get(), B = VT.fangFrame(c), s = it.fang.sign, at = (u, v) => { const q = VT.meshAt(it, u, v), w = app.view; return [q.x * w.scale + w.x, q.y * w.scale + w.y]; }, o = at(0, 0), px = at(1, 0), py = at(0, 1), W = B.x1 - B.x0, H = B.y1 - B.y0;
  const ux = [(px[0] - o[0]) / W, (px[1] - o[1]) / W], uy = [(py[0] - o[0]) / H, (py[1] - o[1]) / H], det = ux[0] * uy[1] - ux[1] * uy[0] || 1e-9;
  const local = (x) => (s < 0 ? B.x1 - x : x - B.x0), back = (k) => (s < 0 ? B.x1 - k : k + B.x0);
  return { to: ([x, y]) => [o[0] + ux[0] * local(x) + uy[0] * (y - B.y0), o[1] + ux[1] * local(x) + uy[1] * (y - B.y0)], from: (X, Y) => { const dx = X - o[0], dy = Y - o[1]; return [back((dx * uy[1] - dy * uy[0]) / det), B.y0 + (dy * ux[0] - dx * ux[1]) / det]; }, unit: Math.hypot(...ux) };
}
function start() {
  if (!app.model || !get().on) return;
  on = true; model = app.model; home = { ...app.model.settings.view };
  if (app.tab !== 'live') document.querySelector('#tabs [data-tab="live"]').click();
  // ซูมเข้าไปที่ปากให้จับมุมง่าย เสร็จแล้วคืนมุมมองเดิม
  const L = app.rig.lipAt(0, app.rig.mouthSet ? null : app.rig.mouthChoice({ mouthOpen: 0, mouthForm: 0, grin: 0 })), c = app.canvas, m = app.model, base = (Math.min(c.width / m.width, c.height / m.height) * 0.94) || 1, z = (c.width * 0.085) / app.rig.fangUnit;
  m.settings.view = { zoom: clamp(z / base, 0.3, 40), x: (-(L.x - m.width / 2) * z) / c.width, y: (-(L.y + app.rig.fangUnit - m.height / 2) * z) / c.height };
  canvas.hidden = false; cancelAnimationFrame(raf); loop(); render();
}
function stop() {
  if (!on) return;
  on = false; grab = null; canvas.hidden = true; cancelAnimationFrame(raf);
  if (model === app.model && home) { app.model.settings.view = home; app.changed(); }
  home = null; render();
}
const spot = (e) => { const r = canvas.getBoundingClientRect(), k = canvas.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k, k]; };
function pick(x, y, k) {
  const c = get(); let best = null;
  for (const it of items()) { const m = mapOf(it); c.pts.forEach((p, i) => { const q = m.to(p), d = Math.hypot(q[0] - x, q[1] - y); if (d < 26 * k && (!best || d < best.d)) best = { d, it, i }; }); }
  if (best) return best;
  for (const it of items()) { const q = mapOf(it).to(c.pts.reduce((s, p) => [s[0] + p[0] / 3, s[1] + p[1] / 3], [0, 0])); if (Math.hypot(q[0] - x, q[1] - y) < Math.max(30 * k, mapOf(it).unit * 0.5)) return { it, i: -1 }; }
  return null;
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  const [x, y, k] = spot(e), hit = pick(x, y, k); if (!hit) return;
  e.preventDefault(); canvas.setPointerCapture(e.pointerId);
  const c = get(), m = mapOf(hit.it), at = m.from(x, y); grab = { ...hit, off: hit.i >= 0 ? [c.pts[hit.i][0] - at[0], c.pts[hit.i][1] - at[1]] : null, x, y, t: c.t, oy: c.y };
  canvas.onpointermove = (ev) => {
    const [X, Y] = spot(ev), now = get(), M = mapOf(grab.it);
    if (grab.i >= 0) {
      const p = M.from(X, Y), pts = now.pts.map((q) => [...q]); pts[grab.i] = [clamp(p[0] + grab.off[0], -3, 3), clamp(p[1] + grab.off[1], -1.5, 4)];
      // ให้ยังเป็นสามเหลี่ยมคว่ำ: มุมซ้ายอยู่ซ้าย ปลายอยู่ต่ำกว่าฐาน
      if (pts[1][0] - pts[0][0] < 0.12 || pts[2][1] - Math.max(pts[0][1], pts[1][1]) < 0.12) return;
      put({ pts: pts.map((q) => q.map((v) => Math.round(v * 1000) / 1000)) });
    } else {
      const U = M.unit || 1, half = (app.rig.fangUnit / 0.44) || 1;
      put({ t: clamp(grab.t + ((X - grab.x) / U) * now.size * app.rig.fangUnit / half * grab.it.fang.sign, 0, 1), y: clamp(grab.oy + (Y - grab.y) / U, -0.8, 0.8) });
    }
  };
  canvas.onpointerup = canvas.onpointercancel = () => { canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null; grab = null; render(); };
};
canvas.addEventListener('wheel', (e) => { e.preventDefault(); app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true })); }, { passive: false });
function loop() {
  if (!on) return;
  if (model !== app.model || app.tab !== 'live' || document.body.classList.contains('clean') || !canvas.parentNode || !box.offsetParent) return stop();
  raf = requestAnimationFrame(loop);
  if (canvas.width !== app.canvas.width || canvas.height !== app.canvas.height) { canvas.width = app.canvas.width; canvas.height = app.canvas.height; }
  const g = canvas.getContext('2d'), k = canvas.width / (canvas.clientWidth || 1), c = get(); g.clearRect(0, 0, canvas.width, canvas.height);
  for (const it of items()) {
    const P = c.pts.map(mapOf(it).to);
    g.setLineDash([6 * k, 5 * k]); g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath();
    for (const [w, s] of [[4, '#ffffffcc'], [1.8, '#b9500f']]) { g.lineWidth = w * k; g.strokeStyle = s; g.stroke(); }
    g.setLineDash([]);
    P.forEach((q, i) => { g.beginPath(); g.arc(q[0], q[1], (grab?.it === it && grab.i === i ? 12 : 9) * k, 0, 7); g.fillStyle = '#b9500f'; g.fill(); g.lineWidth = 3 * k; g.strokeStyle = '#fff'; g.stroke(); });
  }
}
VT.fangTool = {
  render, start, stop, get on() { return on; },
  // ยืนหน้าตรงระหว่างลาก มุมจะได้ไม่หนีนิ้ว
  pose() { if (!on) return null; const t = VT.neutralParams(); if (app.rig.mouthSet) t.mouthForm = app.model.settings.mouthRest; return t; },
};
window.addEventListener('vt-seg', stop);
render();
})();
