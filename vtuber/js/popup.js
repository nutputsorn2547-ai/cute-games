'use strict';
// ป๊อปอัปกลางจอ ทีละอัน · ไม่ขึ้นทับตอนไลฟ์ เปิดกล้อง ต่อห้อง หรือมีหน้าต่างอื่นเปิดอยู่
(() => {
const VT = window.VT, app = VT.app, el = app.el, $ = (s) => document.querySelector(s), box = $('#pop'), queue = [];
const keep = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* จำได้แค่รอบนี้ */ } } };
const quiet = () => VT.obsPage || app.camOnly || /^#(room|camera|obs)/.test(location.hash);
const busy = () => quiet() || document.hidden || document.body.classList.contains('clean') || app.camOn || VT.phone?.active || VT.mic?.on || app.tab === 'paint' || !$('#coach')?.hidden && !!$('#coach')?.offsetParent
  || ['#chars', '#find', '#guide', '#donate', '#capShow'].some((s) => { const n = $(s); return n && !n.hidden; });
let now = null, back = null;
function close() { if (!now) return; box.hidden = true; now = null; if (back?.isConnected) back.focus({ preventScroll: true }); }
function show(p) {
  now = p; back = document.activeElement;
  const title = el('h2', { id: 'popTitle', textContent: p.title });
  box.setAttribute('aria-labelledby', 'popTitle');
  box.replaceChildren(el('div', { className: 'box' },
    el('button', { type: 'button', className: 'shut', textContent: '✕', title: 'ปิด', onclick: close }),
    el('img', { src: 'img/app-192.png', alt: '', width: 64, height: 64 }), title, ...p.body,
    el('div', { className: 'acts' }, ...p.acts.map(([text, run, kind]) => el('button', { type: 'button', textContent: text, className: kind || '', onclick: () => { close(); run?.(); } })))));
  box.hidden = false;
  box.querySelector('.primary')?.focus({ preventScroll: true });
  p.shown?.();
}
setInterval(() => { if (!now && queue.length && !busy()) { const p = queue.shift(); if (!p.still || p.still()) show(p); } }, 700);
box.onclick = (e) => { if (e.target === box) close(); };
box.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Escape') return close();
  if (e.key !== 'Tab') return;
  const L = [...box.querySelectorAll('button')], i = L.indexOf(document.activeElement);
  if (e.shiftKey ? i <= 0 : i === L.length - 1) { e.preventDefault(); L.at(e.shiftKey ? -1 : 0).focus(); }
});
VT.popup = { add(p) { if (!quiet()) { queue.push(p); queue.sort((a, b) => (a.rank || 0) - (b.rank || 0)); } }, close, keep, get now() { return now; } };

// นับการเข้าเว็บ: รีเฟรชไม่นับ เปิดแท็บใหม่หรือกลับมาหลังห่างไปครึ่งชั่วโมงนับเป็นครั้งใหม่
let fresh = true;
try { const t = +sessionStorage.getItem('vtm-here'); fresh = !t || Date.now() - t > 18e5; sessionStorage.setItem('vtm-here', Date.now()); addEventListener('pagehide', () => sessionStorage.setItem('vtm-here', Date.now())); } catch { /* นับทุกครั้ง */ }
const visits = (+keep.get('vtm-visits') || 0) + (fresh && !quiet() ? 1 : 0);
if (fresh && !quiet()) keep.set('vtm-visits', visits);
VT.visit = { count: visits, fresh };

/* ---------- มีอะไรใหม่ ---------- */
// เพิ่มรายการบนสุดเมื่ออัปเดตเรื่องที่ผู้ใช้ควรรู้ ทุกคนที่เคยใช้จะเห็นหนึ่งครั้ง
const NEWS = [
  { id: 16, day: '2 ม.ค. 2570', items: ['มือพิมพ์คีย์บอร์ด: เป็นแป้นไทย-อังกฤษ มีแป้นเลข นิ้วไปกดปุ่มจริง และขยับแม้กดนอกเว็บ ทั้งคีย์บอร์ดและจอย (Windows ต้องโหลดตัวช่วยรุ่นใหม่)', 'ปรับทรงเอง: เลือกหลายชิ้นแล้วดัดไปพร้อมกันได้ ที่แท็บ ฟิสิก', 'เลือกไม่ใช้ลิ้นได้ ที่ ใช้งาน > เล่น > ลิ้น'] },
  { id: 14, day: '2 ม.ค. 2570', items: ['เซฟตัวละครที่แก้แล้วเป็น PSD แยกเลเยอร์ได้ ปุ่มอยู่ท้ายแท็บ เลเยอร์ กับ วาด และในหน้า เลือกตัวละคร'] },
  { id: 13, day: '2 ม.ค. 2570', items: ['มือถือจอยเกม และมือพิมพ์คีย์บอร์ด ขยับตามที่กดจริง ปรับสีจอย สีผิว สีเล็บ ความยาวเล็บได้ ที่ ใช้งาน > แต่งตัว > ของตกแต่ง > มือ', 'เส้นกระดูก: กดเลือกได้ว่าเลเยอร์ไหนคือแขนหรือขา และโบกมือแล้วไม่ดึงตัวเสื้อ'] },
  { id: 12, day: '2 ม.ค. 2570', items: ['เส้นกระดูก: ลากเส้นบนขาหรือแขน ให้งอเฉพาะตรงข้อ ไม่ส่ายเอง เปิดที่แท็บ ฟิสิก'] },
  { id: 11, day: '2 ม.ค. 2570', items: ['ห้องคุยกับเพื่อน ชวนได้ 4 คนแล้ว (รวมคุณเป็น 5) เปิดที่ ใช้งาน > เล่น > ห้องคุยกับเพื่อน', 'จอกว้าง: แยกไอคอนและเครื่องมือเป็นอีกแถบ ไม่ต้องเลื่อนยาว กดปุ่มสองช่องใต้ภาพเพื่อรวมกลับได้', 'คู่มือมีภาพเคลื่อนไหวแล้ว', 'เลือกได้ว่าใช้ปากสำเร็จรูป แบบภาพ หรือแบบแยกส่วน และจัดตำแหน่งปากตอนปิดได้ ที่ ใช้งาน > ปรับ > ปาก'] },
  { id: 6, day: '2 ม.ค. 2570', items: ['ลิงก์สำหรับ OBS ส่งเสียงไมค์ไปด้วยได้แล้ว เปิดที่ ใช้งาน > บันทึก > ส่งไป OBS'] },
  { id: 5, day: '2 ม.ค. 2570', items: ['จำเสียงฉัน: บ้านมีคนพูดเยอะ ปากก็ขยับเฉพาะตอนคุณพูด เปิดที่ ใช้งาน > เล่น > ตั้งค่าไมค์'] },
  { id: 4, day: '2 ม.ค. 2570', items: ['มองตามเมาส์ทั้งเครื่อง แม้เมาส์อยู่นอกหน้าเว็บ (Windows และ Mac ที่เว็บหลัก) เปิดที่ ใช้งาน > ปรับ > เมาส์'] },
  { id: 3, day: '2 ม.ค. 2570', items: ['ฉากไลฟ์: เซฟชุด แสง พื้นหลัง มุมกล้อง แล้วสลับด้วยปุ่มเดียว', 'ค้นหาเมนู: กดแว่นขยายด้านบน พิมพ์สิ่งที่หา', 'ติดตั้งเป็นแอป และใช้ต่อได้ตอนเน็ตหลุด', 'จอมือถือโล่งขึ้น และจำค่ากล้องให้แล้ว'] },
];
const seen = +keep.get('vtm-news') || 0, latest = NEWS[0].id;
if (VT.firstVisit || (!seen && visits <= 1 && !keep.get('vtm-current'))) keep.set('vtm-news', latest); // คนเพิ่งเข้าครั้งแรก ไม่มีของเก่าให้เทียบ
else if (seen < latest) {
  const list = NEWS.filter((n) => n.id > seen).slice(0, 2);
  VT.popup.add({ rank: 1, title: 'มีอะไรใหม่', shown: () => keep.set('vtm-news', latest), body: list.flatMap((n) => [el('p', { className: 'day', textContent: `อัปเดต ${n.day}` }), el('ul', {}, ...n.items.map((t) => el('li', { textContent: t })))]), acts: [['เริ่มใช้เลย', null, 'primary']] });
}

/* ---------- เปิดค้างไว้ แล้วเว็บมีรุ่นใหม่ ---------- */
const build = document.querySelector('meta[name="build"]')?.content;
if (build && !quiet()) {
  let told = '', last = Date.now();
  const look = async () => {
    last = Date.now();
    try {
      const r = await fetch(`index.html?look=${last}`, { cache: 'no-store' }), next = r.ok && /name="build" content="(\w+)"/.exec(await r.text())?.[1];
      if (!next || next === build || next === told) return;
      told = next;
      VT.popup.add({ rank: 0, title: 'มีรุ่นใหม่แล้ว', body: [el('p', { textContent: 'โหลดหน้าใหม่เพื่อใช้รุ่นล่าสุด งานที่ทำอยู่จะเซฟให้ก่อน' })], acts: [['ไว้ก่อน'], ['โหลดใหม่', async () => { try { await app.saveNow(true); } catch (err) { console.error(err); return app.status('เซฟงานไม่สำเร็จ จึงยังไม่โหลดใหม่ ลองส่งออกไฟล์เก็บไว้ก่อน', 8000); } location.reload(); }, 'primary']] });
    } catch { /* ไม่มีเน็ต ไว้ดูรอบหน้า */ }
  };
  setInterval(() => { if (!document.hidden && Date.now() - last > 9e5) look(); }, 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 3e5) look(); });
  VT.popup.look = look;
}
})();
