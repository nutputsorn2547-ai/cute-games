'use strict';
// โหมดกำหนดจุด: จุดโคน-จุดปลายของฟิสิก (งอตามรูปได้) และข้อต่อร่างกาย
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const overlay = document.querySelector('#overlay');
const panel = document.querySelector('#pointPanel');
let mode = null, layerId = null, sel = 0, jointKey = null, raf = 0, sway = false;

// หูแยกชิ้นมีจุดชุดเดียวต่อข้าง แสดงเฉพาะชิ้นหลัก
const layers = () => {
  const leads = ['L', 'R'].map((side) => VT.earLead(app.model, side));
  return app.model.layers.filter((l) => VT.isSoft(l.part) && (!l.part.startsWith('ear_') || leads.includes(l.id)));
};
const current = () => app.model.layers.find((l) => l.id === layerId);

// จุดของเลเยอร์: ถ้ายังไม่เคยแก้ ใช้ค่าที่ระบบเดา
const bonesOf = (l) => l.bones || VT.autoBones(l, app.model.settings.physics[VT.physType(l.part)].segments, VT.headFrame(app.model).cx);
function edit(fn) {
  const l = current();
  if (!l) return;
  l.bones = bonesOf(l).map((b) => ({ ...b }));
  fn(l, l.bones);
  app.rebuild();
  app.changed();
  render();
}

VT.points = {
  // ท่าของช่วงที่กำลังปรับทรง
  pose() { return mode === 'shape' ? VT.shapePose(group === 'pick' ? 'rest' : shapeKey, sway ? (1 - Math.cos(performance.now() / 600)) / 2 : 1) : null; },
  shape(id) { if (mode === 'shape') VT.points.close(); group = null; shapeId = id; const l = shapeLayer(); shapeKey = defaultKey(l); open('shape'); },
  get editing() { return !!mode && !sway; },
  render,
  close() {
    if (!mode) return;
    still(); VT.rodUI.close();
    mode = null; sway = false; peek = null; lastTap = null; unTap = null;
    overlay.hidden = true;
    cancelAnimationFrame(raf);
    app.highlight = null;
    render();
  },
};

function open(next) {
  if (mode === next) return VT.points.close();
  still();
  mode = next; sway = false;
  if (mode === 'glue') VT.glueUI.reset();
  if (mode === 'rod') VT.rodUI.open();
  if (mode === 'bones' && !current()) layerId = layers().at(-1)?.id ?? null;
  overlay.hidden = false;
  sel = 0;
  render();
  cancelAnimationFrame(raf);
  draw();
}

function render() {
  if (!app.model) return;
  app.stage.classList.toggle('gluing', mode === 'glue' && !sway); // พื้นอ่อน จะได้เห็นรอยกาวชัดทุกสีฉาก
  const box = el('div', { className: 'point-box' });
  const row = el('div', { className: 'row modes' },
    el('button', { textContent: 'กำหนดจุดฟิสิก', className: mode === 'bones' ? 'on' : '', onclick: () => open('bones') }),
    el('button', { textContent: 'กำหนดข้อต่อ', className: mode === 'joints' ? 'on' : '', onclick: () => open('joints') }),
    el('button', { textContent: 'เส้นกระดูก', className: mode === 'rod' ? 'on' : '', onclick: () => open('rod') }),
    el('button', { textContent: 'กาว', className: mode === 'glue' ? 'on' : '', onclick: () => open('glue') }),
    el('button', { textContent: 'ปรับทรงเอง', className: mode === 'shape' ? 'on' : '', onclick: () => open('shape') }));
  box.append(row);
  if (mode === 'bones') {
    const l = current();
    if (l) box.append(el('p', { className: 'hint', textContent: 'แตะสองครั้งที่ชิ้นบนตัวละครเพื่อเลือก (แตะซ้ำที่เดิม = ชิ้นที่อยู่ข้างหลัง) หรือเลือกจากรูปด้านล่าง' }),
      VT.partPicker({ key: 'bones', layers: layers(), value: layerId, peek: (id) => (peek = id), onPick: (id) => { layerId = id; sel = 0; render(); } }));
    if (!l) box.append(el('p', { className: 'hint', textContent: 'โมเดลนี้ยังไม่มีชิ้นส่วนที่มีฟิสิก (ผม หู หาง กระโปรง)' }));
    else {
      const bones = bonesOf(l);
      sel = clamp(sel, 0, bones.length - 1);
      const weight = el('input', { type: 'range', min: 0, max: 2, step: 0.05 });
      weight.value = bones[sel].w;
      weight.disabled = sel === 0;
      weight.onchange = () => edit((_, b) => (b[sel].w = +weight.value));
      box.append(
        el('p', { className: 'hint', textContent: 'ลากจุดให้ตรงตามรูป · คลิกบนเส้นเพื่อเพิ่มจุด · สีเขียว = โคน (อยู่นิ่ง) สีแดง = ปลาย' }),
        el('div', { className: 'row' },
          el('button', { textContent: '+ เพิ่มจุด', disabled: bones.length >= 10, onclick: () => edit((_, b) => {
            const i = sel < b.length - 1 ? sel : b.length - 2;
            const p = b[i], q = b[i + 1];
            b.splice(i + 1, 0, { u: (p.u + q.u) / 2, v: (p.v + q.v) / 2, w: (p.w + q.w) / 2 });
            sel = i + 1;
          }) }),
          el('button', { textContent: '− ลบจุด', disabled: bones.length <= 2, onclick: () => edit((_, b) => { b.splice(sel, 1); sel = Math.max(0, sel - 1); }) })),
        el('label', { className: 'slider' }, el('span', { textContent: `จุด ${sel + 1} ขยับ` }), weight),
        el('div', { className: 'row' },
          el('button', { textContent: sway ? 'หยุดทดลอง' : 'ทดลองแกว่ง', className: sway ? 'on' : '', onclick: () => { sway = !sway; render(); } }),
          el('button', { textContent: 'คืนค่าอัตโนมัติ', onclick: () => { delete l.bones; app.rebuild(); app.changed(); render(); } })));
    }
  }
  if (mode === 'joints') {
    box.append(
      el('p', { className: 'hint', textContent: 'ลากวงกลมไปที่ตำแหน่งข้อต่อ (ไหล่ ศอก ข้อมือ เข่า ฯลฯ) แขนขาจะหมุนรอบจุดนั้น' }),
      el('button', { className: 'wide', textContent: 'คืนค่าข้อต่ออัตโนมัติ', onclick: () => { app.model.settings.joints = {}; app.rebuild(); app.changed(); } }));
  }
  if (mode === 'glue') box.append(...VT.glueUI.panel({ render, sway, toggleTest() { sway = !sway; if (!sway) still(); render(); } }));
  if (mode === 'rod') box.append(...VT.rodUI.panel({ render, sway, toggleTest() { sway = !sway; if (!sway) still(); render(); } }));
  if (mode === 'shape') box.append(...shapePanel());
  panel.replaceChildren(box);
}

/* ---------- ปรับทรงเอง: ลากจุดให้ได้ทรงที่ต้องการในแต่ละช่วง ---------- */
let shapeId = null, shapeKey = 'closed';
const KEYS = VT.SHAPE_KEYS;
const shapeLayer = () => app.model.layers.find((l) => l.id === shapeId);
const shapeItem = () => app.rig.items.find((it) => it.layer === shapeLayer() || (it.source && it.source === shapeLayer() && !it.armOf));
const groupOf = (l) => { const g = l && VT.PARTS[l.part].group; return g === 'eye' ? 'ตา' : g === 'mouth' ? 'ปาก' : l?.part === 'brow' ? 'คิ้วและอารมณ์' : 'หันหัว'; };
const defaultKey = (l) => ({ ตา: 'closed', ปาก: 'open', คิ้วและอารมณ์: 'brow_up' })[groupOf(l)] || 'right';
/* หลายชิ้นพร้อมกัน: null = ทีละชิ้น · 'pick' = กำลังเลือกชิ้น · 'edit' = ลากจุดของทั้งกลุ่ม */
let group = null, cageId = null, many = false;
const picks = new Set(), more = new Set(); // ชิ้นที่เลือก / จุดที่เลือกพร้อมกัน
const cages = () => (app.model.settings.cages = VT.cagesOf(app.model).filter((c) => VT.cageLayers(app.model, c).length)), cage = () => cages().find((c) => c.id === cageId);
const picked = () => app.model.layers.filter((l) => picks.has(l.id)), live = () => (group === 'edit' ? cage() : null);
const button = (textContent, onclick, extra) => el('button', { type: 'button', textContent, onclick, ...extra });
// ชิ้นส่วนใหญ่เป็นของหมวดไหน (ตา ปาก คิ้ว หัว)
const mostly = (L) => { const n = {}; for (const l of L) n[groupOf(l)] = (n[groupOf(l)] || 0) + 1; return L.find((l) => n[groupOf(l)] > L.length / 2); };
const groupKey = (L) => { const l = mostly(L); return l ? defaultKey(l) : 'right'; };
let dots = null; // ตำแหน่งจุดของเฟรมล่าสุด
const sameDots = (c) => dots && dots.id === c.id && dots.key === shapeKey && dots.at.length === shapeNow().pts.length;
VT.cageWatch = (rig) => { const c = mode === 'shape' && !sway && rig === app.rig && live(); dots = c ? { id: c.id, key: shapeKey, at: VT.cagePoints(rig, c, shapeKey, shapeNow()) } : null; };
// ชิ้นนอกกลุ่มที่ติดกาวอยู่กับชิ้นในกลุ่ม
function tied(c) {
  const has = new Set(c.keys), out = new Set();
  for (const g of app.model.settings.glues || []) if (has.has(g.a) !== has.has(g.b)) out.add(has.has(g.a) ? g.b : g.a);
  return app.model.layers.filter((l) => l.key && out.has(l.key));
}
function goGroup(next) { group = next; sel = 0; many = false; more.clear(); draft = null; peek = null; sway = false; render(); }
function togglePick(l) { if (picks.has(l.id)) picks.delete(l.id); else picks.add(l.id); app.status(`${picks.has(l.id) ? 'เลือก' : 'ไม่เอา'} "${l.name}"`, 2000); render(); }
function makeGroup() {
  const L = picked(); if (L.length < 2) return;
  const keys = L.map(VT.layerKey), c = cage();
  if (c) c.keys = keys;
  else { cageId = Math.random().toString(36).slice(2, 10); app.model.settings.cages = [...cages(), { id: cageId, keys, shapes: {} }]; shapeKey = groupKey(L); }
  app.rig.prepareShapes(); app.changed(); goGroup('edit');
}
// เลือกทีเดียวทั้งชุด
function sets() {
  const L = app.model.layers.filter((l) => l.visible), x = VT.headFrame(app.model).cx, of = (re) => L.filter((l) => re.test(l.part));
  return [['ตาซ้ายทั้งชุด', VT.eyeSet(app.model, x, 'L').filter((l) => l.visible)], ['ตาขวาทั้งชุด', VT.eyeSet(app.model, x, 'R').filter((l) => l.visible)], ['ปากทั้งชุด', of(/^mouth_|^mp_/)], ['ผมหน้า ผมข้าง', of(/^hair_(front|side)$/)], ['ผมทั้งหมด', of(/^hair_|^ahoge$/)], ['เสื้อและลำตัว', of(/^(body|torso_|coat|collar_back|cloth_back)/)]].filter(([, l]) => l.length > 1);
}
let draft = null; // จุดที่ระบบวางให้ ยังไม่บันทึกจนกว่าจะลาก
function shapeNow() {
  const c = live();
  if (c) {
    if (c.shapes[shapeKey]) return c.shapes[shapeKey];
    if (draft?.layer !== c.id || draft.key !== shapeKey) draft = { layer: c.id, key: shapeKey, shape: VT.autoCage(VT.cageLayers(app.model, c)) };
    return draft.shape;
  }
  const l = shapeLayer();
  if (!l) return null;
  const saved = l.shapes?.[shapeKey];
  if (saved) return saved;
  if (draft?.layer !== l || draft.key !== shapeKey) draft = { layer: l, key: shapeKey, shape: { ...VT.autoShape(l), follow: /^lash/.test(l.part) } };
  return draft.shape;
}
const shapeSaved = () => !!(live() || shapeLayer())?.shapes?.[shapeKey];
function keepShape() {
  const c = live();
  if (c) { const shape = shapeNow(); c.shapes[shapeKey] = shape; draft = null; app.rig.prepareShapes(); return shape; }
  const l = shapeLayer(), shape = shapeNow();
  if (l.shapes?.[shapeKey] !== shape) l.shapes = { ...l.shapes, [shapeKey]: shape };
  draft = null;
  app.rig.prepareShapes();
  return shape;
}
function dropShape() {
  const l = shapeLayer(), c = live();
  more.clear();
  if (c) delete c.shapes[shapeKey];
  else if (l.shapes) { delete l.shapes[shapeKey]; if (!Object.keys(l.shapes).length) delete l.shapes; }
  draft = null; sel = 0;
  app.rig.prepareShapes(); app.changed(); render();
}
function addShapePoint(at) {
  const c = live();
  if (c) {
    const hit = VT.cageFind(app.rig, c, at.x, at.y), shape = shapeNow();
    if (!hit) return app.status('แตะบนชิ้นในกลุ่มเพื่อเพิ่มจุด', 2500);
    if (shape.pts.length >= 24) return app.status('ใส่ได้ไม่เกิน 24 จุดต่อช่วง');
    shape.pts.push({ ...hit, ...VT.cageAt(shape, hit.x, hit.y) });
    sel = shape.pts.length - 1; more.clear(); keepShape(); app.changed(); render();
    return;
  }
  const it = shapeItem(), hit = it && it.alpha > 0 && VT.meshFind(it, at.x, at.y);
  if (!hit) return;
  const l = shapeLayer(), shape = shapeNow();
  if (shape.pts.length >= 24) return app.status('ใส่ได้ไม่เกิน 24 จุดต่อช่วง');
  const key = shapeKey, had = !!l.shapes?.[key], old = { ...shape, pts: shape.pts.map((p) => ({ ...p })) };
  unTap = () => { if (had) l.shapes[key] = old; else if (l.shapes) { delete l.shapes[key]; if (!Object.keys(l.shapes).length) delete l.shapes; } draft = null; app.rig.prepareShapes(); app.changed(); };
  shape.pts.push({ ...hit, ...VT.shapeAt(l, shape, hit.u, hit.v) });
  if (shape.axis) shape.pts.sort((a, b) => (shape.axis === 'x' ? a.u - b.u : a.v - b.v));
  sel = shape.pts.findIndex((p) => p.u === hit.u && p.v === hit.v); more.clear();
  keepShape(); app.changed(); render();
}
// ลากจุดที่เลือกไปหาตำแหน่งบนจอ
function dragShape(to) {
  const it = shapeItem(), shape = shapeNow(), p = shape.pts[sel];
  const now = VT.meshAt(it, p.u, p.v), a = -(it.turn || 0), x = to.x - now.x, y = to.y - now.y;
  p.dx += x * Math.cos(a) - y * Math.sin(a);
  p.dy += x * Math.sin(a) + y * Math.cos(a);
}
const SWAP = { left: 'right', right: 'left', left_half: 'right_half', right_half: 'left_half', tilt_l: 'tilt_r', tilt_r: 'tilt_l', smirk_l: 'smirk_r', smirk_r: 'smirk_l' };
// ชิ้นคู่อีกข้าง ชิ้นที่อยู่กลางตัวนับเป็นตัวมันเอง
function copyCage(c) {
  const shape = c.shapes[shapeKey], cx = VT.headFrame(app.model).cx, mid = (l) => VT.layerPoint(l, 0.5, 0.5), keys = new Set(), other = SWAP[shapeKey] || shapeKey;
  if (!shape) return app.status('ยังไม่ได้ปรับทรงในช่วงนี้');
  for (const l of VT.cageLayers(app.model, c)) {
    const m = mid(l), b = VT.boundsOf([l]);
    if (Math.abs(m.x - cx) < b.w * 0.2) { keys.add(l.key); continue; }
    const t = app.model.layers.filter((o) => o !== l && o.part === l.part && (mid(o).x < cx) !== (m.x < cx)).map((o) => [Math.hypot(mid(o).x - (2 * cx - m.x), mid(o).y - m.y) + Math.abs(o.w - l.w), o]).sort((a, z) => a[0] - z[0])[0];
    if (t) keys.add(VT.layerKey(t[1]));
  }
  const same = (q) => q.keys.length === keys.size && q.keys.every((k) => keys.has(k));
  if (!keys.size) return app.status('ไม่เจอชิ้นชนิดเดียวกันอีกข้าง');
  if (same(c) && other === shapeKey) return app.status('กลุ่มนี้มีทั้งสองข้างอยู่แล้ว', 3500);
  let to = cages().find(same);
  if (!to) { to = { id: Math.random().toString(36).slice(2, 10), keys: [...keys], shapes: {} }; app.model.settings.cages = [...cages(), to]; }
  to.shapes[other] = { pts: shape.pts.map((p) => ({ x: 2 * cx - p.x, y: p.y, dx: -p.dx, dy: p.dy })) };
  app.rig.prepareShapes(); app.changed();
  app.status(to === c ? `คัดลอกแบบกลับด้านไปที่ช่วง "${KEYS[other].label}" แล้ว` : 'คัดลอกแบบกลับด้านไปอีกข้างแล้ว', 4000);
}
function copyShape() {
  const c = live(); if (c) return copyCage(c);
  const l = shapeLayer(), shape = l.shapes?.[shapeKey], H = VT.headFrame(app.model), mid = (o) => VT.layerPoint(o, 0.5, 0.5);
  if (!shape) return app.status('ยังไม่ได้ปรับทรงในช่วงนี้');
  const want = { x: 2 * H.cx - mid(l).x, y: mid(l).y };
  const twin = app.model.layers.filter((o) => o !== l && o.part === l.part && VT.sideOf(o, H.cx) !== VT.sideOf(l, H.cx))
    .map((o) => ({ o, d: Math.hypot(mid(o).x - want.x, mid(o).y - want.y) + Math.abs(o.w - l.w) })).sort((a, b) => a.d - b.d)[0]?.o;
  if (!twin) return app.status('ไม่เจอชิ้นชนิดเดียวกันอีกข้าง');
  const other = SWAP[shapeKey] || shapeKey;
  const pts = shape.pts.map((p) => ({ u: 1 - p.u, v: p.v, dx: -p.dx, dy: p.dy }));
  if (shape.axis === 'x') pts.reverse();
  twin.shapes = { ...twin.shapes, [other]: { ...shape, pts } };
  app.rig.prepareShapes(); app.changed();
  app.status(`คัดลอกแบบกลับด้านไปที่ "${twin.name}" แล้ว`, 4000);
}
function pickShape(id) {
  const before = groupOf(shapeLayer());
  shapeId = id; sel = 0; more.clear();
  if (groupOf(shapeLayer()) !== before) shapeKey = defaultKey(shapeLayer());
  flash(id);
  render();
}
function keyPicker(near, has) {
  // ช่วงที่เกี่ยวกับชิ้นนี้ขึ้นก่อน
  const pickKey = el('select'), names = [...new Set(Object.values(KEYS).map((k) => k.group))].sort((a, b) => (b === near) - (a === near));
  for (const n of names) {
    const g = el('optgroup', { label: n });
    for (const [id, k] of Object.entries(KEYS)) if (k.group === n) g.append(el('option', { value: id, textContent: (has(id) ? '● ' : '') + k.label }));
    pickKey.append(g);
  }
  pickKey.value = shapeKey;
  pickKey.onchange = () => { shapeKey = pickKey.value; sel = 0; many = false; more.clear(); render(); };
  return el('label', { className: 'slider' }, el('span', { textContent: 'ช่วง' }), pickKey);
}
function dropPoints() {
  const shape = shapeNow(), saved = shapeSaved(), gone = more.size ? [...more] : [sel], left = shape.pts.filter((_, i) => !gone.includes(i));
  if (!left.length) return app.status('ต้องเหลืออย่างน้อยหนึ่งจุด', 2500);
  shape.pts.splice(0, shape.pts.length, ...left); sel = clamp(sel - 1, 0, left.length - 1); more.clear();
  if (saved) keepShape(); app.changed(); render();
}
function pointRows() {
  const shape = shapeNow(), saved = shapeSaved(), n = shape.pts.length;
  return [
    el('div', { className: 'row' },
      button('เลือกหลายจุด', () => { many = !many; more.clear(); if (many) app.status('แตะจุดที่ต้องการทีละจุด แล้วลากจุดไหนก็ได้ ไปพร้อมกันหมด', 4000); render(); }, { className: many ? 'on' : '' }),
      button('เลือกทุกจุด', () => { const all = more.size === n; many = !all; more.clear(); if (!all) for (let i = 0; i < n; i++) more.add(i); render(); }, { className: more.size === n ? 'on' : '' })),
    el('div', { className: 'row' },
      button(more.size > 1 ? `− ลบ ${more.size} จุด` : '− ลบจุดที่เลือก', dropPoints, { disabled: n <= 1 || more.size >= n }),
      button(sway ? 'หยุดทดลอง' : 'ทดลองขยับ', () => { sway = !sway; render(); }, { className: sway ? 'on' : '' })),
    el('div', { className: 'row' },
      button('คัดลอกไปอีกข้าง', () => { copyShape(); render(); }, { disabled: !saved }),
      button('คืนค่าช่วงนี้', dropShape, { disabled: !saved }))];
}
function groupPanel() {
  const C = cages(), c = cage();
  if (group === 'edit' && !c) group = 'pick';
  const nameOf = (q) => { const L = VT.cageLayers(app.model, q); return `${L[0].name}${L.length > 1 ? ` +${L.length - 1}` : ''}`; };
  const out = C.length ? [el('div', { className: 'chips' }, ...C.map((q) => button(nameOf(q), () => { cageId = q.id; const k = Object.keys(q.shapes); if (k.length && !q.shapes[shapeKey]) shapeKey = k[0]; goGroup('edit'); }, { className: q === c ? 'on' : '' })), button('+ กลุ่มใหม่', () => { cageId = null; picks.clear(); goGroup('pick'); }, { className: group === 'pick' && !c ? 'on' : '' }))] : [];
  if (group === 'pick') {
    const L = picked();
    out.push(el('p', { className: 'hint', textContent: 'แตะชิ้นบนตัวละคร หรือกดจากรูปด้านล่าง เลือกได้หลายชิ้น แตะซ้ำเพื่อเอาออก' }),
      el('div', { className: 'chips' }, ...sets().map(([t, l]) => { const all = l.every((o) => picks.has(o.id)); return button(t, () => { for (const o of l) if (all) picks.delete(o.id); else picks.add(o.id); render(); }, { className: all ? 'on' : '' }); })),
      button(L.length > 1 ? `ปรับทรง ${L.length} ชิ้นนี้พร้อมกัน` : 'เลือกอย่างน้อย 2 ชิ้น', makeGroup, { className: 'wide primary', disabled: L.length < 2 }),
      ...(L.length ? [el('div', { className: 'chips' }, ...L.map((l) => button(`${l.name} ✕`, () => togglePick(l), { className: 'on' })))] : []),
      VT.partPicker({ key: 'shape-many', layers: app.model.layers.filter((o) => o.visible), value: null, mark: (l) => picks.has(l.id), peek: (id) => (peek = id), onPick: (id) => togglePick(app.model.layers.find((l) => l.id === id)), empty: 'กดเลือกชิ้น' }));
    return out;
  }
  const L = VT.cageLayers(app.model, c), held = tied(c);
  sel = clamp(sel, 0, shapeNow().pts.length - 1);
  out.push(el('p', { className: 'hint', textContent: 'เลือกช่วง แล้วลากจุด ทุกชิ้นในกลุ่มขยับไปด้วยกัน · แตะบนชิ้นเพื่อเพิ่มจุด · ทรงที่ปรับไว้ทีละชิ้นยังอยู่' }),
    ...(held.length ? [el('p', { className: 'hint warn', textContent: `ติดกาวกับชิ้นนอกกลุ่ม: ${held.slice(0, 3).map((l) => l.name).join(', ')}${held.length > 3 ? ' …' : ''} ตรงรอยกาวจะถูกรั้งไว้ ขยับได้ไม่เต็มที่` }), button('เพิ่มชิ้นที่ติดกาวเข้ากลุ่ม', () => { c.keys = [...c.keys, ...held.map((l) => l.key)]; app.rig.prepareShapes(); app.changed(); render(); }, { className: 'wide' })] : []),
    keyPicker(groupOf(mostly(L)), (id) => !!c.shapes[id]), ...pointRows(),
    el('div', { className: 'row' },
      button(`เปลี่ยนชิ้น (${L.length})`, () => { picks.clear(); for (const l of L) picks.add(l.id); goGroup('pick'); }),
      button('ลบกลุ่มนี้', () => { app.model.settings.cages = C.filter((q) => q !== c); cageId = app.model.settings.cages.at(-1)?.id ?? null; picks.clear(); app.rig.prepareShapes(); app.changed(); goGroup(cageId ? 'edit' : 'pick'); })));
  return out;
}
function shapePanel() {
  const how = el('div', { className: 'chips' },
    button('ทีละชิ้น', () => goGroup(null), { className: group ? '' : 'on' }),
    button('หลายชิ้นพร้อมกัน', () => { if (group) return; if (!cage()) { cageId = cages().at(-1)?.id ?? null; picks.clear(); } goGroup(cage() ? 'edit' : 'pick'); }, { className: group ? 'on' : '' }));
  return [how, ...(group ? groupPanel() : onePanel())];
}
function onePanel() {
  if (!shapeLayer()) { const l = app.model.layers.find((o) => o.visible && o.part === 'lash') || app.model.layers.at(-1); shapeId = l?.id; shapeKey = defaultKey(l); }
  const l = shapeLayer();
  if (!l) return [];
  const pickLayer = VT.partPicker({ key: 'shape', layers: app.model.layers.filter((o) => o.visible), value: l.id, peek: (id) => (peek = id), mark: (o) => !!o.shapes, onPick: pickShape });
  const shape = shapeNow(), saved = !!l.shapes?.[shapeKey], family = VT.shapeFamily(app.rig, shapeItem());
  sel = clamp(sel, 0, shape.pts.length - 1);
  const out = [
    el('p', { className: 'hint', textContent: 'เลือกชิ้นกับช่วง แล้วลากจุดให้ได้ทรงที่ต้องการ · แตะบนชิ้นเพื่อเพิ่มจุด · แตะสองครั้งที่ชิ้นอื่นเพื่อเปลี่ยนชิ้น · ช่วงระหว่างทางระบบเกลี่ยให้เอง' }),
    pickLayer, keyPicker(groupOf(l), (id) => !!l.shapes?.[id]), ...pointRows(),
  ];
  if (family.length) {
    const box = el('input', { type: 'checkbox', checked: !!shape.follow });
    box.onchange = () => { shape.follow = box.checked; if (saved) { app.rig.prepareShapes(); app.changed(); } };
    out.push(el('label', { className: 'check' }, box, /^lash/.test(l.part) ? 'ขนตาชิ้นอื่นข้างนี้ขยับตาม' : 'เส้นปาก/ริมฝีปากชิ้นอื่นขยับตาม'));
  }
  return out;
}

/* ---------- กาว (หน้าจออยู่ใน glue-ui.js) ---------- */
// หยุดท่าทดลอง
let testing = false;
function still() {
  if (!testing) return;
  testing = false;
  Object.assign(VT.debug.manual, { x: 0, y: 0, z: 0, lean: 0, arms: { ...testArms } });
}
let testArms = {};
function test() {
  const m = VT.debug.manual, t = performance.now() / 1000;
  if (!testing) { testing = true; testArms = { ...m.arms }; }
  Object.assign(m, { x: Math.sin(t * 1.7), y: Math.sin(t * 1.1) * 0.7, z: Math.sin(t * 0.9) * 0.7, lean: Math.sin(t * 0.7) * 0.6 });
  const lift = (1 - Math.cos(t * 1.3)) / 2;
  m.arms = { ...testArms, Ls: lift * 0.5, Rs: lift * 0.5, Le: lift * 0.4, Re: lift * 0.4 };
}

/* ---------- พิกัด ---------- */
const toScreen = (p) => ({ x: p.x * app.view.scale + app.view.x, y: p.y * app.view.scale + app.view.y });
function toDoc(e) {
  const r = overlay.getBoundingClientRect(), dpr = overlay.width / r.width;
  return { x: ((e.clientX - r.left) * dpr - app.view.x) / app.view.scale, y: ((e.clientY - r.top) * dpr - app.view.y) / app.view.scale, dpr };
}
const points = () => {
  if (mode === 'shape' && group) { const c = live(); return c ? (sameDots(c) ? dots.at : VT.cagePoints(app.rig, c, shapeKey, shapeNow())) : []; }
  if (mode === 'shape') { const it = shapeItem(); return it && it.alpha > 0.01 ? shapeNow().pts.map((p) => VT.meshAt(it, p.u, p.v)) : []; }
  if (mode === 'glue' || mode === 'rod') return [];
  if (mode === 'joints') return Object.entries(app.rig.joints).map(([key, p]) => ({ key, ...p }));
  const l = current();
  return l ? bonesOf(l).map((b) => ({ ...VT.layerPoint(l, b.u, b.v), w: b.w })) : [];
};

/* ---------- แตะสองครั้งบนตัวละคร = เลือกชิ้นนั้น ---------- */
let peek = null, flashing = 0, lastTap = null, unTap = null;
function flash(id) { clearTimeout(flashing); peek = id; flashing = setTimeout(() => (peek = null), 600); }
function isDouble(e) {
  const t = performance.now(), same = lastTap && t - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
  lastTap = same ? null : { t, x: e.clientX, y: e.clientY };
  return !!same;
}
// ชิ้นถัดไปที่เลือกได้ตรงจุดนี้: บนสุดก่อน ถ้าเลือกชิ้นนั้นอยู่แล้วให้ไปชิ้นข้างหลัง
function nextAt(p) {
  const all = VT.partsAt(p);
  let list = all;
  if (mode !== 'shape') {
    const cx = VT.headFrame(app.model).cx, ok = new Set(layers().map((l) => l.id));
    // หูแยกชิ้นใช้จุดชุดเดียวกับชิ้นหลักของข้างนั้น
    list = [...new Set(all.map((l) => (l.part.startsWith('ear_') ? app.model.layers.find((o) => o.id === VT.earLead(app.model, VT.sideOf(l, cx))) : l)))].filter((l) => l && ok.has(l.id));
  }
  if (!list.length) return { all };
  const now = mode === 'shape' ? shapeId : mode === 'bones' ? layerId : null, i = list.findIndex((l) => l.id === now);
  return { all, layer: list[(i + 1) % list.length], same: list.length === 1 && i === 0 };
}
function pickAt(p) {
  const { all, layer, same } = nextAt(p);
  if (!layer) {
    if (all.length) app.status(`"${all[0].name}" ไม่มีฟิสิก เลือกได้เฉพาะ ผม หู หาง กระโปรง และของห้อย`, 4000);
    return false;
  }
  if (same) return false;
  if (mode === 'shape') pickShape(layer.id);
  else { layerId = layer.id; sel = 0; if (mode === 'bones') render(); else open('bones'); flash(layer.id); }
  app.status(`เลือก "${layer.name}"`, 2000);
  return true;
}
// ยังไม่ได้เข้าโหมดไหนในแท็บฟิสิก: แตะสองครั้งที่ผมหรือหาง เข้าโหมดกำหนดจุดของชิ้นนั้นเลย
app.canvas.addEventListener('pointerup', (e) => {
  if (app.tab !== 'rig' || mode || !app.model || !e.isPrimary || e.button || document.body.classList.contains('clean')) return;
  if (!isDouble(e)) return;
  const r = app.canvas.getBoundingClientRect(), k = app.canvas.width / r.width;
  const at = { x: ((e.clientX - r.left) * k - app.view.x) / app.view.scale, y: ((e.clientY - r.top) * k - app.view.y) / app.view.scale };
  setTimeout(() => pickAt(at)); // หลังตัวสลับหันตามเมาส์ทำงานเสร็จ ข้อความจะได้ไม่ทับกัน
});

let wiped = false;
function draw() {
  if (!mode) return;
  raf = requestAnimationFrame(draw);
  if (app.canvas.width !== overlay.width || app.canvas.height !== overlay.height) { overlay.width = app.canvas.width; overlay.height = app.canvas.height; }
  const g = overlay.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  if (!sway || !wiped) g.clearRect(0, 0, overlay.width, overlay.height);
  wiped = sway;
  if (sway) { app.highlight = null; if (mode === 'glue' || mode === 'rod') test(); return; } // ไม่ไฮไลต์ตอนทดลอง เลเยอร์จะได้วาดรวมกัน ลื่นกว่า
  if (mode === 'glue') return VT.glueUI.draw(g, dpr, overlay);
  if (mode === 'rod') return VT.rodUI.draw(g, dpr);
  app.highlight = peek ?? (mode === 'bones' ? layerId : null);
  const pts = points().map((p) => ({ ...p, ...toScreen(p) }));
  g.lineWidth = 3 * dpr;
  g.font = `${12 * dpr}px sans-serif`;
  if (mode === 'shape') {
    if (group === 'pick') { const L = picked(); app.highlight = peek ?? (L.length ? { rest: { tint: [0, 0, 0], glow: 0, alpha: 0.45 }, ...Object.fromEntries(L.map((l) => [l.id, { tint: [0.45, 0.35, 1], glow: 0.12, alpha: 1 }])) } : null); return; }
    if (!(group ? live() : shapeItem())) return;
    if (!pts.length) {
      g.font = `${14 * dpr}px sans-serif`; g.textAlign = 'center'; g.fillStyle = '#17131f';
      const text = 'ชิ้นนี้ไม่แสดงในช่วงนี้ เลือกช่วงหรือชิ้นอื่น', w = g.measureText(text).width + 24 * dpr;
      g.fillRect((overlay.width - w) / 2, overlay.height * 0.12 - 20 * dpr, w, 30 * dpr);
      g.fillStyle = '#fff'; g.fillText(text, overlay.width / 2, overlay.height * 0.12); g.textAlign = 'start';
      return;
    }
    if (shapeNow().axis) {
      g.setLineDash([6 * dpr, 5 * dpr]); g.lineWidth = 1.5 * dpr; g.strokeStyle = '#7c3aed';
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.setLineDash([]);
    }
    shapeNow().pts.forEach((p, i) => {
      const on = more.size ? more.has(i) : i === sel;
      g.beginPath(); g.arc(pts[i].x, pts[i].y, (on ? 8 : 6) * dpr, 0, 7);
      g.fillStyle = on ? '#7c3aed' : p.dx || p.dy ? '#c4b5fd' : '#fff'; g.fill();
      g.lineWidth = 2 * dpr; g.strokeStyle = on ? '#fff' : '#17131f'; g.stroke();
    });
    return;
  }
  if (mode === 'bones' && pts.length) {
    g.strokeStyle = '#17131f';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke();
  }
  pts.forEach((p, i) => {
    const last = i === pts.length - 1;
    // สีบอกว่าจุดนั้นขยับมากน้อย: ฟ้า = น้อย, แดง = มาก
    g.fillStyle = mode === 'joints' ? '#8b5cf6' : i === 0 ? '#16a34a' : `hsl(${clamp(210 - (p.w ?? 1) * 130 - (last ? 80 : 0), 0, 210)} 85% 52%)`;
    g.beginPath();
    if (mode === 'bones' && i === 0) g.rect(p.x - 7 * dpr, p.y - 7 * dpr, 14 * dpr, 14 * dpr);
    else g.arc(p.x, p.y, (last ? 9 : 7) * dpr, 0, 7);
    g.fill();
    g.strokeStyle = (mode === 'joints' ? p.key === jointKey : i === sel) ? '#fff' : '#17131f';
    g.stroke();
    if (mode === 'joints') {
      const [bone, side] = p.key.split('_');
      const label = VT.JOINT_NAMES[bone] + (side ? (side === 'L' ? ' ซ' : ' ข') : '');
      g.fillStyle = '#17131fdd';
      g.fillRect(p.x + 9 * dpr, p.y - 9 * dpr, g.measureText(label).width + 8 * dpr, 18 * dpr);
      g.fillStyle = '#fff';
      g.fillText(label, p.x + 13 * dpr, p.y + 4 * dpr);
    }
  });
}

overlay.onpointerdown = (e) => {
  if (mode === 'glue') { if (!sway) VT.glueUI.down(e, overlay, toDoc, render); return; }
  if (mode === 'rod') { if (!sway && !e.button) VT.rodUI.down(e, overlay, toDoc, render, isDouble(e)); return; }
  const at = toDoc(e), reach = (16 * at.dpr) / app.view.scale;
  if (mode === 'shape' && group === 'pick') {
    if (!e.isPrimary || e.button) return;
    // เลือกตอนยกนิ้ว เผื่อเป็นการซูมสองนิ้ว
    overlay.onpointerup = (ev) => { overlay.onpointerup = null; const p = toDoc(ev); if (Math.hypot(p.x - at.x, p.y - at.y) > reach) return; const L = VT.partsAt(p), l = L.find((o) => !picks.has(o.id)) || L[0]; if (l) togglePick(l); else app.status('แตะให้โดนชิ้นส่วน', 2500); };
    overlay.onpointercancel = () => { overlay.onpointerup = null; };
    return;
  }
  const pts = points(), undo = unTap;
  unTap = null;
  if ((mode === 'bones' || (mode === 'shape' && !group)) && e.isPrimary && !e.button && isDouble(e)) {
    // แตะบนจุดที่มีอยู่ = จะลากจุด ไม่ใช่เลือกชิ้น (ยกเว้นจุดที่แตะแรกเพิ่งเพิ่มให้)
    const onPoint = !undo && pts.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < reach);
    if (!onPoint) { const next = nextAt(at); if (next.layer && !next.same) undo?.(); if (pickAt(at)) return; }
  }
  let hit = -1, best = reach, tapped = null;
  pts.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.y - at.y); if (d < best) { best = d; hit = i; } });

  if (mode === 'bones' && hit < 0) {
    // คลิกบนเส้น = แทรกจุดใหม่
    for (let i = 0; i < pts.length - 1 && pts.length < 10; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y;
      const f = clamp(((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(a.x + dx * f - at.x, a.y + dy * f - at.y) < reach) {
        const l0 = current(), old = l0.bones && l0.bones.map((q) => ({ ...q }));
        unTap = () => { if (old) l0.bones = old; else delete l0.bones; app.rebuild(); app.changed(); };
        edit((l, bones) => bones.splice(i + 1, 0, { ...VT.layerUV(l, at.x, at.y), w: (bones[i].w + bones[i + 1].w) / 2 }));
        hit = i + 1;
        break;
      }
    }
  }
  if (mode === 'shape') {
    if (sway) return;
    if (hit < 0) {
      // เพิ่มจุดตอนยกนิ้ว เผื่อเป็นการซูมสองนิ้ว
      overlay.onpointermove = null;
      overlay.onpointerup = (ev) => { overlay.onpointerup = null; const p = toDoc(ev); if (Math.hypot(p.x - at.x, p.y - at.y) < reach) addShapePoint(at); };
      overlay.onpointercancel = () => { overlay.onpointerup = null; };
      return;
    }
  }
  if (hit < 0) return;
  overlay.setPointerCapture(e.pointerId);
  if (mode === 'joints') jointKey = pts[hit].key;
  else {
    sel = hit;
    if (mode === 'shape' && many) { if (more.has(hit)) tapped = hit; else more.add(hit); }
    render();
  }
  // ลากหลายจุด หรือลากจุดของกลุ่ม: ทุกจุดที่เลือกขยับเท่ากัน
  const all = mode === 'shape' && (group || more.size > 1) ? (more.size ? [...more] : [hit]) : null, from = all && shapeNow().pts.map((p) => ({ dx: p.dx, dy: p.dy })), turns = all && (group ? pts.map((p) => p.turn || 0) : pts.map(() => shapeItem().turn || 0));
  let moved = false;
  overlay.onpointermove = (ev) => {
    const p = toDoc(ev);
    if (!moved && Math.hypot(p.x - at.x, p.y - at.y) < reach * 0.2) return;
    moved = true;
    if (all) {
      if (!shapeSaved()) keepShape();
      const P = shapeNow().pts, x = p.x - at.x, y = p.y - at.y;
      for (const i of all) { const c = Math.cos(turns[i]), s = Math.sin(turns[i]); P[i].dx = from[i].dx + x * c + y * s; P[i].dy = from[i].dy - x * s + y * c; }
      return;
    }
    if (mode === 'shape') {
      if (!shapeSaved()) keepShape();
      dragShape({ x: p.x - at.x + pts[hit].x, y: p.y - at.y + pts[hit].y });
      return;
    }
    if (mode === 'joints') {
      app.model.settings.joints[jointKey] = { x: p.x, y: p.y };
      app.rig.joints[jointKey] = { x: p.x, y: p.y };
    } else {
      const l = current();
      l.bones = bonesOf(l).map((b) => ({ ...b }));
      Object.assign(l.bones[sel], VT.layerUV(l, p.x, p.y));
    }
  };
  overlay.onpointerup = overlay.onpointercancel = () => {
    overlay.onpointermove = null;
    if (tapped !== null && !moved) more.delete(tapped);
    if (mode !== 'shape') app.rebuild();
    if (moved || mode !== 'shape') app.changed();
    render();
  };
};
})();
