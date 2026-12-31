'use strict';
// จอสัมผัส: สองนิ้วซูม/เลื่อนตัวละคร และแตะสองครั้งเพื่อเรียกปุ่มออกจากโหมดสตรีม
(() => {
const VT = window.VT, app = VT.app, stage = app.stage;
const $ = (s) => document.querySelector(s);
const fingers = new Map();
let pinching = false, prev = null;

const isCanvas = (e) => e.target instanceof HTMLCanvasElement && e.target.parentElement === stage;
function grip() {
  const [a, b] = [...fingers.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
}
function zoom(from, to) {
  const k = to.d / from.d;
  if (app.tab === 'paint') return VT.paint.pinch(from, to, k);
  app.zoomView(from, to, k);
}
// โหมดกำหนดจุด: ล้อเมาส์ซูมได้เหมือนกัน
$('#overlay').addEventListener('wheel', (e) => {
  e.preventDefault();
  app.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY, cancelable: true }));
}, { passive: false });

stage.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || !isCanvas(e) || !app.model) return;
  if (e.isPrimary) { fingers.clear(); pinching = false; } // เริ่มแตะใหม่ ล้างนิ้วที่ค้าง
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target });
  if (fingers.size === 2 && !pinching) {
    const [id, first] = [...fingers][0];
    if (app.tab === 'paint') VT.paint.dropStroke();
    first.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id })); // หยุดการลากด้วยนิ้วแรก
    pinching = true;
    prev = grip();
  }
  if (pinching) e.stopPropagation();
}, true);
// ฟังที่ window เพราะนิ้วอาจลากออกนอกภาพ
window.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  f.x = e.clientX; f.y = e.clientY;
  if (!pinching) return;
  e.stopPropagation();
  if (fingers.size < 2) return;
  const now = grip();
  zoom(prev, now);
  prev = now;
}, true);
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => {
  if (!e.isTrusted || !fingers.delete(e.pointerId) || !pinching) return;
  e.stopPropagation();
  if (fingers.size >= 2) prev = grip();
  else if (!fingers.size) { pinching = false; if (app.tab !== 'paint') app.changed(); }
}, true);
stage.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari: ไม่ให้ซูมทั้งหน้า

/* ---------- โหมดสตรีม ---------- */
const exit = $('#exitClean'), tip = $('#streamTip');
let hideExit = 0, hideTip = 0, down = null, lastTap = null;
function sync() {
  const on = document.body.classList.contains('clean');
  clearTimeout(hideTip); clearTimeout(hideExit);
  exit.hidden = true;
  tip.hidden = !on;
  lastTap = null;
  if (on) hideTip = setTimeout(() => (tip.hidden = true), 3000);
}
let was = false;
new MutationObserver(() => {
  const on = document.body.classList.contains('clean');
  if (on !== was) { was = on; sync(); }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
exit.onclick = () => document.body.classList.remove('clean');

window.addEventListener('pointerdown', (e) => { down = was && isCanvas(e) && e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; if (!e.isPrimary) lastTap = null; }, true);
window.addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return;
  const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 14 && e.timeStamp - down.t < 400;
  const at = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  down = null;
  if (!tap) { lastTap = null; return; }
  if (lastTap && at.t - lastTap.t < 450 && Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < 50) {
    lastTap = null;
    tip.hidden = true;
    exit.hidden = false;
    clearTimeout(hideExit);
    hideExit = setTimeout(() => (exit.hidden = true), 5000);
  } else lastTap = at;
}, true);
})();
