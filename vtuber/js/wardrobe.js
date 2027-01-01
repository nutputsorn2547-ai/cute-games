'use strict';
// ตู้เสื้อผ้า: เซฟผม ชุด และของเป็นชุด ๆ สลับด้วยปุ่มเดียว · ตู้รวมใช้ข้ามตัวละครได้
(() => {
const VT = window.VT, app = VT.app, el = app.el, { btn, hint, range } = VT.ui, box = document.querySelector('#wearBox');
const KINDS = {
  hair: { label: 'ผม', one: true, is: (p) => /^(hair_|ahoge$)/.test(p) },
  cloth: { label: 'ชุด', one: true, is: (p) => /^(torso_|body$|shoulder|upperarm|forearm|skirt|coat|collar_back|cloth_back|sleeve_back|thigh|shin|foot)/.test(p) },
  item: { label: 'ของ', one: false, is: (p) => /^(accessory|hat|hat_back|charm|cord|deco|wing|face_item|stage_item)$/.test(p) },
};
// ลำดับจากหลังไปหน้า ใช้หาที่แทรกเมื่อยังไม่มีชิ้นชนิดนั้น
const ORDER = ['wing', 'tail', 'hat_back', 'hair_back', 'cloth_back', 'collar_back', 'thigh', 'shin', 'foot', 'torso_lower', 'neck', 'torso_mid', 'torso_upper', 'body', 'skirt', 'upperarm', 'sleeve_back', 'forearm', 'hand', 'finger', 'shoulder', 'coat', 'deco', 'cord', 'hair_ear', 'ear', 'face', 'hair_side', 'hair_front', 'ahoge', 'accessory', 'hat', 'charm'];
const state = () => { const s = app.model.settings; if (!s.wear?.items) s.wear = { items: [], on: {} }; return s.wear; };
const keyOf = (l) => VT.layerKey(l);
const layersOf = (it) => app.model.layers.filter((l) => l.key && it.layers.includes(l.key));
const worn = (it) => (KINDS[it.kind].one ? state().on[it.kind] === it.id : (state().on.item || []).includes(it.id));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
let editing = null, waiting = false, all = false, shared = [];

// แสดงเฉพาะเลเยอร์ของที่ใส่อยู่ ชิ้นที่ไม่ได้อยู่ในตู้ไม่ถูกแตะ
function dress() {
  const W = state(), managed = new Set(W.items.flatMap((i) => i.layers)), on = new Set(W.items.filter(worn).flatMap((i) => i.layers));
  for (const l of app.model.layers) if (l.key && managed.has(l.key)) l.visible = on.has(l.key);
}
function refresh() { dress(); app.rebuild(); app.renderLists(); app.changed(); render(); }
function wear(it, force) {
  const on = state().on;
  if (KINDS[it.kind].one) { if (on[it.kind] === it.id && !force) return; on[it.kind] = it.id; }
  else { const set = new Set(on.item || []); if (force ?? !set.has(it.id)) set.add(it.id); else set.delete(it.id); on.item = [...set]; }
  refresh();
}
function nameFor(kind) { let n = 1; while (state().items.some((i) => i.name === `${KINDS[kind].label} ${n}`)) n++; return `${KINDS[kind].label} ${n}`; }
function add(kind, layers, name) {
  const it = { id: newId(), kind, name: name || nameFor(kind), key: '', layers: layers.map(keyOf) };
  state().items.push(it);
  return it;
}
function saveWorn(kind) {
  const now = app.model.layers.filter((l) => l.visible && KINDS[kind].is(l.part));
  if (kind === 'item') { // ของ: เก็บเฉพาะชิ้นที่ยังไม่อยู่ในตู้
    const kept = new Set(state().items.filter((i) => i.kind === 'item').flatMap((i) => i.layers)), fresh = now.filter((l) => !kept.has(l.key));
    if (!fresh.length) return app.status(now.length ? 'ของที่ใส่อยู่เก็บเข้าตู้หมดแล้ว' : 'ยังไม่มีของประดับที่ใส่อยู่', 4000);
    for (const l of fresh) { const it = add('item', [l], l.name); state().on.item = [...(state().on.item || []), it.id]; }
    return refresh();
  }
  if (!now.length) return app.status(`ยังไม่มีชิ้นที่เป็น${KINDS[kind].label}`, 4000);
  const it = add(kind, now);
  state().on[kind] = it.id; editing = it.id;
  refresh();
  app.status(`เซฟ "${it.name}" แล้ว เพิ่ม${KINDS[kind].label}ใหม่ แล้วกดสลับได้เลย`, 5000);
}

/* ---------- เพิ่มเลเยอร์จากที่อื่นเข้าตัวละครนี้ ---------- */
const frame = (m) => { const h = VT.headFrame(m); return { cx: h.cx, cy: h.cy, r: h.r, face: m.layers.some((l) => l.part === 'face'), w: m.width, h: m.height }; };
function bring(layers, from, kind, name) {
  const m = app.model, to = frame(m), same = from.w === m.width && from.h === m.height && !from.other;
  // ไฟล์ขนาดเดียวกันวางตรงตำแหน่งเดิม ไม่งั้นย่อขยายให้เข้ากับหัวของตัวนี้
  const k = same ? 1 : from.face || from.other ? to.r / from.r : m.height / from.h;
  const ax = same ? 0 : from.face || from.other ? from.cx : from.w / 2, ay = same ? 0 : from.face || from.other ? from.cy : 0, bx = same ? 0 : from.face || from.other ? to.cx : m.width / 2, by = same ? 0 : from.face || from.other ? to.cy : 0;
  const ids = new Set(layers.map((l) => l.id));
  for (const l of layers) {
    const cx = l.x + l.dx + l.w / 2, cy = l.y + l.dy + l.h / 2;
    l.x = bx + (cx - ax) * k - l.w / 2; l.y = by + (cy - ay) * k - l.h / 2; l.dx = l.dy = 0; l.scale *= k;
    delete l.key; l.visible = true;
    if (l.clip !== undefined && !ids.has(l.clip)) delete l.clip;
    const rank = ORDER.indexOf(VT.physType(l.part)), same = m.layers.map((o) => o.part).lastIndexOf(l.part);
    let at = same >= 0 ? same + 1 : 0;
    if (same < 0) m.layers.forEach((o, i) => { const q = ORDER.indexOf(VT.physType(o.part)); if (q >= 0 && q <= rank) at = i + 1; });
    m.layers.splice(at, 0, l);
  }
  // ของเดิมที่ใส่อยู่ต้องมีในตู้ก่อน ไม่งั้นจะซ้อนกับของใหม่
  if (KINDS[kind].one && !state().items.some((i) => i.kind === kind)) {
    const old = m.layers.filter((l) => !layers.includes(l) && l.visible && KINDS[kind].is(l.part));
    if (old.length) { const it = add(kind, old); state().on[kind] = it.id; }
  }
  const it = add(kind, layers, name);
  if (KINDS[kind].one) state().on[kind] = it.id; else state().on.item = [...(state().on.item || []), it.id];
  editing = it.id;
  refresh();
  return it;
}
async function fromPsd(file, kind) {
  try {
    app.status('กำลังอ่านไฟล์ …', 0);
    const m = await VT.loadPSD(await file.arrayBuffer()), K = KINDS[kind];
    VT.sortDeco(m); VT.splitPairs(m);
    let list = m.layers.filter((l) => l.visible && K.is(l.part));
    // ไฟล์ที่มีแต่ผมหรือชุดอย่างเดียว ชื่ออาจเดาไม่ออก: เอาทั้งหมด แล้วให้ชนิดตั้งต้นตามหมวด
    if (!list.length) { list = m.layers.filter((l) => l.visible && l.part === 'other'); for (const l of list) l.part = { hair: 'hair_front', cloth: 'torso_upper', item: 'deco' }[kind]; }
    if (!list.length) throw new Error(`ไม่พบเลเยอร์ที่เป็น${K.label}ในไฟล์นี้`);
    const it = bring(list, frame(m), kind, file.name.replace(/\.[^.]+$/, ''));
    app.status(`เพิ่ม "${it.name}" ${list.length} ชิ้นแล้ว เช็กชนิดได้ในแท็บชิ้นส่วน`, 7000);
  } catch (err) { console.error(err); app.status('เพิ่มไม่ได้: ' + err.message, 8000); }
}

/* ---------- ตู้รวม (ใช้ข้ามตัวละคร) ---------- */
function picture(layers) {
  const c = VT.makeCanvas(96, 96), g = c.getContext('2d'), b = VT.boundsOf(layers);
  if (!b) return '';
  const k = Math.min(92 / b.w, 92 / b.h);
  g.imageSmoothingQuality = 'high';
  g.setTransform(k, 0, 0, k, 48 - (b.x + b.w / 2) * k, 48 - (b.y + b.h / 2) * k);
  for (const l of layers) { g.globalAlpha = l.opacity; VT.drawLayer(g, l); }
  return c.toDataURL('image/png');
}
const thumbs = new Map();
function thumb(it) {
  const list = layersOf(it), sig = list.map((l) => `${l.id}:${l.version}:${VT.layerSig(l)}`).join();
  if (thumbs.get(it.id)?.sig !== sig) thumbs.set(it.id, { sig, url: picture(list) });
  return thumbs.get(it.id).url;
}
async function share(it) {
  const list = layersOf(it), m = app.model;
  if (!list.length) return;
  try {
    const mini = { width: m.width, height: m.height, layers: list, settings: { ...VT.defaultSettings(), physics: m.settings.physics } }, id = newId();
    await VT.store.put(`wear:${id}`, VT.serialize(mini));
    shared = [...((await VT.store.get('wears')) || []), { id, kind: it.kind, name: it.name, thumb: picture(list), from: { ...frame(m), other: true } }];
    await VT.store.put('wears', shared);
    app.status(`เก็บ "${it.name}" เข้าตู้รวมแล้ว เปิดตัวละครอื่นแล้วหยิบมาใส่ได้`, 6000);
    render();
  } catch (err) { console.error(err); app.status('เก็บไม่สำเร็จ: ' + err.message, 7000); }
}
async function take(w) {
  try {
    const text = await VT.store.get(`wear:${w.id}`);
    if (!text) throw new Error('ไม่พบข้อมูลชิ้นนี้');
    bring((await VT.deserialize(text)).layers, w.from, w.kind, w.name);
    app.status(`ใส่ "${w.name}" แล้ว ถ้าไม่พอดี ปรับขนาดและตำแหน่งได้ตรงนี้เลย`, 7000);
  } catch (err) { console.error(err); app.status('ใส่ไม่ได้: ' + err.message, 7000); }
}
async function toss(w) {
  if (!confirm(`ลบ "${w.name}" ออกจากตู้รวม?`)) return;
  shared = shared.filter((x) => x.id !== w.id);
  await VT.store.put('wears', shared); await VT.store.remove(`wear:${w.id}`);
  render();
}

/* ---------- หน้าจอ ---------- */
const keyName = (code) => (code ? code.replace(/^(Key|Digit)/, '') : 'ไม่มีปุ่ม');
function editor(it) {
  const name = el('input', { type: 'text', value: it.name });
  name.setAttribute('aria-label', 'ชื่อ');
  name.onchange = () => { it.name = name.value.trim() || it.name; app.changed(); render(); };
  const mine = layersOf(it), list = el('div', { className: 'wearlist' });
  for (const l of [...app.model.layers].reverse()) {
    if (!all && !KINDS[it.kind].is(l.part) && !mine.includes(l)) continue;
    const t = el('input', { type: 'checkbox', checked: mine.includes(l), onchange: () => { const k = keyOf(l); it.layers = t.checked ? [...it.layers, k] : it.layers.filter((x) => x !== k); if (!t.checked) l.visible = true; refresh(); } });
    const pic = VT.thumbOf?.(l), img = pic instanceof HTMLCanvasElement ? el('img', { src: pic.toDataURL(), alt: '' }) : el('img', { src: pic || '', alt: '' });
    list.append(el('label', {}, t, img, el('span', { textContent: `${l.name} · ${VT.PARTS[l.part].label}` })));
  }
  // ขยับทั้งชุดพร้อมกัน
  let last = { x: 0, y: 0, s: 1 };
  const nudge = (v) => {
    const now = { ...last, ...v }, b = VT.boundsOf(mine), cx = b.x + b.w / 2, cy = b.y + b.h / 2, k = now.s / last.s, r = VT.headFrame(app.model).r;
    for (const l of mine) { l.dx += (l.x + l.dx + l.w / 2 - cx) * (k - 1) + (now.x - last.x) * r; l.dy += (l.y + l.dy + l.h / 2 - cy) * (k - 1) + (now.y - last.y) * r; l.scale *= k; }
    last = now; app.rebuildSoon(); app.changed();
  };
  return el('fieldset', {}, name,
    btn(waiting ? 'กดปุ่มที่ต้องการ …' : `ปุ่มลัด: ${keyName(it.key)} (กดเพื่อเปลี่ยน)`, () => { waiting = !waiting; render(); }),
    ...(mine.length ? [el('details', { className: 'fold' }, el('summary', { textContent: 'ปรับขนาดและตำแหน่งทั้งชุด' }), range('ขนาด', 1, 0.5, 2, 0.01, (s) => nudge({ s })), range('เลื่อน ↔', 0, -1, 1, 0.01, (x) => nudge({ x })), range('เลื่อน ↕', 0, -1, 1, 0.01, (y) => nudge({ y })))] : []),
    el('details', { className: 'fold', open: !mine.length }, el('summary', { textContent: `ชิ้นในนี้ (${mine.length})` }), VT.ui.tick('แสดงทุกชิ้นของตัวละคร', all, (v) => { all = v; render(); }), list),
    btn('เก็บเข้าตู้รวม ใช้กับตัวละครอื่นได้', () => share(it)),
    el('div', { className: 'row' }, btn('เอาออกจากตู้', () => {
      const W = state(), gone = new Set(it.layers), still = new Set(W.items.filter((x) => x !== it).flatMap((x) => x.layers)), wasOn = worn(it);
      const extra = mine.filter((l) => !still.has(l.key));
      if (!confirm(wasOn ? `เอา "${it.name}" ออกจากตู้? ภาพยังอยู่บนตัวละคร` : `ลบ "${it.name}" และภาพ ${extra.length} ชิ้นของมัน?`)) return;
      W.items = W.items.filter((x) => x !== it); W.on.item = (W.on.item || []).filter((x) => x !== it.id);
      if (!wasOn) app.model.layers = app.model.layers.filter((l) => !extra.includes(l) || !gone.has(l.key));
      else if (KINDS[it.kind].one) delete W.on[it.kind];
      editing = null; refresh();
      if (wasOn) { for (const l of extra) l.visible = true; app.rebuild(); app.renderLists(); }
    }, ''), btn('เสร็จ', () => { editing = null; waiting = false; render(); }, 'primary')));
}
function render() {
  if (!app.model) return;
  const W = state(), out = [];
  for (const [kind, K] of Object.entries(KINDS)) {
    const items = W.items.filter((i) => i.kind === kind), file = el('input', { type: 'file', accept: matchMedia('(any-pointer: coarse)').matches ? '' : '.psd', hidden: true, onchange: () => { if (file.files[0]) fromPsd(file.files[0], kind); } });
    out.push(el('h3', { textContent: K.label + (K.one ? '' : ' (ใส่ได้หลายชิ้น)') }));
    if (items.length) out.push(el('div', { className: 'wears' }, ...items.map((it) => { const b = el('button', { type: 'button', className: worn(it) ? 'on' : '', onclick: () => { if (worn(it) && K.one) editing = it.id; else wear(it); render(); } }, el('img', { src: thumb(it), alt: '' }), el('span', { textContent: it.name + (it.key ? ` [${keyName(it.key)}]` : '') })); b.setAttribute('aria-pressed', worn(it)); return b; })));
    out.push(el('div', { className: 'row' }, btn(kind === 'item' ? 'เซฟของที่ใส่อยู่' : `เซฟ${K.label}ที่ใส่อยู่`, () => saveWorn(kind), ''), btn(`+ ${K.label}ใหม่จาก PSD`, () => file.click(), ''), file));
    if (items.length) { const sel = el('select', {}, el('option', { value: '', textContent: `แก้${K.label}ในตู้ …` }), ...items.map((i) => el('option', { value: i.id, textContent: i.name }))); sel.value = items.some((i) => i.id === editing) ? editing : ''; sel.onchange = () => { editing = sel.value || null; waiting = false; render(); }; sel.setAttribute('aria-label', `แก้${K.label}ในตู้`); out.push(sel); }
    const it = items.find((i) => i.id === editing);
    if (it) out.push(editor(it));
  }
  out.push(el('h3', { textContent: 'ตู้รวม (ใช้ข้ามตัวละคร)' }));
  if (shared.length) out.push(el('div', { className: 'wears' }, ...shared.map((w) => el('div', { style: 'display:grid;gap:4px' }, el('button', { type: 'button', title: 'หยิบมาใส่ตัวนี้', onclick: () => take(w) }, el('img', { src: w.thumb, alt: '' }), el('span', { textContent: w.name })), btn('ลบ', () => toss(w), '')))));
  out.push(hint(shared.length ? 'แตะเพื่อหยิบมาใส่ตัวที่เปิดอยู่ โปรแกรมย่อขยายให้เข้ากับหัวของตัวนี้' : 'ยังว่าง เลือกแก้ผมหรือชุดในตู้ แล้วกด “เก็บเข้าตู้รวม”'));
  const top = box.closest('aside')?.scrollTop;
  box.replaceChildren(...out);
  if (top) box.closest('aside').scrollTop = top;
}
window.addEventListener('keydown', (e) => {
  if (!app.model) return;
  if (waiting && editing) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') { waiting = false; return render(); }
    if (/^(Digit|Numpad)\d$|^(KeyQ|KeyE|KeyZ|KeyC|KeyT|Space|Tab|Enter|Shift.*|Control.*|Alt.*|Meta.*|Arrow.*)$/.test(e.code)) return app.status('ปุ่มนี้โปรแกรมใช้อยู่แล้ว เลือกปุ่มอื่น');
    for (const o of state().items) if (o.key === e.code) o.key = '';
    for (const o of app.model.settings.emotes || []) if (o.key === e.code) o.key = '';
    state().items.find((i) => i.id === editing).key = e.code;
    waiting = false; app.changed(); return render();
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || app.tab === 'paint' || e.target.matches?.('input[type=text], textarea, select')) return;
  const it = app.model.settings.wear?.items?.find((i) => i.key && i.key === e.code);
  if (it) wear(it);
}, true);
VT.wardrobe = { async reload() { shared = (await VT.store.get('wears')) || []; render(); }, add(layers, name) { const it = add('item', layers, name); state().on.item = [...(state().on.item || []), it.id]; return it; }, worn, layersOf, render, wear, bring, saveWorn, state };
(VT.extras ||= []).push(render);
VT.store.get('wears').then((w) => { shared = w || []; render(); }).catch(() => {});
render();
})();
