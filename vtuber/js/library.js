'use strict';
// คลังตัวละคร: เก็บไว้ในโปรแกรม (IndexedDB) เลือกสลับได้ เปิดใหม่ก็ยังอยู่
(() => {
const VT = window.VT, app = VT.app, el = app.el;
const panel = document.querySelector('#chars');

const list = async () => (await VT.store.get('chars')) || [];

// รูปย่อ: ตัดเฉพาะช่วงหัวจากเลเยอร์ที่เห็นตอนหน้าปกติ
function thumb(m) {
  const size = 128, c = VT.makeCanvas(size, size), g = c.getContext('2d');
  const H = VT.headFrame(m), k = size / (H.r * 2.8);
  g.setTransform(k, 0, 0, k, size / 2 - H.cx * k, size / 2 - H.cy * k);
  const hasClosed = m.layers.some((l) => l.part === 'mouth_smile_closed');
  const split = m.layers.some((l) => l.visible && /^mp_(line|lip)/.test(l.part));
  for (const l of m.layers) {
    if (split && /^(mouth_|mp_(inside|tongue|teeth|molar))/.test(l.part)) continue;
    if (!l.visible || /^eye_(closed|smile)$/.test(l.part) || (hasClosed && /^mouth_(?!smile_closed)/.test(l.part))) continue;
    g.globalAlpha = l.opacity;
    VT.drawLayer(g, l);
  }
  return c.toDataURL('image/png');
}

// เขียนตัวละครลงคลัง (ตัวใหม่จะได้รหัสและชื่อให้)
async function store(m) {
  const all = await list();
  let meta = all.find((x) => x.id === m.charId);
  if (!m.charId) m.charId = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  if (!meta) {
    let n = all.length + 1;
    while (all.some((x) => x.name === `ตัวละคร ${n}`)) n++;
    meta = { id: m.charId, name: `ตัวละคร ${n}` };
    all.push(meta);
  }
  delete m.settings.example;
  meta.thumb = thumb(m);
  await VT.store.save(m, `char:${m.charId}`);
  await VT.store.put('chars', all);
  app.remember(m);
  return meta;
}

// ก่อนสลับตัว: เก็บงานของตัวที่เปิดอยู่ไว้ก่อน จะได้ไม่หาย
async function keep() {
  const m = app.model;
  if (!m) return;
  if (m.settings.example) return VT.store.save(m, app.exampleKey(m.settings.example));
  return store(m);
}

async function saveCurrent() {
  if (!app.model) return app.status('ยังไม่มีโมเดลให้บันทึก');
  try {
    const meta = await store(app.model);
    app.status(`เซฟ "${meta.name}" ไว้ในโปรแกรมแล้ว กด "เลือกตัวละคร" เพื่อสลับ`, 5000);
    if (!panel.hidden) render();
  } catch (err) {
    console.error(err);
    app.status('เซฟไม่สำเร็จ: ' + err.message + ' · ลองส่งออกเป็นไฟล์แทน', 9000);
  }
}

// ตัวละครที่มากับโปรแกรม
const STARTERS = [{ id: 'example', name: 'มะลิ', img: 'img/starter-mali.webp' }, { id: 'firefly', name: 'หิ่งห้อย', img: 'img/starter-firefly.webp' }];

async function pick(id, fresh = false) {
  try {
    await keep();
    if (STARTERS.some((s) => s.id === id)) { if (!await app.openExample(fresh, id)) return; app.status(fresh ? 'โหลดตัวละครเริ่มต้นใหม่แล้ว' : 'เปิดตัวละครเริ่มต้นแล้ว'); }
    else {
      const m = await VT.store.load(`char:${id}`);
      if (!m) throw new Error('ไม่พบข้อมูลตัวละครนี้');
      m.charId = id;
      app.setModel(m, 'live', false);
      app.remember(m);
    }
    close();
  } catch (err) {
    console.error(err);
    app.status('เปิดตัวละครไม่ได้: ' + err.message, 8000);
  }
}

async function rename(id, name) {
  const all = await list(), meta = all.find((x) => x.id === id);
  if (meta && name.trim()) meta.name = name.trim();
  await VT.store.put('chars', all);
  render();
}

async function remove(meta) {
  if (!confirm(`ลบ "${meta.name}" ออกจากโปรแกรม? กู้คืนไม่ได้`)) return;
  await VT.store.put('chars', (await list()).filter((x) => x.id !== meta.id));
  await VT.store.remove(`char:${meta.id}`);
  if (app.model?.charId === meta.id) { delete app.model.charId; app.changed(); }
  render();
}

// เปิดสำเนาเป็นตัวละครใหม่ ไม่ทับตัวที่มีอยู่
async function restoreSpare(spare) {
  try {
    await keep();
    const m = await VT.deserialize(spare.text);
    delete m.charId; delete m.settings.example;
    app.setModel(m, 'live');
    close();
    app.status('กู้คืนเป็นตัวละครใหม่แล้ว กด "เซฟตัวละคร" ถ้าต้องการเก็บไว้', 7000);
  } catch (err) { console.error(err); app.status('กู้คืนไม่ได้: ' + err.message, 8000); }
}

async function render() {
  const all = await list(), spare = await VT.store.get('backup');
  const cards = all.map((meta) => {
    const name = el('input', { type: 'text', value: meta.name, title: 'แก้ชื่อได้' });
    name.onchange = () => rename(meta.id, name.value);
    const now = app.model?.charId === meta.id;
    return el('div', { className: 'char' + (now ? ' on' : '') },
      el('img', { src: meta.thumb, alt: '', onclick: () => pick(meta.id) }), name,
      el('div', { className: 'row' },
        el('button', { textContent: now ? 'ใช้อยู่' : 'เลือก', className: now ? '' : 'primary', onclick: () => (now ? close() : pick(meta.id)) }),
        el('button', { textContent: 'ลบ', onclick: () => remove(meta) })));
  });
  const mine = app.model?.settings.example;
  const starters = STARTERS.map((s) => {
    const now = !!mine && !app.model.charId && (mine === true ? 'example' : mine) === s.id;
    return el('div', { className: 'char' + (now ? ' on' : '') },
      el('img', { src: s.img, alt: '', onclick: () => (now ? close() : pick(s.id)) }), el('strong', { textContent: s.name }),
      el('div', { className: 'row' },
        el('button', { textContent: now ? 'ใช้อยู่' : 'เลือก', className: now ? '' : 'primary', onclick: () => (now ? close() : pick(s.id)) }),
        el('button', { textContent: 'คืนค่าเดิม', title: 'โหลดใหม่เหมือนตอนแรก', onclick: () => { if (confirm(`โหลด "${s.name}" ใหม่เหมือนตอนแรก? สิ่งที่แก้กับตัวนี้ไว้จะหายไป`)) pick(s.id, true); } })));
  });
  panel.replaceChildren(el('div', { className: 'box' },
    el('h2', { textContent: 'เลือกตัวละคร' }),
    el('h3', { textContent: 'ตัวละครเริ่มต้น' }), el('div', { className: 'grid' }, ...starters),
    el('h3', { textContent: 'ตัวละครของฉัน' }),
    cards.length ? el('div', { className: 'grid' }, ...cards) : el('p', { className: 'hint', textContent: 'ยังไม่มีตัวละครที่เซฟไว้ กด "เซฟตัวละคร" เพื่อเก็บตัวที่เปิดอยู่' }),
    VT.backup.box(),
    el('button', { className: 'wide', textContent: 'เซฟตัวที่เปิดอยู่เป็นตัวใหม่', onclick: () => { if (app.model) delete app.model.charId; saveCurrent(); } }),
    ...(spare ? [el('button', { className: 'wide', textContent: `กู้คืนงานฉบับ ${new Date(spare.at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}`, onclick: () => restoreSpare(spare) })] : []),
    el('h3', { textContent: 'ไฟล์ของตัวเดียว' }),
    el('button', { className: 'wide', textContent: 'ส่งออกเฉพาะตัวที่เปิดอยู่ (.vtm)', onclick: () => app.exportFile() }),
    VT.psdBox(),
    el('button', { className: 'wide', textContent: 'เปิดจากไฟล์ .vtm', onclick: () => { close(); document.querySelector('#projFile').click(); } }),
    el('button', { className: 'wide', textContent: 'ปิด', onclick: close })));
}

function close() { panel.hidden = true; }

document.querySelector('#saveBtn').onclick = saveCurrent;
const open = () => { panel.hidden = false; render(); };
document.querySelector('#charBtn').onclick = open;
panel.onclick = (e) => { if (e.target === panel) close(); };
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

VT.library = { open, keep, saveCurrent, thumb };
})();
