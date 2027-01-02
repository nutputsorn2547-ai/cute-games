'use strict';
(() => {
const VT = window.VT;
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// เปิดจาก OBS: เหลือแต่ตัวละครบนพื้นใส
VT.obsPage = /^#obs-([a-z0-9]{16})$/.exec(location.hash)?.[1] || null;
if (VT.obsPage) document.body.classList.add('obs', 'clean');
const stage = $('#stage'), canvas = $('#view');
const renderer = new VT.Renderer(canvas);
const tracker = new VT.Tracker($('#cam'));
let model = null, rig = null, tab = 'import', highlight = null, view = { scale: 1, x: 0, y: 0 };
let saveTimer = 0, neutral = null, needNeutral = false;
const params = VT.neutralParams();
const manual = { eyeR: 1, pose: 'stand', arms: {}, lean: 0, brow: 0, x: 0, y: 0, z: 0, open: 0, eye: 1, expr: 'normal', mouse: null };

function status(text, ms = 4000) {
  const s = $('#status');
  s.textContent = text;
  s.classList.toggle('show', !!text);
  clearTimeout(status.t);
  if (text && ms) status.t = setTimeout(() => s.classList.remove('show'), ms);
}
// คำแนะนำที่ไม่ด่วน: รอให้ข้อความที่ค้างอยู่หายไปก่อน ไม่ทับเรื่องสำคัญ เช่น เปิดไฟล์ไม่ได้
function later(text, ms = 6000, tries = 120) {
  if (!$('#status').classList.contains('show') && !document.hidden) status(text, ms);
  else if (tries > 0) setTimeout(() => later(text, ms, tries - 1), 1000);
}
const finger = matchMedia('(pointer: coarse)').matches; // จอสัมผัสเป็นหลัก: ใช้คำว่าแตะ/นิ้ว
// ข้อผิดพลาดจากเบราว์เซอร์หรือตัวอ่านไฟล์เป็นอังกฤษ แปลให้รู้ว่าต้องทำอะไรต่อ
function plain(err) {
  const m = String(err?.message || err || '');
  if (/[\u0e01-\u0e5b]/.test(m)) return m;
  if (/color mode|bit depth|bitsPerChannel|16.?bit|32.?bit|cmyk/i.test(m)) return 'ไฟล์ไม่ใช่ RGB 8 บิต ตั้งโหมดสีเป็น RGB 8 บิตแล้วเซฟใหม่';
  if (/json|unexpected|expected/i.test(m)) return 'ไฟล์เสียหรือโหลดมาไม่ครบ ลองส่งออกหรือดาวน์โหลดไฟล์ใหม่';
  if (/psd|signature|offset|bounds|array length|version/i.test(m)) return 'ไฟล์ PSD เสียหรือไม่ครบ ลองเซฟเป็น PSD ใหม่จากโปรแกรมวาด';
  if (/memory|allocat/i.test(m)) return 'ไฟล์ใหญ่เกินที่เครื่องนี้รับไหว ลองย่อภาพแล้วเซฟใหม่';
  if (/fetch|import|network|load failed|script/i.test(m)) return 'โหลดไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง';
  return 'เกิดข้อผิดพลาด ลองอีกครั้ง หรือโหลดหน้าใหม่';
}
function camError(err) {
  return { NotAllowedError: 'ยังไม่ได้อนุญาตให้ใช้กล้อง กรุณาอนุญาตในเบราว์เซอร์', NotFoundError: 'ไม่พบกล้องในเครื่องนี้ ใช้มือถือเป็นกล้องแทนได้ (QR)', OverconstrainedError: 'ไม่พบกล้องที่เลือกไว้ ลองเลือกกล้องอื่น', NotReadableError: 'กล้องถูกโปรแกรมอื่นใช้อยู่ ปิดโปรแกรมนั้นแล้วลองใหม่' }[err?.name] || 'เปิดกล้องไม่ได้: ' + plain(err);
}

// ที่เก็บของโมเดลแต่ละตัว และจำว่าเปิดตัวไหนอยู่
// settings.example: true = มะลิ, 'firefly' = หิ่งห้อย · งานที่แก้กับตัวเริ่มต้นเก็บแยกกันทีละตัว
const exampleKey = (id) => (id === 'firefly' ? 'example-firefly' : 'example-mine');
const keyOf = (m) => (m.charId ? `char:${m.charId}` : m.settings.example ? exampleKey(m.settings.example) : 'last');
function remember(m) {
  try { localStorage.setItem('vtm-current', keyOf(m)); } catch { /* จำไม่ได้ก็ยังใช้ได้ */ }
}

const hooks = { change: new Set(), frame: new Set(), target: new Set() }; // โมดูลอื่นมาเกาะ: งานเปลี่ยน / วาดเสร็จหนึ่งเฟรม / ก่อนคิดท่า
function changed() {
  if (VT.obsPage) return;
  for (const f of hooks.change) f();
  VT.history?.mark();
  clearTimeout(saveTimer);
  const target = model;
  if (!target?.layers.length) return; // ห้ามเซฟโมเดลว่างทับของเดิม
  saveTimer = setTimeout(() => { saveTimer = 0; VT.store.save(target, keyOf(target)).then(() => { if (target === model) remember(target); }).catch(() => status('บันทึกอัตโนมัติไม่สำเร็จ พื้นที่อาจเต็ม กรุณาสำรองเป็นไฟล์ที่ "เลือกตัวละคร"', 8000)); }, 900);
}
// เซฟทันทีโดยไม่รอ: ก่อนสำรอง และตอนสลับไปแอปอื่นหรือปิดหน้า
async function saveNow(force) {
  if (!model?.layers.length || VT.obsPage || (!saveTimer && !force)) return;
  clearTimeout(saveTimer); saveTimer = 0;
  const m = model; await VT.store.save(m, keyOf(m)); if (m === model) remember(m);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow().catch(() => {}); });
window.addEventListener('pagehide', () => saveNow().catch(() => {}));

let cost = 0, waiting = false;
function rebuild() {
  const t = performance.now();
  renderer.release();
  rig = new VT.Rig(model);
  renderer.sweep(rig.items);
  cost = performance.now() - t;
}
// ระหว่างลาก: สร้างริกใหม่เท่าที่เครื่องไหว ภาพจะได้ไม่ค้าง
function rebuildSoon() {
  if (waiting) return;
  waiting = true;
  setTimeout(() => requestAnimationFrame(() => { waiting = false; if (model) rebuild(); }), cost > 8 ? Math.min(200, cost * 1.5) : 0);
}

function setModel(m, goto = 'layers', save = true) {
  model = m;
  seenOnce = false; blankFor = 0;
  restart();
  keepInSight();
  rebuild();
  $('#empty').hidden = true;
  setBg(model.settings.bg, false);
  renderSettings();
  showTab(goto);
  VT.history?.mark();
  if (save) changed();
}

/* ---------- นำเข้า ---------- */
async function openFile(file) {
  if (!file) return;
  try {
    status(`กำลังอ่าน ${file.name} … ไฟล์ใหญ่อาจใช้เวลาสักครู่`, 0);
    await new Promise((ok) => setTimeout(ok, 60)); // ให้ข้อความขึ้นก่อนเริ่มอ่าน
    // ดูจากเนื้อไฟล์ เพราะไฟล์จากมือถือ/ไดรฟ์อาจไม่มีนามสกุล
    const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 4).arrayBuffer()));
    if (head !== '8BPS' && !head.replace(/^\u00ef\u00bb\u00bf/, '').trimStart().startsWith('{')) throw new Error(`"${file.name}" ไม่ใช่ไฟล์ PSD หรือไฟล์ตัวละคร (.vtm)`);
    if (head === '8BPS') {
      const m = await VT.loadPSD(await file.arrayBuffer());
      VT.sortDeco(m);
      const split = VT.splitPairs(m);
      await VT.library?.keep();
      setModel(m);
      status(`นำเข้า ${m.layers.length} เลเยอร์แล้ว` + (split ? ` · แยกซ้าย-ขวาให้ ${split} เลเยอร์` : '') + ' · ตรวจชื่อและลำดับได้เลย', 7000);
    } else {
      if (await VT.isBackup?.(file)) { await VT.backup.restore(file); return; }
      const m = await VT.deserialize(await file.text());
      delete m.settings.example;
      delete m.charId;
      await VT.library?.keep();
      setModel(m, 'live');
      status('เปิดโปรเจกต์แล้ว');
    }
  } catch (err) {
    console.error(err);
    status('เปิดไฟล์ไม่ได้: ' + plain(err), 9000);
  }
}
// มือถือ/แท็บเล็ตมองว่า .psd เป็นรูปภาพ เลยเปิดคลังรูปให้: ไม่จำกัดชนิด จะได้เลือกจากที่เก็บไฟล์ได้
if (matchMedia('(any-pointer: coarse)').matches) for (const id of ['#psdFile', '#projFile']) $(id).removeAttribute('accept');
$('#psdFile').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
$('#projFile').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
// ตัวเริ่มต้นตัวอื่นไฟล์ใหญ่ โหลดเมื่อเลือกเท่านั้น
function starterData(id) {
  const got = () => VT.STARTER_MODELS?.[id];
  if (id !== 'firefly') return VT.DEFAULT_MODEL;
  return got() || new Promise((ok, fail) => {
    const s = el('script', { src: `model/${id}.js` });
    s.onload = () => (got() ? ok(got()) : fail(new Error('ไฟล์ตัวละครไม่ครบ')));
    s.onerror = () => { s.remove(); fail(new Error('โหลดไฟล์ตัวละครไม่ได้ ลองเช็กอินเทอร์เน็ต')); };
    document.head.append(s);
  });
}
async function openExample(fresh, id = 'example') {
  try {
    const saved = fresh ? null : await VT.store.load(exampleKey(id)).catch(() => null);
    if (!saved && id === 'firefly') status('กำลังโหลดตัวละคร …', 0);
    const m = saved || await VT.deserialize(JSON.stringify(await starterData(id)));
    m.settings.example = id === 'firefly' ? id : true;
    setModel(m, 'live', fresh);
    remember(m);
    return true;
  } catch (err) {
    console.error(err);
    status('เปิดตัวอย่างไม่ได้: ' + plain(err), 8000);
  }
}
$('#sampleBtn').onclick = () => VT.library.open();
window.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('over'); });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) stage.classList.remove('over'); });
window.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('over'); openFile(e.dataTransfer.files[0]); });
// เปิดมาแล้วเจอตัวละครที่ใช้ล่าสุด
(async () => {
  if (VT.obsPage) return; // หน้าสำหรับ OBS: รอรับตัวละครจากหน้าหลัก
  let key = null;
  try { key = localStorage.getItem('vtm-current'); VT.firstVisit = !key; } catch { /* ใช้ตัวอย่าง */ }
  const found = key?.startsWith('example') ? null : await VT.store.load(key || 'last').catch(() => null);
  if (found?.layers.length) { setModel(found, 'live', false); remember(found); VT.store.backup(key || 'last').catch(() => {}); }
  else if (!(key === 'example-firefly' && await openExample(false, 'firefly'))) await openExample(false);
  later(finger ? 'แตะ "หันหัว" เพื่อลองหันหน้า · สองนิ้วย่อ-ขยาย' : 'ตามองตามเมาส์ · คลิกบนภาพเพื่อให้หันหัวตาม', 6000, 5);
})();
VT.store.load('last').then((m) => {
  if (!m) return;
  $('#resumeBtn').hidden = false;
  $('#resumeBtn').onclick = () => setModel(m, 'live');
}).catch(() => {});

function exportFile() {
  if (!model) return status('ยังไม่มีโมเดลให้บันทึก');
  const a = el('a', { href: URL.createObjectURL(new Blob([VT.serialize(model)], { type: 'application/json' })), download: `ตัวละคร-${new Date().toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', '')}.vtm` });
  a.click();
  status(`เซฟแล้ว: ${a.download} อยู่ในโฟลเดอร์ดาวน์โหลด`, 5000);
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- แท็บ ---------- */
function showTab(name) {
  if (name === 'paint' && !model) return status('ยังไม่มีโมเดลให้วาด');
  if (tab === 'paint' && name !== 'paint') { VT.history?.leftPaint(); VT.paint?.close(); }
  if (name !== 'rig') VT.points?.close();
  if (name !== 'layers') VT.transform?.close();
  tab = name;
  highlight = null;
  for (const b of $('#tabs').children) b.classList.toggle('on', b.dataset.tab === name);
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('on', p.dataset.panel === name);
  renderLists();
  if (model) renderWing();
  if (name === 'paint') VT.paint?.open();
  if (name === 'layers' && model) VT.transform?.open();
  VT.history?.buttons();
  VT.tray?.sync();
}
$('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
$('aside').addEventListener('click', (e) => { const b = e.target.closest('.next'); if (b) { showTab(b.dataset.go); $('aside').scrollTop = 0; } });

/* ---------- รายการเลเยอร์ ---------- */
function thumb(layer) {
  const c = VT.makeCanvas(68, 68), k = Math.min(68 / layer.w, 68 / layer.h);
  c.getContext('2d').drawImage(layer.canvas, (68 - layer.w * k) / 2, (68 - layer.h * k) / 2, layer.w * k, layer.h * k);
  return c;
}

function clipSelect(layer) {
  const sel = el('select');
  sel.append(el('option', { value: '', textContent: 'ไม่ครอบตัด (แสดงเต็มภาพ)' }));
  for (const o of [...model.layers].reverse()) if (o !== layer) sel.append(el('option', { value: o.id, textContent: o.name }));
  sel.value = model.layers.some((o) => o.id === layer.clip) ? layer.clip : '';
  sel.onchange = () => {
    layer.clip = sel.value ? +sel.value : null;
    renderLists();
    changed();
    status(layer.clip ? `ครอบตัด "${layer.name}" ไว้ใน "${sel.selectedOptions[0].textContent}"` : `"${layer.name}" แสดงเต็มภาพ`);
  };
  return el('label', { className: 'clip' + (sel.value ? ' on set' : '') }, 'ครอบตัดใน', sel);
}

function blendSelect(layer) {
  const sel = el('select');
  for (const b of VT.BLENDS) sel.append(el('option', { value: b.id, textContent: b.label }));
  sel.value = layer.blend || 'normal';
  sel.onchange = () => {
    if (sel.value === 'normal') delete layer.blend;
    else layer.blend = sel.value;
    renderLists();
    changed();
  };
  return el('label', { className: 'clip' + (layer.blend ? ' on set' : '') }, 'โหมดผสม', sel);
}

function partSelect(layer) {
  const sel = el('select');
  for (const [key, p] of Object.entries(VT.PARTS)) sel.append(el('option', { value: key, textContent: p.label }));
  sel.value = layer.part;
  sel.onchange = () => assign(layer, sel.value);
  return sel;
}

function hoverRow(li, layer) {
  li.dataset.id = layer.id;
  li.onpointerenter = () => (highlight = layer.id);
  li.onpointerleave = () => (highlight = null);
}

function duplicateLayer(layer) {
  const canvas = VT.makeCanvas(layer.canvas.width, layer.canvas.height);
  canvas.getContext('2d').drawImage(layer.canvas, 0, 0);
  const { canvas: _, ...props } = layer;
  delete props.key; // สำเนาต้องมีรหัสของตัวเอง กาวจะได้ไม่ติดผิดชิ้น
  const copy = { ...structuredClone(props), id: VT.newId(), name: `${layer.name} สำเนา`, canvas, version: 0 };
  model.layers.splice(model.layers.indexOf(layer) + 1, 0, copy);
  rebuild();
  renderLists();
  changed();
  VT.transform?.select(copy.id);
  status(`คัดลอกเป็น "${copy.name}" แล้ว (อยู่ตำแหน่งเดิม ลากเพื่อย้ายได้)`);
}

function moveLayer(from, to) {
  if (to < 0 || to >= model.layers.length || from === to) return;
  model.layers.splice(to, 0, model.layers.splice(from, 1)[0]);
  rebuild();
  renderLists();
  changed();
}

function renderLists() {
  const list = $('#layerList'), assignList = $('#assignList');
  list.replaceChildren();
  assignList.replaceChildren();
  if (!model) return;
  // แสดงเลเยอร์หน้าสุดไว้บนสุด
  [...model.layers].reverse().forEach((layer) => {
    const index = () => model.layers.indexOf(layer);
    if (tab === 'layers') {
      const grip = el('span', { className: 'grip', textContent: '⠿' });
      const name = el('input', { type: 'text', value: layer.name });
      name.onchange = () => {
        layer.name = name.value.trim() || layer.name;
        const guess = VT.guessPart(layer.name, layer.path);
        if (guess !== 'other') assign(layer, guess);
        else changed();
        status(`"${layer.name}" → ${VT.PARTS[layer.part].label}`);
      };
      const eye = el('button', { innerHTML: layer.visible ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16M9.5 6.3A9 9 0 0112 6c6.500 0 10 6 10 6a17 17 0 01-3 3.600M6 8c-2.600 1.800-4 4-4 4s3.500 6 10 6a9 9 0 003-.5"/></svg>', title: 'แสดง/ซ่อน', onclick: () => { layer.visible = !layer.visible; rebuild(); renderLists(); changed(); } });
      const li = el('li', { className: 'layer' }, grip, thumb(layer), name,
        el('button', { className: 'extra', textContent: '↑', title: 'มาข้างหน้า', onclick: () => moveLayer(index(), index() + 1) }),
        el('button', { className: 'extra', textContent: '↓', title: 'ไปข้างหลัง', onclick: () => moveLayer(index(), index() - 1) }),
        el('button', { className: 'extra', textContent: '⧉', title: 'คัดลอกเลเยอร์', onclick: () => duplicateLayer(layer) }),
        el('button', { className: 'extra danger', textContent: '🗑', title: 'ลบเลเยอร์นี้', onclick: () => VT.multi.erase([layer]) }), eye);
      li.append(clipSelect(layer), blendSelect(layer));
      hoverRow(li, layer);
      li.onclick = (e) => { if (!e.target.closest('input, button, select, label, .grip') && !VT.multi.click(layer.id, e, VT.transform.current())) VT.transform.select(layer.id); };
      VT.multi?.decorate(li, layer);
      grip.onpointerdown = (e) => {
        e.preventDefault();
        li.classList.add('drag');
        let target = null;
        const move = (ev) => {
          target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#layerList li');
          list.querySelectorAll('.hl').forEach((n) => n.classList.remove('hl'));
          target?.classList.add('hl');
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          li.classList.remove('drag');
          const other = target && model.layers.findIndex((l) => l.id === +target.dataset.id);
          if (target) moveLayer(index(), other);
          list.querySelectorAll('.hl').forEach((n) => n.classList.remove('hl'));
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      };
      list.append(li);
    } else if (tab === 'parts') {
      const li = el('li', { className: 'layer' }, thumb(layer), el('span', { className: 'name', textContent: layer.name, title: layer.name }), partSelect(layer));
      hoverRow(li, layer);
      li.onclick = (e) => { if (!e.target.closest('input, button, select')) VT.multi.click(layer.id, e); };
      VT.multi?.decorate(li, layer);
      assignList.append(li);
    }
  });
  VT.multi?.refresh();
  if (tab === 'parts') { renderPalette(); VT.partFilter?.render(); }
  if (tab === 'layers') VT.transform?.render();
  if (tab === 'rig') { renderTune(); VT.points?.render(); }
}

/* ---------- ลากกรอบชิ้นส่วนไปวาง ---------- */
function assign(layer, part) { assignMany([layer], part); }
function assignMany(list, part) {
  for (const l of list) l.part = part;
  const split = VT.splitPairs(model), names = new Set(list.map((l) => l.name));
  // ผ้าฝั่งหลังต้องอยู่หลังคอ/ตัว/มือ ถ้าวางไว้ข้างหน้าให้ย้ายลงไปเอง
  const tucked = VT.BEHIND[part] && model.layers.filter((l) => l.part === part && (list.includes(l) || names.has(l.name) || split)).filter((l) => VT.tuckBehind(model, l)).length;
  rebuild();
  renderLists();
  changed();
  if (tucked) status(part === 'collar_back' ? 'ย้ายปกไปไว้หลังคอให้แล้ว' : part === 'sleeve_back' ? 'ย้ายไปไว้หลังมือให้แล้ว' : 'ย้ายไปไว้หลังตัวให้แล้ว', 4000);
  else if (split) status('เลเยอร์นี้มีสองข้าง ระบบแยกซ้าย-ขวาให้แล้ว');
}

// กรอบชิ้นส่วน: ที่ต้องมีขึ้นก่อน ที่เหลือแยกตามหมวด
const MAIN = new Set(['face', 'eyewhite', 'iris', 'lash', 'brow', 'mouth_smile_closed', 'mouth_smile_open', 'hair_front', 'hair_side', 'hair_back', 'ear', 'neck', 'body', 'torso_upper', 'upperarm', 'forearm']);
const group = (k) => VT.PARTS[k].group;
const PAL = [['main', 'ใช้บ่อย', (k) => MAIN.has(k)], ['eye', 'ตา-หน้า', (k) => group(k) === 'eye' || ['face', 'brow', 'nose', 'blush', 'face_item'].includes(k)], ['mouth', 'ปาก', (k) => group(k) === 'mouth' || k === 'tongue_out'], ['hair', 'ผม-หู', (k) => /^(hair_|ahoge|ear)/.test(k)], ['body', 'ตัว-แขนขา', (k) => ['neck', 'body', 'limb'].includes(group(k)) && !['skirt', 'tail', 'wing', ...VT.OUTER].includes(k)], ['wear', 'เสื้อผ้า-ของ', (k) => ['skirt', 'tail', 'wing', 'hat', 'hat_back', 'accessory', 'charm', 'cord', 'deco', 'stage_item', 'face_item', 'other', ...VT.OUTER].includes(k)], ['all', 'ทั้งหมด', () => true]];
let palKind = 'main';
function renderPalette() {
  const used = new Set(model.layers.map((l) => l.part)), count = (key) => model.layers.filter((l) => l.part === key).length;
  const pick = PAL.find((k) => k[0] === palKind) || PAL[0];
  $('#palKinds').replaceChildren(...PAL.map(([id, label]) => { const b = el('button', { type: 'button', textContent: label, className: id === pick[0] ? 'on' : '', onclick: () => { palKind = id; renderPalette(); } }); b.setAttribute('aria-pressed', id === pick[0]); return b; }));
  // หมวดปาก: แสดงเฉพาะชิ้นของแบบที่เลือกใช้
  const want = VT.mouthWant(model), hide = pick[0] !== 'mouth' ? null : want === 'split' ? /^mouth_/ : want === 'pics' ? /^mp_/ : null;
  $('#kindParts').hidden = pick[0] !== 'mouth'; if (pick[0] === 'mouth') VT.mouthPick();
  $('#palette').replaceChildren(...Object.entries(VT.PARTS).filter(([key]) => pick[2](key) && !hide?.test(key)).map(([key, p]) => {
    const card = el('div', { className: 'card' + (used.has(key) ? ' used' : ''), innerHTML: VT.icon(p.icon) + p.label });
    card.style.setProperty('--c', p.color);
    if (used.has(key)) { card.dataset.n = count(key) > 1 ? count(key) : ''; card.title = 'แตะเพื่อดูชิ้นที่กำหนดไว้'; }
    card.onpointerdown = (e) => dragCard(e, card, key);
    return card;
  }));
  // เตือนเฉพาะชิ้นของปากแบบที่เลือก ปากสำเร็จรูปไม่ต้องมีชิ้น
  const mouths = Object.keys(VT.PARTS).filter((k) => (want === 'ready' ? false : want === 'split' ? k.startsWith('mp_') : k.startsWith('mouth_') && k !== 'mouth_grin'));
  const need = ['face', 'eyewhite', 'iris', 'lash', ...mouths, 'hair_front'];
  const lack = need.filter((k) => !used.has(k) && !(k === 'lash' && used.has('lid_upper'))).map((k) => VT.PARTS[k].label);
  $('#missing').textContent = lack.length ? 'ยังไม่มี: ' + lack.join(' · ') : '';
}

// เลเยอร์บนสุดที่มีพิกเซลตรงจุดนั้น (ข้ามปาก/ตาหลับที่ไม่ได้แสดงอยู่)
function layerAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const dpr = canvas.width / r.width;
  const x = ((clientX - r.left) * dpr - view.x) / view.scale;
  const y = ((clientY - r.top) * dpr - view.y) / view.scale;
  for (let i = rig.items.length - 1; i >= 0; i--) {
    const { layer, alpha, virtual } = rig.items[i];
    if (!virtual && layer.visible && alpha > 0.5 && VT.hitLayer(layer, x, y)) return layer;
  }
  return null;
}

function dragCard(e, card, part) {
  e.preventDefault();
  const ghost = card.cloneNode(true);
  ghost.classList.add('ghost');
  document.body.append(ghost);
  let target = null, far = false;
  const move = (ev) => {
    if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) far = true;
    ghost.style.left = ev.clientX + 'px';
    ghost.style.top = ev.clientY + 'px';
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const row = under?.closest('#assignList li');
    target = row ? model.layers.find((l) => l.id === +row.dataset.id) : under === canvas ? layerAt(ev.clientX, ev.clientY) : null;
    highlight = target?.id ?? null;
    status(target ? `วางเพื่อกำหนด "${target.name}" เป็น ${VT.PARTS[part].label}` : '', 0);
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    ghost.remove();
    highlight = null;
    if (!far) { status(''); return VT.partFilter?.show(part); } // แตะเฉย ๆ = ดูชิ้นที่กำหนดเป็นส่วนนี้ไว้
    if (target) {
      const list = VT.multi?.has(target.id) ? VT.multi.layers() : [target]; // วางบนชิ้นที่เลือกไว้ = กำหนดทุกชิ้นที่เลือก
      assignMany(list, part);
      status(`${list.length > 1 ? `${list.length} ชิ้น` : `"${target.name}"`} → ${VT.PARTS[part].label}`);
    } else status('');
  };
  move(e);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

/* ---------- ผมหลังหู: สร้างปอยตั้งต้นสองข้าง สีตามผมของตัวละคร แก้ต่อได้ในโหมดวาด ---------- */
function hairColors() {
  const from = ['hair_side', 'hair_back', 'hair_front'].map((p) => model.layers.filter((l) => l.part === p && l.visible)).find((a) => a.length) || [];
  const stops = [0.08, 0.3, 0.55, 0.78, 0.95];
  const sum = stops.map(() => [0, 0, 0, 0]);
  for (const l of from) {
    const g = l.canvas.getContext('2d'), w = l.canvas.width, h = l.canvas.height;
    stops.forEach((v, k) => {
      const d = g.getImageData(0, Math.min(h - 1, Math.floor(v * h)), w, 1).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 230) { sum[k][0] += d[i]; sum[k][1] += d[i + 1]; sum[k][2] += d[i + 2]; sum[k][3]++; }
    });
  }
  const out = sum.map((c) => (c[3] ? [c[0] / c[3], c[1] / c[3], c[2] / c[3]] : null));
  const any = out.find(Boolean) || [200, 120, 40];
  return out.map((c, i) => [stops[i], c || any]);
}
const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;

function addEarHair() {
  if (model.layers.some((l) => l.part === 'hair_ear')) return status('มีเลเยอร์ผมหลังหูอยู่แล้ว แก้รูปได้ในแท็บ "วาด"', 5000);
  const H = VT.headFrame(model), colors = hairColors();
  const W = Math.round(H.rx * 0.95), T = Math.round(H.ry * 2.5);
  const made = [['ซ้าย', -1], ['ขวา', 1]].map(([side, dir]) => {
    const canvas = VT.makeCanvas(W, T), g = canvas.getContext('2d');
    // วาดแบบข้างซ้าย (ปลายบานออกทางซ้าย) ข้างขวากลับด้าน
    if (dir > 0) { g.translate(W, 0); g.scale(-1, 1); }
    const P = (x, y) => [x * W, y * T];
    const fill = g.createLinearGradient(0, 0, 0, T);
    for (const [at, c] of colors) fill.addColorStop(at, rgb(c));
    g.beginPath();
    g.moveTo(...P(0.72, 0.01));
    g.bezierCurveTo(...P(0.36, 0.1), ...P(0.2, 0.34), ...P(0.18, 0.56));
    g.bezierCurveTo(...P(0.17, 0.74), ...P(0.14, 0.86), ...P(0.02, 0.95));
    g.bezierCurveTo(...P(0.2, 0.94), ...P(0.31, 0.9), ...P(0.38, 0.84));
    g.bezierCurveTo(...P(0.38, 0.91), ...P(0.34, 0.95), ...P(0.28, 0.995));
    g.bezierCurveTo(...P(0.56, 0.94), ...P(0.68, 0.84), ...P(0.7, 0.7));
    g.bezierCurveTo(...P(0.76, 0.48), ...P(0.98, 0.28), ...P(0.98, 0.1));
    g.bezierCurveTo(...P(0.96, 0.03), ...P(0.86, 0), ...P(0.72, 0.01));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.save();
    g.clip();
    g.lineCap = 'round';
    const mid = colors[2][1];
    for (const [x, k, lw] of [[0.36, 0.72, 0.022], [0.52, 1.25, 0.03], [0.66, 0.8, 0.018], [0.8, 1.18, 0.016]]) {
      g.strokeStyle = rgb(mid, k);
      g.globalAlpha = 0.55;
      g.lineWidth = W * lw;
      g.beginPath();
      g.moveTo(...P(x + 0.16, 0.04));
      g.bezierCurveTo(...P(x - 0.14, 0.3), ...P(x - 0.04, 0.68), ...P(x - 0.2, 0.93));
      g.stroke();
    }
    g.restore();
    // ด้านในของปอยอยู่ชิดแก้ม ด้านนอกยื่นออกจากหัว
    const x = H.cx + dir * H.rx * 1.12 - W / 2, y = H.cy - H.ry * 0.85;
    return { id: VT.newId(), name: `ผมหลังหู ${side}`, canvas, x, y, w: W, h: T, part: 'hair_ear', visible: true, opacity: 1, dx: 0, dy: 0, scale: 1, depthAdj: 0, version: 0 };
  });
  // วางหน้าผมหลัง แต่อยู่หลังตัว หน้า และหู
  const back = model.layers.map((l) => l.part).lastIndexOf('hair_back');
  model.layers.splice(back + 1, 0, ...made);
  rebuild();
  renderLists();
  changed();
  status('สร้างผมหลังหูแล้ว ลากเพื่อจัดตำแหน่ง หรือแก้รูปในแท็บ "วาด"', 6000);
}
$('#earHairBtn').onclick = addEarHair;

$('#autoBtn').onclick = () => {
  if (!model) return;
  for (const l of model.layers) l.part = VT.guessPart(l.name, l.path);
  VT.sortDeco(model);
  VT.splitPairs(model);
  rebuild(); renderLists(); changed();
};

/* ---------- ปรับแต่ง ---------- */
function slider(label, value, min, max, step, onInput) {
  const input = el('input', { type: 'range', min, max, step });
  input.value = value;
  input.oninput = () => { onInput(+input.value); changed(); };
  return el('label', { className: 'slider' }, el('span', { textContent: label }), input);
}

function renderSettings() {
  const s = model.settings;
  $('#physics').replaceChildren(...VT.HAIR_TYPES.map((type) => {
    const cfg = s.physics[type];
    const seg = el('div', { className: 'chips' }, el('span', { textContent: 'จำนวนข้อ ' }));
    for (const n of [2, 3, 4]) seg.append(el('button', {
      textContent: n, className: cfg.segments === n ? 'on' : '',
      onclick: () => { cfg.segments = n; rebuild(); renderSettings(); changed(); },
    }));
    return el('fieldset', {}, el('legend', { textContent: type === 'ear' ? 'หู / หูสัตว์ (รวมแบบแยกชิ้น)' : VT.PARTS[type].label }), seg,
      slider('ความนุ่ม', cfg.softness, 0, 1, 0.05, (v) => (cfg.softness = v)),
      slider('ความเด้ง', cfg.bounce, 0, 1, 0.05, (v) => (cfg.bounce = v)),
      slider('แรงแกว่ง', cfg.amount, 0, 2, 0.05, (v) => (cfg.amount = v)));
  }), slider('ลมพัด', s.wind, 0, 1, 0.05, (v) => (s.wind = v)),
  slider('แกว่งสลับ', s.sway, 0, 1, 0.05, (v) => (s.sway = v)),
  slider('ผมพอง–ยุบ ตอนขึ้นลง', s.hairPuff, 0, 0.3, 0.01, (v) => (s.hairPuff = v)));
  $('#turnBox').replaceChildren(
    slider('หันไปซ้าย', s.turnL, 0, 1.6, 0.05, (v) => (s.turnL = v)),
    slider('หันไปขวา', s.turnR, 0, 1.6, 0.05, (v) => (s.turnR = v)),
    slider('เงยขึ้น', s.turnU, 0, 1.6, 0.05, (v) => (s.turnU = v)),
    slider('ก้มลง', s.turnD, 0, 1.6, 0.05, (v) => (s.turnD = v)),
    slider('หันตอนเอียงคอ', s.tiltTurn, 0, 1, 0.05, (v) => (s.tiltTurn = v)),
    slider('ปากนุ่มนวล', s.mouthSmooth, 0, 1, 0.05, (v) => (s.mouthSmooth = v)),
    slider('ปากแยกชิ้น: โค้งตอนปกติ', s.mouthRest, -1, 1, 0.05, (v) => (s.mouthRest = v)),
    slider('ปากแยกชิ้น: แรงยิ้ม-คว่ำ', s.mouthBend, 0, 2, 0.05, (v) => (s.mouthBend = v)),
    slider('ปากแยกชิ้น: อ้ากว้างสุด', s.mouthHeight, 0.4, 1.8, 0.05, (v) => (s.mouthHeight = v)),
    slider('ยิ้มมุมปาก แรงแค่ไหน', s.mouthTilt, 0, 2, 0.05, (v) => (s.mouthTilt = v)),
    slider('กรามขยับ', s.jaw, 0, 0.12, 0.005, (v) => (s.jaw = v)),
    slider('เส้นหลับตา สูง–ต่ำ', s.lidLevel, -0.35, 0.25, 0.01, (v) => (s.lidLevel = v)),
    slider('ดัดขนตาตอนหลับ (ซ้าย = คงทรงเดิม)', s.lidBend, 0, 1, 0.05, (v) => (s.lidBend = v)),
    slider('ขนตาล่างขยับตาม', s.lowerFollow, 0, 1, 0.05, (v) => (s.lowerFollow = v)),
    slider('ตาดำเด้ง', s.irisBounce, 0, 0.15, 0.005, (v) => (s.irisBounce = v)),
    slider('ขนตาเส้นสะบัด', s.lashFlick, 0, 0.3, 0.01, (v) => (s.lashFlick = v)),
    slider('โค้งตอนก้ม-เงย', s.pitchCurve, 0, 1, 0.05, (v) => (s.pitchCurve = v)));
  VT.extras?.forEach((f) => f());
  const show = (label, kind) => el('button', { type: 'button', textContent: label, onclick: () => { trying = { kind, left: 5 }; } });
  $('#weightBox').replaceChildren(
    el('p', { className: 'lead', textContent: 'คอ' }),
    slider('เอียงคอได้แค่ไหน', s.tilt, 0, 1.2, 0.05, (v) => (s.tilt = v)),
    slider('คอโยกตามการหัน', s.neckSway, 0, 1, 0.05, (v) => (s.neckSway = v)),
    el('p', { className: 'lead', textContent: 'ตัว' }),
    slider('ตัวโยกตามการหัน', s.weight, 0, 2.5, 0.05, (v) => (s.weight = v)),
    slider('ตัวโยกตามการเอียงคอ', s.bodyTilt, 0, 2.5, 0.05, (v) => (s.bodyTilt = v)),
    slider('ตัวตามช้า–ไว', s.swaySpeed, 0, 1, 0.05, (v) => (s.swaySpeed = v)),
    el('div', { className: 'row' }, show('ลองหันให้ดู', 'x'), show('ลองเอียงคอให้ดู', 'z')),
    el('button', { type: 'button', className: 'wide', textContent: 'กลับเป็นค่ากลาง', onclick: () => { Object.assign(s, { tilt: 1, neckSway: 0, weight: 1, bodyTilt: 1, swaySpeed: 0.5 }); changed(); renderSettings(); } }),
    el('p', { className: 'hint', textContent: 'ซ้ายสุดคือไม่ขยับเลย' }));
  renderGaze();
  renderWing();
  VT.emotes?.render();
  VT.mouthPlace?.render();
  $('#motion').replaceChildren(
    slider('เอียงคอ', s.tilt, 0, 1.6, 0.05, (v) => (s.tilt = v)),
    slider('หายใจ', s.breath, 0, 2, 0.1, (v) => (s.breath = v)),
    slider('คิ้วทะลุผม', s.browThrough ? 1 : 0, 0, 1, 1, (v) => (s.browThrough = !!v)),
    slider('หงอนดีดขึ้น', s.tuftLift, 0, 1, 0.05, (v) => (s.tuftLift = v)),
    slider('โคนหน้าม้าลึก', s.bangRoot, 0, 1, 0.05, (v) => (s.bangRoot = v)),
    slider('หน้าม้าโค้งตามหน้าผาก', s.bangCurve, 0, 1, 0.05, (v) => (s.bangCurve = v)),
    slider('เงาหน้าม้า', s.bangShade, 0, 1, 0.05, (v) => (s.bangShade = v)),
    slider('จุดหมุนคอ ↔', s.neckX, -0.3, 0.3, 0.01, (v) => { s.neckX = v; rig.head = VT.headFrame(model); }),
    slider('จุดหมุนคอ ↕', s.neckY, -0.4, 0.4, 0.01, (v) => { s.neckY = v; rig.head = VT.headFrame(model); }));
}

// ปีก: แสดงเมื่อมีชิ้นที่กำหนดเป็นปีก
function renderWing() {
  const s = model.settings, group = $('#wingGroup');
  group.hidden = !model.layers.some((l) => l.part === 'wing');
  if (group.hidden) return;
  const fly = el('button', { className: 'wide' + (manual.flap ? ' primary' : ''), textContent: manual.flap ? 'หยุดกระพือแรง' : 'กระพือแรง', onclick: () => { manual.flap = !manual.flap; renderWing(); } });
  $('#wingBox').replaceChildren(
    slider('กระพือ น้อย–มาก', s.wingFlap, 0, 1, 0.05, (v) => (s.wingFlap = v)),
    slider('ช้า–เร็ว', s.wingSpeed, 0.1, 2, 0.05, (v) => (s.wingSpeed = v)), fly,
    el('p', { className: 'hint', textContent: 'ตั้งเป็นปุ่มลัดได้ที่ อีโมทคีย์ลัด > กระพือปีกแรง · ความนุ่มและแรงแกว่งอยู่ในแท็บฟิสิก' }));
}

// ตาดำมองได้ไกลแค่ไหน: ระหว่างเลื่อนแถบ ตาจะมองสุดไปทางนั้นให้เห็นผล
let look = null; // { x, y, until } ท่ามองชั่วคราว
function renderGaze() {
  const s = model.settings, box = $('#gazeBox');
  const row = (label, key, x, y) => slider(label, s[key], 0, 3, 0.05, (v) => { s[key] = v; look = { x, y, until: performance.now() + 1500 }; });
  const tick = el('input', { type: 'checkbox', checked: s.irisClip, onchange: () => { s.irisClip = tick.checked; changed(); } }), keep = el('label', { className: 'check' }, tick, ' กันตาดำล้นออกนอกตาขาว');
  box.replaceChildren(
    row('มองซ้าย', 'gazeL', -1, 0), row('มองขวา', 'gazeR', 1, 0), row('มองบน', 'gazeU', 0, -1), row('มองล่าง', 'gazeD', 0, 1),
    el('p', { className: 'hint', textContent: 'ซ้าย-ขวาของจอ · เลื่อนแล้วตาจะมองสุดไปทางนั้นให้ดู · ซ้ายสุดของแถบ = ตาดำไม่ขยับทางนั้น' }),
    keep,
    el('button', { className: 'wide', textContent: 'ลองกลอกตารอบทิศ', onclick: () => { const t = performance.now(); look = { from: t, until: t + 4800 }; } }),
    el('button', { className: 'wide', textContent: 'คืนค่าเดิม', onclick: () => { s.gazeL = s.gazeR = s.gazeU = s.gazeD = 1; changed(); renderGaze(); } }));
}

let tuneId = null;
function renderTune() {
  const sel = $('#tuneSelect');
  sel.replaceChildren(el('option', { value: '', textContent: '— เลือกเลเยอร์ —' }),
    ...[...model.layers].reverse().map((l) => el('option', { value: l.id, textContent: `${l.name} (${VT.PARTS[l.part].label})` })));
  const layer = model.layers.find((l) => l.id === tuneId);
  sel.value = layer ? layer.id : '';
  sel.onchange = () => { tuneId = +sel.value || null; highlight = tuneId; setTimeout(() => (highlight = null), 700); renderTune(); };
  const box = $('#tune');
  box.replaceChildren();
  if (!layer) return;
  const geo = (key) => (v) => { layer[key] = v; rebuildSoon(); };
  const range = model.width * 0.15;
  box.append(
    el('button', { className: 'wide', textContent: 'ปรับเอง: กำหนดจุดทีละช่วง (หลับตา อ้าปาก หัน…)', onclick: () => { VT.points.shape(layer.id); $('aside').scrollTop = 0; } }),
    slider('เลื่อน ↔', layer.dx, -range, range, 1, geo('dx')),
    slider('เลื่อน ↕', layer.dy, -range, range, 1, geo('dy')),
    slider('ขนาด', layer.scale, 0.1, 10, 0.01, geo('scale')),
    slider('ความนูน', layer.depthAdj, -0.6, 0.6, 0.02, (v) => (layer.depthAdj = v)),
    slider('ความทึบ', layer.opacity, 0, 1, 0.02, (v) => (layer.opacity = v)));
}

/* ---------- ใช้งาน ---------- */
function setBg(color, save = true) {
  const clear = color === 'transparent';
  stage.style.background = clear ? '' : color;
  stage.classList.toggle('clear', clear);
  document.body.style.setProperty('--stage', clear ? '#ddd' : color);
  if (!clear) $('#bgColor').value = color;
  $('#bgOne').style.setProperty('--s', clear ? '#fff' : color); $('#bgOne').classList.toggle('clear', clear);
  for (const b of $('#bgs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.bg === color);
  if (model) model.settings.bg = color;
  if (save && model) changed();
}
$('#bgs').onclick = (e) => e.target.dataset.bg && setBg(e.target.dataset.bg);
$('#bgColor').oninput = (e) => setBg(e.target.value);

function setExpr(name) {
  // ตาสองข้างอยู่เลเยอร์เดียวกันจะขยิบทีละข้างไม่ได้ แยกให้ก่อน
  if (/^wink/.test(name) && model && VT.splitPairs(model, (part) => VT.PARTS[part].group === 'eye')) { rebuild(); renderLists(); changed(); status('ตาสองข้างอยู่ในเลเยอร์เดียวกัน แยกซ้าย-ขวาให้แล้ว จะได้ขยิบทีละข้างได้', 6000); }
  manual.expr = name;
  for (const b of $('#expr').children) b.classList.toggle('on', b.dataset.e === name);
}
$('#expr').onclick = (e) => { const b = e.target.closest('button'); if (b) setExpr(b.dataset.e); };

// แป้นหันหัว: มีสองที่ (ในแท็บใช้งาน และลอยบนภาพไว้ใช้บนมือถือ) ขยับพร้อมกัน
const pads = [$('#pad'), $('#tpadArea')];
function setHead(x, y) {
  manual.x = x; manual.y = y;
  for (const p of pads) { p.firstElementChild.style.left = (x + 1) * 50 + '%'; p.firstElementChild.style.top = (1 - y) * 50 + '%'; }
}
function setTilt(z) { manual.z = z; $('#mZ').value = $('#tpadZ').value = z; }
for (const pad of pads) {
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    if ($("#follow").checked) setFollow(false);
    setHead(clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(1 - ((e.clientY - r.top) / r.height) * 2, -1, 1));
  };
  pad.onpointerdown = (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); move(e); };
  pad.onpointermove = (e) => { e.stopPropagation(); if (pad.hasPointerCapture(e.pointerId)) move(e); };
  pad.ondblclick = () => setHead(0, 0);
}
$('#mZ').oninput = (e) => setTilt(+e.target.value);
$('#tpadZ').oninput = (e) => setTilt(+e.target.value);
$('#tpadReset').onclick = () => { if ($("#follow").checked) setFollow(false); setHead(0, 0); setTilt(0); };
function showPad(on) {
  $('#tpad').hidden = !on;
  $('#tpadBtn').classList.toggle('on', on);
  $('#tpadBtn').setAttribute('aria-pressed', on);
}
$('#tpadBtn').onclick = () => showPad($('#tpad').hidden);
showPad(finger && innerWidth > 760 && innerHeight > 620); // แท็บเล็ตเปิดแป้นให้เลย มือถือจอเล็กเปิดเมื่อกด จะได้ไม่บังตัวละคร
$('#mOpen').oninput = (e) => (manual.open = +e.target.value);
$('#mSmirk').oninput = (e) => (manual.smirk = +e.target.value);
$('#mBrow').oninput = (e) => (manual.brow = +e.target.value);
$('#mEye').oninput = (e) => (manual.eye = +e.target.value);
$('#mEyeR').oninput = (e) => (manual.eyeR = +e.target.value);

// ท่าแขนสำเร็จรูป: [ยกแขน, งอศอก, ข้อมือ, กำนิ้ว]
const POSES = {
  stand: { L: [0, 0, 0, 0], R: [0, 0, 0, 0] },
  wave: { L: [0, 0, 0, 0], R: [0.35, 0.72, 0, 0] },
  up: { L: [0.62, 0.3, 0, 0], R: [0.62, 0.3, 0, 0] },
  hips: { L: [0.3, -0.62, -0.2, 0.3], R: [0.3, -0.62, -0.2, 0.3] },
};
function setPose(name) {
  manual.pose = name;
  for (const b of $('#poses').children) b.classList.toggle('on', b.dataset.p === name);
  for (const side of ['L', 'R']) ['s', 'e', 'w', 'c'].forEach((k, i) => {
    manual.arms[side + k] = POSES[name][side][i];
    $(`#arm${side}${k}`).value = POSES[name][side][i];
  });
}
$('#poses').onclick = (e) => { if (e.target.dataset.p) setPose(e.target.dataset.p); };
for (const side of ['L', 'R']) for (const k of ['s', 'e', 'w', 'c']) $(`#arm${side}${k}`).oninput = (e) => { manual.arms[side + k] = +e.target.value; manual.pose = 'custom'; };
$('#mLean').oninput = (e) => (manual.lean = +e.target.value);

// สลับมุมมอง ครึ่งตัว / เต็มตัว
$('#halfBtn').onclick = () => {
  if (!model) return;
  if (model.settings.view.zoom > 1.2) model.settings.view = { zoom: 1, x: 0, y: 0 };
  else {
    const head = VT.headFrame(model), bottom = Math.min(model.height, head.neckY + head.r * 1.5);
    const top = Math.max(0, head.cy - head.r * 2.1);
    const cw = canvas.width, ch = canvas.height, fit = Math.min(cw / model.width, ch / model.height) * 0.94;
    const zoom = clamp((ch * 0.96) / ((bottom - top) * fit), 1.25, 4);
    model.settings.view = { zoom, x: 0, y: ((model.height / 2 - (top + bottom) / 2) * fit * zoom) / ch };
  }
  changed();
};
window.addEventListener('pointermove', (e) => { if (!VT.desk?.live) manual.mouse = { x: e.clientX, y: e.clientY }; });
document.documentElement.addEventListener('pointerleave', () => { if (!VT.desk?.live) manual.mouse = null; });

// ทิศจากจุดบนตัวโมเดล (พิกัดเอกสาร) ไปหาเมาส์ ในช่วง -1..1
function toward(px, py, reach) {
  if (manual.mouse.desk) reach = Math.max(reach, screen.width * 0.32); // เมาส์ไปได้ทั้งจอ: กระจายการหันให้ทั่ว ไม่สุดตั้งแต่ขอบหน้าต่าง
  const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width;
  const sx = r.left + (px * view.scale + view.x) / dpr, sy = r.top + (py * view.scale + view.y) / dpr;
  return { x: clamp((manual.mouse.x - sx) / reach, -1, 1), y: clamp((manual.mouse.y - sy) / reach, -1, 1) };
}

function setFollow(on) {
  $('#follow').checked = on;
  try { localStorage.setItem('vtm-follow', on ? '1' : '0'); } catch { /* จำไม่ได้ก็ยังใช้ได้ */ }
  status(finger ? (on ? 'หัวหันตามนิ้วแล้ว · แตะภาพอีกครั้งเพื่อหยุด' : 'หยุดหันหัวตามนิ้ว') : on ? 'หัวหันตามเมาส์แล้ว · คลิกอีกครั้งเพื่อหยุด' : 'หยุดหันหัวตามเมาส์', 2500);
}
// จำไว้ข้ามการรีเฟรช · ครั้งแรกบนเครื่องที่มีเมาส์ให้หันตามเลย
try { const kept = localStorage.getItem('vtm-follow'); $('#follow').checked = kept ? kept === '1' : matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { /* ใช้ค่าเดิม */ }
$('#follow').onchange = (e) => setFollow(e.target.checked);

async function listCameras() {
  const sel = $('#camSelect'), current = sel.value;
  const devices = (await navigator.mediaDevices?.enumerateDevices()) || [];
  const cams = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
  sel.replaceChildren(el('option', { value: '', textContent: 'กล้องเริ่มต้น' }),
    ...cams.map((c, i) => el('option', { value: c.deviceId, textContent: c.label || `กล้อง ${i + 1}` })));
  sel.value = current;
}
listCameras().catch(() => {});
navigator.mediaDevices?.addEventListener('devicechange', () => listCameras().catch(() => {}));

let camOn = false;
function camUi() {
  $('#camBtn').textContent = camOn ? 'ปิดกล้อง' : 'เปิดกล้อง';
  $('#calBtn').disabled = !camOn && !VT.phone.active;
  $('#camFab').textContent = camOn ? 'ปิดกล้อง' : 'เปิดกล้อง';
  VT.faceMask.show(camOn || phoneOn, $('#showCam').checked);
  VT.awake?.('cam', camOn || phoneOn);
}
async function startCam() {
  camOn = true; camUi();
  status('กำลังเปิดกล้องและโหลดตัวจับหน้า (ครั้งแรกอาจใช้เวลาสักครู่) …', 0);
  try {
    await tracker.start($('#camSelect').value);
    if (!tracker.running) return;
    needNeutral = true;
    status('กล้องพร้อมแล้ว มองตรงมาที่กล้อง');
    listCameras();
  } catch (err) {
    console.error(err);
    tracker.stop(); camOn = false; camUi();
    status(camError(err), 9000);
  }
}
$('#camBtn').onclick = () => {
  if (camOn) { tracker.stop(); camOn = false; camUi(); status(''); } else startCam();
};
$('#camSelect').onchange = () => camOn && startCam();
$('#showCam').onchange = camUi;
$('#mask').onclick = () => $('#showCam').click();
// มือถือ: ปุ่มกล้องอยู่บนภาพเลย และไม่โชว์หน้าตัวเอง เห็นแต่โมเดลขยับ
$('#camFab').onclick = () => $('#camBtn').click();
if (finger) $('#showCam').checked = false;
// ค่ากล้องเป็นของเครื่องนี้ ไม่ใช่ของตัวละคร: จำไว้ข้ามการรีเฟรช
{
  const KEY = 'vtm-cam', ids = ['sens', 'faceSens', 'mirror', 'linkEyes', 'showCam'], val = (i) => (i.type === 'checkbox' ? 'checked' : 'value');
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ใช้ค่าเริ่มต้น */ }
  for (const id of ids) {
    const i = $('#' + id);
    if (id in kept && typeof kept[id] === (i.type === 'checkbox' ? 'boolean' : 'string')) i[val(i)] = kept[id];
    i.addEventListener('change', () => { kept[id] = i[val(i)]; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* ใช้ได้แค่รอบนี้ */ } });
  }
}
// จอสัมผัส: คำบอกในหน้าพูดถึงนิ้ว ไม่พูดถึงเมาส์ และไม่โชว์ปุ่มคีย์บอร์ด
if (finger) {
  const walk = document.createTreeWalker($('aside'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode; if (/เมาส์|คลิก/.test(n.data)) n.data = n.data.replace('ล้อเมาส์หรือสองนิ้ว', 'สองนิ้ว').replace('เมาส์ และการขยับเอง', 'ตามนิ้ว และการขยับเอง').replace(/ตามเมาส์/g, 'ตามนิ้ว').replace(/คลิก/g, 'แตะ'); }
  for (const p of document.querySelectorAll('aside p.hint')) if (p.querySelector('kbd')) p.hidden = true;
}
// จอเล็ก: สีพื้นหลังยุบเหลือปุ่มเดียว แตะแล้วค่อยกางออก
{
  const one = $('#bgOne'), box = $('#bgs'), open = (on) => { box.classList.toggle('open', on); one.setAttribute('aria-expanded', on); };
  one.onclick = () => open(!box.classList.contains('open'));
  box.addEventListener('click', (e) => { if (e.target.closest('button')) open(false); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#dock')) open(false); });
}
let phoneOn = false, neutralSource = null;
// สลับสถานะเมื่อมือถือเชื่อมหรือหลุด
function watchPhone() {
  if (VT.phone.active === phoneOn) return;
  phoneOn = VT.phone.active;
  if (phoneOn) { if (neutralSource !== VT.phone) needNeutral = true; $('#qrBox').hidden = true; status('มือถือเชื่อมต่อแล้ว มองตรงไปที่กล้อง'); }
  else status('สัญญาณจากมือถือหยุด');
  $('#phoneState').hidden = !phoneOn;
  camUi();
}
$('#calBtn').onclick = () => { needNeutral = true; status('ตั้งท่าหน้าตรงแล้ว'); };

$('#cleanBtn').onclick = () => document.body.classList.add('clean');
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.body.classList.remove('clean');
  if (e.target.matches('input[type=text], select')) return;
  const b = /^[0-9]$/.test(e.key) && tab !== 'paint' && $(`#expr button[data-key="${e.key}"]`);
  if (b) setExpr(b.dataset.e);
});

const held = new Set();
window.addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.target.matches('input[type=text], select')) held.add(e.code); });
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

// ย้าย / ซูมตัวละคร
canvas.onpointerdown = (e) => {
  if (!model || e.button !== 0) return;
  const v = model.settings.view, start = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y };
  let dragged = false;
  canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (ev) => {
    if (!dragged && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
    dragged = true;
    v.x = start.vx + (ev.clientX - start.x) / canvas.clientWidth / (VT.party?.fit || 1);
    v.y = start.vy + (ev.clientY - start.y) / canvas.clientHeight / (VT.party?.fit || 1);
    keepInSight();
  };
  canvas.onpointerup = () => {
    canvas.onpointermove = null;
    if (dragged) changed();
    else if (tab !== 'layers' && tab !== 'parts') setFollow(!$('#follow').checked);
  };
  canvas.onpointercancel = () => { canvas.onpointermove = null; };
};
// ซูมโดยยึดจุดใต้เมาส์/นิ้วไว้ที่เดิม (from → to ใช้ตอนลากสองนิ้วไปพร้อมกัน)
const ZOOM = [0.3, 40];
function zoomView(from, to, k) {
  const v = model.settings.view, r = canvas.getBoundingClientRect();
  const next = clamp(v.zoom * k, ...ZOOM), f = next / v.zoom;
  const mx = r.left + r.width / 2, my = r.top + r.height / 2;
  v.x = (to.x - mx - (from.x - mx - v.x * r.width) * f) / r.width;
  v.y = (to.y - my - (from.y - my - v.y * r.height) * f) / r.height;
  v.zoom = next;
  keepInSight();
}
// เลื่อนหรือซูมอย่างไร ตัวละครต้องเหลืออยู่ในจออย่างน้อยส่วนหนึ่ง
function keepInSight() {
  const v = model.settings.view, cw = canvas.clientWidth, ch = canvas.clientHeight, b = VT.boundsOf(model.layers.filter((l) => l.visible));
  if (!b || !cw || !ch) return;
  if (![v.zoom, v.x, v.y].every(Number.isFinite)) return void Object.assign(v, { zoom: 1, x: 0, y: 0 });
  v.zoom = clamp(v.zoom, ...ZOOM);
  const k = Math.min(cw / model.width, ch / model.height) * 0.94 * v.zoom;
  const fix = (pos, size, from, len, full) => { // ขอบตัวละครบนจอ: ต้องล้ำเข้ามาอย่างน้อย 35%
    const a = size / 2 + pos * size + (from - full / 2) * k, w = len * k, need = Math.min(w, size) * 0.35;
    return pos + (clamp(a, need - w, size - need) - a) / size;
  };
  v.x = fix(v.x, cw, b.x, b.w, model.width);
  v.y = fix(v.y, ch, b.y, b.h, model.height);
}
canvas.addEventListener('wheel', (e) => {
  if (!model) return;
  e.preventDefault();
  const at = { x: e.clientX, y: e.clientY };
  zoomView(at, at, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); // ctrlKey = หุบ/กางนิ้วบนแทร็กแพด
  changed();
}, { passive: false });
$('#fitBtn').onclick = () => { if (model) { model.settings.view = { zoom: 1, x: 0, y: 0 }; changed(); } };

/* ---------- ลูปหลัก ---------- */
let last = 0, nextBlink = 2, clock = 0;
// ขยับให้ดูสองสามรอบตอนกำลังปรับคอและตัว
let trying = null;
function tryOut(t, dt) {
  if (!trying) return;
  trying.left -= dt;
  if (trying.left <= 0) { trying = null; return; }
  const v = Math.sin((5 - trying.left) * 2.51) * Math.min(1, trying.left * 2);
  t.angleX = trying.kind === 'x' ? v : 0; t.angleZ = trying.kind === 'z' ? v : 0; t.angleY = 0;
}
function targetParams(now, dt) {
  if (VT.obsState) { rig.rawMouth = false; rig.shown = VT.obsState.shown; return VT.obsState.params; }
  const t = VT.neutralParams();
  clock += dt;
  watchPhone();
  const shaping = VT.points?.pose?.() || VT.mouthPlace?.pose() || VT.lightPen?.pose() || VT.fangTool?.pose();
  if (shaping) { rig.rawMouth = false; return shaping; } // กำลังปรับทรงของช่วงนั้น
  rig.rawMouth = true; // ท่านิ่งให้เห็นชิ้นปากตามที่วาด
  if (tab === 'paint' || VT.points?.editing || VT.transform?.editing) return t; // ท่านิ่งตอนวาดหรือวางจุด
  const source = phoneOn ? VT.phone : camOn ? tracker : null;
  if (!source && (tab === 'layers' || tab === 'parts')) return t;   // ท่านิ่งตอนจัดเลเยอร์ จะได้วางกรอบตรงภาพ
  rig.rawMouth = false;
  if (rig.mouthSet) t.mouthForm = model.settings.mouthRest;
  if (camOn && !phoneOn) {
    try { tracker.poll(now); } catch (err) { console.error(err); }
  }
  if (source) {
    let face = null;
    if (source.raw && (phoneOn || now - source.lastSeen < 800)) {
      if (needNeutral) { neutral = { ...source.raw }; neutralSource = source; needNeutral = false; }
      face = VT.paramsFromRaw(source.raw, neutral, {
        sensitivity: +$('#sens').value, faceSensitivity: +$('#faceSens').value, mirror: $('#mirror').checked, linkEyes: $('#linkEyes').checked, ...VT.faceCalib?.options(),
      });
      Object.assign(t, face);
      if (rig.mouthSet) t.mouthForm = clamp(face.mouthForm - 0.1 + model.settings.mouthRest, -1, 1);
    }
    VT.faceMask.update(face, source.raw, neutral || source.raw, dt, phoneOn || tracker.running);
  } else {
    const idle = $('#idle').checked;
    const follow = $('#follow').checked && manual.mouse ? toward(rig.head.cx, rig.head.cy, Math.max(220, innerWidth * 0.28)) : null;
    t.angleX = follow ? follow.x : manual.x + (idle ? Math.sin(clock * 0.6) * 0.07 : 0);
    t.angleY = follow ? -follow.y : manual.y + (idle ? Math.sin(clock * 0.43) * 0.05 : 0);
    if ($('#gaze').checked && manual.mouse) {
      const e = rig.eyes.L || rig.eyes.R;
      const both = rig.eyes.L && rig.eyes.R;
      const ex = both ? (rig.eyes.L.x + rig.eyes.R.x + rig.eyes.R.w) / 2 : e ? e.x + e.w / 2 : rig.head.cx;
      const g = toward(ex, e ? e.y + e.h / 2 : rig.head.cy, 240);
      t.gazeX = g.x; t.gazeY = g.y;
    }
    // เอียงคอ: แถบเลื่อน + ปุ่ม Q/E + ตามเมาส์ซ้าย-ขวา
    const keyTilt = (held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0);
    const mouseTilt = follow && $('#tiltFollow').checked ? follow.x * 0.6 : 0;
    t.angleZ = clamp(manual.z + keyTilt + mouseTilt, -1, 1);
    t.mouthOpen = manual.open;
    t.mouthTilt = manual.smirk || 0;
    t.browL = t.browR = manual.brow;
    t.eyeL = manual.eye;
    t.eyeR = manual.eyeR;
    if (idle) {
      if (clock > nextBlink + 0.18) nextBlink = clock + 2 + Math.random() * 3.5;
      if (clock > nextBlink) {
        const shut = Math.abs(clock - nextBlink - 0.09) / 0.09;
        t.eyeL = Math.min(manual.eye, shut);
        t.eyeR = Math.min(manual.eyeR, shut);
      }
    }
  }
  // ท่าแขนและลำตัว (กล้องไม่จับแขน จึงใช้ได้ทั้งตอนเปิดและปิดกล้อง)
  const a = manual.arms;
  for (const side of ['L', 'R']) {
    t[`arm${side}s`] = a[side + 's'] || 0;
    t[`arm${side}e`] = a[side + 'e'] || 0;
    t[`arm${side}w`] = a[side + 'w'] || 0;
    t[`curl${side}`] = a[side + 'c'] || 0;
  }
  if (manual.pose === 'wave') { t.armRe += Math.sin(clock * 7) * 0.14; t.armRw = Math.sin(clock * 7 - 0.6) * 0.3; }
  t.flap = manual.flap ? 1 : 0;
  t.lean = manual.lean + ($('#idle').checked && !source ? Math.sin(clock * 0.8) * 0.08 : 0);
  for (const f of hooks.target) f(t, source, dt);
  tryOut(t, dt);
  // กดค้าง Z / C เพื่อขยิบตาซ้าย / ขวา
  // ซ้าย-ขวาตามที่ตั้งชื่อเลเยอร์ไว้ (R L)
  const winkL = VT.nameFlip ? 'R' : 'L', winkR = VT.nameFlip ? 'L' : 'R';
  if (held.has('KeyZ')) t[`eye${winkL}`] = 0;
  if (held.has('KeyC')) t[`eye${winkR}`] = 0;
  // ปุ่มสีหน้าใช้ได้ทั้งตอนเปิดและปิดกล้อง
  const e = manual.expr;
  if (e === 'happy') { t.smileL = t.smileR = 1; t.mouthForm = 1; }
  if (e === 'closed') { t.eyeL = t.eyeR = 0; t.smileL = t.smileR = 0; }
  if (e === 'closedsmile') { t.eyeL = t.eyeR = 0; t.smileL = t.smileR = 1; t.mouthForm = 1; }
  if (e === 'sad') { t.mouthForm = -1; t.sad = 1; }
  if (e === 'angry') { t.mouthForm = -1; t.angry = 1; t.browL = t.browR = -0.3; }
  if (e === 'o') { t.mouthO = 1; t.mouthOpen = Math.max(t.mouthOpen, 0.4); }
  if (e === 'wink') { t[`eye${winkR}`] = 0; t[`smile${winkR}`] = 1; t.mouthForm = 1; }
  if (e === 'winkl') { t[`eye${winkL}`] = 0; t[`smile${winkL}`] = 1; t.mouthForm = 1; }
  if (e === 'grin') { t.grin = 1; t.mouthForm = 1; t.mouthOpen = 0; }
  if (source) VT.faceCalib?.show(t);
  // แลบลิ้นด้วยปุ่ม ใช้ท่าลิ้นที่ตั้งไว้ · อีโมทที่กำหนดลิ้นเองมาทีหลังจึงชนะ
  const tip = VT.tongueOf(model.settings);
  if (manual.tongue) Object.assign(t, { tongue: 1, tongueX: tip.x, tongueWag: tip.wag, tongueRoll: tip.roll, tongueCurl: tip.curl, tongueTwist: tip.twist });
  if (VT.emotes) rig.shown = VT.emotes.apply(t);
  VT.handTokens?.(rig.shown ||= new Set());
  if (VT.tongueUse(model.settings) !== 'all') t.tongue = 0; // ผู้ใช้เลือกไม่ใช้ลิ้น
  if (t.tongue > 0.02) { t.mouthOpen = Math.max(t.mouthOpen, tip.open * Math.min(1, t.tongue * 1.5)); t.grin = 0; t.mouthO *= 0.3; }
  if (look && now > look.until) look = null;
  if (look) {
    const [x, y] = look.from ? [[-1, 0], [0, -1], [1, 0], [0, 1]][Math.min(3, Math.floor(Math.max(0, now - look.from) / 1200))] : [look.x, look.y];
    Object.assign(t, { gazeX: x, gazeY: y, eyeL: 1, eyeR: 1, smileL: 0, smileR: 0, angleX: 0, angleY: 0, angleZ: 0 });
  }
  return t;
}

// บอกว่ากล้องจับสีหน้าอะไรได้
function showMood(live) {
  const p = params;
  const found = [];
  if (p.angry > 0.4) found.push('โมโห');
  else if (p.sad > 0.4) found.push('เศร้า');
  else if (p.smileL > 0.4) found.push('ยิ้ม');
  if (p.eyeL < 0.3 && p.eyeR < 0.3) found.push('หลับตา');
  else if (p.eyeL < 0.3 || p.eyeR < 0.3) found.push('ขยิบตา');
  if ((p.browL + p.browR) / 2 > 0.4) found.push('เลิกคิ้ว');
  const text = live ? `สีหน้าที่จับได้: ${found.join(' · ') || 'ปกติ'}` : '';
  const box = $('#mood');
  if (box.textContent !== text) box.textContent = text;
}

function step(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.25); // เครื่องช้าก็ยังตามเมาส์ทันเวลาจริง
  // หน้ากล้องบนมือถือ: จับหน้าอย่างเดียว ไม่วาดตัวละคร เครื่องจะได้ไม่ร้อน
  if (VT.app?.camOnly) {
    last = now;
    if (model && rig) targetParams(now, dt); else if (camOn) tracker.poll(now);
    return;
  }
  const dpr = Math.min(devicePixelRatio || 1, 2) * quality();
  const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
  // จอโมเดลถูกซ่อนอยู่ (เช่น ตอนวาด) ไม่ต้องคำนวณอะไร
  if (!cw || !ch) { last = now; blankFor = 0; findBtn.hidden = true; return; }
  last = now;
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  if (!model) return;
  const target = targetParams(now, dt);
  const mouthSpeed = Math.max(VT.mic?.on ? 30 : 0, 40 - 32 * model.settings.mouthSmooth); // ปากตามเสียงต้องไวกว่าปกติ
  for (const k of Object.keys(params)) {
    const speed = /^mouth/.test(k) ? mouthSpeed : /^eye/.test(k) ? (target[k] < params[k] ? 70 : 36) : (camOn || phoneOn) && /^(angle|pos)/.test(k) ? 8 : 14; // กล้องมือถือสั่นง่าย จึงเกลี่ยการหันให้นุ่มขึ้น
    params[k] += (target[k] - params[k]) * (1 - Math.exp(-dt * speed));
  }
  rig.update(dt, params);
  if (rig.trouble) { status(`ชิ้น "${rig.trouble}" ขยับไม่ได้ ชิ้นอื่นยังใช้ได้ตามปกติ ส่งข้อความนี้ให้คนแก้โปรแกรมได้เลย`, 12000); rig.trouble = ''; }
  showMood(!!(camOn || phoneOn));
  const v = model.settings.view;
  const fit = VT.party?.fit || 1, scale = Math.min(cw / model.width, ch / model.height) * 0.94 * v.zoom * fit; // มีเพื่อนในห้อง: ย่อให้พอดีทุกคน
  view = { scale, x: (cw - model.width * scale) / 2 + (v.x * fit + (VT.party?.shift || 0)) * cw, y: (ch - model.height * scale) / 2 + v.y * fit * ch };
  renderer.draw(rig, view, highlight);
  for (const f of hooks.frame) f(now, dt);
  if (now - looked > 700) { looked = now; lookForModel(); }
}

/* ---------- ความลื่น: เครื่องไม่ไหวเข้าโหมดประหยัดเอง พอไหวแล้วค่อย ๆ คืน ---------- */
// ขั้นของโหมดประหยัด: q = ความคม, fx = แสงและฉากแบบเบา, cam = เว้นช่วงอ่านกล้อง (มิลลิวินาที)
const ECO = [{ q: 1, fx: 0, cam: 0 }, { q: 0.8, fx: 0, cam: 40 }, { q: 0.65, fx: 1, cam: 60 }, { q: 0.5, fx: 1, cam: 90 }], MAX = ECO.length - 1;
const gpu = renderer.device;
let slow = gpu.software; // เครื่องช้ามาก ยอมลดความคมเพิ่มอีกขั้น
let level = 0, frames = [], total = 0, fps = 0, bad = 0, good = 0, first = 0, settled = false, patience = 14, trial = 0, was = '', told = false;
let sharp = 'auto';
try { sharp = localStorage.getItem('vtm-sharp') || 'auto'; } catch { /* ใช้อัตโนมัติ */ }
if (!['auto', 'high', 'low', 'eco'].includes(sharp)) sharp = 'auto';
const lean = () => (sharp === 'auto' ? level : sharp === 'high' ? 0 : MAX);
const least = () => (slow || lean() === MAX ? 0.5 : 0.8) / Math.min(devicePixelRatio || 1, 2);
const quality = () => Math.max(Math.min(1, least()), ECO[lean()].q);
VT.eco = { full: false, get level() { return lean(); }, get fx() { return !this.full && ECO[lean()].fx; }, get cam() { return VT.app?.camOnly ? 0 : ECO[lean()].cam; } };
function calm() { frames = []; total = 0; }
function restart() { level = bad = good = first = trial = 0; settled = false; patience = 14; calm(); }
function setLevel(n) {
  level = n; bad = good = 0;
  renderer.detail = lean() ? 0.75 : 1;
  if (n > 1 && !told) { told = true; later('เครื่องเริ่มช้า เข้าโหมดประหยัดให้แล้ว · ปรับได้ที่ ปรับ > ความลื่นและโหมดประหยัด', 6000); }
}
function pace(gap) {
  if (!model || !canvas.width || gap > 4000 || document.hidden) return calm();
  frames.push(gap); total += gap;
  if (total < 1500 || frames.length < 4) return;
  const mid = frames.sort((a, b) => a - b)[frames.length >> 1];
  fps = Math.round((frames.length * 1000) / total);
  calm();
  tellPace();
  renderer.detail = lean() ? 0.75 : 1;
  if (sharp !== 'auto') return;
  // เปิดหรือปิดกล้อง แสง ฉาก: งานของเครื่องเปลี่ยน เริ่มดูใหม่
  const s = model.settings, now = [camOn, phoneOn, !!s.light?.on, !!s.scene?.on].join();
  if (now !== was) { if (was) { settled = false; patience = 14; bad = good = first = 0; } was = now; return; }
  if (trial) trial--;
  if (mid > 24) {
    good = 0;
    if (settled) return;
    if (++bad < (level || mid > 60 ? 1 : 2)) return; // สะดุดครั้งเดียวไม่นับ
    if (!first) first = mid;
    if (trial) { patience = Math.min(400, patience * 2); trial = 0; } // คืนแล้วช้าอีก รอบหน้ารอนานขึ้น
    if (mid > 60) slow = true;
    if (level < MAX) return setLevel(mid > 60 ? Math.min(MAX, level + 2) : level + 1);
    // ลดจนสุดแล้วไม่เร็วขึ้น แปลว่าจอหรือเครื่องล็อกไว้ที่ 30 ภาพ: คืนความคมแล้วเลิกลอง
    settled = true;
    if (mid > first * 0.93 && mid < 45) setLevel(0);
    return;
  }
  bad = 0; first = 0;
  if (level && mid < 18.5 && ++good >= patience) { trial = 4; setLevel(level - 1); }
}
function tellPace() {
  const box = $('#pace');
  if (!box.offsetParent) return;
  const px = [...renderer.merged.values(), ...renderer.textures.values()].reduce((n, t) => n + t.pixels, 0), full = model.layers.reduce((n, l) => n + l.canvas.width * l.canvas.height, 0);
  box.textContent = `${fps} ภาพ/วินาที · ${model.layers.length} เลเยอร์ · รูปบนจอ ${(px / 1e6).toFixed(1)} จากเต็ม ${(full / 1e6).toFixed(1)} ล้านพิกเซล`
    + (gpu.software ? ' · เบราว์เซอร์ไม่ได้ใช้การ์ดจอ ทำให้ช้า เปิดได้ที่ตั้งค่าเบราว์เซอร์ > ระบบ > ใช้การเร่งกราฟิก แล้วเปิดเบราว์เซอร์ใหม่' : '')
    + (lean() ? ` · โหมดประหยัดขั้น ${lean()}/${MAX}: ลดความคม${VT.eco.fx ? ' ละออง และรายละเอียดแสง' : ''} อ่านกล้องห่างขึ้น` : '');
}
$('#sharp').value = sharp;
if (renderer.missing) setTimeout(() => status('เบราว์เซอร์นี้เปิด WebGL ไม่ได้ จึงแสดงตัวละครไม่ได้ · เปิด "ใช้การเร่งกราฟิก" ในตั้งค่าเบราว์เซอร์ > ระบบ หรือลอง Chrome', 0), 1500);
if (gpu.software) setTimeout(() => !VT.app.camOnly && later('เบราว์เซอร์ไม่ได้ใช้การ์ดจอ ภาพจะกระตุก · เปิดที่ตั้งค่าเบราว์เซอร์ > ระบบ > ใช้การเร่งกราฟิก แล้วเปิดเบราว์เซอร์ใหม่', 15000), 4000);
$('#sharp').onchange = (e) => {
  sharp = e.target.value; restart(); renderer.detail = lean() ? 0.75 : 1; tellPace();
  try { localStorage.setItem('vtm-sharp', sharp); } catch { /* ใช้ได้แค่รอบนี้ */ }
};

/* ---------- ตัวละครหายจากจอ: รู้เอง แล้วพากลับมา ---------- */
let looked = 0, blankFor = 0, seenOnce = false, broken = '';
const findBtn = $('#findModel');
// ดูจากตำแหน่งของชิ้นส่วน ไม่อ่านภาพกลับจากการ์ดจอ (ทำให้ภาพสะดุด)
function lookForModel() {
  let seen = 0;
  if (!renderer.lost) for (const it of rig.items) {
    if (it.virtual || !it.layer.visible || it.alpha * it.layer.opacity < 0.05) continue;
    const b = renderer.screenBox(it, view, canvas.width, canvas.height);
    if (b) seen += b.w * b.h;
  }
  let blank = seen < 400;
  // ซูมเข้าไปลึก: กรอบชิ้นส่วนอาจคลุมจอแต่ตรงนั้นโปร่งใส ต้องดูว่ามีลายจริงไหม
  if (!blank && model.settings.view.zoom > 3) {
    blank = true;
    for (let i = 0; i < 49 && blank; i++) if (VT.partsAt({ x: (((i % 7) + 0.5) / 7 * canvas.width - view.x) / view.scale, y: (((i / 7 | 0) + 0.5) / 7 * canvas.height - view.y) / view.scale }, true).length) blank = false;
  }
  blankFor = blank && tab !== 'paint' ? blankFor + 1 : 0;
  // เปิดงานมาแล้วไม่เห็นตัวละครเลย: จัดกลางจอให้ทันที
  if (blankFor === 2 && !seenOnce) { bringBack(); return; }
  if (!blank) seenOnce = true;
  findBtn.hidden = blankFor < 2;
}
function bringBack() {
  if (!model) return;
  seenOnce = true;
  model.settings.view = { zoom: 1, x: 0, y: 0 };
  highlight = null;
  rebuild();
  changed();
}
findBtn.onclick = () => {
  bringBack();
  setTimeout(() => {
    if (blankFor > 1) status(`ยังไม่เห็นตัวละคร (${model.layers.filter((l) => l.visible).length}/${model.layers.length} เลเยอร์${renderer.lost ? ' · การ์ดจอหยุดทำงาน' : ''}${broken ? ' · ' + broken : ''}) งานยังอยู่ ลองโหลดหน้าใหม่`, 0);
  }, 2600);
};
canvas.addEventListener('webglcontextlost', () => status('การ์ดจอรีเซ็ต กำลังวาดตัวละครใหม่ …', 0));
canvas.addEventListener('webglcontextrestored', () => { if (model) rebuild(); status('วาดตัวละครกลับมาแล้ว', 3000); });

// เฟรมไหนผิดพลาดก็ข้ามไป ไม่ให้ภาพหยุดทั้งโปรแกรม
let drawn = 0;
(function loop(now) {
  requestAnimationFrame(loop);
  if (now) {
    if (now - drawn < (sharp === 'eco' ? 30 : 12)) return; // จอ 120/144 Hz ไม่ต้องวาดทุกครั้ง · ประหยัดแบต = 30 ภาพ/วินาที
    pace(now - drawn);
    drawn = now;
  }
  try { step(now || performance.now()); broken = ''; } catch (err) {
    if (broken !== err.message) { broken = err.message; console.error(err); status('มีบางอย่างผิดพลาด: ' + err.message + ' · งานยังอยู่ ส่งข้อความนี้ให้คนแก้โปรแกรมได้เลย', 12000); }
  }
})();

// ให้โมดูลวาดรูปและวางจุดเรียกใช้
VT.app = {
  camOnly: false,
  saveNow, starterData, demo: (kind) => { trying = { kind, left: 5 }; }, get camOn() { return camOn; },
  serialize: () => model && VT.serialize(model),
  zoomView, el, clamp, canvas, stage, status, changed, rebuild, renderSettings,
  setModel, openExample, exampleKey, remember, exportFile, rebuildSoon, renderLists, assignMany,
  // ค่าดิบจากกล้องที่ใช้อยู่ (ไม่มีหรือเก่าเกินคืน null)
  faceRaw() {
    const source = phoneOn ? VT.phone : camOn ? tracker : null;
    return source?.raw && (phoneOn || performance.now() - source.lastSeen < 800) ? source.raw : null;
  },
  // ใช้ตอนย้อนกลับ/ทำซ้ำ
  restore(m) {
    model = m;
    rebuild();
    setBg(m.settings.bg, false);
    renderSettings();
    showTab(tab);
    changed();
  },
  hooks, params, manual, slider, tracker, renderer, setBg,
  get model() { return model; },
  get rig() { return rig; },
  get view() { return view; },
  get tab() { return tab; },
  set highlight(id) { highlight = id; },
};

// ใช้ตอนทดสอบ
VT.debug = { get model() { return model; }, get rig() { return rig; }, params, manual, step, pace, openFile, layerAt, renderer };
})();
