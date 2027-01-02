'use strict';
// มือถือจอย / มือพิมพ์: เลเยอร์ธรรมดาที่มีค่า layer.hands ภาพวาดใหม่ตามปุ่มที่กด
// ท่ามือเดินทางไปกับ rig.shown เป็นข้อความสั้น ๆ (@k เลขปุ่ม · @p ปุ่มจอย) จึงขยับบน OBS และห้องเพื่อนด้วย · คนดูเห็นปุ่มที่กดจริง จึงมีตัวเลือกซ่อนตัวที่กด และไม่ขยับในช่องรหัสผ่าน
(() => {
const VT = window.VT, app = VT.app, clamp = app.clamp, KINDS = ['pad', 'keys'], HEX = /^#[0-9a-f]{6}$/i;
const clean = (h) => { const o = { kind: KINDS.includes(h?.kind) ? h.kind : 'pad', flip: !!h?.flip, turn: !!h?.turn, hide: !!h?.hide, num: h?.num !== false, long: clamp(Number.isFinite(h?.long) ? h.long : VT.HANDS.long, 0, 1) }; for (const k of ['color', 'skin', 'nail']) o[k] = HEX.test(h?.[k]) ? h[k] : VT.HANDS[k] || VT.HANDS[o.kind]; return o; };
const has = (kind) => !!app.model?.layers.some((l) => l.hands && l.visible && (!kind || l.hands.kind === kind));

// ผืนภาพไม่ตรงกับแบบที่ตั้งไว้ (รุ่นเก่า หรือเพิ่งเปิด-ปิดแป้นเลข): เปลี่ยนขนาดผืน โดยมือและแป้นหลักอยู่ที่เดิม
function fit(l) {
  const o = clean(l.hands), b = VT.handsBox(o), W = l.canvas.width, H = l.canvas.height, wide = (q) => (q[2] - q[0]) / (q[3] - q[1]); if (Math.abs(wide(b) - W / H) < 0.03) return;
  const was = (o.kind === 'keys' ? [[-212, -120, 212, 97], VT.handsBox('keys'), VT.handsBox({ kind: 'keys', num: true })] : [b]).sort((x, y) => Math.abs(wide(x) - W / H) - Math.abs(wide(y) - W / H))[0];
  const k = W / (was[2] - was[0]), at = (q) => VT.layerPoint(l, ((o.flip ? q[2] : -q[0]) * k) / l.w, (-q[1] * k) / l.h), from = at(was);
  l.canvas = VT.makeCanvas(Math.round((b[2] - b[0]) * k), Math.round((b[3] - b[1]) * k)); l.w = l.canvas.width; l.h = l.canvas.height; const to = at(b); l.x += from.x - to.x; l.y += from.y - to.y;
  VT.drawHands(l.canvas, o, VT.handsRest()); l.version++;
}
/* ---------- วาดตามท่า ---------- */
Object.assign(VT.Rig.prototype, {
  prepareHands() {
    this.hands = [];
    for (const it of this.items) {
      const l = it.layer; if (!l.hands || it.virtual) continue;
      fit(l);
      // ภาพที่ขยับอยู่คนละใบกับภาพในเลเยอร์ ไฟล์ที่เซฟและการเลิกทำจึงไม่ถูกแตะ
      const canvas = VT.makeCanvas(l.canvas.width, l.canvas.height); canvas.getContext('2d').drawImage(l.canvas, 0, 0);
      it.layer = Object.create(l, { canvas: { value: canvas }, version: { value: 1, writable: true }, live: { value: true } });
      const st = this.handsOld?.get(l.id) || VT.handsRest(); (this.handsOld ||= new Map()).set(l.id, st);
      this.hands.push({ it, st, o: clean(l.hands), was: '' });
    }
  },
  stepHands(dt) {
    if (!this.hands?.length) return;
    let K = null, G = null; for (const t of this.shown || []) if (t[0] === '@') { if (t[1] === 'k') K = t.slice(2); else if (t[1] === 'p') G = t.slice(2); }
    const ease = (r) => 1 - Math.exp(-dt * r), quick = ease(34), soft = ease(16);
    for (const h of this.hands) {
      const s = h.st;
      if (h.o.kind === 'keys') {
        const on = [...new Set((K ? K.split('.') : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n < VT.KEYS.length);
        for (let i = 0; i < s.g.length; i++) { const to = on.includes(i) ? 1 : 0; s.g[i] += (to - s.g[i]) * (to ? quick : ease(14)); }
        // นิ้วไปที่ปุ่มล่าสุดของมัน ฝ่ามือขยับตาม นิ้วที่ว่างไปกับฝ่ามือ
        // มือขวาไปอยู่ที่ลูกศร: ใช้โป้งซ้ายกดเว้นวรรค
        const SPACE = VT.KEY_AT.get('Space'), away = on.some((n) => VT.KEYS[n].f > 5 && Math.abs(VT.keyTarget(n).x - VT.KEY_HOME[VT.KEYS[n].f].x) > 40);
        const at = s.f.map((f, i) => { const mine = on.filter((n) => (n === SPACE ? (away ? 4 : 5) : VT.KEYS[n].f) === i), k = mine.find((n) => !f.on.includes(n)) ?? (mine.includes(f.k) ? f.k : mine.at(-1)); f.on = mine; if (k === undefined) return null; if (k !== f.k) { f.k = k; f.p *= 0.35; } const o = VT.KEY_HOME[i], t = k === SPACE ? o : VT.keyTarget(k); return [t.x - o.x, t.y - o.y]; });
        for (const q of [0, 1]) { const L = at.slice(q * 5, q * 5 + 5).filter(Boolean), m = (n) => (L.length ? L.reduce((a, v) => a + v[n], 0) / L.length : 0); const mx = m(0); s.h[q * 2] += (mx * clamp(0.6 + (Math.abs(mx) - 60) / 200, 0.6, 0.95) - s.h[q * 2]) * ease(L.length ? 24 : 7); s.h[q * 2 + 1] += (m(1) * 0.6 - s.h[q * 2 + 1]) * ease(L.length ? 24 : 7); }
        s.f.forEach((f, i) => { const t = at[i], q = i < 5 ? 0 : 2, far = i === 4 || i === 5 ? clamp(0.3 + (Math.abs(s.h[q]) - 30) / 80, 0.3, 1) : 1; f.p += ((t ? 1 : 0) - f.p) * (t ? quick : ease(20)); f.x += ((t ? t[0] : s.h[q] * far) - f.x) * (t ? quick : ease(12)); f.y += ((t ? t[1] : s.h[q + 1] * far) - f.y) * (t ? quick : ease(12)); });
      } else {
        const v = G ? G.split('.').map(Number) : [], bits = v[0] | 0, x = [1, 2, 3, 4].map((i) => clamp((v[i] || 0) / 9, -1, 1)), t = [clamp((v[5] || 0) / 9, 0, 1), clamp((v[6] || 0) / 9, 0, 1)];
        for (let i = 0; i < 17; i++) s.b[i] += (((bits >> i) & 1) - s.b[i]) * quick;
        for (let i = 0; i < 4; i++) s.x[i] += (x[i] - s.x[i]) * ease(26);
        for (let i = 0; i < 2; i++) s.t[i] += (t[i] - s.t[i]) * quick;
        // โป้งซ้ายไปปุ่มทิศเมื่อกด · โป้งขวาไปก้านเมื่อดัน แล้วค้างไว้จนกว่าจะเปลี่ยนไปกดอีกฝั่ง
        const dpad = bits & 0xf000, abxy = bits & 15; if (dpad) s.to0 = 1; else if (Math.hypot(x[0], x[1]) > 0.15 || bits & 1024) s.to0 = 0;
        if (abxy) s.to1 = 0; else if (Math.hypot(x[2], x[3]) > 0.15 || bits & 2048) s.to1 = 1;
        s.aim[0] += ((s.to0 || 0) - s.aim[0]) * ease(24); s.aim[1] += ((s.to1 || 0) - s.aim[1]) * ease(24);
        s.bob += ((bits ? 1 : 0) - s.bob) * soft;
      }
      const key = JSON.stringify([...s.b, ...s.x, ...s.t, ...s.aim, s.bob, ...s.h.map((n) => n / 30), ...s.f.flatMap((f) => [f.p, f.x / 30, f.y / 30]), ...s.g], (_, v) => (typeof v === 'number' ? Math.round(v * 60) : v));
      if (key === h.was) continue; h.was = key;
      VT.drawHands(h.it.layer.canvas, h.o, s); h.it.layer.version++;
    }
  },
});

/* ---------- อ่านปุ่มที่กด ---------- */
// เลขปุ่ม = ลำดับใน VT.KEYS · ปิดแป้นเลขไว้ ให้ไปกดปุ่มเดียวกันบนแป้นหลัก
const PADKEY = { MetaRight: 'AltRight', ContextMenu: 'AltRight', IntlBackslash: 'Backslash' }, MAIN = { NumpadEnter: 'Enter', NumpadAdd: 'Equal', NumpadSubtract: 'Minus', NumpadDivide: 'Slash', NumpadDecimal: 'Period', NumpadMultiply: 'Digit8', ...Object.fromEntries([...'0123456789'].map((n) => [`Numpad${n}`, `Digit${n}`])) };
const mainOf = (n) => (VT.KEYS[n].num ? VT.KEY_AT.get(MAIN[VT.KEYS[n].code]) ?? -1 : n);
const keyOf = (code) => VT.KEY_AT.get(PADKEY[code] || code), secret = (e) => e.composedPath?.()[0]?.type === 'password';
const down = new Map(), HOLD = 90; // แตะสั้นมากก็ต้องเห็นนิ้วกด
let global = [], padOut = null, testing = 0;
window.addEventListener('keydown', (e) => { const n = keyOf(e.code); if (n !== undefined && !e.repeat && !secret(e)) down.set(e.code, { n, at: performance.now(), up: 0 }); }, true);
window.addEventListener('keyup', (e) => { const k = down.get(e.code); if (k) k.up = Math.max(performance.now(), k.at + HOLD); }, true);
window.addEventListener('blur', () => down.clear());
function pads() {
  let list = []; try { list = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected && p.buttons.length >= 10); } catch { /* เบราว์เซอร์ไม่ให้ใช้จอย */ }
  return list.sort((a, b) => b.timestamp - a.timestamp)[0] || null;
}
const tap = { bits: 0, until: 0 };
const masks = new Map();
function mask(n) { const now = performance.now(), m = masks.get(n); if (m && now - m.at < 400) { m.at = now; return m.to; } const L = VT.KEYS.flatMap((k, i) => (i !== n && k.f === VT.KEYS[n].f && !k.num === !VT.KEYS[n].num && (k.num || (k.r < 4 && k.w < 30)) ? [i] : [])), to = L.length ? L[Math.floor(Math.random() * L.length)] : n; masks.set(n, { to, at: now }); return to; }
// เติมท่ามือลงในสิ่งที่ส่งไปทุกเฟรม
VT.handTokens = (set) => {
  const now = performance.now(), t = now / 1000, test = testing > now;
  if (has('keys')) {
    const on = []; for (const [c, k] of down) if (k.up && now >= k.up) down.delete(c); else on.push(k.n);
    on.push(...global); if (test) for (const [i, c] of [...'สวัสดีค่ะ hello '].entries()) if (Math.floor(t * 7) % 16 === i) { const n = VT.KEYS.findIndex((k) => (c === ' ' ? k.code === 'Space' : k.th === c || k.en.toLowerCase() === c)); if (n >= 0) on.push(n); }
    // ซ่อนตัวที่กดจริง: เปลี่ยนเป็นปุ่มอื่นของนิ้วเดียวกัน
    if (app.model.layers.some((l) => l.hands?.hide && l.visible)) on.forEach((n, i) => { on[i] = mask(n); });
    if (!app.model.layers.some((l) => l.hands?.kind === 'keys' && l.visible && clean(l.hands).num)) { const main = on.map(mainOf).filter((n) => n >= 0); on.length = 0; on.push(...main); }
    if (on.length) set.add('@k' + [...new Set(on)].slice(0, 10).join('.'));
  }
  if (has('pad')) {
    const p = pads(); let bits = 0, x = [0, 0, 0, 0], tr = [0, 0];
    if (p) { p.buttons.slice(0, 17).forEach((b, i) => { if (b.pressed && i !== 6 && i !== 7) bits |= 1 << i; }); x = [0, 1, 2, 3].map((i) => { const v = p.axes[i] || 0; return Math.abs(v) < 0.12 ? 0 : v; }); tr = [p.buttons[6]?.value || 0, p.buttons[7]?.value || 0]; }
    if (padOut && !bits && !x.some(Boolean) && !tr.some((n) => n > 0.05)) { bits = padOut[0]; x = padOut.slice(1, 5).map((n) => n / 9); tr = padOut.slice(5).map((n) => n / 9); } // จอยจากตัวช่วย: ใช้ได้แม้อยู่ในเกม
    if (test) { bits |= [1, 0, 2, 0, 8, 4096, 0, 16384, 32, 0][Math.floor(t * 4) % 10]; x = [Math.sin(t * 3), Math.cos(t * 2.3), Math.sin(t * 2) > 0.6 ? Math.sin(t * 5) : 0, 0]; tr = [Math.max(0, Math.sin(t * 4)), Math.max(0, -Math.sin(t * 3.1))]; }
    if (bits) { tap.bits = bits; tap.until = now + HOLD; } else if (now < tap.until) bits = tap.bits;
    const v = [bits, ...x.map((n) => Math.round(clamp(n, -1, 1) * 9)), ...tr.map((n) => Math.round(clamp(n, 0, 1) * 9))]; if (v.some(Boolean)) set.add('@p' + v.join('.'));
  }
  return set;
};

/* ---------- พิมพ์นอกหน้าเว็บ: ตัวช่วยในเครื่อง บอกเลขปุ่มและจอยให้หน้านี้เท่านั้น ---------- */
const PORT = 'http://127.0.0.1:47616/', KEY = 'vtm-hands-desk', here = location.hostname.endsWith('github.io') || /[?&]pwa\b/.test(location.search), win = /Win/i.test(navigator.platform) || /[?&]pwa\b/.test(location.search);
const desk = { blocked: false, count: 0, last: '', want: VT.ui.keep.get(KEY, 0) === 1, on: false, old: false, ok: here && win && !VT.obsPage, job: null, timer: 0, tries: 0 };
const seenText = () => (desk.count ? `ตัวช่วยเห็นการกดแล้ว ${desk.count} ครั้ง` : 'ลองกดปุ่มอะไรก็ได้ในโปรแกรมอื่น ตัวเลขตรงนี้จะเพิ่ม');
function hear(line) {
  const old = line[0] !== 'k' && line[0] !== 'm'; if (desk.pad3 !== (line[0] === 'k')) { desk.pad3 = line[0] === 'k'; VT.props.render(); } if (old !== desk.old) { desk.old = old; VT.props.render(); } if (old) return; // ตัวช่วยรุ่นแรกบอกแค่นิ้วกับแถว
  const [k, p = ''] = line.slice(1).split('|'), had = !!padOut, n = p.trim().split(' ').map(Number);
  if (k.trim() && k !== desk.last) { desk.count++; const n = document.querySelector('#handsSeen'); if (n) n.textContent = seenText(); } desk.last = k;
  global = (k.match(/\d+/g) || []).map(Number).filter((v) => v < VT.KEYS.length).slice(0, 10);
  padOut = n.length === 7 && n.every(Number.isFinite) ? n : null; if (had !== !!padOut) VT.props.render();
}
async function link() {
  clearTimeout(desk.timer); if (!desk.want || !desk.ok || desk.job) return;
  const job = (desk.job = new AbortController());
  try {
    const r = await fetch(PORT, { signal: job.signal, cache: 'no-store', credentials: 'omit' }); if (!r.ok || !r.body) throw new Error('ตอบผิด');
    desk.on = true; desk.tries = 0; VT.props.render();
    const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ''; ;) { const { value, done } = await read.read(); if (done) break; const lines = (rest + value).split('\n'); rest = lines.pop().slice(-200); if (lines.length) hear(lines.at(-1).trim()); }
  } catch { /* ตัวช่วยยังไม่เปิด */ }
  const was = desk.on, shut = desk.blocked; global = []; padOut = null; desk.last = ''; desk.blocked = false;
  for (const name of ['loopback-network', 'local-network-access']) try { if ((await navigator.permissions.query({ name })).state === 'denied') desk.blocked = true; } catch { /* รุ่นนี้ไม่มีสิทธิ์ชื่อนี้ */ }
  if (shut !== desk.blocked) VT.props.render(); if (desk.job === job) desk.job = null; desk.on = false; if (was) VT.props.render();
  if (desk.want && !job.signal.aborted) desk.timer = setTimeout(link, Math.min(5000, 1000 + 500 * ++desk.tries));
}
function turn(on) { desk.want = on; VT.ui.keep.set(KEY, on ? 1 : 0); if (on) link(); else { desk.job?.abort(); desk.job = null; clearTimeout(desk.timer); } VT.props.render(); }
if (desk.want) link();

/* ---------- สร้างเลเยอร์ และช่องปรับ ---------- */
// สีผิวจากใบหน้าของตัวละคร
function faceSkin() {
  const H = VT.headFrame(app.model), L = app.model.layers.filter((l) => l.part === 'face' && l.visible), got = [];
  for (const l of L) for (const [u, v] of [[0, 0.45], [-0.35, 0.35], [0.35, 0.35], [-0.2, 0.55], [0.2, 0.55]]) { const q = VT.layerUV(l, H.cx + u * H.rx, H.cy + v * H.ry), c = l.canvas, x = Math.floor(q.u * c.width), y = Math.floor(q.v * c.height); if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue; const d = c.getContext('2d').getImageData(x, y, 1, 1).data; if (d[3] > 240) got.push([d[0], d[1], d[2]]); }
  if (!got.length) return VT.HANDS.skin;
  got.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); return '#' + got[got.length >> 1].map((n) => n.toString(16).padStart(2, '0')).join('');
}
function paintInto(l) { fit(l); VT.drawHands(l.canvas, clean(l.hands), VT.handsRest()); l.version++; }
VT.hands = {
  make(kind, name) {
    const s = VT.props.spots(), H = s.H, b = VT.handsBox(clean({ kind })), k = s.stage.k * 0.92, w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, ss = clamp((kind === 'keys' ? 1560 : 900) / w, 0.5, 3), canvas = VT.makeCanvas(Math.round(w * ss), Math.round(h * ss));
    const l = { ...VT.makeLayer(name, dot()), canvas, w: canvas.width, h: canvas.height, scale: 1 / ss, hands: clean({ kind, skin: faceSkin() }) };
    const x = H.cx + ((b[0] + b[2]) / 2) * k, y = Math.min(s.stage.y + H.r * 1.15, app.model.height - h * 0.5);
    Object.assign(l, { x: x - l.w / 2, y: y - l.h / 2 }); paintInto(l); return l;
  },
  thumb(kind) { const b = VT.handsBox(clean({ kind })), c = VT.makeCanvas(240, 240), d = VT.makeCanvas(240, Math.round((240 * (b[3] - b[1])) / (b[2] - b[0]))); VT.drawHands(d, clean({ kind }), VT.handsRest()); c.getContext('2d').drawImage(d, 0, (240 - d.height) / 2); return c.toDataURL(); },
  flip(l) { l.hands = { ...l.hands, flip: !l.hands.flip }; refresh(l); },
  controls(l) {
    const { btn, hint, range } = VT.ui, el = app.el, o = clean(l.hands), put = (v) => { l.hands = { ...clean(l.hands), ...v }; refresh(l); };
    const tone = (t, k) => { const i = el('input', { type: 'color', value: o[k], oninput: () => put({ [k]: i.value }) }); i.setAttribute('aria-label', t); return el('label', { className: 'tone' }, i, el('span', { textContent: t })); };
    const keys = o.kind === 'keys', p = !keys && (pads() || padOut);
    return [el('div', { className: 'hands-far' }, ...outside(keys && o)), el('div', { className: 'tones' }, tone(keys ? 'สีคีย์บอร์ด' : 'สีจอย', 'color'), tone('สีผิว', 'skin'), tone('สีเล็บ', 'nail')),
      range('เล็บ สั้น–ยาว', o.long, 0, 1, 0.01, (long) => put({ long })),
      el('div', { className: 'row' }, btn('ใช้สีผิวจากหน้า', () => { put({ skin: faceSkin() }); VT.props.render(); }, ''), btn('ทดลองขยับ 5 วินาที', () => { testing = performance.now() + 5000; }, 'primary')),
      ...(keys ? [app.el('div', { className: 'chips' }, ...[[false, 'ตัวอักษรหันหาคนดู'], [true, 'หันหาตัวละคร']].map(([v, t]) => el('button', { type: 'button', textContent: t, className: o.turn === v ? 'on' : '', onclick: () => { put({ turn: v }); VT.props.render(); } }))),
        VT.ui.tick('มีแป้นเลขด้านขวา', o.num, (num) => put({ num })),
        VT.ui.tick('ซ่อนตัวที่กดจริง (นิ้วขยับ แต่ไปที่ปุ่มอื่น)', o.hide, (hide) => put({ hide })),
        app.el('p', { className: 'warn', textContent: 'คนดูเห็นว่ากดปุ่มไหน ก่อนพิมพ์รหัสผ่านหรือเรื่องส่วนตัว ให้เปิด “ซ่อนตัวที่กดจริง” หรือถอดมือออกก่อน' })]
        : [el('p', { className: 'state' + (p ? ' good' : ''), textContent: p ? '● เจอจอยแล้ว' : '○ ยังไม่เจอจอย' }), hint('ต่อจอยกับคอมผ่านสายหรือบลูทูธ แล้วกดปุ่มไหนก็ได้หนึ่งครั้งตอนอยู่ที่หน้านี้')])];
  },
};
const dot = () => { const c = VT.makeCanvas(2, 2), g = c.getContext('2d'); g.fillRect(0, 0, 2, 2); return c; };
function refresh(l) { paintInto(l); app.rebuildSoon(); app.changed(); }
function outside(o) {
  const el = app.el, { hint, tick } = VT.ui; if (!here) return [el('p', { className: 'warn', textContent: 'หน้านี้ขยับได้เฉพาะตอนกดในเว็บ ถ้าจะให้ขยับตอนอยู่แอปอื่น ต้องเปิดเว็บหลัก: nutputsorn2547-ai.github.io/cute-games/vtuber' })];
  if (!desk.ok) return [el('p', { className: 'warn', textContent: 'ขยับตอนอยู่แอปอื่นได้เฉพาะคอม Windows เครื่องนี้ขยับได้เฉพาะตอนกดในเว็บ' })];
  const rows = [tick('ขยับตลอด แม้กดนอกเว็บ (ในเกมหรือโปรแกรมอื่น)', desk.want, turn)];
  if (!desk.want) rows.push(hint('ตอนนี้ขยับเฉพาะตอนกดในหน้าเว็บนี้ เปิดสวิตช์นี้เพื่อให้ขยับตอนอยู่แอปอื่นด้วย'));
  const get = (t) => el('ol', { className: 'steps' }, el('li', {}, el('a', { href: 'tools/vtuber-hands.bat', download: 'vtuber-hands.bat', textContent: t })), el('li', { textContent: 'ดับเบิลคลิกไฟล์นั้น ถ้า Windows เตือน กด “ข้อมูลเพิ่มเติม” แล้ว “เรียกใช้ต่อไป” แล้วเปิดค้างไว้ (ย่อได้)' }), el('li', { textContent: 'ถ้าเบราว์เซอร์ถามเรื่องเข้าถึงแอปในเครื่อง กด “อนุญาต”' }));
  if (desk.on && desk.old) rows.push(el('p', { className: 'warn', textContent: '○ ตัวช่วยเป็นรุ่นเก่า ปิดหน้าต่างเดิม แล้วโหลดใหม่' }), get('ดาวน์โหลดตัวช่วยมือรุ่นใหม่'));
  else if (desk.on) rows.push(...(desk.pad3 && o?.num ? [el('p', { className: 'warn', textContent: 'ตัวช่วยที่เปิดอยู่ยังไม่รู้จักแป้นเลข นิ้วจะไปกดเลขแถวบนแทน ปิดหน้าต่างเดิม แล้วโหลดใหม่' }), get('ดาวน์โหลดตัวช่วยมือรุ่นใหม่')] : []), el('p', { className: 'state good', textContent: `● เชื่อมแล้ว${padOut ? ' · เห็นจอยแล้ว' : ''}` }), el('p', { className: 'hint', id: 'handsSeen', textContent: seenText() }), hint('อย่าย่อหน้าต่างเว็บนี้ และอย่าให้เกมเต็มจอบังจนมิด เบราว์เซอร์จะหยุดวาดภาพ · ถ้าส่งเข้า OBS ด้วยลิงก์ บังได้'));
  else if (desk.want && desk.blocked) rows.push(el('p', { className: 'warn', textContent: '✕ เบราว์เซอร์บล็อกอยู่: กดไอคอนหน้าที่อยู่เว็บ › การตั้งค่าเว็บไซต์ › อนุญาต “แอปในอุปกรณ์” หรือ “เครือข่ายในเครื่อง” แล้วรีเฟรช' }));
  else if (desk.want) rows.push(el('p', { className: 'warn', textContent: '○ ยังไม่ขยับตอนอยู่แอปอื่น เพราะตัวช่วยยังไม่เปิด ทำ 3 ข้อนี้' }), get('ดาวน์โหลดตัวช่วยมือ'), hint('ตัวช่วยบอกหน้าเว็บนี้ในเครื่องคุณว่ากดปุ่มไหนอยู่ ไม่บันทึก และพยายามหยุดเองในช่องรหัสผ่าน แต่บางโปรแกรมไม่บอก จึงควรซ่อนเองด้วย · แอนตี้ไวรัสอาจเตือน เพราะตัวช่วยอ่านปุ่มที่กดทั้งเครื่อง ถ้าไม่สบายใจไม่ต้องใช้ก็ได้'));
  return rows;
}
// กลับมาจากแอปอื่นแล้วมือไม่ได้ขยับ: บอกว่าต้องเปิดอะไร
let told = 0, left = 0;
window.addEventListener('blur', () => { left = performance.now(); });
window.addEventListener('focus', () => { const now = performance.now(); if (!left || now - left < 4000 || VT.obsPage || desk.on || !has() || app.tab !== 'live' || (told && now - told < 600000)) return; told = now; app.status(desk.ok ? 'มือไม่ขยับตอนอยู่แอปอื่น เพราะยังไม่ได้เปิดตัวช่วย ดูที่ แต่งตัว > ของตกแต่ง > มือ' : here ? 'มือขยับตอนอยู่แอปอื่นได้เฉพาะคอม Windows' : 'มือขยับตอนอยู่แอปอื่นได้เฉพาะที่เว็บหลัก', 8000); });
let seen = ''; setInterval(() => { if (VT.obsPage || !has('pad')) return; const p = pads(), id = p ? p.id : ''; if (id !== seen) { seen = id; VT.props.render(); if (id) app.status('เจอจอยแล้ว มือจะขยับตามที่กด', 4000); } }, 1000);
})();
