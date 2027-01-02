'use strict';
// แท็บใช้งานแบ่งเป็นหมวด: เล่น แต่งตัว แสง-ฉาก บันทึก ปรับ · จำหมวดล่าสุด
(() => {
const VT = window.VT, app = VT.app, $ = (s) => document.querySelector(s), nav = $('#segs'), panel = nav.closest('.panel'), aside = nav.closest('aside');
const KEY = 'vtm-seg', places = {};
let now = 'play';
function open(name, groupId) {
  if (!panel.querySelector(`.seg[data-seg="${name}"]`)) return;
  places[now] = aside.scrollTop;
  now = name;
  for (const b of nav.children) { const on = b.dataset.seg === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
  for (const d of document.querySelectorAll('.seg')) d.classList.toggle('on', d.dataset.seg === name);
  try { localStorage.setItem(KEY, name); } catch { /* จำได้แค่รอบนี้ */ }
  aside.scrollTop = places[name] || 0;
  window.dispatchEvent(new Event('vt-seg'));
  if (groupId) { const g = document.getElementById(groupId); if (g) { g.open = true; g.scrollIntoView({ block: 'start' }); } }
}
nav.onclick = (e) => { const b = e.target.closest('button'); if (b) { if (b.dataset.seg === now) aside.scrollTop = 0; else open(b.dataset.seg); } };
nav.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const L = [...nav.children], b = L[(L.findIndex((x) => x.dataset.seg === now) + d + L.length) % L.length]; open(b.dataset.seg); b.focus(); };
try { const k = localStorage.getItem(KEY); if (k) open(k); } catch { /* เริ่มที่หมวดเล่น */ }

// ปุ่มลัดของที่ใช้บ่อย: ทำงานเดียวกับปุ่มในหัวข้อเต็ม
const mic = $('#micQuick'), tongue = $('#tongueQuick');
mic.onclick = () => $('#micBox button')?.click();
tongue.onclick = () => VT.toggleTongue?.();
const press = (b, on, text) => { if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); if (text) b.textContent = text; } };
app.hooks.frame.add(() => { press(mic, !!VT.mic?.on, VT.mic?.on ? 'ปิดไมค์' : 'เปิดไมค์'); press(tongue, !!app.manual.tongue); });
VT.segments = { open, get now() { return now; } };
})();
