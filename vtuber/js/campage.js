'use strict';
// หน้ากล้องบนมือถือ (เต็มจอ) ใช้ร่วมกันทั้งรุ่น claude.ai และรุ่นเว็บทั่วไป ต่างกันแค่วิธีเชื่อม
// via = { target(): ชื่อเครื่องที่เจอ หรือ '', linked(), busy(), link(): Promise, stop(), late: ข้อความเมื่อหาไม่เจอ }
(() => {
const VT = window.VT, app = VT.app, $ = (s) => document.querySelector(s);
VT.camPage = (via) => {
  const page = $('#camPage'), line = page.querySelector('p'), start = page.querySelector('.go');
  let going = false, linking = false, openedAt = 0;
  const camOn = () => $('#camBtn').textContent === 'ปิดกล้อง';
  const keep = (v) => { try { if (v) sessionStorage.setItem('cam-go', Date.now()); else sessionStorage.removeItem('cam-go'); } catch { /* ไม่จำก็ได้ */ } };
  function draw() {
    if (page.hidden) return;
    const on = camOn(), name = via.target(), live = via.linked() && on;
    page.classList.toggle('live', live);
    start.hidden = going && on;
    const text = live ? `● กำลังส่งสีหน้าไป${name || 'อีกเครื่อง'} · วางมือถือให้เห็นหน้าได้เลย`
      : !name && Date.now() - openedAt > 8000 ? via.late
      : on ? 'กล้องพร้อมแล้ว กำลังเชื่อมกับอีกเครื่อง…'
      : name ? `เจอ${name}ที่รออยู่แล้ว กดเริ่มกล้องได้เลย` : 'กำลังหาเครื่องที่แสดงตัวละคร…';
    if (line.textContent !== text) line.textContent = text;
  }
  async function link() {
    if (!going || linking || via.busy() || !via.target() || !camOn()) return;
    linking = true;
    try { await via.link(); } finally { linking = false; draw(); }
  }
  // เปิดกล้องก่อน แล้วเชื่อมทันทีที่เจออีกเครื่อง (ลำดับไหนมาก่อนก็ได้)
  function go() {
    going = true; keep(true);
    draw();
    if (!camOn()) $('#camBtn').click();
    link();
  }
  const self = {
    left: false,
    draw,
    open() {
      if (!page.hidden) return;
      self.left = false;
      document.body.classList.remove('clean');
      document.body.classList.add('campage');
      app.camOnly = true;
      page.hidden = false;
      openedAt = Date.now();
      $('#tabs [data-tab=live]').click();
      if (!$('#showCam').checked) $('#showCam').click();
      draw();
      // กดเริ่มไปแล้วแต่หน้าโหลดใหม่ตอนขอใช้กล้อง: ทำต่อให้เลย
      let at = 0;
      try { at = +sessionStorage.getItem('cam-go') || 0; } catch { /* เริ่มใหม่ */ }
      if (Date.now() - at < 120000) go();
    },
    close() {
      self.left = true; going = false; keep(false);
      page.hidden = true;
      app.camOnly = false;
      document.body.classList.remove('campage');
      if (location.hash.startsWith('#camera')) history.replaceState(null, '', location.pathname + location.search);
      via.stop();
      if (camOn()) $('#camBtn').click();
    },
  };
  start.onclick = go;
  page.querySelector('.leave').onclick = self.close;
  setInterval(() => { if (!page.hidden) { link(); draw(); } }, 500);
  return self;
};
})();
