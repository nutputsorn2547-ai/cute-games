'use strict';
// ตัวช่วยครั้งแรก: พาทำทีละขั้น ตั้งแต่ใส่ PSD จนถึงไลฟ์ อยู่บนสุดของแถบเมนู ไม่บังตัวละคร
(() => {
const VT = window.VT, app = VT.app, el = app.el, $ = (s) => document.querySelector(s), aside = $('aside');
const KEY = 'vtm-coach', box = el('section', { id: 'coach', hidden: true });
box.setAttribute('aria-label', 'ตัวช่วยเริ่มต้นใช้งาน');
aside.prepend(box);
const keep = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* จำได้แค่รอบนี้ */ } };
let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* เริ่มใหม่ */ }
let on = false, step = 0, sample = false, from = null, shown = '', ring = null, faced = false, kept = false, copied = false;

const tab = (name) => { if (app.tab !== name) $(`#tabs [data-tab="${name}"]`).click(); };
const seg = (name, group) => { tab('live'); VT.segments.open(name, group); };
const camOn = () => app.camOn || VT.phone?.active;
const PSD = () => !!app.model && !app.model.settings.example;
const MOUTH = /^(mouth_|mp_)/;
const STEPS = [
  { name: 'เลือกตัวละคร', enter: () => tab('import'), target: () => $('.drop'), view() {
    if (PSD()) return ['ตัวละครของคุณเปิดอยู่แล้ว', 'ใช้ตัวนี้ทำต่อ หรือเลือกไฟล์ PSD ใหม่ก็ได้', [['ใช้ตัวนี้', () => go(1), 1], ['เลือกไฟล์ PSD', pickFile]]];
    return ['มีไฟล์ PSD แยกเลเยอร์ไหม', 'ถ้ายังไม่มี ลองเล่นกับตัวอย่างให้เห็นภาพก่อนได้', [['มี เลือกไฟล์ PSD', pickFile, 1], ['ลองตัวอย่างก่อน', () => { sample = true; go(2); }], ['ต้องวาดอะไรบ้าง', () => VT.guide.open('start'), 2]]];
  } },
  { name: 'เช็กชิ้นส่วน', enter: () => { tab('parts'); VT.tray?.see('list'); }, target: () => $('#partFilter'), view() {
    const L = app.model?.layers || [], none = L.filter((l) => l.part === 'other').length, has = (re) => L.some((l) => re.test(l.part)), ready = app.model?.settings.ready?.on;
    const lack = [['ใบหน้า', /^face$/], ['ตาขาว', /^eyewhite$/], ['ตาดำ', /^iris$/], ['ขนตา', /^(lash|lid_upper)$/], ['ผมหน้า', /^hair_front$/]].filter(([, re]) => !has(re)).map(([t]) => t), dumb = !has(MOUTH) && !ready;
    const say = [none ? `มี ${none} ชิ้นที่โปรแกรมไม่รู้ว่าเป็นส่วนไหน เลือกชนิดให้ในรายการ` : 'โปรแกรมรู้จักทุกชิ้นแล้ว ลองดูว่าถูกไหม', lack.length && `ยังไม่มี: ${lack.join(' ')}`, dumb && 'ไม่ได้วาดปาก ใช้ปากสำเร็จรูปได้'].filter(Boolean).join(' · ');
    return [none || lack.length || dumb ? 'มีชิ้นที่ต้องดูนิดหน่อย' : 'ชิ้นส่วนครบแล้ว', say, [...(none ? [['ดูชิ้นที่ยังไม่กำหนด', () => { tab('parts'); VT.partFilter.only('none'); }, 1]] : []), ...(dumb ? [['ใช้ปากสำเร็จรูป', () => seg('tune', 'mouthGroup')]] : []), ['ถัดไป', () => go(2), none ? 0 : 1]]];
  } },
  { name: 'ลองขยับ', enter: () => seg('play'), target: () => $('#expr'), view: () => ['ลองขยับก่อนเปิดกล้อง', 'กดสีหน้าแต่ละแบบ หรือให้โปรแกรมหันหัวให้ดู', [['หันหัวให้ดู', () => app.demo('x')], ['ถัดไป', () => go(3), 1], ['ขยับแปลก ๆ', () => VT.guide.open('fix'), 2]]] },
  { name: 'เปิดกล้อง', enter: () => seg('play'), target: () => (camOn() && !faced ? $('#calBtn') : $('#camBtn')), view() {
    const skip = ['ไม่มีกล้อง ข้ามไป', () => go(4), 2];
    if (!camOn()) return ['ให้ตัวละครขยับตามหน้าคุณ', 'กดเปิดกล้อง แล้วกดอนุญาต ภาพหน้าใช้ในเครื่องนี้ ไม่ได้อัปโหลด', [['เปิดกล้อง', () => $('#camBtn').click(), 1], ['ใช้มือถือเป็นกล้อง', () => { seg('play'); $('#qrBtn').click(); $('#qrBtn').scrollIntoView({ block: 'center' }); }], skip]];
    if (faced) return ['ตั้งหน้าตรงแล้ว', 'ลองหัน ยิ้ม อ้าปาก ถ้าเปิดไมค์ด้วย ปากจะขยับตามเสียง', [['ตั้งใหม่', cal], ['ถัดไป', () => go(4), 1]]];
    if (!app.faceRaw()) return ['กำลังหาหน้าของคุณ', 'ครั้งแรกรอโหลดสักครู่ ให้เห็นหน้าเต็มและมีแสงพอ', [skip]];
    return ['เห็นหน้าแล้ว', 'นั่งท่าที่จะไลฟ์ มองตรง ทำหน้านิ่ง แล้วกดปุ่มนี้', [['ตั้งหน้าตรง', cal, 1], ['ข้าม', () => go(4), 2]]];
  } },
  { name: 'เก็บงาน', enter: () => seg('play'), target: () => $('#saveBtn'), view: () => [kept && copied ? 'เก็บงานครบแล้ว' : 'เก็บงานไว้ก่อน', 'เซฟไว้ในโปรแกรมเพื่อสลับตัว และสำรองเป็นไฟล์กันหาย', [[kept ? '✓ เซฟแล้ว' : 'เซฟตัวละคร', async () => { await VT.library.saveCurrent(); kept = true; paint(); }, kept ? 0 : 1], [copied ? '✓ สำรองแล้ว' : 'สำรองเป็นไฟล์', () => VT.backup.save(), kept && !copied ? 1 : 0], ['ถัดไป', () => go(5), kept && copied ? 1 : 2]]] },
  { name: 'ไลฟ์', enter: () => seg('record'), target: () => null, view: () => ['พร้อมไลฟ์แล้ว เลือกวิธีที่ใช้', 'ไลฟ์บนคอมใช้ OBS พื้นใส ถ้าจับหน้าจอเองใช้โหมดสตรีม', [['ส่งไป OBS', () => seg('record', 'obsGroup')], ['อัดคลิปลองดู', () => seg('record', 'capGroup')], ['โหมดสตรีม', () => { finish(); $('#cleanBtn').click(); }], ['เสร็จแล้ว', finish, 1]]] },
];
const pickFile = () => { tab('import'); $('#psdFile').click(); };
function cal() { $('#calBtn').click(); faced = true; paint(); }
function go(i) {
  step = i; from = app.model; keep({ step, sample });
  STEPS[i].enter(); aside.scrollTop = 0; paint(true);
}
function start(i = 0) { on = true; faced = kept = copied = false; sample = i > 0 && !!saved?.sample; box.hidden = false; go(i); }
function stop() { on = false; box.hidden = true; shown = ''; mark(null); keep({ done: true }); }
function finish() { stop(); app.status('เรียบร้อย เปิดตัวช่วยอีกครั้งได้ที่แท็บนำเข้า', 5000); }
function mark(t) { if (ring === t) return; ring?.classList.remove('coach-ring'); ring = t; ring?.classList.add('coach-ring'); }
function paint(move) {
  if (!on) return;
  const s = STEPS[step], [title, text, acts] = s.view(), key = JSON.stringify([step, title, text, acts.map((a) => [a[0], a[2]])]);
  const t = s.target(); mark(t && t.offsetParent ? t : null);
  if (key === shown) return;
  const focus = box.contains(document.activeElement); shown = key;
  const shut = el('button', { type: 'button', className: 'shut', textContent: '✕', onclick: stop, title: 'ปิดตัวช่วย' }); shut.setAttribute('aria-label', 'ปิดตัวช่วย');
  const dots = el('ol', {}, ...STEPS.map((x, i) => { const skip = i === 1 && sample, b = el('button', { type: 'button', title: x.name, disabled: skip, className: i === step ? 'on' : i < step ? 'past' : '', onclick: () => go(i) }); b.setAttribute('aria-label', `ขั้น ${i + 1} ${x.name}`); if (i === step) b.setAttribute('aria-current', 'step'); return el('li', {}, b); }));
  box.replaceChildren(el('div', { className: 'top' }, el('span', { textContent: `ขั้น ${step + 1}/${STEPS.length} ${s.name}` }), dots, shut),
    el('strong', { textContent: title }), el('p', { textContent: text }),
    el('div', { className: 'acts' }, ...acts.map(([label, run, kind]) => el('button', { type: 'button', textContent: label, className: kind === 1 ? 'primary' : kind === 2 ? 'plain' : '', onclick: run }))));
  if (focus && !move) box.querySelector('.acts button')?.focus({ preventScroll: true });
}
new ResizeObserver(() => aside.style.setProperty('--coach', box.hidden ? '0px' : `${box.offsetHeight}px`)).observe(box);
window.addEventListener('vt-backup', () => { copied = true; paint(); });
// ดูความคืบหน้าเอง: ใส่ PSD แล้วไปขั้นต่อไปให้ กล้องติดแล้วเปลี่ยนคำบอก
setInterval(() => {
  if (!on || document.hidden) return;
  if (step === 0 && app.model && app.model !== from) { if (PSD()) { sample = false; return go(1); } from = app.model; }
  if (!camOn()) faced = false;
  paint();
}, 400);

VT.coach = { start, stop, get on() { return on; }, get step() { return step; } };
$('#coachBtn').onclick = () => start(0);
// เปิดเว็บครั้งแรก หรือทำค้างไว้: ขึ้นให้เลย · คนที่เคยใช้อยู่แล้วไม่กวน
const guest = VT.obsPage || /^#(camera|room-)/.test(location.hash) || document.body.classList.contains('campage');
if (!guest && (saved ? !saved.done : VT.firstVisit)) {
  const wait = setInterval(() => { if (document.body.classList.contains('campage')) return clearInterval(wait); if (!app.model) return; clearInterval(wait); start(clampStep(saved?.step)); }, 150);
}
function clampStep(n) { return Number.isInteger(n) && n >= 0 && n < STEPS.length ? n : 0; }
})();
