'use strict';
// ห้องคุยกับเพื่อน (เจ้าของห้อง + เพื่อนได้ 4 คน): ทุกคนต่อกันตรงด้วย WebRTC ส่งตัวละครครั้งเดียว แล้วส่งเฉพาะตัวเลขท่าทาง · เสียงส่งเมื่อกดเปิดคุยเท่านั้น
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, $ = (s) => document.querySelector(s), box = $('#partyBox');
const { btn, hint, range, tick, keep } = VT.ui;
if (VT.obsPage) return;
if (window.claude?.use || !window.isSecureContext || !location.protocol.startsWith('http')) {
  box.replaceChildren(hint('ห้องคุยใช้ได้ที่เว็บหลักเท่านั้น เปิด nutputsorn2547-ai.github.io ในเบราว์เซอร์'));
  return;
}
const PREFIX = 'vtuber-maker-party-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789', LEN = 12, KEYLEN = 6, MAX = 4, KEYS = Object.keys(VT.neutralParams());
const load = (src) => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => fail(new Error('โหลดตัวเชื่อมไม่ได้ ตรวจอินเทอร์เน็ต')) })));
const libs = async () => { if (!window.Peer) await load('vendor/peerjs.min.js'); if (!window.qrcode) await load('vendor/qrcode.js'); };
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % ABC.length]).join('');
const cleanName = (t) => String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24) || 'เพื่อน';
const me = { name: '', volume: 1, ...keep.get('vtm-party', {}) };
const put = (v) => { Object.assign(me, v); keep.set('vtm-party', me); };
const KEYROOM = 'vtm-party-room', session = { get: () => { try { return JSON.parse(sessionStorage.getItem(KEYROOM)) || {}; } catch { return {}; } }, set: (v) => { try { sessionStorage.setItem(KEYROOM, JSON.stringify(v)); } catch { /* ใช้ได้แค่จนกว่าจะรีเฟรช */ } } };

// บทบาท: '' ไม่อยู่ในห้อง · host เจ้าของห้อง · guest คนที่มาหา
// code = ชื่อห้อง · key = กุญแจในลิงก์ เปลี่ยนเมื่อเชิญใครออก · pass = บัตรของเพื่อนแต่ละคน ใช้กลับเข้ามาเองตอนเน็ตหลุด
let role = '', code = '', key = '', peer = null, door = null, state = '', again = 0, pass = '', lock = null;
let asks = []; // คนที่เคาะประตูอยู่
const links = new Map(); // เลขเครื่อง → เพื่อนที่ต่อกันอยู่
const known = new Map(); // (เพื่อน) คนอื่นในห้องที่เจ้าของห้องบอกไว้
const passes = new Map(); // (เจ้าของห้อง) บัตร → { name, off }
const spots = new Map(); // ที่ยืนที่ลากไว้ของแต่ละชื่อ
const all = () => [...links.values()], inRoom = () => links.size > 0, mates = () => all().filter((L) => L.mate);
const hostLink = () => links.get(PREFIX + code);
const save = () => session.set({ code, key, passes: [...passes].slice(-12).map(([p, v]) => [p, v.name]) });

/* ---------- ตัวละครของเพื่อน ---------- */
// การ์ดจอวาดทีละตัวบนแคนวาสลับใบเดียว แล้วแปะรวมบนใบที่เห็น เครื่องจะได้ไม่ต้องเปิดการ์ดจอหลายชุด
const canvas = el('canvas', { id: 'mate', hidden: true }), sketch = el('canvas'), ink = canvas.getContext('2d');
app.canvas.after(canvas);
let renderer = null, turn = 0, seats = { key: '', me: [0, 0], drop: 0 }, fit = 1, used = 1;
const fresh = () => ({ x: 0, y: 0, zoom: 1 });
const LIMIT = { text: 90e6, layers: 500, edge: 4096, area: 160e6, total: 320e6 };
// ข้อมูลจากอีกเครื่อง: รับเฉพาะรูปที่ฝังมาในไฟล์ และขนาดที่เครื่องรับไหว
const pngSize = (s) => { const b = atob(s.slice(22, 22 + 44)), n = (i) => ((b.charCodeAt(i) << 24) | (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3)) >>> 0; return b.slice(1, 4) === 'PNG' ? [n(16), n(20)] : [0, 0]; };
function check(text, room = LIMIT.area) {
  const d = JSON.parse(text), bad = (why) => { throw new Error(why); };
  if (d.app !== 'vtuber-maker' || !Array.isArray(d.layers) || !d.layers.length || d.layers.length > LIMIT.layers) bad('ข้อมูลตัวละครไม่ถูกต้อง');
  if (![d.width, d.height].every((n) => Number.isFinite(n) && n > 0 && n <= 20000)) bad('ขนาดตัวละครไม่ถูกต้อง');
  let area = 0;
  for (const l of d.layers) {
    if (typeof l.png !== 'string' || !l.png.startsWith('data:image/png;base64,')) bad('รูปไม่ถูกต้อง');
    const [w, h] = pngSize(l.png); area += w * h;
    if (!w || !h || w > LIMIT.edge || h > LIMIT.edge || area > room) bad('ตัวละครใหญ่เกินไป');
    if (!VT.PARTS[l.part]) l.part = 'other';
    l.name = String(l.name || '').slice(0, 200);
    if (l.lightMap && !(typeof l.lightMap === 'string' && l.lightMap.startsWith('data:image/png;base64,') && pngSize(l.lightMap).every((n) => n > 0 && n <= 2048))) delete l.lightMap;
  }
  d.settings = tidy(d.settings);
  check.area = area;
  return JSON.stringify(d);
}
const tidy = (s) => { const o = s && typeof s === 'object' ? { ...s } : {}; for (const k of ['wear', 'scene', 'example']) delete o[k]; if (!Array.isArray(o.emotes)) delete o.emotes; return o; };
function build(m) {
  const flip = VT.nameFlip; // ค่านี้เป็นของตัวละครเรา สร้างของเพื่อนแล้วต้องคืน
  try { renderer.release(); m.rig = new VT.Rig(m.model); m.plan = null; clean(m); } finally { VT.nameFlip = flip; }
}
// ทิ้งรูปบนการ์ดจอของคนที่ไม่อยู่แล้ว
const clean = (extra) => renderer?.sweep([...mates().map((L) => L.mate), ...(extra ? [extra] : [])].flatMap((m) => m.rig?.items || []));
let line = Promise.resolve(); // รับทีละตัว เครื่องจะได้ไม่หนักพร้อมกัน
const setMate = (L, text) => (line = line.then(() => place(L, text)).catch((err) => { console.error(err); app.status(`รับตัวละครของ ${L.name} ไม่ได้: ${err.message}`, 9000); }));
async function place(L, text) {
  if (links.get(L.id) !== L) return;
  const others = mates().reduce((n, o) => n + (o === L ? 0 : o.mate.area), 0);
  const safe = check(text, Math.min(LIMIT.area, LIMIT.total - others)), area = check.area, model = await VT.deserialize(safe);
  if (links.get(L.id) !== L) return;
  if (!renderer) { renderer = new VT.Renderer(sketch); renderer.noScene = true; sketch.addEventListener('webglcontextrestored', () => { for (const o of mates()) o.mate.maps = null; }); }
  if (renderer.missing) throw new Error('เครื่องนี้วาดหลายตัวพร้อมกันไม่ได้');
  const was = L.mate, next = { model, area, rig: null, params: was?.params || { ...VT.neutralParams() }, target: was?.target || { ...VT.neutralParams() }, shown: was?.shown || new Set() };
  dropMaps(was);
  build(next); L.mate = next; clean();
  layout(); render();
}
const dropMaps = (m) => { if (m?.maps && !renderer.lost) for (const t of m.maps.values()) renderer.gl.deleteTexture(t.tex); if (m) m.maps = null; };
function clearMate(L) { if (!L.mate) return; dropMaps(L.mate); L.mate = null; if (renderer) { renderer.release(); clean(); } layout(); }
const visible = () => app.tab === 'live' && !renderer?.lost && all().some((L) => L.mate);
// ที่ยืน: เรียงแถวเดียว ถ้าจอตั้งและมี 4 ตัวขึ้นไปแบ่งเป็นสองแถว (เราอยู่แถวหลัง) แล้วย่อให้หัวไม่ซ้อนกัน
function layout(force) {
  const list = mates(), n = list.length + 1, { width: W, height: H } = app.canvas, two = n > 3 && H > W * 1.1, id = `${n}${two}`;
  const back = two ? n >> 1 : n, front = n - back, gap = two ? Math.min(0.38, 0.92 / front) : 0.92 / n;
  const row = (c, low) => Array.from({ length: c }, (_, i) => [(i - (c - 1) / 2) * gap, low]);
  const spot = [...row(back, 0), ...row(front, gap)];
  const me = spot.splice(turn % back, 1)[0];
  list.forEach((L, i) => { L.seat = spot[i]; });
  const moved = seats.key !== id; seats = { key: id, me };
  if (n === 1) fit = 1;
  else if (moved || force) fit = clamp((0.435 * gap * W) / Math.max(1, (app.rig.head.r * app.view.scale) / used), 0.1, 1);
}
// ขนาดหัวเท่ากับตัวเรา
function mateView(L, view, W) {
  const a = app.rig.head, b = L.mate.rig.head, k = clamp((view.scale * a.r) / b.r, 0.001, 50) * L.place.zoom;
  return { scale: k, x: W * (0.5 + L.seat[0] + L.place.x) - b.cx * k, y: a.cy * view.scale + view.y + (L.seat[1] + L.place.y) * W - b.cy * k };
}
function draw(view) {
  const show = visible(); canvas.hidden = !show;
  if (!show) return;
  const { width: W, height: H } = app.canvas, list = mates();
  for (const c of [canvas, sketch]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  ink.clearRect(0, 0, W, H);
  renderer.detail = app.renderer.detail * (list.length > 2 && !VT.eco.full ? 0.75 : 1);
  for (const L of list) {
    const m = L.mate; renderer.plan = m.plan;
    if (renderer.fx) { renderer.fx.maps = m.maps || new Map(); renderer.fx.mapsFor = m.model; }
    renderer.draw(m.rig, (m.view = mateView(L, view, W)), null);
    m.plan = renderer.plan; if (renderer.fx) m.maps = renderer.fx.maps;
    ink.drawImage(sketch, 0, 0);
  }
}
let frameAt = 0;
app.hooks.frame.add((now, dt) => {
  frameAt = now; used = VT.party.fit;
  if (!visible()) { canvas.hidden = true; return; }
  const { width: W, height: H } = app.canvas, n = links.size && mates().length + 1;
  if (seats.key !== `${n}${n > 3 && H > W * 1.1}`) layout();
  for (const L of mates()) {
    const m = L.mate;
    try {
      for (const k of KEYS) { const speed = /^(mouth|eye)/.test(k) ? 32 : 16; m.params[k] += (m.target[k] - m.params[k]) * (1 - Math.exp(-dt * speed)); }
      m.rig.shown = m.shown; m.rig.rawMouth = false;
      m.rig.update(dt, m.params);
    } catch (err) { console.error(err); clearMate(L); app.status(`ตัวละครของ ${L.name} แสดงไม่ได้: ${err.message}`, 8000); render(); }
  }
  try { draw(app.view); } catch (err) { console.error(err); for (const L of mates()) clearMate(L); app.status('ตัวละครของเพื่อนแสดงไม่ได้: ' + err.message, 8000); render(); }
});

// ลากหรือซูมตรงตัวเพื่อน = ขยับเพื่อนคนนั้น
function overMate(e) {
  if (!visible()) return null;
  const r = app.canvas.getBoundingClientRect(), k = app.canvas.width / r.width;
  return mates().reverse().find(({ mate: m }) => {
    const v = m.view; if (!v) return false;
    const x = ((e.clientX - r.left) * k - v.x) / v.scale, y = ((e.clientY - r.top) * k - v.y) / v.scale;
    return m.rig.items.some((it) => !it.virtual && it.layer.visible && it.alpha > 0.5 && VT.hitLayer(it.layer, x, y));
  });
}
app.canvas.addEventListener('pointerdown', (e) => {
  const L = e.button === 0 && overMate(e); if (!L) return;
  e.stopImmediatePropagation();
  const p = L.place, c = app.canvas, from = { x: e.clientX, y: e.clientY, px: p.x, py: p.y }, W = c.clientWidth;
  c.setPointerCapture(e.pointerId);
  const move = (ev) => { if (ev.pointerId !== e.pointerId) return; p.x = clamp(from.px + (ev.clientX - from.x) / W, -1.2, 1.2); p.y = clamp(from.py + (ev.clientY - from.y) / W, -2, 2); };
  const end = (ev) => { if (ev.pointerId !== e.pointerId) return; for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) c.removeEventListener(t, f); };
  for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) c.addEventListener(t, f);
}, true);
app.canvas.addEventListener('wheel', (e) => { const L = overMate(e); if (!L) return; e.preventDefault(); e.stopImmediatePropagation(); L.place.zoom = clamp(L.place.zoom * Math.exp(-e.deltaY * 0.0015), 0.3, 3); render(); }, { capture: true, passive: false });

/* ---------- ส่งตัวละครและท่าทาง ---------- */
const waiting = (L) => L.sent - L.took;
const post = (L, d) => { if (!L.c.open) return; L.sent++; L.c.send(d); };
const mine = () => ({ ...app.model, charId: undefined, settings: tidy(app.model.settings) });
const shape = () => app.model.layers.map((l) => { const { canvas: _, ...rest } = l; return JSON.stringify(rest); }).join('|') + app.model.width;
const look = () => { const { view, ...rest } = tidy(app.model.settings); return JSON.stringify(rest); };
// ส่งหลายคนพร้อมกัน เตรียมไฟล์ครั้งเดียว
let packed = null;
function pack(id) {
  if (packed?.id !== id || packed.model !== app.model) {
    const box = (packed = { id, model: app.model, text: (async () => { await VT.encodeLayers(app.model); return VT.serialize(mine()); })() });
    setTimeout(() => { if (packed === box) packed = null; }, 8000);
  }
  return packed.text;
}
let due = 0, poseAt = 0;
async function sendModel(L) {
  if (!app.model) return;
  const job = ++L.job; L.full = false; L.shape = shape(); L.look = look();
  const text = await pack(L.shape + L.look), size = 4000, n = Math.ceil(text.length / size);
  for (let i = 0; i < n; i++) {
    while (L.c.open && L.job === job && waiting(L) > 90) await new Promise((ok) => setTimeout(ok, 12));
    if (!L.c.open || L.job !== job) return;
    post(L, { t: 'm', i, n, d: text.slice(i * size, (i + 1) * size) });
  }
  L.full = true;
}
app.hooks.change.add(() => {
  if (!inRoom()) return;
  clearTimeout(due);
  due = setTimeout(() => {
    if (!inRoom() || !app.model) return;
    const a = shape(), b = look();
    for (const L of all()) {
      if (a !== L.shape) sendModel(L);
      else if (b !== L.look && L.full) { L.look = b; for (let i = 0, n = Math.ceil(b.length / 4000); i < n; i++) post(L, { t: 's', i, n, d: b.slice(i * 4000, (i + 1) * 4000) }); }
    }
  }, 600);
});
app.hooks.frame.add((now) => {
  if (!links.size || now - poseAt < 33) return;
  const to = all().filter((L) => L.full && waiting(L) <= 40); if (!to.length) return;
  poseAt = now;
  const pose = { t: 'p', v: KEYS.map((k) => Math.round(app.params[k] * 1000) / 1000), s: [...(app.rig.shown || [])].slice(0, 20) };
  for (const L of to) post(L, pose);
});
function chunk(c, d, max) {
  if (!Number.isInteger(d.i) || !Number.isInteger(d.n) || d.i < 0 || d.i >= d.n || d.n * 4000 > max + 4000 || typeof d.d !== 'string' || d.d.length > 4000) throw new Error('ข้อมูลไม่ถูกต้อง');
  const k = `part_${d.t}`; if (d.i === 0) c[k] = [];
  if (!c[k] || c[k].length !== d.i) return null;
  c[k].push(d.d);
  if (d.i < d.n - 1) return null;
  const text = c[k].join(''); c[k] = null; return text;
}
async function got(L, d) {
  if (links.get(L.id) !== L || !d || typeof d !== 'object') return;
  if (d.t === 'ok') { L.took = Number(d.n) || 0; return; }
  if (++L.count % 8 === 0) L.c.send({ t: 'ok', n: L.count });
  L.heard = performance.now();
  try {
    if (d.t === 'm') {
      const text = chunk(L, d, LIMIT.text);
      if (!text) { if (d.i % 40 === 0) { L.percent = Math.round((d.i / d.n) * 100); tell(); } return; }
      L.percent = 100; tell();
      await setMate(L, text); tell();
    } else if (d.t === 's') {
      const text = chunk(L, d, 4e6), m = L.mate; if (!text || !m) return;
      m.model.settings = { ...m.model.settings, ...tidy(JSON.parse(text)) }; dropMaps(m); build(m);
    } else if (d.t === 'p' && Array.isArray(d.v)) {
      const m = L.mate; if (!m) return;
      KEYS.forEach((k, i) => { if (Number.isFinite(d.v[i])) m.target[k] = clamp(d.v[i], -4, 4); });
      m.shown = new Set((Array.isArray(d.s) ? d.s : []).slice(0, 20).map(String));
    } else if (d.t === 'bye') {
      if (L.host) { leave(false); app.status(d.out ? `${L.name} ให้คุณออกจากห้องแล้ว` : `${L.name} ปิดห้องแล้ว`, 6000); } else { known.delete(L.id); lose(L, true); app.status(`${L.name} ออกจากห้องแล้ว`, 5000); }
    } else if (d.t === 'mic') { L.talks = !!d.on; if (!d.on) hush(L); render(); }
    else if (d.t === 'who' && L.host && Array.isArray(d.list)) meetAll(d.list);
    else if (d.t === 'out' && L.host) { known.delete(d.id); const o = links.get(d.id); if (o && !o.host) { lose(o, true); setTimeout(() => o.c.close(), 300); } render(); }
  } catch (err) { console.error(err); app.status(`รับข้อมูลของ ${L.name} ไม่ได้: ${err.message}`, 9000); }
}
function welcome(c, name, more) {
  const old = links.get(c.peer); if (old) lose(old);
  const audio = el('audio', { autoplay: true }); audio.setAttribute('playsinline', '');
  if (!spots.has(name)) spots.set(name, fresh());
  const L = { id: c.peer, c, name, sent: 0, took: 0, count: 0, job: 0, full: false, heard: performance.now(), mate: null, place: all().some((o) => o.place === spots.get(name)) ? fresh() : spots.get(name), seat: [0, 0], audio, muted: false, out: null, into: null, ...more };
  links.set(L.id, L);
  state = 'live';
  render(); sendModel(L); awake(); if (talking) call(L);
  if (role === 'host') roster();
  app.status(`${name} อยู่ในห้องแล้ว`, 5000);
  return L;
}
// หลุด: เจ้าของห้องรอให้กลับเข้ามาเอง ส่วนเพื่อนต่อใหม่ให้
function lose(L, left) {
  if (!L || links.get(L.id) !== L) return;
  links.delete(L.id); L.job++; hangup(L); hush(L); clearMate(L); awake();
  if (role === 'host') {
    const card = passes.get(L.pass);
    if (left) { passes.delete(L.pass); save(); for (const o of all()) post(o, { t: 'out', id: L.id }); } else if (card) card.off = Date.now();
    if (!inRoom()) state = 'wait';
  } else if (L.host) { door = null; state = 'retry'; again = setTimeout(dial, 1200); }
  render();
}
// เจ้าของห้องบอกทุกคนว่ามีใครอยู่บ้าง เพื่อน ๆ จะต่อหากันเองโดยตรง
const roster = () => { const list = all().map(({ id, name }) => ({ id, name })); for (const L of all()) post(L, { t: 'who', list: list.filter((v) => v.id !== L.id) }); };

/* ---------- เสียงคุย ---------- */
let talking = false;
function call(L) {
  hangup(L);
  const src = VT.mic.stream; if (!src || !peer?.open) return;
  L.from = src;
  const stream = new MediaStream(src.getAudioTracks().map((t) => t.clone()));
  L.out = peer.call(L.id, stream, { metadata: { voice: 1 } }); if (L.out) L.out.mine = stream;
  post(L, { t: 'mic', on: true });
}
function hangup(L) { L.out?.close(); L.out?.mine?.getTracks().forEach((t) => t.stop()); L.out = null; L.from = null; }
function hush(L) { L.into?.close(); L.into = null; L.audio.srcObject = null; L.blocked = false; }
function answer(m) {
  // รับเสียงเฉพาะจากคนที่อยู่ในห้องแล้ว
  const L = links.get(m.peer); if (!L) return m.close();
  L.into?.close(); L.into = m; const { audio } = L;
  m.on('stream', (s) => { if (L.into !== m) return; audio.srcObject = s; audio.volume = me.volume; audio.muted = L.muted; audio.play().then(() => { L.blocked = false; render(); }, () => { L.blocked = true; render(); }); });
  m.on('close', () => { if (L.into === m) { L.into = null; audio.srcObject = null; render(); } });
  m.answer();
}
const quiet = () => { talking = false; for (const L of all()) { hangup(L); post(L, { t: 'mic', on: false }); } render(); };
async function talk() {
  if (talking) return quiet();
  if (!VT.mic.on) await VT.startMic(true);
  if (!VT.mic.on || !inRoom()) return;
  talking = true; all().forEach(call); render();
}
// ปิดไมค์หรือเปลี่ยนไมค์ระหว่างคุย
setInterval(() => {
  if (!talking || !inRoom()) return;
  if (!VT.mic.on) quiet(); else for (const L of all()) if (VT.mic.stream !== L.from) call(L);
}, 500);

/* ---------- ต่อกัน ---------- */
const newPeer = (id) => new window.Peer(...(id ? [id] : []), window.VT_PEER_OPTIONS);
function keepPeer(p) {
  p.on('disconnected', () => setTimeout(() => { if (peer === p && !p.destroyed) p.reconnect(); }, 1500));
  p.on('call', answer);
}
const later = (c, d) => { try { c.send(d); } catch { /* หลุดแล้ว */ } setTimeout(() => c.close(), 800); };
function openRoom(n = 0) {
  const p = (peer = newPeer(PREFIX + code)); keepPeer(p);
  state = 'prepare'; render();
  p.on('open', () => { if (peer === p && !inRoom()) { state = 'wait'; render(); } });
  p.on('connection', (c) => {
    let L = null;
    c.on('data', (d) => {
      if (peer !== p) return;
      if ((L = links.get(c.peer))?.c === c) return got(L, d);
      if (d?.t !== 'ask' || c.asked) return;
      c.asked = true;
      const name = cleanName(d.name), card = typeof d.pass === 'string' && d.pass && passes.get(d.pass);
      if (card) { // คนเดิมหลุดแล้วกลับมา
        const old = all().find((o) => o.pass === d.pass);
        if (old) { if (old.id !== c.peer) for (const o of all()) post(o, { t: 'out', id: old.id }); lose(old); }
        if (links.size < MAX) return letIn(c, name, d.pass);
      }
      if (!card && d.key !== key) return later(c, { t: 'old' });
      if (links.size >= MAX || asks.length >= MAX) return later(c, { t: 'full' });
      asks.push({ c, name }); knock(); render();
    });
    const drop = () => { if (asks.some((a) => a.c === c)) { asks = asks.filter((a) => a.c !== c); knock(); render(); } if (links.get(c.peer)?.c === c) lose(links.get(c.peer)); };
    c.on('close', drop); c.on('error', drop);
  });
  p.on('error', (err) => {
    if (peer !== p) return;
    if (err.type === 'unavailable-id') { p.destroy(); setTimeout(() => { if (peer !== p) return; if (n > 4) newCode(); openRoom(n + 1); }, 1500); }
    else if (/network|server-error|socket/.test(err.type) && !inRoom()) { state = 'net'; render(); }
  });
}
function letIn(c, name, card) {
  passes.delete(card); passes.set(card, { name, off: 0 }); save();
  c.send({ t: 'yes', name: cleanName(me.name), pass: card }); welcome(c, name, { pass: card });
}
function newCode() { code = random(LEN); key = random(KEYLEN); passes.clear(); save(); }
async function host() {
  if (!app.model) return app.status('เลือกตัวละครก่อน', 3000);
  try {
    state = 'prepare'; role = 'host'; render(); await libs();
    const old = session.get();
    if (old.code && old.key) { ({ code, key } = old); passes.clear(); for (const [p, name] of old.passes || []) passes.set(p, { name, off: Date.now() }); } else newCode();
    openRoom(); wakeOn();
  } catch (err) { role = ''; state = ''; render(); app.status(err.message, 7000); }
}
function reply(ok) {
  const a = asks.shift(); if (!a) return;
  if (!ok || !a.c.open) later(a.c, { t: 'no' });
  else if (links.size >= MAX) later(a.c, { t: 'full' });
  else letIn(a.c, a.name, random(16));
  knock(); render();
}
function dial() {
  clearTimeout(again);
  if (role !== 'guest' || door?.open) return;
  if (!peer || peer.destroyed) {
    const p = (peer = newPeer()); keepPeer(p);
    p.on('open', dial);
    p.on('connection', meet);
    p.on('error', (err) => {
      if (peer !== p || hostLink()) return;
      if (err.type === 'peer-unavailable' && !String(err.message).includes(PREFIX)) return; // หาเพื่อนคนอื่นไม่เจอ ไม่ใช่ห้อง
      state = err.type === 'peer-unavailable' ? 'absent' : /network|server-error|socket/.test(err.type) ? 'net' : state; join.render(); render(); clearTimeout(again); again = setTimeout(dial, 3000);
    });
    return;
  }
  if (!peer.open) { again = setTimeout(dial, 2000); return; }
  const c = (door = peer.connect(PREFIX + code, { serialization: 'json', reliable: true })); if (!c) { again = setTimeout(dial, 2000); return; }
  let L = null;
  again = setTimeout(() => { if (door === c && !c.open) { door = null; c.close(); state = 'stuck'; join.render(); render(); dial(); } }, 15000);
  c.on('open', () => { if (door !== c) return; clearTimeout(again); state = pass ? 'retry' : 'knock'; c.send({ t: 'ask', name: cleanName(me.name), pass, key }); join.render(); render(); });
  c.on('data', (d) => {
    if (c !== door) return;
    if (L) return got(L, d);
    if (d?.t === 'yes') { pass = String(d.pass || ''); join.close(); L = welcome(c, cleanName(d.name), { host: true }); seat(); }
    else if (['no', 'full', 'old'].includes(d?.t)) { const back = `${code}-${key}`; leave(false); state = d.t; join.show(back); }
  });
  c.on('close', () => { if (door !== c) return; if (L) return lose(L); door = null; if (role === 'guest') again = setTimeout(dial, 2500); });
}
// เพื่อนกับเพื่อน: คนที่เลขเครื่องน้อยกว่าเป็นฝ่ายต่อไปหา อีกฝ่ายรับเฉพาะคนที่เจ้าของห้องบอกชื่อไว้
function meetAll(list) {
  const now = new Map(list.slice(0, MAX - 1).filter((v) => typeof v?.id === 'string' && v.id !== peer?.id).map((v) => [v.id, cleanName(v.name)]));
  for (const [id, k] of known) if (!now.has(id)) k.gone ||= performance.now(); // อาจแค่หลุดชั่วคราว
  for (const [id, name] of now) { const k = known.get(id); if (k) { k.name = name; k.gone = 0; } else known.set(id, { name, gone: 0, c: null, slow: false }); }
  reach(); render();
}
function reach() {
  if (role !== 'guest') return;
  for (const [id, k] of known) {
    if (k.gone && performance.now() - k.gone > 15000) { known.delete(id); const L = links.get(id); if (L) { lose(L, true); L.c.close(); } render(); continue; }
    if (k.c || links.has(id) || !peer?.open || peer.id > id) continue;
    const c = (k.c = peer.connect(id, { serialization: 'json', reliable: true })); if (!c) continue;
    const off = () => { clearTimeout(limit); if (k.c === c) k.c = null; const L = links.get(id); if (L?.c === c) lose(L); };
    const limit = setTimeout(() => { if (links.get(id)?.c === c) return; k.slow = true; off(); c.close(); render(); }, 15000);
    c.on('data', (d) => { const L = links.get(id); if (L?.c === c) return got(L, d); if (d?.t === 'yes' && known.get(id) === k) { clearTimeout(limit); k.slow = false; welcome(c, k.name); } });
    c.on('close', off); c.on('error', off);
  }
}
setInterval(reach, 2500);
function meet(c) {
  const start = performance.now();
  const wait = setInterval(() => {
    const k = known.get(c.peer);
    if (k && c.open) { clearInterval(wait); k.slow = false; c.send({ t: 'yes' }); welcome(c, k.name); } else if (performance.now() - start > 12000 || role !== 'guest') { clearInterval(wait); c.close(); }
  }, 100);
  c.on('data', (d) => { const L = links.get(c.peer); if (L?.c === c) got(L, d); });
  const off = () => { clearInterval(wait); const L = links.get(c.peer); if (L?.c === c) lose(L); };
  c.on('close', off); c.on('error', off);
}
// เข้าห้องแล้ว: พาไปหมวดเล่น เพื่อเปิดกล้องและเสียง
function seat() { if (app.tab !== 'live') $('#tabs [data-tab="live"]').click(); VT.segments.open('play', 'partyGroup'); }
function leave(tell = true) {
  clearTimeout(again);
  const was = role; role = ''; // ตั้งก่อน จะได้ไม่ต่อใหม่เอง
  for (const a of asks) later(a.c, { t: 'no' });
  asks = []; knock();
  for (const L of all()) { if (tell || !L.host) try { L.c.send({ t: 'bye' }); } catch { /* ปิดไปแล้ว */ } links.delete(L.id); L.job = -1; hangup(L); hush(L); clearMate(L); }
  const p = peer; peer = door = null; known.clear(); passes.clear(); spots.clear(); talking = false; turn = 0; awake();
  setTimeout(() => p?.destroy(), 300);
  if (was === 'host') session.set({});
  state = ''; code = key = pass = '';
  if (location.hash.startsWith('#room-')) history.replaceState(null, '', location.pathname + location.search);
  lock?.release?.().catch(() => {}); lock = null;
  render();
}
// เชิญออกทีละคน คนอื่นอยู่ต่อ และลิงก์เดิมใช้ขอเข้าไม่ได้อีก
function kick(L) { try { L.c.send({ t: 'bye', out: 1 }); } catch { /* หลุดแล้ว */ } key = random(KEYLEN); lose(L, true); save(); setTimeout(() => L.c.close(), 400); render(); app.status(`เชิญ ${L.name} ออกแล้ว ลิงก์เดิมใช้ไม่ได้แล้ว`, 5000); }
function wakeOn() { navigator.wakeLock?.request('screen').then((w) => { if (role) lock = w; else w.release(); }, () => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && role) wakeOn(); });
// เงียบเกินไป = สายขาดแบบไม่บอก
setInterval(() => { for (const L of all()) if (performance.now() - L.heard > 12000) { lose(L); L.c.close(); } else post(L, { t: 'hi' }); }, 3000);
// แท็บนี้ถูกบัง เบราว์เซอร์จะหยุดวาด: ใช้นาฬิกาอีกตัวคิดท่า เพื่อนจะได้ไม่เห็นเราค้าง
let ticker = null;
function awake() {
  if (!inRoom()) { ticker?.terminate(); ticker = null; return; }
  if (ticker) return;
  ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
  ticker.onmessage = () => { const now = performance.now(); if (document.hidden && now - frameAt > 28) try { VT.debug.step(now); } catch { /* เฟรมนี้ข้าม */ } };
}
window.addEventListener('pagehide', () => { if (role === 'guest') for (const L of all()) try { L.c.send({ t: 'bye' }); } catch { /* ปิดไปแล้ว */ } });

/* ---------- เคาะประตู (เจ้าของห้อง) ---------- */
const sheet = el('div', { className: 'party-sheet', hidden: true }); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); document.body.append(sheet);
const title = document.title;
function knock() {
  const asking = asks[0];
  // ตอนโหมดสตรีมไม่ขึ้นกล่องบนจอ คนดูจะได้ไม่เห็น บอกที่ชื่อแท็บแทน
  document.title = asking ? `🔔 ${asking.name} ขอเข้าห้อง` : title;
  sheet.hidden = !asking || document.body.classList.contains('clean');
  if (!asking || sheet.hidden) return;
  sheet.replaceChildren(el('div', { className: 'box' }, el('h2', { textContent: `${asking.name} ขอเข้าห้อง` }), hint('รับเฉพาะคนที่รู้จัก เมื่อรับแล้ว เขาจะเห็นตัวละครและต่อตรงกับทุกคนในห้อง'), el('div', { className: 'row' }, btn('ไม่รับ', () => reply(false), ''), btn('รับเข้าห้อง', () => reply(true), 'primary'))));
  sheet.querySelector('.primary').focus({ preventScroll: true });
}
new MutationObserver(() => { if (asks.length) knock(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---------- หน้าต่างเข้าห้อง (เพื่อน) ---------- */
const SAY = { prepare: 'กำลังเตรียมห้อง …', wait: 'พร้อมแล้ว รอเพื่อนสแกน', net: 'ต่ออินเทอร์เน็ตไม่ได้ กำลังลองใหม่ …', knock: 'เคาะประตูแล้ว รอเจ้าของห้องกดรับ', dialing: 'กำลังหาห้อง …', absent: 'ยังไม่เจอห้อง ให้เพื่อนเปิดห้องค้างไว้ กำลังลองใหม่ …', stuck: 'เจอห้องแล้วแต่เครือข่ายไม่ให้ต่อกัน ลองเปลี่ยนเป็น Wi-Fi หรือปิด VPN กำลังลองใหม่ …', retry: 'หลุดจากห้อง กำลังต่อใหม่ …', no: 'เจ้าของห้องยังไม่รับ ลองถามเพื่อนแล้วขอใหม่', full: `ห้องเต็มแล้ว (เข้าได้ ${MAX} คน ไม่รวมเจ้าของห้อง)`, old: 'ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของห้อง' };
const join = (() => {
  const box = el('div', { className: 'party-sheet', hidden: true }); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); document.body.append(box);
  let want = '', watch = 0;
  const name = el('input', { type: 'text', maxLength: 24, placeholder: 'ชื่อที่ให้เพื่อนเห็น' }); name.setAttribute('aria-label', 'ชื่อของคุณ'); name.oninput = () => put({ name: name.value });
  const api = {
    get open() { return !box.hidden; },
    show(id) { if (id) want = id; name.value = me.name; box.hidden = false; api.render(); },
    close() { box.hidden = true; clearInterval(watch); },
    render() {
      if (box.hidden) return;
      const busy = role === 'guest';
      const pic = el('img', { alt: 'ตัวละครที่จะใช้' }); if (app.model) try { pic.src = VT.library.thumb(app.model); } catch { pic.hidden = true; }
      box.replaceChildren(el('div', { className: 'box' }, el('h2', { textContent: 'เพื่อนชวนเข้าห้อง' }),
        el('div', { className: 'who' }, pic, el('div', {}, name, btn('เปลี่ยนตัวละคร', change, 'wide'))),
        hint('ตัวละครนี้จะถูกส่งไปแสดงที่เครื่องของทุกคนในห้อง เข้าห้องกับคนที่ไว้ใจเท่านั้น · ไม่ส่งภาพจากกล้อง และเสียงจะส่งเมื่อคุณกดเปิดเอง'),
        ...(SAY[state] && state !== 'live' ? [el('p', { className: 'state', textContent: SAY[state] })] : []),
        el('div', { className: 'row' }, btn(busy ? 'ยกเลิก' : 'ไม่เข้า', () => { api.close(); leave(false); }, ''), ...(busy ? [] : [btn('ขอเข้าห้อง', go, 'primary')]))));
      box.querySelector('.state')?.setAttribute('role', 'status');
    },
  };
  async function go() {
    if (!app.model) return;
    if (!name.value.trim()) { name.focus(); app.status('ใส่ชื่อก่อน เพื่อนจะได้รู้ว่าเป็นใคร', 4000); name.classList.add('need'); return; }
    role = 'guest'; [code, key] = want.split('-'); pass = ''; state = 'dialing'; api.render();
    try { await libs(); dial(); wakeOn(); } catch (err) { role = ''; state = ''; api.render(); app.status(err.message, 7000); }
  }
  function change() {
    if (role === 'guest') leave(false);
    box.hidden = true; VT.library.open();
    clearInterval(watch); watch = setInterval(() => { if (!$('#chars').hidden) return; clearInterval(watch); setTimeout(() => api.show(), 400); }, 300);
  }
  return api;
})();
const readCode = (t) => new RegExp(`(?:#room-|^)([a-z0-9]{${LEN}}-[a-z0-9]{${KEYLEN}})$`).exec(String(t).trim())?.[1];
function byHash() {
  const id = location.hash.startsWith('#room-') && readCode(location.hash); if (!id || role === 'host') return;
  if (role === 'guest') leave(false);
  state = ''; const wait = setInterval(() => { if (!app.model) return; clearInterval(wait); join.show(id); }, 120);
}
window.addEventListener('hashchange', byHash);

/* ---------- แผงในหมวดเล่น ---------- */
const link = () => `${location.origin}${location.pathname}#room-${code}-${key}`;
const lineOf = (L) => (!L.mate ? `กำลังรับตัวละครของ ${L.name} ${L.percent || 0}%` : `● ${L.name}${L.host ? ' (เจ้าของห้อง)' : ''}${L.talks ? ' · เปิดเสียงอยู่' : ''}`);
function tell() { for (const L of all()) if (L.line?.isConnected) L.line.textContent = lineOf(L); }
function friendBox(L, only) {
  const d = el('details', { className: 'party-friend', open: L.open ?? only }); d.ontoggle = () => { if (d.isConnected) L.open = d.open === only ? undefined : d.open; };
  L.line = el('summary', { textContent: lineOf(L) });
  d.append(L.line, tick('ปิดเสียงคนนี้', L.muted, (v) => { L.muted = L.audio.muted = v; }));
  if (L.mate) d.append(range('ขนาดตัว', L.place.zoom, 0.3, 3, 0.02, (v) => { L.place.zoom = v; }));
  if (role === 'host') d.append(btn('เชิญเพื่อนออก', () => kick(L)));
  return d;
}
function invite(open) {
  const input = el('input', { type: 'text', readOnly: true, value: code ? link() : '', onfocus: () => input.select() }); input.setAttribute('aria-label', 'ลิงก์เข้าห้อง');
  const qr = el('div', { className: 'party-qr' });
  if (code && window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(link()); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); }
  const copy = () => navigator.clipboard.writeText(link()).then(() => app.status('คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย', 3000), () => { input.focus(); input.select(); app.status('กดค้างที่ช่องลิงก์เพื่อคัดลอก', 4000); });
  const rows = [qr, hint(`ให้เพื่อนสแกน QR หรือส่งลิงก์ให้ ลิงก์เดียวใช้ได้ทั้ง ${MAX} คน แล้วเปิดหน้านี้ค้างไว้`), input,
    el('div', { className: 'row' }, btn('คัดลอกลิงก์', copy, 'primary'), ...(navigator.share ? [btn('ส่งให้เพื่อน', () => navigator.share({ title: 'เข้าห้อง VTuber Maker', url: link() }).catch(() => {}), '')] : [])),
    hint('อย่าโชว์ QR บนไลฟ์ ใครสแกนก็ขอเข้าห้องได้')];
  if (open) return rows;
  const d = el('details', { className: 'party-friend', open: invite.open }); d.ontoggle = () => { if (d.isConnected) invite.open = d.open; };
  d.append(el('summary', { textContent: `ชวนเพื่อนเพิ่ม (ตอนนี้ ${links.size} จาก ${MAX} คน)` }), ...rows); return [d];
}
invite.open = false;
function render() {
  const rows = [], dot = $('#partyGroup > summary'); dot.classList.toggle('live', inRoom());
  const asking = asks[0], say = (t, good) => rows.push(el('p', { className: 'state' + (good ? ' good' : ''), textContent: t }));
  const knocking = () => { if (asking) { say(`${asking.name} ขอเข้าห้อง${asks.length > 1 ? ` (รออีก ${asks.length - 1} คน)` : ''}`); rows.push(el('div', { className: 'row' }, btn('ไม่รับ', () => reply(false), ''), btn('รับเข้าห้อง', () => reply(true), 'primary'))); } };
  const gone = [...passes.values()].filter((v) => v.off && Date.now() - v.off < 120000).map((v) => v.name);
  if (inRoom()) {
    knocking();
    if (role === 'guest' && !hostLink()) say(SAY[state] && state !== 'live' ? SAY[state] : SAY.retry);
    if (role === 'host' && gone.length) say(`${gone.join(', ')} หลุดไป กำลังรอให้กลับเข้ามา`);
    rows.push(btn(talking ? 'ปิดเสียงของฉัน' : 'เปิดเสียงคุย', talk, 'wide' + (talking ? '' : ' primary')));
    if (all().some((L) => L.blocked)) rows.push(btn('แตะเพื่อฟังเสียงเพื่อน', () => Promise.allSettled(all().filter((L) => L.blocked).map((L) => L.audio.play().then(() => { L.blocked = false; }))).then(render), 'wide primary'));
    rows.push(hint('ใส่หูฟังด้วย เสียงจะได้ไม่วนกลับเข้าไมค์'), range('เสียงเพื่อน', me.volume, 0, 1, 0.02, (v) => { for (const L of all()) L.audio.volume = v; put({ volume: v }); }));
    for (const L of all()) rows.push(friendBox(L, links.size === 1));
    for (const [id, k] of known) if (!links.has(id)) rows.push(hint(k.slow ? `ยังต่อกับ ${k.name} ไม่ได้ กำลังลองใหม่ ถ้าไม่ติดให้เปลี่ยนเป็น Wi-Fi หรือปิด VPN` : `กำลังต่อกับ ${k.name} …`));
    if (mates().length) rows.push(el('div', { className: 'row' }, btn(mates().length > 1 ? 'เปลี่ยนที่ยืนของฉัน' : 'สลับข้าง', () => { turn++; for (const L of all()) L.place.x = 0; layout(); }, ''), btn('จัดที่ยืนใหม่', () => { turn = 0; for (const L of all()) Object.assign(L.place, fresh()); layout(true); render(); }, '')), hint('ลากตัวเพื่อนบนภาพเพื่อย้ายที่ได้ · ใช้เฉพาะจอของคุณ'));
    if (role === 'host' && links.size < MAX) rows.push(...invite(false));
    if (role === 'host' && links.size >= MAX) rows.push(hint(`ห้องเต็มแล้ว (${MAX} คน)`));
    rows.push(btn(role === 'host' ? 'ปิดห้อง' : 'ออกจากห้อง', () => leave()));
  } else if (role === 'host') {
    if (asking) knocking(); else say(gone.length && state === 'wait' ? `${gone.join(', ')} หลุดไป กำลังรอให้กลับเข้ามา` : SAY[state] || '');
    rows.push(...invite(true), btn('ปิดห้อง', () => leave()));
  } else if (role === 'guest') rows.push(el('p', { className: 'state', textContent: SAY[state] || 'กำลังต่อ …' }), btn('ออกจากห้อง', () => leave()));
  else {
    const name = el('input', { type: 'text', maxLength: 24, value: me.name, placeholder: 'ชื่อที่ให้เพื่อนเห็น', oninput: () => put({ name: name.value }) }); name.setAttribute('aria-label', 'ชื่อของคุณ');
    const to = el('input', { type: 'text', placeholder: 'วางลิงก์ห้องของเพื่อน', onchange: () => { const id = readCode(to.value); if (id) { state = ''; join.show(id); } else if (to.value.trim()) app.status('ลิงก์ห้องไม่ถูกต้อง', 4000); } }); to.setAttribute('aria-label', 'ลิงก์ห้องของเพื่อน');
    rows.push(hint(`ชวนเพื่อนได้ ${MAX} คน เอาตัวละครมายืนด้วยกัน ขยับตามหน้าใครหน้ามัน และคุยเสียงกันได้`), name, btn('เปิดห้อง ชวนเพื่อนด้วย QR', host, 'wide primary'), to);
  }
  box.replaceChildren(...rows);
}
const first = () => all().find((L) => L.mate) || all()[0];
VT.party = {
  draw, links, known, get on() { return inRoom(); }, get state() { return state; },
  get mate() { return first()?.mate || null; }, get place() { return first()?.place; }, get audio() { return first()?.audio || {}; },
  // ตัวเราเขยิบที่และย่อลงเมื่อมีเพื่อน
  get shift() { return visible() ? seats.me[0] : 0; },
  get fit() { return visible() ? fit : 1; },
  paint(g, x, y, w, h) { if (visible()) g.drawImage(canvas, x, y, w, h); },
  check, readCode, join,
};
render(); byHash();
})();
