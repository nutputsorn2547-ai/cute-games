'use strict';
// หน้าจอของเส้นกระดูก: เลือกแบบ → แตะชิ้น → ลากจุดให้ตรงข้อ · แตะชิ้นอื่นเพื่อเพิ่มเข้ากระดูกเดียวกัน
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp;
const KIND = { leg: ['ขา', 'เท้ายืนอยู่กับที่ ไม่แกว่ง งอแค่ที่เข่า'], arm: ['แขน', 'งอที่ไหล่ ศอก ข้อมือ ตามปุ่มท่าแขน'], still: ['แข็ง ไม่แกว่ง', 'ขยับไปกับตัว แต่ไม่พลิ้ว'] };
let now = 0, sel = 0, kind = 'leg', adding = false, peek = null;
const list = () => (app.model.settings.rods = VT.rodsOf(app.model)), cur = () => list()[now];
const member = (r, l) => !!l.key && r.keys.includes(l.key);
const done = (render) => { app.rebuild(); app.changed(); render(); };
const label = (r) => { const t = KIND[r.kind]?.[0] || 'แข็ง', cx = VT.headFrame(app.model).cx; return r.kind === 'still' ? 'แข็ง' : t + (r.pts[0].x < cx ? 'ซ้าย' : 'ขวา'); };
const suggest = () => app.model.layers.filter((l) => l.visible && !picks.has(l.id) && (kind === 'leg' ? LEG : ARM).includes(l.part) && !list().some((r) => r.kind === kind && member(r, l)));
const button = (text, onclick, more) => el('button', { type: 'button', textContent: text, onclick, ...more });

const ARM = ['shoulder', 'upperarm', 'forearm', 'hand', 'finger', 'sleeve_back'], LEG = ['thigh', 'shin', 'foot'];
const picks = new Set(); // ชิ้นที่ผู้ใช้กดเลือกไว้ว่าเป็นแขนหรือขา
const chosen = () => app.model.layers.filter((l) => picks.has(l.id));
const pick = (l, render) => { if (picks.has(l.id)) picks.delete(l.id); else picks.add(l.id); app.status(`${picks.has(l.id) ? 'เลือก' : 'ไม่เอา'} "${l.name}"`, 2000); render(); };
// แยกซ้ายขวา: ชิ้นที่คร่อมกลางตัว (เสื้อทั้งตัว ขาสองข้างในรูปเดียว) นับทั้งสองข้าง
function sides(list) {
  const cx = VT.headFrame(app.model).cx, out = { L: [], R: [] };
  for (const l of list) { const b = VT.boundsOf([l]), left = (cx - b.x) / b.w; if (left > 0.3 && left < 0.7) { out.L.push(l); out.R.push(l); } else out[b.x + b.w / 2 < cx ? 'L' : 'R'].push(l); }
  return out;
}
// หัวไหล่จากเสื้อที่คร่อมทั้งตัว: ขอบนอกของเสื้อใต้คอเล็กน้อย เลื่อนเข้ามาครึ่งแขน
function shoulderOf(l, s) {
  const H = VT.headFrame(app.model), c = l.canvas, g = c.getContext('2d'), b = VT.boundsOf([l]), y = Math.max(H.neckY + H.r * 0.3, b.y + b.h * 0.14), v = VT.layerUV(l, H.cx, y).v, row = Math.round(v * (c.height - 1)); if (row < 0 || row >= c.height) return null;
  const d = g.getImageData(0, row, c.width, 1).data, xs = []; for (let x = 0; x < c.width; x++) if (d[x * 4 + 3] > 120) xs.push(x); if (!xs.length) return null;
  const p = VT.layerPoint(l, (s === 'L' ? xs[0] : xs.at(-1)) / c.width, v), to = H.cx - p.x; return { x: Math.round(p.x + to * 0.22), y: Math.round(p.y) };
}
function lineFor(group, s) {
  const pts = armOrLeg(group, s), body = kind === 'arm' && group.find((l) => { const b = VT.boundsOf([l]), cx = VT.headFrame(app.model).cx; return b.x < cx && b.x + b.w > cx; });
  const top = body && group.some((l) => l !== body) && shoulderOf(body, s), D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  if (!top || D(top, pts.at(-1)) < D(pts[0], pts.at(-1))) return pts;
  return D(top, pts[0]) > D(pts[0], pts.at(-1)) * 0.35 ? [top, pts[0], pts.at(-1)] : [top, ...pts.slice(1)];
}
function armOrLeg(group, s) {
  const cx = VT.headFrame(app.model).cx, wide = (l) => { const b = VT.boundsOf([l]); return b.x < cx && b.x + b.w > cx; }, own = group.filter((l) => !wide(l));
  if (!own.length) { const two = VT.guessRods(group[0], kind); if (two.length > 1) return two[s === 'L' ? 0 : 1]; const b = VT.boundsOf(group), f = s === 'L' ? 0.14 : 0.86, x = b.x + b.w * f; return kind === 'arm' ? [[s === 'L' ? 0.3 : 0.7, 0.12], [s === 'L' ? 0.18 : 0.82, 0.45], [s === 'L' ? 0.08 : 0.92, 0.85]].map(([u, v]) => ({ x: Math.round(b.x + b.w * u), y: Math.round(b.y + b.h * v) })) : [0.05, 0.5, 0.95].map((v) => ({ x: Math.round(x), y: Math.round(b.y + b.h * v) })); }
  if (own.length === 1 && kind !== 'still') return VT.guessRods(own[0], kind)[0];
  const names = kind === 'leg' ? LEG : ['upperarm', 'forearm', 'hand'], parts = new Set(own.map((l) => l.part)), J = app.rig.joints, g = names.filter((n) => parts.has(n)).map((n) => J[`${n}_${s}`]).filter(Boolean).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  // โคน = ปลายที่ใกล้ตัวที่สุด ปลาย = ไกลโคนที่สุด
  const A = own.map((l) => VT.guessRods(l, 'still')[0]).flat(), low = VT.headFrame(app.model), from = kind === 'leg' ? { x: low.cx, y: 0 } : { x: low.cx, y: low.neckY }, D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const root = g.length ? g[0] : A.reduce((a, b) => (D(b, from) < D(a, from) ? b : a)), tip = A.reduce((a, b) => (D(b, root) > D(a, root) ? b : a));
  if (g.length >= 3) return g; if (g.length === 2) return D(tip, g[1]) > D(g[0], g[1]) * 0.35 ? [...g, tip] : g;
  return [root, { x: Math.round((root.x + tip.x) / 2), y: Math.round((root.y + tip.y) / 2) }, tip];
}
function make(render) {
  const list2 = chosen(); if (!list2.length) return;
  const keys = (L) => L.map(VT.layerKey), all = keys(list2), R = list(), fresh = [];
  for (const r of R) if (kind === 'still' || r.kind === kind || r.kind === 'still') r.keys = r.keys.filter((k) => !all.includes(k));
  if (kind === 'still') { const b = VT.boundsOf(list2), x = Math.round(b.x + b.w / 2); fresh.push({ kind, pts: [{ x, y: Math.round(b.y + b.h * 0.05) }, { x, y: Math.round(b.y + b.h * 0.95) }], keys: all }); }
  else { const S = sides(list2); for (const s of ['L', 'R']) if (S[s].length) fresh.push({ kind, pts: lineFor(S[s], s), keys: keys(S[s]) }); }
  app.model.settings.rods = [...R.filter((r) => r.keys.length), ...fresh];
  now = app.model.settings.rods.length - fresh.length; sel = 0; adding = false; picks.clear();
  app.status(fresh.length > 1 ? 'วางเส้นให้ทั้งซ้ายและขวาแล้ว ลากจุดให้ตรงข้อ' : 'วางเส้นแล้ว ลากจุดให้ตรงข้อ', 4000); done(render);
}
function toggle(l, render) {
  const r = cur(); if (!r) return;
  if (member(r, l)) { if (r.keys.length < 2) return app.status('กระดูกต้องมีอย่างน้อยหนึ่งชิ้น', 3000); r.keys = r.keys.filter((k) => k !== l.key); } else r.keys.push(VT.layerKey(l));
  app.status(`${member(r, l) ? 'เพิ่ม' : 'เอา'} "${l.name}"${member(r, l) ? ' เข้ากระดูกนี้' : ' ออกจากกระดูกนี้'}`, 2500); done(render);
}
function mirror(render) {
  const r = cur(), cx = VT.headFrame(app.model).cx, pts = r.pts.map((p) => ({ x: Math.round(2 * cx - p.x), y: p.y })), mid = (l) => VT.layerPoint(l, 0.5, 0.5), keys = [];
  for (const l of app.model.layers.filter((o) => member(r, o))) {
    const m = mid(l), want = { x: 2 * cx - m.x, y: m.y };
    if (Math.abs(m.x - cx) < l.w * 0.15) { keys.push(l.key); continue; } // ชิ้นเดียวมีสองข้าง
    const t = app.model.layers.filter((o) => o !== l && o.part === l.part && Math.abs(o.w - l.w) < l.w * 0.5).map((o) => [Math.hypot(mid(o).x - want.x, mid(o).y - want.y), o]).sort((a, b) => a[0] - b[0])[0];
    if (t && t[0] < l.w) keys.push(VT.layerKey(t[1]));
  }
  if (!keys.length) return app.status('ไม่เจอชิ้นเดียวกันอีกข้าง แตะ “+ เพิ่มกระดูก” แล้วเลือกเองได้', 4500);
  const near = (q) => Math.hypot(q.pts[0].x - pts[0].x, q.pts[0].y - pts[0].y) < 60, R = list().filter((q) => q === r || !(near(q) && q.keys.some((k) => keys.includes(k))));
  R.push({ kind: r.kind, pts, keys, ...(r.width ? { width: r.width } : {}) }); app.model.settings.rods = R; now = R.length - 1; sel = 0; app.status('คัดลอกไปอีกข้างแล้ว', 3000); done(render);
}

VT.rodUI = {
  open() { picks.clear(); sel = 0; adding = !list().length; now = clamp(now, 0, Math.max(0, list().length - 1)); },
  panel({ render, sway, toggleTest }) {
    const R = list(); now = clamp(now, 0, Math.max(0, R.length - 1)); const r = R[now], out = [];
    if (!R.length) adding = true;
    if (R.length) out.push(el('div', { className: 'chips' }, ...R.map((q, i) => button(label(q), () => { now = i; sel = 0; adding = false; render(); }, { className: i === now && !adding ? 'on' : '' })), button('+ เพิ่มกระดูก', () => { adding = true; render(); }, { className: adding ? 'on' : '' })));
    if (adding) {
      out.push(el('p', { className: 'hint', textContent: 'ใส่กระดูกให้ชิ้นที่ส่ายเอง ชิ้นนั้นจะเลิกพลิ้ว แล้วงอเฉพาะตรงข้อ' }),
        el('div', { className: 'kinds' }, ...Object.entries(KIND).map(([k, [t, s]]) => { const b = button('', () => { kind = k; picks.clear(); render(); }, { className: k === kind ? 'on' : '' }); b.append(el('strong', { textContent: t }), el('small', { textContent: s })); return b; })),
        el('p', { className: 'lead', textContent: `เลเยอร์ไหนคือ${kind === 'leg' ? 'ขา' : kind === 'arm' ? 'แขน' : 'ชิ้นที่อยากให้นิ่ง'}? กดเลือกให้ครบ` }),
        el('p', { className: 'hint', textContent: kind === 'still' ? 'แตะบนตัวละคร หรือกดจากรูปด้านล่าง' : `แตะบนตัวละคร หรือกดจากรูปด้านล่าง เลือกทั้งซ้ายและขวาพร้อมกันได้${kind === 'arm' ? ' รวมแขนเสื้อและมือ ถ้าแขนเสื้ออยู่เลเยอร์เดียวกับตัวเสื้อก็เลือกด้วย ตัวเสื้อจะไม่ถูกดึง' : ' รวมถุงเท้าและรองเท้า'}` }),
        ...(chosen().length ? [el('div', { className: 'chips' }, ...chosen().map((l) => button(`${l.name} ✕`, () => pick(l, render), { className: 'on' })))] : []),
        button(chosen().length ? `วางเส้นกระดูก (${chosen().length} ชิ้น)` : 'เลือกเลเยอร์ก่อน', () => make(render), { className: 'wide primary', disabled: !chosen().length }),
        ...(kind !== 'still' && suggest().length ? [button(`เลือกให้ตามชนิดชิ้นส่วน (${suggest().length} ชิ้น)`, () => { for (const l of suggest()) picks.add(l.id); render(); }, { className: 'wide' })] : []),
        button('สลับดู ครึ่งตัว / เต็มตัว', () => document.querySelector('#halfBtn').click(), { className: 'wide' }),
        VT.partPicker({ key: 'rod-add', layers: app.model.layers.filter((l) => l.visible), value: null, mark: (l) => picks.has(l.id), peek: (id) => { peek = id; }, onPick: (id) => pick(app.model.layers.find((l) => l.id === id), render), empty: 'กดเลือกเลเยอร์' }));
      return out;
    }
    const mine = app.model.layers.filter((l) => member(r, l));
    out.push(el('p', { className: 'hint', textContent: `${KIND[r.kind]?.[1] || ''} · ลากจุดบนภาพให้ตรง${r.kind === 'leg' ? 'สะโพก เข่า ข้อเท้า' : r.kind === 'arm' ? 'ไหล่ ศอก ข้อมือ' : 'แนวชิ้น'}` }),
      el('div', { className: 'chips' }, ...Object.entries(KIND).map(([k, [t]]) => button(t, () => { r.kind = k; done(render); }, { className: k === r.kind ? 'on' : '' }))),
      el('div', { className: 'row' }, button(sway ? 'หยุดทดลอง' : 'ทดลองขยับ', toggleTest, { className: sway ? 'on' : 'primary' }), ...(r.kind === 'still' ? [] : [button('คัดลอกไปอีกข้าง', () => mirror(render))])),
      ...(r.kind === 'still' ? [] : [el('div', { className: 'row' },
        button('+ เพิ่มข้อ', () => { const i = Math.min(sel, r.pts.length - 2), a = r.pts[i], b = r.pts[i + 1]; r.pts.splice(i + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }); sel = i + 1; done(render); }, { disabled: r.pts.length >= 6 }),
        button('− ลบข้อ', () => { r.pts.splice(sel, 1); sel = Math.max(0, sel - 1); done(render); }, { disabled: r.pts.length <= 2 }))]),
      ...(r.kind === 'arm' ? [VT.ui.range('ความกว้างแขน', VT.rodWidth(app.model, r), 10, Math.round(VT.headFrame(app.model).r * 1.2), 1, (v) => { r.width = v; app.rebuildSoon(); app.changed(); }), el('p', { className: 'hint', textContent: 'โปรแกรมแยกแขนเสื้อออกจากตัวเสื้อตามเส้นที่วาด · ถ้าตัวเสื้อติดไปกับแขนให้ลดลง ถ้าแขนเสื้อมาไม่หมดให้เพิ่ม' })] : []),
      el('h3', { textContent: `ชิ้นที่ติดกระดูกนี้ (${mine.length})` }),
      el('div', { className: 'chips' }, ...mine.map((l) => button(`${l.name} ✕`, () => toggle(l, render), { onpointerenter: () => { peek = l.id; }, onpointerleave: () => { peek = null; } }))),
      el('p', { className: 'hint', textContent: 'มีชิ้นอื่นที่ต้องขยับด้วยกัน เช่น ถุงเท้า รองเท้า เงา แตะสองครั้งบนตัวละคร หรือเลือกเพิ่มที่นี่' }),
      VT.partPicker({ key: 'rod', fold: true, layers: app.model.layers.filter((l) => l.visible), value: null, mark: (l) => member(r, l), peek: (id) => { peek = id; }, onPick: (id) => toggle(app.model.layers.find((l) => l.id === id), render), empty: 'เพิ่มหรือเอาชิ้นออก' }),
      button('ลบกระดูกนี้', () => { app.model.settings.rods = list().filter((q) => q !== r); sel = 0; done(render); }, { className: 'wide' }));
    return out;
  },
  draw(g, k) {
    const R = list(), r = adding ? null : R[now], S = (p) => ({ x: p.x * app.view.scale + app.view.x, y: p.y * app.view.scale + app.view.y });
    const glow = adding ? chosen() : r ? app.model.layers.filter((l) => member(r, l)) : [];
    app.highlight = peek ?? (glow.length ? { rest: { tint: [0, 0, 0], glow: 0, alpha: 0.45 }, ...Object.fromEntries(glow.map((l) => [l.id, { tint: [0.45, 0.35, 1], glow: 0.12, alpha: 1 }])) } : null);
    for (const q of r ? [...R.filter((o) => o !== r), r] : R) {
      const P = q.pts.map(S), on = q === r;
      g.lineJoin = g.lineCap = 'round';
      if (on && q.kind === 'arm') { g.globalAlpha = 0.28; g.strokeStyle = '#ffb45e'; g.lineWidth = (app.rig.rods?.[R.indexOf(q)]?.width || 0) * 2 * 1.3 * app.view.scale; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.globalAlpha = 1; }
      for (const [w, c] of [[on ? 9 : 6, '#fff'], [on ? 5 : 3, on ? '#b8500f' : '#8a7f78']]) { g.lineWidth = w * k; g.strokeStyle = c; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); }
      P.forEach((p, i) => { g.beginPath(); if (i === P.length - 1 && q.kind === 'leg') g.rect(p.x - 8 * k, p.y - 8 * k, 16 * k, 16 * k); else g.arc(p.x, p.y, (on ? 8 : 5) * k, 0, 7); g.fillStyle = on && i === sel ? '#b8500f' : '#fff'; g.fill(); g.lineWidth = 2.5 * k; g.strokeStyle = on && i === sel ? '#fff' : '#17131f'; g.stroke(); });
      if (on && q.kind !== 'still' && P.length <= 4) { const N = q.kind === 'leg' ? ['สะโพก', 'เข่า', 'ข้อเท้า'] : ['ไหล่', 'ศอก', 'ข้อมือ']; g.font = `${12 * k}px sans-serif`; P.forEach((p, i) => { const t = P.length === 3 ? N[i] : i ? (i === P.length - 1 ? 'ปลาย' : `ข้อ ${i}`) : 'โคน', w = g.measureText(t).width + 8 * k; g.fillStyle = '#17131fdd'; g.fillRect(p.x + 12 * k, p.y - 9 * k, w, 18 * k); g.fillStyle = '#fff'; g.fillText(t, p.x + 16 * k, p.y + 4 * k); }); }
    }
  },
  down(e, overlay, toDoc, render, double) {
    const at = toDoc(e), reach = (18 * at.dpr) / app.view.scale, r = adding ? null : cur();
    if (!r) { const L = VT.partsAt(at), l = L.find((o) => !picks.has(o.id)) || L[0]; if (l) pick(l, render); else app.status('แตะให้โดนชิ้นส่วน', 2500); return; }
    let hit = -1, best = reach; r.pts.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.y - at.y); if (d < best) { best = d; hit = i; } });
    if (hit < 0) {
      const other = list().findIndex((q) => q !== r && q.pts.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < reach));
      if (other >= 0) { now = other; sel = 0; render(); } else if (double) { const l = VT.partsAt(at)[0]; if (l) toggle(l, render); }
      return;
    }
    sel = hit; render(); overlay.setPointerCapture(e.pointerId); const from = { ...r.pts[hit] }; let moved = false;
    overlay.onpointermove = (ev) => { const p = toDoc(ev); moved = true; r.pts[hit] = { x: Math.round(from.x + p.x - at.x), y: Math.round(from.y + p.y - at.y) }; };
    const end = (keep) => { overlay.onpointermove = overlay.onpointerup = overlay.onpointercancel = null; if (!keep) r.pts[hit] = from; if (moved && keep) done(render); };
    overlay.onpointerup = () => end(true); overlay.onpointercancel = () => end(false);
  },
  close() { peek = null; },
};
})();
