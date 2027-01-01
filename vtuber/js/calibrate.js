'use strict';
// ปรับการกระพริบตา/อ้าปากให้ตรงกับหน้าผู้ใช้: วัดหน้าปกติ หลับตา และอ้าปาก แล้วจำไว้ในเครื่อง
(() => {
const VT = window.VT, app = VT.app, el = app.el;
const box = document.querySelector('#calibBox');
const KEY = 'vtuber-maker-face';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ใช้ค่าเริ่มต้น */ }
const state = { blinkSens: saved.blinkSens || 1, mouthSens: saved.mouthSens || 1, calib: saved.calib || null };
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* จำไม่ได้ก็ยังใช้ได้ */ } };

let audio = null;
function beep(times) {
  try {
    audio ||= new AudioContext();
    for (let i = 0; i < times; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.2;
      o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g).connect(audio.destination);
      o.start(at); o.stop(at + 0.12);
    }
  } catch { /* ไม่มีเสียงก็อ่านข้อความบนจอได้ */ }
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// เก็บค่าจากกล้องช่วงหนึ่ง แล้วคืนค่าที่ตำแหน่ง q ของแต่ละช่อง (0.5 = กลาง)
async function sample(q) {
  const got = [];
  const end = performance.now() + 1500;
  while (performance.now() < end) {
    const r = app.faceRaw();
    if (r) got.push(r);
    await wait(50);
  }
  if (got.length < 8) throw new Error('กล้องยังไม่เจอใบหน้า ลองใหม่อีกครั้ง');
  const at = (k) => { const v = got.map((r) => r[k] || 0).sort((a, b) => a - b); return v[Math.round((v.length - 1) * q)]; };
  return { blinkL: at('blinkL'), blinkR: at('blinkR'), jaw: at('jaw'), lip: at('lip') };
}

let busy = false;
async function run(button) {
  if (busy) return;
  if (!app.faceRaw()) return app.status('เปิดกล้องหรือเชื่อมมือถือก่อน แล้วให้กล้องเห็นใบหน้า');
  busy = true;
  button.disabled = true;
  beep(0);
  const step = async (text, q) => {
    for (let n = 3; n > 0; n--) { app.status(`${text} … ${n}`, 0); await wait(1000); }
    beep(1);
    app.status(`${text} ค้างไว้`, 0);
    const got = await sample(q);
    beep(2);
    return got;
  };
  try {
    const rest = await step('ลืมตาปกติ หุบปาก', 0.5);
    const closed = await step('หลับตาทั้งสองข้าง (ได้ยินติ๊ดสองครั้งค่อยลืมตา)', 0.6);
    const open = await step('อ้าปากกว้างที่สุด', 0.8);
    if (closed.blinkL - rest.blinkL < 0.1 || closed.blinkR - rest.blinkR < 0.1) throw new Error('กล้องมองไม่ออกว่าหลับตา ลองเพิ่มแสง ถอดแว่น หรือวางกล้องระดับสายตา แล้วลองใหม่');
    if (open.jaw - rest.jaw < 0.08 && open.lip - rest.lip < 0.025) throw new Error('กล้องมองไม่ออกว่าอ้าปาก ลองใหม่อีกครั้ง');
    state.calib = { rest, closed, open };
    store();
    app.status('ปรับเรียบร้อยแล้ว ลองกระพริบตาและพูดดู', 5000);
  } catch (err) {
    app.status(err.message, 8000);
  }
  busy = false;
  render();
}

const meters = {};
function meter(key, label) {
  meters[key] = el('meter', { min: 0, max: 1 });
  return el('label', { className: 'slider' }, el('span', { textContent: label }), meters[key]);
}
function slider(label, key) {
  const input = el('input', { type: 'range', min: 0.5, max: 2.5, step: 0.05 });
  input.value = state[key];
  input.oninput = () => { state[key] = +input.value; store(); };
  return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
}

function render() {
  const start = el('button', { className: 'wide', textContent: 'ปรับตา-ปากให้ตรงกับหน้าฉัน' });
  start.onclick = () => run(start);
  box.replaceChildren(start,
    el('p', { className: 'hint', textContent: state.calib ? 'ใช้ค่าที่ปรับกับหน้าคุณอยู่' : 'ยังไม่ได้ปรับกับหน้าคุณ (เปิดเสียงไว้ จะมีเสียงติ๊ดบอกจังหวะ)' }),
    ...(state.calib ? [el('button', { className: 'wide', textContent: 'ล้างค่าที่ปรับไว้', onclick: () => { state.calib = null; store(); render(); } })] : []),
    slider('ไวกระพริบตา', 'blinkSens'), slider('ไวอ้าปาก', 'mouthSens'),
    meter('eyeL', 'ตาซ้าย'), meter('eyeR', 'ตาขวา'), meter('mouth', 'ปาก'));
}

VT.faceCalib = {
  beep,
  options: () => state,
  // แถบแสดงค่าที่จับได้ จะได้เห็นว่าปรับพอหรือยัง
  show(p) {
    if (!meters.mouth) return;
    meters.eyeL.value = p.eyeL;
    meters.eyeR.value = p.eyeR;
    meters.mouth.value = p.mouthOpen;
  },
};
render();
})();
