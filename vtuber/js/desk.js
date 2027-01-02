'use strict';
// มองตามเมาส์ทั้งเครื่อง: เบราว์เซอร์ไม่ให้เว็บเห็นเมาส์นอกหน้าต่าง จึงรับตำแหน่งจากตัวช่วยเล็ก ๆ ในเครื่องเดียวกัน (tools/) ผ่าน 127.0.0.1
(() => {
const VT = window.VT, app = VT.app, el = app.el, manual = app.manual, box = document.querySelector('#deskBox');
const URL_ = 'http://127.0.0.1:47615/', KEY = 'vtm-desk', here = location.hostname.endsWith('github.io') || /[?&]pwa\b/.test(location.search);
if (!here || VT.obsPage || !matchMedia('(any-pointer: fine)').matches) return;
const mac = /Mac/i.test(navigator.platform) && !(navigator.maxTouchPoints > 1), win = /Win/i.test(navigator.platform);
if (!mac && !win && !/[?&]pwa\b/.test(location.search)) return;
const keep = (on) => { try { localStorage.setItem(KEY, on ? '1' : ''); } catch { /* จำได้แค่รอบนี้ */ } };
let blocked = false, warned = 0, want = false, state = 'off', stop = null, again = 0, tries = 0, seen = 0, base = null, script = '';
try { want = localStorage.getItem(KEY) === '1'; } catch { /* เริ่มแบบปิด */ }

// มุมซ้ายบนของหน้าเว็บบนจอ: ได้ค่าตรงเป๊ะทุกครั้งที่เมาส์ผ่านหน้าเว็บ แล้วเลื่อนตามเมื่อย้ายหน้าต่าง
window.addEventListener('pointermove', (e) => { if (e.isTrusted && e.pointerType === 'mouse') base = { x: e.screenX - e.clientX, y: e.screenY - e.clientY, wx: window.screenX, wy: window.screenY, h: innerHeight }; }, true);
function corner() {
  if (base && base.h === innerHeight) return { x: base.x + window.screenX - base.wx, y: base.y + window.screenY - base.wy };
  return { x: window.screenX + (outerWidth - innerWidth) / 2, y: window.screenY + Math.max(0, outerHeight - innerHeight) };
}
function put(line) {
  const [x, y, w] = line.trim().split(/\s+/).map(Number);
  if (![x, y, w].every(Number.isFinite) || w < 100) return;
  const k = screen.width / w, c = corner(); // จอย่อขยาย: เทียบเป็นหน่วยเดียวกับหน้าเว็บ
  seen = performance.now();
  manual.mouse = { x: x * k - c.x, y: y * k - c.y, desk: true };
}
async function connect() {
  clearTimeout(again);
  if (!want || stop) return;
  const ctl = (stop = new AbortController());
  if (state !== 'on') set(tries ? 'wait' : 'ask');
  try {
    const r = await fetch(URL_, { signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
    if (!r.ok || !r.body) throw new Error('ตัวช่วยตอบผิด');
    set('on'); tries = 0;
    if (!document.querySelector('#gaze').checked) document.querySelector('#gaze').click();
    const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ''; ;) {
      const { value, done } = await read.read();
      if (done) break;
      const lines = (rest + value).split('\n'); rest = lines.pop().slice(-200);
      if (lines.length) put(lines.at(-1)); // เอาแค่ตำแหน่งล่าสุด
    }
  } catch (err) { if (ctl.signal.aborted) return; }
  if (stop === ctl) stop = null;
  if (manual.mouse?.desk) manual.mouse = null;
  if (!want) return;
  tries++; await ask(); set('wait');
  again = setTimeout(connect, Math.min(4000, 1000 + tries * 500));
}
// เบราว์เซอร์เคยโดนกด "บล็อก" ไว้หรือไม่ (ชื่อสิทธิ์ต่างกันตามรุ่น)
async function ask() {
  const was = blocked; blocked = false;
  for (const name of ['loopback-network', 'local-network-access']) try { if ((await navigator.permissions.query({ name })).state === 'denied') blocked = true; } catch { /* รุ่นนี้ไม่มีสิทธิ์ชื่อนี้ */ }
  if (was !== blocked) render();
}
// เมาส์ออกนอกหน้าเว็บแต่ตัวช่วยยังไม่ทำงาน: บอกว่าติดตรงไหน
document.documentElement.addEventListener('pointerleave', (e) => {
  if (!want || state === 'on' || e.pointerType !== 'mouse' || performance.now() - warned < 60000) return;
  warned = performance.now();
  app.status(blocked ? 'เบราว์เซอร์บล็อกการต่อกับตัวช่วยเมาส์อยู่ ดูวิธีแก้ที่ ปรับ > เมาส์' : 'ยังตามเมาส์นอกหน้าเว็บไม่ได้ เพราะตัวช่วยยังไม่เปิด · ดูขั้นตอนที่ ปรับ > เมาส์', 7000);
});
function turn(on) {
  want = on; keep(on); tries = 0; clearTimeout(again);
  if (on) connect(); else { const c = stop; stop = null; c?.abort(); if (manual.mouse?.desk) manual.mouse = null; set('off'); }
}
function set(s) { if (s === state && box.childNodes.length) return; const was = state; state = s; render(); if (s === 'on') app.status('มองตามเมาส์ทั้งเครื่องแล้ว', 3000); else if (was === 'on' && s === 'wait') app.status('ตัวช่วยเมาส์หยุดทำงาน กำลังรอต่อใหม่', 4000); }
async function copy() {
  try { script ||= await (await fetch('tools/vtuber-mouse-mac.sh')).text(); await navigator.clipboard.writeText(script.trim() + '\n'); app.status('คัดลอกแล้ว วางใน Terminal แล้วกด Enter', 5000); } catch { app.status('คัดลอกไม่ได้ ลองอีกครั้ง'); }
}
const step = (...c) => el('li', {}, ...c), hint = VT.ui.hint;
function render() {
  const t = el('input', { type: 'checkbox', checked: want, onchange: () => turn(t.checked) });
  const rows = [el('label', { className: 'check' }, t, ' มองตามเมาส์ทั้งเครื่อง (นอกหน้าเว็บด้วย)')];
  if (state === 'on') rows.push(hint('● เชื่อมแล้ว · อย่าย่อหน้าต่างนี้ลงหรือเปิดโปรแกรมอื่นทับจนมิด เบราว์เซอร์จะหยุดวาด'));
  else if (want && blocked) rows.push(el('p', { className: 'warn', textContent: '✕ เบราว์เซอร์บล็อกอยู่: กดไอคอนหน้าที่อยู่เว็บ › การตั้งค่าเว็บไซต์ › อนุญาต “แอปในอุปกรณ์” หรือ “เครือข่ายในพื้นที่” แล้วโหลดหน้าใหม่' }));
  else if (want) rows.push(el('p', { className: 'warn', textContent: '○ ตัวช่วยยังไม่เปิด ตอนนี้ตามได้แค่ในหน้าเว็บ' }), el('ol', { className: 'steps' },
    ...(mac ? [step(el('button', { type: 'button', textContent: 'คัดลอกคำสั่ง', onclick: copy })), step('เปิดแอป Terminal วางคำสั่ง แล้วกด Enter')]
      : [step(el('a', { href: 'tools/vtuber-mouse.bat', download: 'vtuber-mouse.bat', textContent: 'ดาวน์โหลดตัวช่วย (ไฟล์เดียว เล็กมาก)' })), step('ดับเบิลคลิกไฟล์นั้น · ถ้า Windows เตือน กด “ข้อมูลเพิ่มเติม” แล้ว “เรียกใช้ต่อไป”')]),
    step('ถ้าเบราว์เซอร์ถามเรื่องเข้าถึงอุปกรณ์หรือแอปในเครื่อง กด “อนุญาต”')),
    hint((state === 'wait' ? 'กำลังรอตัวช่วย … เปิดแล้วจะต่อให้เอง · ' : '') + 'ตัวช่วยส่งแค่ตำแหน่งเมาส์ภายในเครื่องนี้ ไม่เห็นปุ่มที่กดหรือไฟล์ · เปิดใหม่ทุกครั้งที่จะใช้ ปิดหน้าต่างตัวช่วยเพื่อหยุด'));
  box.replaceChildren(...rows);
}
VT.desk = { get state() { return state; }, get live() { return state === 'on' && performance.now() - seen < 5000; }, put, turn };
render();
if (want) connect();
})();
