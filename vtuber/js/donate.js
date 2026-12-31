'use strict';
// ปุ่มโดเนท: แสดง QR พร้อมเพย์และคำขอบคุณ ไม่เก็บหรือส่งข้อมูลใด ๆ
(() => {
const app = window.VT.app, $ = (s) => document.querySelector(s);
const box = $('#donate'), open = $('#donateBtn'), ask = $('#donate .ask'), thanks = $('#donate .thanks');
const page = (done) => { ask.hidden = done; thanks.hidden = !done; $(done ? '#donate .back' : '#donate .shut').focus({ preventScroll: true }); };
const close = () => { if (box.hidden) return; box.hidden = true; open.focus({ preventScroll: true }); };
open.onclick = () => { box.hidden = false; page(false); };
$('#donate .done').onclick = () => page(true);
$('#donate .back').onclick = $('#donate .shut').onclick = close;
box.onclick = (e) => { if (e.target === box) close(); };
// ตอนหน้าต่างนี้เปิดอยู่ ปุ่มลัดของโปรแกรมต้องไม่ทำงาน
box.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Escape') return close();
  if (e.key !== 'Tab') return;
  const all = [...box.querySelectorAll('button')].filter((b) => b.offsetParent), i = all.indexOf(document.activeElement), last = all.length - 1;
  if (e.shiftKey ? i <= 0 : i === last) { e.preventDefault(); all[e.shiftKey ? last : 0].focus(); }
});
$('#donate .save').onclick = async () => {
  const img = $('#donate img'), filename = 'vtuber-maker-donate-qr.jpg', hold = () => app.status('บันทึกเองไม่ได้ในหน้านี้ กดค้างที่รูป QR แล้วเลือกบันทึกรูป หรือแคปหน้าจอ', 7000);
  if (!window.claude?.use) return void app.el('a', { href: img.src, download: filename }).click();
  try {
    const dl = await Promise.race([window.claude.use('downloads'), new Promise((ok) => setTimeout(ok, 4000))]);
    if (!dl) return hold();
    await dl.save({ filename, data: await (await fetch(img.src)).blob() });
  } catch { hold(); }
};
})();
