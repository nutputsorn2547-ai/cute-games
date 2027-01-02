'use strict';
// ติดตั้งเป็นแอปและใช้ตอนเน็ตหลุด (เฉพาะเว็บหลัก ในหน้าต่างของ claude.ai ทำไม่ได้)
(() => {
const VT = window.VT, app = VT.app, el = app.el, box = document.querySelector('#installBox');
const here = location.hostname.endsWith('github.io') || /[?&]pwa\b/.test(location.search), alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (!here || VT.obsPage || !('serviceWorker' in navigator)) return;
addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((err) => console.warn('ใช้ออฟไลน์ไม่ได้', err)));
addEventListener('offline', () => app.status('เน็ตหลุด · ยังใช้โปรแกรมต่อได้ งานเซฟในเครื่องตามเดิม', 5000));
if (alone) return;
let ask = null;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function render() {
  box.hidden = !ask && !ios;
  if (ask) box.replaceChildren(el('button', { type: 'button', className: 'wide', textContent: 'ติดตั้งเป็นแอปในเครื่องนี้', onclick: async () => { const a = ask; ask = null; a.prompt(); const r = await a.userChoice.catch(() => null); if (r?.outcome !== 'accepted') ask = a; render(); } }));
  else if (ios) box.replaceChildren(el('details', { className: 'fold' }, el('summary', { textContent: 'ติดตั้งเป็นแอปใน iPhone / iPad' }), el('p', { className: 'hint', textContent: 'เปิดหน้านี้ใน Safari แตะปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” · งานในแอปแยกเก็บจาก Safari ให้สำรองงานแล้วไปกู้คืนในแอป' })));
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; render(); });
addEventListener('appinstalled', () => { ask = null; box.hidden = true; app.status('ติดตั้งแล้ว เปิดจากไอคอนบนเครื่องได้เลย', 5000); });
render();
})();
