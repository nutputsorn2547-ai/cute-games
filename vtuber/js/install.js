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
// เบราว์เซอร์ให้ถามได้ครั้งเดียวต่อหนึ่งสิทธิ์ ถ้ากดไม่เอาต้องรอรอบใหม่
function install() { const a = ask; ask = null; render(); a?.prompt(); }
// ชวนติดตั้งกลางจอ ทุกครั้งที่สามของการเข้าเว็บ
const { keep } = VT.popup, due = VT.visit.fresh && VT.visit.count % 3 === 0 && keep.get('vtm-noinstall') !== '1';
let invited = false;
function invite() {
  if (!due || invited || (!ask && !ios)) return;
  invited = true;
  const never = ['ไม่ต้องเตือนอีก', () => keep.set('vtm-noinstall', '1'), 'plain'];
  VT.popup.add({ rank: 2, still: () => ask || ios, title: 'ติดตั้ง VTuber Maker ไว้ในเครื่อง',
    body: ios ? [el('ol', {}, ...['เปิดหน้านี้ใน Safari', 'แตะปุ่มแชร์', 'เลือก “เพิ่มไปยังหน้าจอโฮม”'].map((t) => el('li', { textContent: t }))), el('p', { className: 'hint', textContent: 'งานในแอปแยกเก็บจาก Safari ให้สำรองงานแล้วไปกู้คืนในแอป' })] : [el('p', { textContent: 'เปิดจากไอคอนได้เลย เต็มจอ และใช้ต่อได้ตอนเน็ตหลุด งานเดิมอยู่ครบ' })],
    acts: ios ? [never, ['เข้าใจแล้ว', null, 'primary']] : [never, ['ไว้ก่อน'], ['ติดตั้ง', install, 'primary']] });
}
function render() {
  box.hidden = !ask && !ios;
  if (ask) box.replaceChildren(el('button', { type: 'button', className: 'wide', textContent: 'ติดตั้งเป็นแอปในเครื่องนี้', onclick: install }));
  else if (ios) box.replaceChildren(el('details', { className: 'fold' }, el('summary', { textContent: 'ติดตั้งเป็นแอปใน iPhone / iPad' }), el('p', { className: 'hint', textContent: 'เปิดหน้านี้ใน Safari แตะปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” · งานในแอปแยกเก็บจาก Safari ให้สำรองงานแล้วไปกู้คืนในแอป' })));
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; render(); invite(); });
addEventListener('appinstalled', () => { ask = null; box.hidden = true; app.status('ติดตั้งแล้ว เปิดจากไอคอนบนเครื่องได้เลย', 5000); });
render();
invite();
})();
