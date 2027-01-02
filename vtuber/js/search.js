'use strict';
// ค้นหาเมนู: รวมหัวข้อ ปุ่ม และแถบเลื่อนทุกแท็บจากหน้าจริง เลือกแล้วพาไปถึงที่และกะพริบให้เห็น
(() => {
const VT = window.VT, app = VT.app, el = app.el, $ = (s) => document.querySelector(s), dlg = $('#find'), opener = $('#findBtn');
// คำที่คนมักพิมพ์ ต่างจากคำบนปุ่ม
const SAME = { bg: 'พื้นหลัง', background: 'พื้นหลัง', 'ฉากหลัง': 'พื้นหลัง', 'กรีนสกรีน': 'พื้นใส', mic: 'ไมค์', microphone: 'ไมค์', 'เสียง': 'ไมค์', camera: 'กล้อง', webcam: 'กล้อง', hair: 'ผม', light: 'แสง', mouth: 'ปาก', eye: 'ตา', iris: 'ตาดำ', tongue: 'ลิ้น', hat: 'หมวก', glasses: 'แว่น', 'แว่นตา': 'แว่น', record: 'อัดคลิป', video: 'อัดคลิป', 'วิดีโอ': 'อัดคลิป', photo: 'ถ่ายรูป', 'แคปจอ': 'ถ่ายรูป', physics: 'ฟิสิก', 'ฟิสิกส์': 'ฟิสิก', save: 'เซฟ', 'บันทึก': 'เซฟ', backup: 'สำรอง', emote: 'อีโมท', 'อีโมจิ': 'อีโมท', fang: 'เขี้ยว', wing: 'ปีก', arm: 'แขน', 'มือ': 'แขน', friend: 'เพื่อน', 'ห้อง': 'เพื่อน', room: 'เพื่อน', obs: 'OBS', qr: 'QR', 'กระพริบตา': 'กระพริบ', 'กะพริบ': 'กระพริบ', layer: 'เลเยอร์', scene: 'ฉาก', 'เสื้อ': 'ชุด', 'เสื้อผ้า': 'ชุด', 'แลค': 'ความลื่น', 'กระตุก': 'ความลื่น', lag: 'ความลื่น', fps: 'ความลื่น' };
const TRY = ['ลิ้น', 'แสง', 'เขี้ยว', 'พื้นหลัง', 'ไมค์', 'OBS', 'ฉากไลฟ์', 'ปากแมว'];
const clean = (t) => t.replace(/[⠿✓✕↔↕●]/g, '').replace(/\s+/g, ' ').trim(), norm = (t) => t.toLowerCase().replace(/[\s\-–—·:()/“”"']/g, '');
let index = [], picked = 0, shown = [];

const textOf = (n) => { const c = n.cloneNode(true); c.querySelectorAll('kbd, select, input, svg, img, canvas').forEach((x) => x.remove()); return clean(c.textContent); };
function build() {
  index = [];
  const seen = new Set();
  const put = (node, text, path, go, weight) => { if (text.length < 2 || text.length > 64) return; const id = `${path}|${text}`; if (seen.has(id)) return; seen.add(id); index.push({ node, text, path, go, weight, key: norm(text), full: norm(`${text} ${path}`) }); };
  for (const b of document.querySelectorAll('header .tools button')) if (b !== opener) put(b, clean(b.textContent) || b.title, 'แถบบน', null, 3);
  for (const [text, run] of [['สำรองทุกตัวละครเป็นไฟล์', () => VT.library.open()], ['กู้คืนงานจากไฟล์สำรอง', () => VT.library.open()], ['ส่งออกไฟล์ตัวละคร (.vtm)', () => VT.library.open()], ['เซฟเป็น PSD แยกเลเยอร์', () => VT.savePSD()], ['สีพื้นหลัง เขียว น้ำเงิน พื้นใส', () => ($('#bgOne').offsetParent ? $('#bgOne') : $('#dock')).classList.add('found')]]) index.push({ run, text, path: text.startsWith('สี') ? 'แถบใต้ตัวละคร' : 'เลือกตัวละคร', weight: 1, key: norm(text), full: norm(text) });
  for (const panel of document.querySelectorAll('aside .panel')) {
    const tab = panel.dataset.panel, tabName = clean($(`nav [data-tab="${tab}"] span`)?.textContent || '');
    for (const n of panel.querySelectorAll('h2, h3, summary, legend, .lead, button, label')) {
      if (n.closest('#layerList, #assignList, #palette, #palKinds, #segs, #missing, .next, .paint-layers, .wears:not(.lights), .swatches, .layer, .shows, .emote, #coach') || n.classList.contains('next')) continue;
      let hide = false; for (let p = n; p && p !== panel; p = p.parentElement) if (p.hidden) { hide = true; break; }
      if (hide) continue;
      const group = n.closest('details.group'), seg = n.closest('.seg'), head = group?.querySelector('summary');
      const path = [tabName, seg && clean($(`#segs [data-seg="${seg.dataset.seg}"]`)?.textContent || ''), head && head !== n && textOf(head)].filter(Boolean).join(' › ');
      put(n, textOf(n), path, { tab, seg: seg?.dataset.seg }, /^(H2|H3|SUMMARY|LEGEND)$/.test(n.tagName) ? 0 : n.tagName === 'BUTTON' ? 1 : 2);
    }
  }
}
function match(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const it of index) {
    let score = it.weight * 3;
    const all = words.every((w) => {
      const a = norm(w), b = SAME[w] && norm(SAME[w]); let best = 99;
      for (const k of [a, b]) if (k) { const i = it.key.indexOf(k); if (i >= 0) best = Math.min(best, i ? 4 : 0); else if (it.full.includes(k)) best = Math.min(best, 14); }
      score += best; return best < 99;
    });
    if (all) out.push([score + it.text.length * 0.08, it]);
  }
  return out.sort((x, y) => x[0] - y[0]).slice(0, 14).map((x) => x[1]);
}
function visit(it) {
  close();
  if (it.run) { it.run(); setTimeout(() => document.querySelectorAll('#dock.found, #bgOne.found').forEach((n) => n.classList.remove('found')), 2600); return; }
  if (it.go) {
    if (app.tab !== it.go.tab) $(`nav [data-tab="${it.go.tab}"]`).click();
    if (it.go.seg) VT.segments.open(it.go.seg);
  }
  const arrive = () => {
    // แผงบางอันวาดใหม่ตอนเปลี่ยนแท็บ: หาตัวใหม่จากข้อความเดิม
    let n = it.node;
    if (!n.isConnected) { const scope = it.go && $(`aside .panel[data-panel="${it.go.tab}"]`); n = scope && [...scope.querySelectorAll(n.tagName)].find((x) => textOf(x) === it.text); }
    if (!n) return;
    for (let p = n.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    if (n.tagName === 'SUMMARY') n.parentElement.open = true;
    n.scrollIntoView({ block: 'center' });
    n.classList.remove('found'); void n.offsetWidth; n.classList.add('found');
    setTimeout(() => n.classList.remove('found'), 2600);
    const focus = n.matches('label') ? n.querySelector('input, select') : n; focus?.focus?.({ preventScroll: true });
  };
  requestAnimationFrame(() => setTimeout(arrive, 60));
}
const input = el('input', { type: 'search', placeholder: 'หาอะไรอยู่ เช่น ลิ้น แสง ไมค์', autocomplete: 'off', enterKeyHint: 'go' }), results = el('div', { className: 'hits', role: 'listbox' });
input.setAttribute('aria-label', 'ค้นหาเมนู');
function draw() {
  shown = match(input.value.trim()); picked = Math.min(picked, Math.max(0, shown.length - 1));
  if (!input.value.trim()) { results.replaceChildren(el('div', { className: 'chips' }, ...TRY.map((t) => el('button', { type: 'button', textContent: t, onclick: () => { input.value = t; picked = 0; draw(); input.focus(); } })))); return; }
  results.replaceChildren(...(shown.length ? shown.map((it, i) => { const b = el('button', { type: 'button', className: i === picked ? 'on' : '', onclick: () => visit(it) }, el('strong', { textContent: it.text }), el('small', { textContent: it.path })); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === picked); return b; }) : [el('p', { className: 'hint', textContent: 'ไม่เจอเมนูนี้ ลองคำสั้นลง หรือดูในคู่มือ' })]));
  results.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
function open() { if (VT.obsPage || app.camOnly) return; build(); input.value = ''; picked = 0; dlg.hidden = false; draw(); input.focus(); }
function close() { if (dlg.hidden) return; dlg.hidden = true; opener.focus({ preventScroll: true }); }
input.oninput = () => { picked = 0; draw(); };
dlg.replaceChildren(el('div', { className: 'box' }, el('div', { className: 'row' }, input, el('button', { type: 'button', textContent: 'ปิด', onclick: close })), results));
dlg.addEventListener('keydown', (e) => {
  e.stopPropagation(); // ไม่ให้ตัวอักษรไปโดนคีย์ลัด
  if (e.key === 'Escape') close();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) { picked = (picked + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; draw(); } }
  else if (e.key === 'Enter' && e.target === input && shown[picked] && !e.isComposing) { e.preventDefault(); visit(shown[picked]); }
});
dlg.onclick = (e) => { if (e.target === dlg) close(); };
opener.onclick = open;
window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); e.stopImmediatePropagation(); dlg.hidden ? open() : close(); } }, true);
VT.search = { open, match(q) { build(); return match(q); }, visit };
})();
