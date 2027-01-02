'use strict';
// โหมดวาด: แก้ภาพในแต่ละเลเยอร์ของโมเดลได้โดยตรง
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const screen = document.querySelector('#paint');
const panel = document.querySelector('#paintPanel'), side = document.querySelector('#paintTools'), rest = document.querySelector('#paintList'); // เครื่องมือ / รายการเลเยอร์ อยู่คนละแถบได้

const TOOLS = [
  ['pen', 'M5 19l2-6L17 3l4 4-10 10-6 2zM14 6l4 4', 'ปากกา'], ['pencil', 'M4 20l1-4L16 5l3 3L8 19l-4 1zM4 20l4-1', 'ดินสอ'], ['marker', 'M4 20h6M9 16l-3-3 9-9 5 5-9 9zM6 13l-1 5 6-1', 'มาร์กเกอร์'], ['soft', 'M14 14l7-10-2-1-9 8zM10 11c-4 0-3 6-7 8 5 2 11 0 11-5z', 'พู่กันนุ่ม'], ['water', 'M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z', 'สีน้ำ'],
  ['calli', 'M5 19L15 4l5 3-9 12zM5 19h6', 'หัวตัด'], ['spray', 'M8 10h7v11H8zM10 10V7h3v3M17 4h.01M20 6h.01M17 8h.01M20 10h.01', 'สเปรย์'], ['eraser', 'M8 20l-5-5 11-11 7 7-9 9zM8 20h13M9 9l7 7', 'ยางลบ'], ['fill', 'M5 11l7-7 8 8-8 8zM5 11h14M21 17c0 1.100-.700 2-1.500 2S18 18.100 18 17l1.500-2.500z', 'เทสี'], ['pick', 'M4 20l1-4 9-9 3 3-9 9zM13 5l6 6M16 8l3-3a2 2 0 00-3-3l-3 3', 'ดูดสี'],
];
const SWATCHES = ['#5a2f2a', '#000000', '#ffffff', '#ffe6d6', '#ff8a9a', '#e8743a', '#ffc247', '#5fae6a', '#4fb3a9', '#4f8fe8', '#8f7ae5', '#8e2f3f'];
const s = { tool: 'pen', color: '#5a2f2a', size: 14, opacity: 1, lock: false, mirror: false, fade: 0.55 };
let open = false, layer = null, stroke = null, cam = null, undoStack = [], redoStack = [], frame = 0, space = false, hover = null;

const doc = () => app.model;
const stage = () => app.stage;

/* ---------- เตรียมเลเยอร์ ---------- */
// ขยายเลเยอร์เป็นขนาดเอกสาร (รวมการเลื่อน/ย่อขยายเข้าไปในพิกเซล) จะได้วาดเกินกรอบเดิมได้
function expand(l) {
  const c = VT.layerCanvas(doc().width, doc().height);
  const g = c.getContext('2d');
  if (l.bones) l.bones = l.bones.map((b) => { const q = VT.layerPoint(l, b.u, b.v); return { u: q.x / c.width, v: q.y / c.height, w: b.w }; });
  VT.drawLayer(g, l);
  l.rot = 0;
  Object.assign(l, { canvas: c, x: 0, y: 0, w: c.width, h: c.height, dx: 0, dy: 0, scale: 1 });
}
// ตัดขอบว่างออกเมื่อเลิกวาดเลเยอร์นั้น
function shrink(l) {
  if (!l || !doc().layers.includes(l)) return;
  const made = VT.makeLayer(l.name, l.canvas, 0, 0);
  const bones = l.bones && l.bones.map((b) => ({ x: b.u * l.w, y: b.v * l.h, w: b.w }));
  if (made) Object.assign(l, { canvas: made.canvas, x: made.x, y: made.y, w: made.w, h: made.h });
  else Object.assign(l, { canvas: VT.makeCanvas(1, 1), x: 0, y: 0, w: 1, h: 1 });
  if (bones) l.bones = bones.map((b) => ({ ...VT.layerUV(l, b.x, b.y), w: b.w }));
}

function select(l) {
  if (l === layer) return;
  shrink(layer);
  layer = l;
  if (layer) expand(layer);
  undoStack = []; redoStack = [];
  render();
  paintSoon();
}

VT.paint = {
  // ซูมสองนิ้ว: ทิ้งเส้นที่นิ้วแรกเผลอวาด แล้วขยับมุมมองกระดาษ
  dropStroke() { stroke = null; tapFill = null; paintSoon(); },
  pinch(from, to, k) {
    if (!cam) return;
    const r = screen.getBoundingClientRect(), dpr = screen.width / r.width;
    const next = clamp(cam.scale * k, 0.1, 60), f = next / cam.scale;
    const at = (p) => [(p.x - r.left) * dpr, (p.y - r.top) * dpr], [ax, ay] = at(from), [bx, by] = at(to);
    cam.x = bx - (ax - cam.x) * f; cam.y = by - (ay - cam.y) * f; cam.scale = next;
    paintSoon();
  },
  undo: () => swap(undoStack, redoStack),
  redo: () => swap(redoStack, undoStack),
  open() {
    open = true;
    screen.hidden = false;
    stage().classList.add('painting');
    resize();
    fit();
    const face = doc().layers.find((l) => l.part === 'torso_upper') || doc().layers.find((l) => l.part === 'face');
    layer = null;
    select(face || doc().layers.at(-1));
  },
  close() {
    if (!open) return;
    open = false;
    shrink(layer);
    VT.dropEmpty(doc().layers); // เลเยอร์ที่เพิ่มไว้แต่ไม่ได้วาดอะไร
    layer = null; stroke = null;
    screen.hidden = true;
    stage().classList.remove('painting');
    app.rebuild();
    app.changed();
  },
};

/* ---------- แสดงผล ---------- */
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  screen.width = Math.round(screen.clientWidth * dpr);
  screen.height = Math.round(screen.clientHeight * dpr);
}
function fit() {
  const scale = Math.min(screen.width / doc().width, screen.height / doc().height) * 0.95;
  cam = { scale, x: (screen.width - doc().width * scale) / 2, y: (screen.height - doc().height * scale) / 2 };
}
new ResizeObserver(() => { if (open) { resize(); paintSoon(); } }).observe(screen);

// ปาก/ตาหลับซ้อนกันอยู่ แสดงเฉพาะอันที่กำลังวาด
function shown(l) {
  if (l === layer) return true;
  if (!l.visible) return false;
  if (l.part === 'eye_closed' || l.part === 'eye_smile') return false;
  if (l.part.startsWith('mouth_') && doc().layers.some((o) => o.visible && /^mp_(line|lip)/.test(o.part))) return false;
  if (l.part.startsWith('mouth_')) return !layer?.part.startsWith('mouth_') && l.part === 'mouth_smile_closed';
  return true;
}

// ภาพเลเยอร์ปัจจุบันรวมเส้นที่ยังลากไม่เสร็จ
function composed() {
  if (!stroke) return layer.canvas;
  const c = composed.canvas ||= VT.makeCanvas(1, 1);
  if (c.width !== layer.w || c.height !== layer.h) { c.width = layer.w; c.height = layer.h; }
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(layer.canvas, 0, 0);
  merge(g);
  return c;
}
function merge(g) {
  g.save();
  g.globalAlpha = s.opacity * (stroke.tool === 'marker' ? 0.55 : 1);
  g.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : s.lock ? 'source-atop' : 'source-over';
  g.drawImage(stroke.canvas, 0, 0);
  g.restore();
}

function paintSoon() { if (!frame) frame = requestAnimationFrame(paint); }
function paint() {
  frame = 0;
  if (!open || !cam) return;
  const g = screen.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, screen.width, screen.height);
  g.setTransform(cam.scale, 0, 0, cam.scale, cam.x, cam.y);
  g.strokeStyle = '#00000040';
  g.lineWidth = 1 / cam.scale;
  g.strokeRect(0, 0, doc().width, doc().height);
  for (const l of doc().layers) {
    if (!shown(l)) continue;
    g.globalAlpha = l === layer ? l.opacity : l.opacity * s.fade;
    g.globalCompositeOperation = VT.blendOp(l);
    if (l === layer) g.drawImage(composed(), 0, 0);
    else VT.drawLayer(g, l);
    g.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = 1;
  if (s.mirror) {
    const x = VT.headFrame(doc()).cx;
    g.setLineDash([8 / cam.scale, 6 / cam.scale]);
    g.strokeStyle = '#8b5cf6';
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, doc().height); g.stroke();
    g.setLineDash([]);
  }
  if (hover && !['fill', 'pick'].includes(s.tool)) {
    g.strokeStyle = '#000'; g.beginPath(); g.arc(hover.x, hover.y, s.size / 2, 0, 7); g.stroke();
    g.strokeStyle = '#fff'; g.beginPath(); g.arc(hover.x, hover.y, s.size / 2 + 1 / cam.scale, 0, 7); g.stroke();
  }
}

/* ---------- หัวแปรง ---------- */
function makeTip() {
  const d = Math.max(2, Math.ceil(s.size)), c = VT.makeCanvas(d + 2, d + 2), g = c.getContext('2d'), r = d / 2, m = r + 1;
  const color = s.tool === 'eraser' ? '#000' : s.color;
  if (s.tool === 'soft' || s.tool === 'water') {
    const q = g.createRadialGradient(m, m, 0, m, m, r);
    const a = s.tool === 'soft' ? '38' : '1c';
    q.addColorStop(0, color + a); q.addColorStop(s.tool === 'water' ? 0.8 : 0.2, color + a); q.addColorStop(1, color + '00');
    g.fillStyle = q; g.fillRect(0, 0, c.width, c.height);
  } else {
    g.fillStyle = color;
    g.beginPath();
    if (s.tool === 'calli') g.ellipse(m, m, r, Math.max(0.6, r * 0.22), -Math.PI / 4, 0, 7);
    else if (s.tool === 'marker') g.rect(1 + d * 0.1, 1, d * 0.8, d);
    else g.arc(m, m, r, 0, 7);
    g.fill();
  }
  return c;
}

function stamp(g, x, y, pressure) {
  const k = 0.35 + 0.65 * pressure, size = s.size * k;
  if (s.tool === 'pencil' || s.tool === 'spray') {
    g.fillStyle = s.color;
    const n = s.tool === 'pencil' ? Math.ceil(size * 1.6) : Math.ceil(size / 5);
    const dot = s.tool === 'pencil' ? 1.4 : Math.max(2, s.size / 14);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (size / 2) * (s.tool === 'spray' ? 2 : 1);
      g.globalAlpha = 0.25 + Math.random() * 0.6;
      g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, dot, dot);
    }
    g.globalAlpha = 1;
    return;
  }
  const t = stroke.tip, w = t.width * k, h = t.height * k;
  const jitter = s.tool === 'water' ? s.size * 0.12 : 0;
  g.drawImage(t, x - w / 2 + (Math.random() - 0.5) * jitter, y - h / 2 + (Math.random() - 0.5) * jitter, w, h);
}

function line(a, b) {
  const g = stroke.canvas.getContext('2d');
  const gap = Math.max(0.7, s.size * ({ soft: 0.12, water: 0.14, spray: 0.3, pencil: 0.25 }[s.tool] || 0.07));
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(len / gap));
  const axis = s.mirror ? VT.headFrame(doc()).cx : null;
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, p = a.p + (b.p - a.p) * t;
    stamp(g, x, y, p);
    if (axis !== null) stamp(g, 2 * axis - x, y, p);
    const reach = s.size * 2 + 4;
    for (const px of axis !== null ? [x, 2 * axis - x] : [x]) {
      const d = stroke.dirty;
      d.x0 = Math.min(d.x0, px - reach); d.x1 = Math.max(d.x1, px + reach);
      d.y0 = Math.min(d.y0, y - reach); d.y1 = Math.max(d.y1, y + reach);
    }
  }
}

/* ---------- เลิกทำ / ทำซ้ำ ---------- */
function snapshot(x, y, w, h) {
  return { x, y, data: layer.canvas.getContext('2d').getImageData(x, y, w, h) };
}
function remember(x, y, w, h) {
  undoStack.push(snapshot(x, y, w, h));
  if (undoStack.length > 25) undoStack.shift();
  redoStack = [];
}
function swap(from, to) {
  const item = from.pop();
  if (!item || !layer) return;
  to.push(snapshot(item.x, item.y, item.data.width, item.data.height));
  layer.canvas.getContext('2d').putImageData(item.data, item.x, item.y);
  paintSoon();
  if (layer) layer.version++;
  app.changed();
}

/* ---------- เทสี / ดูดสี ---------- */
function flood(x, y) {
  const W = layer.w, H = layer.h;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const g = layer.canvas.getContext('2d');
  remember(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const at = (y * W + x) * 4, from = d.slice(at, at + 4);
  const to = [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16)).concat(Math.round(s.opacity * 255));
  const like = (i) => Math.abs(d[i + 3] - from[3]) < 60 && (from[3] < 30 || (Math.abs(d[i] - from[0]) + Math.abs(d[i + 1] - from[1]) + Math.abs(d[i + 2] - from[2])) < 90);
  const seen = new Uint8Array(W * H), stack = [y * W + x], region = [];
  seen[y * W + x] = 1;
  while (stack.length) {
    const p = stack.pop(), px = p % W;
    region.push(p);
    for (const q of [px > 0 ? p - 1 : -1, px < W - 1 ? p + 1 : -1, p - W, p + W]) {
      if (q < 0 || q >= W * H || seen[q] || !like(q * 4)) continue;
      seen[q] = 1; stack.push(q);
    }
  }
  for (const p of region) d.set(to, p * 4);
  g.putImageData(img, 0, 0);
  // ขยายออก 1-2 พิกเซล ไม่ให้เหลือขอบขาวติดเส้น
  if (from[3] < 30) {
    const mask = VT.makeCanvas(W, H), m = mask.getContext('2d'), mi = m.createImageData(W, H);
    for (const p of region) mi.data.set(to, p * 4);
    m.putImageData(mi, 0, 0);
    g.globalCompositeOperation = 'destination-over';
    for (const [ox, oy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) g.drawImage(mask, ox, oy);
    g.globalCompositeOperation = 'source-over';
  }
  if (layer) layer.version++;
  app.changed();
}

function pickColor(p) {
  const c = VT.makeCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true });
  g.translate(-p.x, -p.y);
  for (const l of doc().layers) if (shown(l)) VT.drawLayer(g, l);
  const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data;
  if (!a) return;
  s.color = '#' + [r, gr, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  s.tool = 'pen';
  render();
}

/* ---------- เมาส์ / ปากกา ---------- */
function toDoc(e) {
  const r = screen.getBoundingClientRect(), dpr = screen.width / r.width;
  // เมาส์ไม่มีแรงกด ใช้เต็มน้ำหนัก
  return { x: ((e.clientX - r.left) * dpr - cam.x) / cam.scale, y: ((e.clientY - r.top) * dpr - cam.y) / cam.scale, p: e.pointerType === 'pen' ? e.pressure || 0.5 : 1, dpr };
}

let tapFill = null;
screen.onpointerdown = (e) => {
  if (!layer) return;
  screen.setPointerCapture(e.pointerId);
  if (e.button === 1 || e.button === 2 || space) {
    const start = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }, dpr = toDoc(e).dpr;
    screen.onpointermove = (ev) => { cam.x = start.cx + (ev.clientX - start.x) * dpr; cam.y = start.cy + (ev.clientY - start.y) * dpr; paintSoon(); };
    return;
  }
  const p = toDoc(e);
  if (s.tool === 'pick') return pickColor(p);
  if (!layer.visible) return app.status('เลเยอร์นี้ซ่อนอยู่');
  if (s.tool === 'fill' && e.pointerType === 'touch') { tapFill = p; return; } // รอยกนิ้ว เผื่อเป็นการซูมสองนิ้ว
  if (s.tool === 'fill') { flood(Math.round(p.x), Math.round(p.y)); return paintSoon(); }
  stroke = { tool: s.tool, canvas: VT.makeCanvas(layer.w, layer.h), tip: makeTip(), last: p, dirty: { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 } };
  line(p, p);
  paintSoon();
};
const move = (e) => {
  if (!cam) return;
  const p = toDoc(e);
  hover = p;
  if (stroke) {
    for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const q = toDoc(ev);
      line(stroke.last, q);
      stroke.last = q;
    }
  }
  paintSoon();
};
screen.addEventListener('pointermove', move);
function finish() {
  screen.onpointermove = null;
  if (tapFill) { flood(Math.round(tapFill.x), Math.round(tapFill.y)); tapFill = null; return paintSoon(); }
  if (!stroke) return;
  const d = stroke.dirty;
  const x = clamp(Math.floor(d.x0), 0, layer.w - 1), y = clamp(Math.floor(d.y0), 0, layer.h - 1);
  const w = clamp(Math.ceil(d.x1) - x, 1, layer.w - x), h = clamp(Math.ceil(d.y1) - y, 1, layer.h - y);
  remember(x, y, w, h);
  merge(layer.canvas.getContext('2d'));
  stroke = null;
  paintSoon();
  render();
  if (layer) layer.version++;
  app.changed();
}
screen.addEventListener('pointerup', finish);
screen.addEventListener('pointercancel', finish);
screen.addEventListener('pointerleave', () => { hover = null; paintSoon(); });
screen.addEventListener('contextmenu', (e) => e.preventDefault());
screen.addEventListener('wheel', (e) => {
  e.preventDefault();
  const p = toDoc(e), scale = clamp(cam.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 0.1, 60);
  cam.x += p.x * (cam.scale - scale); cam.y += p.y * (cam.scale - scale);
  cam.scale = scale;
  paintSoon();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (!open || e.target.matches?.('input[type=text], select')) return;
  if (e.code === 'Space') { space = true; e.preventDefault(); }
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? swap(redoStack, undoStack) : swap(undoStack, redoStack); }
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') { s.size = clamp(Math.round(s.size * (e.code === 'BracketLeft' ? 0.8 : 1.25)) || 1, 1, 200); render(); paintSoon(); }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') space = false; });

/* ---------- แผงเครื่องมือ ---------- */
function slider(label, key, min, max, step) {
  const input = el('input', { type: 'range', min, max, step });
  input.value = s[key];
  input.oninput = () => { s[key] = +input.value; paintSoon(); };
  return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
}
function check(label, key) {
  const input = el('input', { type: 'checkbox', checked: s[key] });
  input.onchange = () => { s[key] = input.checked; paintSoon(); };
  return el('label', { className: 'check' }, input, label);
}

function addLayer(part) {
  shrink(layer);
  const c = VT.makeCanvas(1, 1);
  const l = { id: Math.max(0, ...doc().layers.map((x) => x.id)) + 1, name: `วาดเพิ่ม ${VT.PARTS[part].label}`, canvas: c, x: 0, y: 0, w: 1, h: 1, part, visible: true, opacity: 1, dx: 0, dy: 0, scale: 1, depthAdj: 0, version: 0 };
  const at = layer ? doc().layers.indexOf(layer) + 1 : doc().layers.length;
  doc().layers.splice(at, 0, l);
  layer = null;
  select(l);
  if (layer) layer.version++;
  app.changed();
}

function render() {
  if (!open) return;
  const tools = el('div', { className: 'tools-grid' }, ...TOOLS.map(([key, icon, name]) =>
    el('button', { className: s.tool === key ? 'on' : '', innerHTML: `<b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></svg></b>${name}`, onclick: () => { s.tool = key; render(); paintSoon(); } })));
  const color = el('input', { type: 'color', value: s.color, title: 'เลือกสีเอง' });
  color.oninput = () => (s.color = color.value);
  const swatches = el('div', { className: 'swatches' }, color, ...SWATCHES.map((c) => {
    const b = el('button', { title: c, onclick: () => { s.color = c; render(); } });
    b.style.background = c;
    return b;
  }));
  const list = el('ul', { className: 'paint-layers' }, ...[...doc().layers].reverse().map((l) => {
    const thumb = VT.makeCanvas(68, 68);
    // เลเยอร์ที่กำลังวาดมีขนาดเต็มเอกสาร
    const k = Math.min(68 / l.w, 68 / l.h);
    thumb.getContext('2d').drawImage(l.canvas, (68 - l.w * k) / 2, (68 - l.h * k) / 2, l.w * k, l.h * k);
    return el('li', { className: 'layer' + (l === layer ? ' on' : ''), onclick: () => select(l) }, thumb, el('span', { className: 'name', textContent: l.name }));
  }));
  const kind = el('select', {}, el('option', { value: '', textContent: '+ เพิ่มเลเยอร์ใหม่เป็น…' }),
    ...Object.entries(VT.PARTS).map(([key, p]) => el('option', { value: key, textContent: p.label })));
  kind.onchange = () => kind.value && addLayer(kind.value);
  const scroll = panel.querySelector('.paint-layers')?.scrollTop || 0;
  side.replaceChildren(
    tools, swatches,
    slider('ขนาดหัว', 'size', 1, 200, 1), slider('ความทึบ', 'opacity', 0.05, 1, 0.05), slider('จางชิ้นอื่น', 'fade', 0.1, 1, 0.05),
    check('ล็อกพื้นที่โปร่งใส (ลงสีทับเฉพาะที่มีอยู่)', 'lock'), check('วาดสมมาตรซ้าย-ขวา', 'mirror'),
    el('div', { className: 'row' },
      el('button', { textContent: '↶ เลิกทำ', onclick: () => swap(undoStack, redoStack) }),
      el('button', { textContent: '↷ ทำซ้ำ', onclick: () => swap(redoStack, undoStack) }),
      el('button', { textContent: 'จัดจอ', onclick: () => { fit(); paintSoon(); } })));
  rest.replaceChildren(
    el('h3', { textContent: 'เลือกเลเยอร์ที่จะวาด' }), list, kind,
    el('button', { className: 'wide', textContent: 'ลบเลเยอร์นี้', onclick: () => {
      if (!layer || doc().layers.length < 2 || !confirm(`ลบเลเยอร์ "${layer.name}" ?`)) return;
      doc().layers.splice(doc().layers.indexOf(layer), 1);
      layer = null;
      select(doc().layers.at(-1));
      app.changed();
    } }),
    el('p', { className: 'hint', textContent: matchMedia('(pointer: coarse)').matches ? 'สองนิ้ว = ซูมและเลื่อน · กดแท็บอื่นเพื่อดูผลขยับ' : 'ล้อเมาส์ = ซูม · คลิกขวาลาก หรือ Space+ลาก = เลื่อน · [ ] = ปรับขนาด · ⌘Z = เลิกทำ · กดแท็บอื่นเพื่อดูผลขยับ' }),
  );
  panel.querySelector('.paint-layers').scrollTop = scroll;
}
})();
