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
const button = (text, onclick, more) => el('button', { type: 'button', textContent: text, onclick, ...more });

// ชิ้นย่อยที่อยู่บนขาหรือแขนเดียวกัน: เงา ลาย ถุงเท้า รองเท้า
function family(l) {
  const fam = [['thigh', 'shin', 'foot'], ['upperarm', 'forearm', 'hand', 'finger', 'sleeve_back']].find((f) => f.includes(l.part)), A = VT.boundsOf([l]), cx = VT.headFrame(app.model).cx, side = VT.sideOf(l, cx);
  return app.model.layers.filter((o) => {
    if (o === l) return true; if (!o.visible) return false;
    const B = VT.boundsOf([o]), w = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), h = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y), inside = w > 0 && h > 0 ? (w * h) / (B.w * B.h) : 0;
    return fam ? fam.includes(o.part) && VT.sideOf(o, cx) === side : o.part === l.part && inside > 0.8;
  });
}
function add(l, render) {
  const R = list(), group = family(l), twin = VT.guessRods(l, kind);
  let lines = twin;
  if (twin.length === 1 && group.length > 1 && kind !== 'still') { // หลายท่อนแยกเลเยอร์: โคนของท่อนบนสุด ข้อ และปลายของท่อนล่างสุด
    const main = group.filter((o) => ['thigh', 'shin', 'foot', 'upperarm', 'forearm', 'hand'].includes(o.part)), B = VT.boundsOf(main.length ? main : group), top = [...group].sort((a, b) => VT.boundsOf([a]).y - VT.boundsOf([b]).y)[0], low = [...group].sort((a, b) => { const p = VT.boundsOf([a]), q = VT.boundsOf([b]); return q.y + q.h - p.y - p.h; })[0];
    const J = app.rig.joints, s = VT.sideOf(l, VT.headFrame(app.model).cx), names = kind === 'leg' ? ['thigh', 'shin', 'foot'] : ['upperarm', 'forearm', 'hand'], g = names.map((n) => J[`${n}_${s}`]).filter(Boolean).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    lines = [g.length >= 2 ? (kind === 'leg' && !J[`foot_${s}`] ? [...g, VT.guessRods(low, 'still')[0][1]] : g) : [VT.guessRods(top, 'still')[0][0], { x: Math.round(B.x + B.w / 2), y: Math.round(B.y + B.h / 2) }, VT.guessRods(low, 'still')[0][1]]];
  }
  const keys = group.map(VT.layerKey);
  for (const r of R) r.keys = r.keys.filter((k) => !keys.includes(k));
  app.model.settings.rods = R.filter((r) => r.keys.length);
  for (const pts of lines) app.model.settings.rods.push({ kind, pts, keys: [...keys] });
  now = app.model.settings.rods.length - lines.length; sel = 0; adding = false;
  app.status(lines.length > 1 ? 'เจอขาสองข้างในรูปเดียว ใส่กระดูกให้ข้างละเส้นแล้ว' : 'ใส่กระดูกแล้ว ลากจุดให้ตรงข้อ', 4000);
  done(render);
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
  R.push({ kind: r.kind, pts, keys }); app.model.settings.rods = R; now = R.length - 1; sel = 0; app.status('คัดลอกไปอีกข้างแล้ว', 3000); done(render);
}

VT.rodUI = {
  open() { sel = 0; adding = !list().length; now = clamp(now, 0, Math.max(0, list().length - 1)); },
  panel({ render, sway, toggleTest }) {
    const R = list(); now = clamp(now, 0, Math.max(0, R.length - 1)); const r = R[now], out = [];
    if (!R.length) adding = true;
    if (R.length) out.push(el('div', { className: 'chips' }, ...R.map((q, i) => button(label(q), () => { now = i; sel = 0; adding = false; render(); }, { className: i === now && !adding ? 'on' : '' })), button('+ เพิ่มกระดูก', () => { adding = true; render(); }, { className: adding ? 'on' : '' })));
    if (adding) {
      out.push(el('p', { className: 'hint', textContent: 'ใส่กระดูกให้ชิ้นที่ส่ายเอง ชิ้นนั้นจะเลิกพลิ้ว แล้วงอเฉพาะตรงข้อ' }),
        el('div', { className: 'kinds' }, ...Object.entries(KIND).map(([k, [t, s]]) => { const b = button('', () => { kind = k; render(); }, { className: k === kind ? 'on' : '' }); b.append(el('strong', { textContent: t }), el('small', { textContent: s })); return b; })),
        el('p', { className: 'hint', textContent: `แตะ${kind === 'leg' ? 'ขา' : kind === 'arm' ? 'แขน' : 'ชิ้นที่อยากให้นิ่ง'}บนตัวละคร หรือเลือกจากรูปด้านล่าง` }),
        button('สลับดู ครึ่งตัว / เต็มตัว', () => document.querySelector('#halfBtn').click(), { className: 'wide' }),
        VT.partPicker({ key: 'rod-add', layers: app.model.layers.filter((l) => l.visible), value: null, peek: (id) => { peek = id; }, onPick: (id) => add(app.model.layers.find((l) => l.id === id), render), empty: 'เลือกชิ้น' }));
      return out;
    }
    const mine = app.model.layers.filter((l) => member(r, l));
    out.push(el('p', { className: 'hint', textContent: `${KIND[r.kind]?.[1] || ''} · ลากจุดบนภาพให้ตรง${r.kind === 'leg' ? 'สะโพก เข่า ข้อเท้า' : r.kind === 'arm' ? 'ไหล่ ศอก ข้อมือ' : 'แนวชิ้น'}` }),
      el('div', { className: 'chips' }, ...Object.entries(KIND).map(([k, [t]]) => button(t, () => { r.kind = k; done(render); }, { className: k === r.kind ? 'on' : '' }))),
      el('div', { className: 'row' }, button(sway ? 'หยุดทดลอง' : 'ทดลองขยับ', toggleTest, { className: sway ? 'on' : 'primary' }), ...(r.kind === 'still' ? [] : [button('คัดลอกไปอีกข้าง', () => mirror(render))])),
      ...(r.kind === 'still' ? [] : [el('div', { className: 'row' },
        button('+ เพิ่มข้อ', () => { const i = Math.min(sel, r.pts.length - 2), a = r.pts[i], b = r.pts[i + 1]; r.pts.splice(i + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }); sel = i + 1; done(render); }, { disabled: r.pts.length >= 6 }),
        button('− ลบข้อ', () => { r.pts.splice(sel, 1); sel = Math.max(0, sel - 1); done(render); }, { disabled: r.pts.length <= 2 }))]),
      el('h3', { textContent: `ชิ้นที่ติดกระดูกนี้ (${mine.length})` }),
      el('div', { className: 'chips' }, ...mine.map((l) => button(`${l.name} ✕`, () => toggle(l, render), { onpointerenter: () => { peek = l.id; }, onpointerleave: () => { peek = null; } }))),
      el('p', { className: 'hint', textContent: 'มีชิ้นอื่นที่ต้องขยับด้วยกัน เช่น ถุงเท้า รองเท้า เงา แตะสองครั้งบนตัวละคร หรือเลือกเพิ่มที่นี่' }),
      VT.partPicker({ key: 'rod', fold: true, layers: app.model.layers.filter((l) => l.visible), value: null, mark: (l) => member(r, l), peek: (id) => { peek = id; }, onPick: (id) => toggle(app.model.layers.find((l) => l.id === id), render), empty: 'เพิ่มหรือเอาชิ้นออก' }),
      button('ลบกระดูกนี้', () => { app.model.settings.rods = list().filter((q) => q !== r); sel = 0; done(render); }, { className: 'wide' }));
    return out;
  },
  draw(g, k) {
    const R = list(), r = adding ? null : R[now], S = (p) => ({ x: p.x * app.view.scale + app.view.x, y: p.y * app.view.scale + app.view.y });
    app.highlight = peek ?? (r ? { rest: { tint: [0, 0, 0], glow: 0, alpha: 0.45 }, ...Object.fromEntries(app.model.layers.filter((l) => member(r, l)).map((l) => [l.id, { tint: [0.45, 0.35, 1], glow: 0.12, alpha: 1 }])) } : null);
    for (const q of r ? [...R.filter((o) => o !== r), r] : R) {
      const P = q.pts.map(S), on = q === r;
      g.lineJoin = g.lineCap = 'round';
      for (const [w, c] of [[on ? 9 : 6, '#fff'], [on ? 5 : 3, on ? '#b8500f' : '#8a7f78']]) { g.lineWidth = w * k; g.strokeStyle = c; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); }
      P.forEach((p, i) => { g.beginPath(); if (i === P.length - 1 && q.kind === 'leg') g.rect(p.x - 8 * k, p.y - 8 * k, 16 * k, 16 * k); else g.arc(p.x, p.y, (on ? 8 : 5) * k, 0, 7); g.fillStyle = on && i === sel ? '#b8500f' : '#fff'; g.fill(); g.lineWidth = 2.5 * k; g.strokeStyle = on && i === sel ? '#fff' : '#17131f'; g.stroke(); });
      if (on && q.kind !== 'still' && P.length <= 4) { const N = q.kind === 'leg' ? ['สะโพก', 'เข่า', 'ข้อเท้า'] : ['ไหล่', 'ศอก', 'ข้อมือ']; g.font = `${12 * k}px sans-serif`; P.forEach((p, i) => { const t = P.length === 3 ? N[i] : i ? (i === P.length - 1 ? 'ปลาย' : `ข้อ ${i}`) : 'โคน', w = g.measureText(t).width + 8 * k; g.fillStyle = '#17131fdd'; g.fillRect(p.x + 12 * k, p.y - 9 * k, w, 18 * k); g.fillStyle = '#fff'; g.fillText(t, p.x + 16 * k, p.y + 4 * k); }); }
    }
  },
  down(e, overlay, toDoc, render, double) {
    const at = toDoc(e), reach = (18 * at.dpr) / app.view.scale, r = adding ? null : cur();
    if (!r) { const l = VT.partsAt(at)[0]; if (l) add(l, render); else app.status('แตะให้โดนชิ้นส่วน', 2500); return; }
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
