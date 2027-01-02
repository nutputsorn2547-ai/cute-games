'use strict';
// กันจอดับระหว่างใช้กล้องหรือโหมดสตรีม: เบราว์เซอร์คืนสิทธิ์เองเมื่อสลับแท็บ จึงขอใหม่ตอนกลับมา
(() => {
const VT = window.VT, why = new Set();
let lock = null, asking = false;
async function sync() {
  if (!why.size) { const l = lock; lock = null; l?.release().catch(() => {}); return; }
  if (lock || asking || document.hidden || !navigator.wakeLock) return;
  asking = true;
  try { const l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener?.('release', () => { if (lock === l) lock = null; }); } catch { /* เครื่องไม่ให้ ก็ใช้ต่อได้ */ }
  asking = false;
  if (!why.size) sync();
}
VT.awake = (key, on) => { if (on) why.add(key); else why.delete(key); sync(); };
Object.defineProperty(VT.awake, 'held', { get: () => !!lock });
document.addEventListener('visibilitychange', sync);
new MutationObserver(() => VT.awake('stream', document.body.classList.contains('clean'))).observe(document.body, { attributeFilter: ['class'] });
})();
