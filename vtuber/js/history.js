'use strict';
// ย้อนกลับ / ทำซ้ำ ทุกการแก้โมเดล (ในแท็บวาดใช้ของตัวเองทีละเส้น พอออกจากแท็บจะนับเป็นหนึ่งขั้น)
(() => {
const VT = window.VT, app = VT.app;
const undoBtn = document.querySelector('#undoBtn'), redoBtn = document.querySelector('#redoBtn');
const MAX_STEPS = 60, MAX_PIXELS = matchMedia('(any-pointer: coarse)').matches ? 20e6 : 80e6; // แท็บเล็ต/มือถือแรมน้อย
let steps = [], at = -1, timer = 0, fromPaint = false;

const ids = new WeakMap();
let nextId = 1;
const idOf = (o) => ids.get(o) || (ids.set(o, nextId), nextId++);

// โหมดวาดสร้างแคนวาสใหม่ทุกครั้งที่เปิดเลเยอร์ ภาพนอกโหมดวาดจึงไม่ถูกเขียนทับ ใช้ร่วมกันได้ไม่ต้องทำสำเนา
const pixelsOf = (l) => l.canvas;
const settingsOf = (m) => { const { view, ...rest } = m.settings; return JSON.stringify(rest); };
const propsOf = (l) => { const { canvas, ...rest } = l; return rest; };
const signature = (m) => [idOf(m), settingsOf(m), ...m.layers.map((l) => `${idOf(l)}:${idOf(l.canvas)}:${JSON.stringify(propsOf(l))}`)].join('|');
// ใช้บอกว่าหลังออกจากแท็บวาดมีการแก้จริงหรือไม่
const content = (m) => [idOf(m), ...m.layers.map((l) => `${l.id}:${l.version}`)].join('|');

function capture() {
  const m = app.model;
  return {
    model: m, sig: signature(m), content: content(m), settings: settingsOf(m),
    layers: m.layers.map((l) => ({ ref: l, props: structuredClone(propsOf(l)), pixels: pixelsOf(l) })),
  };
}

function record() {
  clearTimeout(timer);
  timer = 0;
  if (!app.model || app.tab === 'paint') return;
  const now = capture(), top = steps[at];
  const paint = fromPaint;
  fromPaint = false;
  if (top?.sig === now.sig) return;
  // เข้าแท็บวาดแล้วออกโดยไม่ได้แก้อะไร ไม่นับเป็นขั้นใหม่
  if (paint && top && top.content === now.content) { steps[at] = now; return buttons(); }
  steps.length = at + 1;
  steps.push(now);
  const live = new Set(now.layers.map((l) => l.pixels)); // ภาพที่ใช้อยู่ไม่กินแรมเพิ่ม
  const size = () => [...new Set(steps.flatMap((s) => s.layers.map((l) => l.pixels)))].filter((c) => !live.has(c)).reduce((n, c) => n + c.width * c.height, 0);
  while (steps.length > 2 && (steps.length > MAX_STEPS || size() > MAX_PIXELS)) steps.shift();
  at = steps.length - 1;
  buttons();
}

function restore(step) {
  const m = step.model;
  const view = app.model.settings.view;
  m.settings = { ...JSON.parse(step.settings), view: app.model === m ? view : m.settings.view };
  m.layers = step.layers.map(({ ref, props, pixels }) => {
    for (const key of Object.keys(ref)) if (key !== 'canvas' && !(key in props)) delete ref[key];
    Object.assign(ref, structuredClone(props));
    ref.canvas = pixels;
    return ref;
  });
  app.restore(m);
  step.sig = signature(m);
}

function go(dir) {
  if (app.tab === 'paint') return dir < 0 ? VT.paint.undo() : VT.paint.redo();
  if (timer) record();
  const step = steps[at + dir];
  if (!step) return app.status(dir < 0 ? 'ย้อนต่อไม่ได้แล้ว' : 'ไม่มีอะไรให้ทำซ้ำ', 2000);
  at += dir;
  restore(step);
  buttons();
  app.status(dir < 0 ? 'ย้อนกลับแล้ว' : 'ทำซ้ำแล้ว', 1500);
}

function buttons() {
  const paint = app.tab === 'paint';
  undoBtn.disabled = !paint && at <= 0;
  redoBtn.disabled = !paint && at >= steps.length - 1;
}

VT.history = {
  // รอให้การลากหรือเลื่อนแถบจบก่อนค่อยจำเป็นหนึ่งขั้น
  mark() { clearTimeout(timer); timer = setTimeout(record, 400); },
  leftPaint() { fromPaint = true; },
  buttons,
  undo: () => go(-1),
  redo: () => go(1),
};

undoBtn.onclick = VT.history.undo;
redoBtn.onclick = VT.history.redo;
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || app.tab === 'paint') return;
  if (e.target.matches?.('input[type=text], textarea')) return;
  const dir = e.code === 'KeyZ' ? (e.shiftKey ? 1 : -1) : e.code === 'KeyY' ? 1 : 0;
  if (!dir) return;
  e.preventDefault();
  go(dir);
});
if (app.model) record();
buttons();
})();
