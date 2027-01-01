'use strict';
// ห้องคุยกับเพื่อน (2 คน): ต่อกันตรงด้วย WebRTC ส่งตัวละครครั้งเดียว แล้วส่งเฉพาะตัวเลขท่าทาง · เสียงส่งเมื่อกดเปิดคุยเท่านั้น
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, $ = (s) => document.querySelector(s), box = $('#partyBox');
const { btn, hint, range, tick, keep } = VT.ui;
if (VT.obsPage) return;
if (window.claude?.use || !window.isSecureContext || !location.protocol.startsWith('http')) {
  box.replaceChildren(hint('ห้องคุยใช้ได้ที่เว็บหลักเท่านั้น เปิด nutputsorn2547-ai.github.io ในเบราว์เซอร์'));
  return;
}
const PREFIX = 'vtuber-maker-party-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789', LEN = 12, KEYS = Object.keys(VT.neutralParams());
const load = (src) => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => fail(new Error('โหลดตัวเชื่อมไม่ได้ ตรวจอินเทอร์เน็ต')) })));
const libs = async () => { if (!window.Peer) await load('vendor/peerjs.min.js'); if (!window.qrcode) await load('vendor/qrcode.js'); };
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % ABC.length]).join('');
const cleanName = (t) => String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24) || 'เพื่อน';
const me = { name: '', volume: 1, ...keep.get('vtm-party', {}) };
const put = (v) => { Object.assign(me, v); keep.set('vtm-party', me); };
const KEYROOM = 'vtm-party-room', session = { get: () => { try { return JSON.parse(sessionStorage.getItem(KEYROOM)) || {}; } catch { return {}; } }, set: (v) => { try { sessionStorage.setItem(KEYROOM, JSON.stringify(v)); } catch { /* ใช้ได้แค่จนกว่าจะรีเฟรช */ } } };

// บทบาท: '' ไม่อยู่ในห้อง · host เจ้าของห้อง · guest คนที่มาหา
let role = '', code = '', token = '', peer = null, conn = null, state = '', friend = '', asking = null, again = 0, tries = 0, pass = '', lock = null;
const inRoom = () => !!conn?.ready;

/* ---------- ตัวละครของเพื่อน ---------- */
const canvas = el('canvas', { id: 'mate', hidden: true });
app.canvas.after(canvas);
let mate = null, renderer = null;
const place = { side: 1, x: 0, y: 0, zoom: 1 };
const LIMIT = { text: 90e6, layers: 500, edge: 4096, area: 160e6 };
// ข้อมูลจากอีกเครื่อง: รับเฉพาะรูปที่ฝังมาในไฟล์ และขนาดที่เครื่องรับไหว
const pngSize = (s) => { const b = atob(s.slice(22, 22 + 44)), n = (i) => ((b.charCodeAt(i) << 24) | (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3)) >>> 0; return b.slice(1, 4) === 'PNG' ? [n(16), n(20)] : [0, 0]; };
function check(text) {
  const d = JSON.parse(text), bad = (why) => { throw new Error(why); };
  if (d.app !== 'vtuber-maker' || !Array.isArray(d.layers) || !d.layers.length || d.layers.length > LIMIT.layers) bad('ข้อมูลตัวละครไม่ถูกต้อง');
  if (![d.width, d.height].every((n) => Number.isFinite(n) && n > 0 && n <= 20000)) bad('ขนาดตัวละครไม่ถูกต้อง');
  let area = 0;
  for (const l of d.layers) {
    if (typeof l.png !== 'string' || !l.png.startsWith('data:image/png;base64,')) bad('รูปไม่ถูกต้อง');
    const [w, h] = pngSize(l.png); area += w * h;
    if (!w || !h || w > LIMIT.edge || h > LIMIT.edge || area > LIMIT.area) bad('ตัวละครใหญ่เกินไป');
    if (!VT.PARTS[l.part]) l.part = 'other';
    l.name = String(l.name || '').slice(0, 200);
    if (l.lightMap && !(typeof l.lightMap === 'string' && l.lightMap.startsWith('data:image/png;base64,') && pngSize(l.lightMap).every((n) => n > 0 && n <= 2048))) delete l.lightMap;
  }
  d.settings = tidy(d.settings);
  return JSON.stringify(d);
}
const tidy = (s) => { const o = s && typeof s === 'object' ? { ...s } : {}; for (const k of ['wear', 'scene', 'example']) delete o[k]; if (!Array.isArray(o.emotes)) delete o.emotes; return o; };
function build() {
  const flip = VT.nameFlip; // ค่านี้เป็นของตัวละครเรา สร้างของเพื่อนแล้วต้องคืน
  try { renderer.release(); mate.rig = new VT.Rig(mate.model); renderer.sweep(mate.rig.items); } finally { VT.nameFlip = flip; }
}
async function setMate(text) {
  const model = await VT.deserialize(check(text));
  if (!conn) return;
  if (!renderer) { renderer = new VT.Renderer(canvas); renderer.noScene = true; }
  if (renderer.missing) throw new Error('เครื่องนี้วาดสองตัวพร้อมกันไม่ได้');
  const was = mate;
  const next = (mate = { model, rig: null, params: was?.params || { ...VT.neutralParams() }, target: was?.target || { ...VT.neutralParams() }, shown: was?.shown || new Set(), heard: performance.now() });
  try { build(); } catch (err) { mate = null; throw err; }
  if (!was) { mate = null; fit = 1; fitBoth(); mate = next; }
  render();
}
function clearMate() { mate = null; canvas.hidden = true; renderer?.release(); }
// จอแคบ: ย่อทั้งคู่ให้หัวไม่ซ้อนกัน คิดครั้งเดียวตอนเพื่อนเข้ามา หลังจากนั้นซูมเองได้ตามปกติ
let fit = 1;
function fitBoth() { fit = clamp((0.2 * app.canvas.width) / Math.max(1, (app.rig.head.r * app.view.scale) / (visible() ? fit : 1)), 0.35, 1); }
const visible = () => !!mate && app.tab === 'live' && !renderer.lost;
// ขนาดหัวเท่ากับตัวเรา ยืนคนละข้าง
function mateView(view, W) {
  const a = app.rig.head, b = mate.rig.head, k = clamp((view.scale * a.r) / b.r, 0.001, 50) * place.zoom;
  return { scale: k, x: W * (0.5 + 0.23 * place.side + place.x) - b.cx * k, y: a.cy * view.scale + view.y + place.y * W - b.cy * k };
}
function draw(view) {
  const show = visible(); canvas.hidden = !show;
  if (!show) return;
  const { width: W, height: H } = app.canvas;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  renderer.detail = app.renderer.detail;
  renderer.draw(mate.rig, (mate.view = mateView(view, W)), null);
}
let frameAt = 0;
app.hooks.frame.add((now, dt) => {
  frameAt = now;
  if (!visible()) { canvas.hidden = true; return; }
  try {
    for (const k of KEYS) { const speed = /^(mouth|eye)/.test(k) ? 32 : 16; mate.params[k] += (mate.target[k] - mate.params[k]) * (1 - Math.exp(-dt * speed)); }
    mate.rig.shown = mate.shown; mate.rig.rawMouth = false;
    mate.rig.update(dt, mate.params);
    draw(app.view);
  } catch (err) { console.error(err); clearMate(); app.status('ตัวละครของเพื่อนแสดงไม่ได้: ' + err.message, 8000); render(); }
});

// ลากหรือซูมตรงตัวเพื่อน = ขยับเพื่อน
function overMate(e) {
  if (!visible() || !mate.view) return false;
  const r = app.canvas.getBoundingClientRect(), k = app.canvas.width / r.width, v = mate.view, x = ((e.clientX - r.left) * k - v.x) / v.scale, y = ((e.clientY - r.top) * k - v.y) / v.scale;
  return mate.rig.items.some((it) => !it.virtual && it.layer.visible && it.alpha > 0.5 && VT.hitLayer(it.layer, x, y));
}
app.canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !overMate(e)) return;
  e.stopImmediatePropagation();
  const c = app.canvas, from = { x: e.clientX, y: e.clientY, px: place.x, py: place.y }, W = c.clientWidth;
  c.setPointerCapture(e.pointerId);
  const move = (ev) => { if (ev.pointerId !== e.pointerId) return; place.x = clamp(from.px + (ev.clientX - from.x) / W, -1.2, 1.2); place.y = clamp(from.py + (ev.clientY - from.y) / W, -2, 2); };
  const end = (ev) => { if (ev.pointerId !== e.pointerId) return; for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) c.removeEventListener(t, f); };
  for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) c.addEventListener(t, f);
}, true);
app.canvas.addEventListener('wheel', (e) => { if (!overMate(e)) return; e.preventDefault(); e.stopImmediatePropagation(); place.zoom = clamp(place.zoom * Math.exp(-e.deltaY * 0.0015), 0.3, 3); render(); }, { capture: true, passive: false });

/* ---------- ส่งตัวละครและท่าทาง ---------- */
const waiting = (c) => c.sent - c.took;
const post = (c, d) => { if (!c.open) return; c.sent++; c.send(d); };
const mine = () => ({ ...app.model, charId: undefined, settings: tidy(app.model.settings) });
const shape = () => app.model.layers.map((l) => { const { canvas: _, ...rest } = l; return JSON.stringify(rest); }).join('|') + app.model.width;
const look = () => { const { view, ...rest } = tidy(app.model.settings); return JSON.stringify(rest); };
let due = 0, poseAt = 0;
async function sendModel(c) {
  if (!app.model) return;
  const job = ++c.job; c.full = false; c.shape = shape(); c.look = look();
  await VT.encodeLayers(app.model);
  const text = VT.serialize(mine()), size = 4000, n = Math.ceil(text.length / size);
  for (let i = 0; i < n; i++) {
    while (c.open && c.job === job && waiting(c) > 90) await new Promise((ok) => setTimeout(ok, 12));
    if (!c.open || c.job !== job) return;
    post(c, { t: 'm', i, n, d: text.slice(i * size, (i + 1) * size) });
  }
  c.full = true;
}
app.hooks.change.add(() => {
  if (!inRoom()) return;
  clearTimeout(due);
  due = setTimeout(() => {
    const c = conn; if (!c?.ready || !app.model) return;
    const a = shape(), b = look();
    if (a !== c.shape) sendModel(c);
    else if (b !== c.look && c.full) { c.look = b; for (let i = 0, n = Math.ceil(b.length / 4000); i < n; i++) post(c, { t: 's', i, n, d: b.slice(i * 4000, (i + 1) * 4000) }); }
  }, 600);
});
app.hooks.frame.add((now) => {
  const c = conn;
  if (!c?.ready || !c.full || now - poseAt < 33 || waiting(c) > 40) return;
  poseAt = now;
  post(c, { t: 'p', v: KEYS.map((k) => Math.round(app.params[k] * 1000) / 1000), s: [...(app.rig.shown || [])].slice(0, 20) });
});
function chunk(c, d, max) {
  if (!Number.isInteger(d.i) || !Number.isInteger(d.n) || d.i < 0 || d.i >= d.n || d.n * 4000 > max + 4000 || typeof d.d !== 'string' || d.d.length > 4000) throw new Error('ข้อมูลไม่ถูกต้อง');
  const k = `part_${d.t}`; if (d.i === 0) c[k] = [];
  if (!c[k] || c[k].length !== d.i) return null;
  c[k].push(d.d);
  if (d.i < d.n - 1) return null;
  const text = c[k].join(''); c[k] = null; return text;
}
async function got(c, d) {
  if (c !== conn || !d || typeof d !== 'object') return;
  if (d.t === 'ok') { c.took = Number(d.n) || 0; return; }
  if (++c.count % 8 === 0) c.send({ t: 'ok', n: c.count });
  c.heard = performance.now();
  try {
    if (d.t === 'm') {
      const text = chunk(c, d, LIMIT.text);
      if (!text) { if (d.i % 40 === 0) { c.percent = Math.round((d.i / d.n) * 100); tell(); } return; }
      c.percent = 100; tell();
      await setMate(text); tell();
    } else if (d.t === 's') {
      const text = chunk(c, d, 4e6); if (!text || !mate) return;
      mate.model.settings = { ...mate.model.settings, ...tidy(JSON.parse(text)) }; build();
    } else if (d.t === 'p' && mate && Array.isArray(d.v)) {
      KEYS.forEach((k, i) => { if (Number.isFinite(d.v[i])) mate.target[k] = clamp(d.v[i], -4, 4); });
      mate.shown = new Set((Array.isArray(d.s) ? d.s : []).slice(0, 20).map(String));
    } else if (d.t === 'bye') { const who = friend; if (role === 'guest') { leave(false); app.status(`${who} ปิดห้องแล้ว`, 6000); } else { lose(c, true); app.status(`${who} ออกจากห้องแล้ว`, 5000); } }
    else if (d.t === 'mic') { c.talks = !!d.on; if (!d.on) hush(); render(); }
  } catch (err) { console.error(err); app.status('รับตัวละครของเพื่อนไม่ได้: ' + err.message, 9000); }
}
function welcome(c, name) {
  conn = c; friend = name; Object.assign(c, { ready: true, sent: 0, took: 0, count: 0, job: 0, full: false, heard: performance.now() });
  tries = 0; place.side = 1; state = 'live';
  render(); sendModel(c); awake(); if (talking) call();
  app.status(`${friend} อยู่ในห้องแล้ว`, 5000);
}
// หลุด: เจ้าของห้องรอให้กลับเข้ามาเอง ส่วนเพื่อนต่อใหม่ให้
function lose(c, left) {
  if (conn !== c) return;
  conn = null; c.ready = false; c.job++; hangup(); hush(); clearMate(); awake();
  if (left) { friend = ''; if (role === 'host') { token = random(16); session.set({ code, token }); } }
  state = role === 'host' ? 'wait' : 'retry';
  render();
  if (role === 'guest') again = setTimeout(dial, 1200);
}

/* ---------- เสียงคุย ---------- */
const audio = el('audio', { autoplay: true }); audio.setAttribute('playsinline', '');
let talking = false, out = null, into = null, sentFrom = null, blocked = false, muted = false;
function call() {
  hangup();
  const src = VT.mic.stream; if (!src || !inRoom() || !peer?.open) return;
  sentFrom = src;
  const stream = new MediaStream(src.getAudioTracks().map((t) => t.clone()));
  out = peer.call(conn.peer, stream, { metadata: { voice: 1 } }); if (out) out.mine = stream;
  post(conn, { t: 'mic', on: true });
}
function hangup() { out?.close(); out?.mine?.getTracks().forEach((t) => t.stop()); out = null; sentFrom = null; }
function hush() { into?.close(); into = null; audio.srcObject = null; blocked = false; }
function answer(m) {
  // รับเสียงเฉพาะจากเพื่อนที่อนุญาตแล้ว
  if (!inRoom() || m.peer !== conn.peer) return m.close();
  into?.close(); into = m;
  m.on('stream', (s) => { if (into !== m) return; audio.srcObject = s; audio.volume = me.volume; audio.muted = muted; audio.play().then(() => { blocked = false; render(); }, () => { blocked = true; render(); }); });
  m.on('close', () => { if (into === m) { into = null; audio.srcObject = null; render(); } });
  m.answer();
}
async function talk() {
  if (talking) { talking = false; hangup(); if (inRoom()) post(conn, { t: 'mic', on: false }); return render(); }
  if (!VT.mic.on) await VT.startMic(true);
  if (!VT.mic.on) return;
  talking = true; call(); render();
}
// ปิดไมค์หรือเปลี่ยนไมค์ระหว่างคุย
setInterval(() => {
  if (!talking || !inRoom()) return;
  if (!VT.mic.on) { talking = false; hangup(); post(conn, { t: 'mic', on: false }); render(); } else if (VT.mic.stream !== sentFrom) call();
}, 500);

/* ---------- ต่อกัน ---------- */
const newPeer = (id) => new window.Peer(...(id ? [id] : []), window.VT_PEER_OPTIONS);
function keepPeer(p) {
  p.on('disconnected', () => setTimeout(() => { if (peer === p && !p.destroyed) p.reconnect(); }, 1500));
  p.on('call', answer);
}
function openRoom(n = 0) {
  const p = (peer = newPeer(PREFIX + code)); keepPeer(p);
  state = 'prepare'; render();
  p.on('open', () => { if (peer === p && !inRoom()) { state = 'wait'; render(); } });
  p.on('connection', (c) => {
    c.on('data', (d) => {
      if (c === conn) return got(c, d);
      if (d?.t !== 'ask' || c.asked) return;
      c.asked = true;
      const name = cleanName(d.name);
      if (d.pass && d.pass === token) { if (conn) lose(conn); c.send({ t: 'yes', name: cleanName(me.name), pass: token }); return welcome(c, name); } // คนเดิมหลุดแล้วกลับมา
      if (conn || asking) { c.send({ t: 'full' }); return setTimeout(() => c.close(), 800); }
      asking = { c, name }; knock(); render();
    });
    const drop = () => { if (asking?.c === c) { asking = null; knock(); render(); } lose(c); };
    c.on('close', drop); c.on('error', drop);
  });
  p.on('error', (err) => {
    if (peer !== p) return;
    if (err.type === 'unavailable-id') { p.destroy(); setTimeout(() => { if (peer !== p) return; if (n > 4) newCode(); openRoom(n + 1); }, 1500); }
    else if (/network|server-error|socket/.test(err.type)) { state = 'net'; render(); }
  });
}
function newCode() { code = random(LEN); token = random(16); session.set({ code, token }); }
async function host() {
  if (!app.model) return app.status('เลือกตัวละครก่อน', 3000);
  try { state = 'prepare'; role = 'host'; render(); await libs(); const old = session.get(); if (old.code && old.token) ({ code, token } = old); else newCode(); openRoom(); wakeOn(); }
  catch (err) { role = ''; state = ''; render(); app.status(err.message, 7000); }
}
function reply(ok) {
  const a = asking; asking = null; knock(); if (!a) return;
  if (!ok || !a.c.open) { a.c.open && a.c.send({ t: 'no' }); setTimeout(() => a.c.close(), 800); return render(); }
  a.c.send({ t: 'yes', name: cleanName(me.name), pass: token }); welcome(a.c, a.name);
}
function dial() {
  clearTimeout(again);
  if (role !== 'guest' || conn?.open) return;
  if (!peer || peer.destroyed) {
    const p = (peer = newPeer()); keepPeer(p);
    p.on('open', dial);
    p.on('error', (err) => { if (peer !== p || inRoom()) return; state = err.type === 'peer-unavailable' ? 'absent' : /network|server-error|socket/.test(err.type) ? 'net' : state; join.render(); render(); clearTimeout(again); again = setTimeout(dial, 3000); });
    return;
  }
  if (!peer.open) { again = setTimeout(dial, 2000); return; }
  const c = (conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true }));
  again = setTimeout(() => { if (conn === c && !c.open) { conn = null; c.close(); tries++; state = 'stuck'; join.render(); render(); dial(); } }, 15000);
  c.on('open', () => { clearTimeout(again); state = pass ? 'retry' : 'knock'; c.send({ t: 'ask', name: cleanName(me.name), pass }); join.render(); render(); });
  c.on('data', (d) => {
    if (c !== conn) return;
    if (c.ready) return got(c, d);
    if (d?.t === 'yes') { pass = String(d.pass || ''); join.close(); welcome(c, cleanName(d.name)); seat(); }
    else if (d?.t === 'no' || d?.t === 'full') { const no = d.t === 'no'; leave(false); state = no ? 'no' : 'full'; join.show(); }
  });
  c.on('close', () => { if (conn !== c) return; if (c.ready) return lose(c); conn = null; if (role === 'guest') again = setTimeout(dial, 2500); });
}
// เข้าห้องแล้ว: พาไปหมวดเล่น เพื่อเปิดกล้องและเสียง
function seat() { if (app.tab !== 'live') $('#tabs [data-tab="live"]').click(); VT.segments.open('play', 'partyGroup'); }
function leave(tell = true) {
  clearTimeout(again);
  if (tell && inRoom()) try { conn.send({ t: 'bye' }); } catch { /* ปิดไปแล้ว */ }
  if (asking) { const a = asking.c; asking = null; try { a.send({ t: 'no' }); } catch { /* หลุดแล้ว */ } knock(); }
  const p = peer, c = conn; conn = null; peer = null; if (c) { c.ready = false; c.job = -1; }
  talking = false; hangup(); hush(); clearMate(); awake();
  setTimeout(() => p?.destroy(), 300);
  if (role === 'host') session.set({});
  role = ''; state = ''; friend = ''; code = ''; pass = ''; tries = 0;
  if (location.hash.startsWith('#room-')) history.replaceState(null, '', location.pathname + location.search);
  lock?.release?.().catch(() => {}); lock = null;
  render();
}
function kick() { const c = conn, who = friend; if (!c) return; try { c.send({ t: 'bye' }); } catch { /* หลุดแล้ว */ } lose(c, true); newCode(); setTimeout(() => c.close(), 400); const p = peer; peer = null; setTimeout(() => { p?.destroy(); if (role === 'host') openRoom(); }, 600); app.status(`เชิญ ${who} ออกแล้ว ลิงก์เดิมใช้ไม่ได้แล้ว`, 5000); }
function wakeOn() { navigator.wakeLock?.request('screen').then((w) => { if (role) lock = w; else w.release(); }, () => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && role) wakeOn(); });
// เงียบเกินไป = สายขาดแบบไม่บอก
setInterval(() => { if (inRoom() && performance.now() - conn.heard > 12000) { const c = conn; lose(c); c.close(); } }, 3000);
setInterval(() => { if (inRoom()) post(conn, { t: 'hi' }); }, 3000);
// แท็บนี้ถูกบัง เบราว์เซอร์จะหยุดวาด: ใช้นาฬิกาอีกตัวคิดท่า เพื่อนจะได้ไม่เห็นเราค้าง
let ticker = null;
function awake() {
  if (!inRoom()) { ticker?.terminate(); ticker = null; return; }
  if (ticker) return;
  ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
  ticker.onmessage = () => { const now = performance.now(); if (document.hidden && now - frameAt > 28) try { VT.debug.step(now); } catch { /* เฟรมนี้ข้าม */ } };
}
window.addEventListener('pagehide', () => { if (inRoom() && role === 'guest') try { conn.send({ t: 'ok', n: conn.count }); } catch { /* ปิดไปแล้ว */ } });

/* ---------- เคาะประตู (เจ้าของห้อง) ---------- */
const sheet = el('div', { className: 'party-sheet', hidden: true }); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); document.body.append(sheet);
const title = document.title;
function knock() {
  // ตอนโหมดสตรีมไม่ขึ้นกล่องบนจอ คนดูจะได้ไม่เห็น บอกที่ชื่อแท็บแทน
  document.title = asking ? `🔔 ${asking.name} ขอเข้าห้อง` : title;
  sheet.hidden = !asking || document.body.classList.contains('clean');
  if (!asking || sheet.hidden) return;
  sheet.replaceChildren(el('div', { className: 'box' }, el('h2', { textContent: `${asking.name} ขอเข้าห้อง` }), hint('รับเฉพาะคนที่รู้จัก เมื่อรับแล้ว ตัวละครของคุณจะถูกส่งไปแสดงที่เครื่องเขาด้วย'), el('div', { className: 'row' }, btn('ไม่รับ', () => reply(false), ''), btn('รับเข้าห้อง', () => reply(true), 'primary'))));
  sheet.querySelector('.primary').focus({ preventScroll: true });
}
new MutationObserver(() => { if (asking) knock(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---------- หน้าต่างเข้าห้อง (เพื่อน) ---------- */
const SAY = { prepare: 'กำลังเตรียมห้อง …', wait: 'พร้อมแล้ว รอเพื่อนสแกน', net: 'ต่ออินเทอร์เน็ตไม่ได้ กำลังลองใหม่ …', knock: 'เคาะประตูแล้ว รอเจ้าของห้องกดรับ', dialing: 'กำลังหาห้อง …', absent: 'ยังไม่เจอห้อง ให้เพื่อนเปิดห้องค้างไว้ กำลังลองใหม่ …', stuck: 'เจอห้องแล้วแต่เครือข่ายไม่ให้ต่อกัน ลองเปลี่ยนเป็น Wi-Fi หรือปิด VPN กำลังลองใหม่ …', retry: 'หลุดจากห้อง กำลังต่อใหม่ …', no: 'เจ้าของห้องยังไม่รับ ลองถามเพื่อนแล้วขอใหม่', full: 'ห้องนี้มีคนอยู่แล้ว (ตอนนี้เข้าได้ทีละ 1 คน)' };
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
        hint('ตัวละครนี้จะถูกส่งไปแสดงที่เครื่องเพื่อน เข้าห้องกับคนที่ไว้ใจเท่านั้น · ไม่ส่งภาพจากกล้อง และเสียงจะส่งเมื่อคุณกดเปิดเอง'),
        ...(SAY[state] && state !== 'live' ? [el('p', { className: 'state', textContent: SAY[state] })] : []),
        el('div', { className: 'row' }, btn(busy ? 'ยกเลิก' : 'ไม่เข้า', () => { api.close(); leave(false); }, ''), ...(busy ? [] : [btn('ขอเข้าห้อง', go, 'primary')]))));
      box.querySelector('.state')?.setAttribute('role', 'status');
    },
  };
  async function go() {
    if (!app.model) return;
    if (!name.value.trim()) { name.focus(); app.status('ใส่ชื่อก่อน เพื่อนจะได้รู้ว่าเป็นใคร', 4000); name.classList.add('need'); return; }
    role = 'guest'; code = want; pass = ''; state = 'dialing'; api.render();
    try { await libs(); dial(); wakeOn(); } catch (err) { role = ''; state = ''; api.render(); app.status(err.message, 7000); }
  }
  function change() {
    if (role === 'guest') leave(false);
    box.hidden = true; VT.library.open();
    clearInterval(watch); watch = setInterval(() => { if (!$('#chars').hidden) return; clearInterval(watch); setTimeout(() => api.show(), 400); }, 300);
  }
  return api;
})();
const readCode = (t) => new RegExp(`(?:#room-|^)([a-z0-9]{${LEN}})$`).exec(String(t).trim())?.[1];
function byHash() {
  const id = location.hash.startsWith('#room-') && readCode(location.hash); if (!id || role === 'host') return;
  if (role === 'guest') leave(false);
  state = ''; const wait = setInterval(() => { if (!app.model) return; clearInterval(wait); join.show(id); }, 120);
}
window.addEventListener('hashchange', byHash);

/* ---------- แผงในหมวดเล่น ---------- */
const link = () => `${location.origin}${location.pathname}#room-${code}`;
let line = null;
const roomLine = () => (!conn?.ready ? '' : !mate ? `กำลังรับตัวละครของ ${friend} ${conn.percent || 0}%` : `● ${friend} อยู่ในห้อง${conn.talks ? ' · เปิดเสียงอยู่' : ''}`);
function tell() { if (line?.isConnected) line.textContent = roomLine(); }
function render() {
  const rows = [], dot = $('#partyGroup > summary'); dot.classList.toggle('live', inRoom());
  if (inRoom()) {
    line = el('p', { className: 'state good', textContent: roomLine() });
    rows.push(line, btn(talking ? 'ปิดเสียงของฉัน' : 'เปิดเสียงคุย', talk, 'wide' + (talking ? '' : ' primary')));
    if (blocked) rows.push(btn('แตะเพื่อฟังเสียงเพื่อน', () => audio.play().then(() => { blocked = false; render(); }, () => {}), 'wide primary'));
    rows.push(hint('ใส่หูฟังด้วย เสียงจะได้ไม่วนกลับเข้าไมค์'),
      tick('ปิดเสียงเพื่อน', muted, (v) => { muted = audio.muted = v; }), range('เสียงเพื่อน', me.volume, 0, 1, 0.02, (v) => { audio.volume = v; put({ volume: v }); }));
    if (mate) rows.push(range('ขนาดเพื่อน', place.zoom, 0.3, 3, 0.02, (v) => { place.zoom = v; }), el('div', { className: 'row' }, btn('สลับข้าง', () => { place.side *= -1; place.x = 0; }, ''), btn('จัดที่ยืนใหม่', () => { Object.assign(place, { side: 1, x: 0, y: 0, zoom: 1 }); fitBoth(); render(); }, '')), hint('ลากตัวเพื่อนบนภาพเพื่อย้ายที่ได้ · ใช้เฉพาะจอของคุณ'));
    rows.push(btn(role === 'host' ? 'เชิญเพื่อนออก' : 'ออกจากห้อง', role === 'host' ? kick : () => leave()));
    if (role === 'host') rows.push(btn('ปิดห้อง', () => leave()));
  } else if (role === 'host') {
    const input = el('input', { type: 'text', readOnly: true, value: code ? link() : '', onfocus: () => input.select() }); input.setAttribute('aria-label', 'ลิงก์เข้าห้อง');
    const qr = el('div', { className: 'party-qr' });
    if (code && window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(link()); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); }
    const copy = () => navigator.clipboard.writeText(link()).then(() => app.status('คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย', 3000), () => { input.focus(); input.select(); app.status('กดค้างที่ช่องลิงก์เพื่อคัดลอก', 4000); });
    rows.push(el('p', { className: 'state', textContent: asking ? `${asking.name} ขอเข้าห้อง` : friend && state === 'wait' ? `${friend} หลุดไป กำลังรอให้กลับเข้ามา` : SAY[state] || '' }));
    if (asking) rows.push(el('div', { className: 'row' }, btn('ไม่รับ', () => reply(false), ''), btn('รับเข้าห้อง', () => reply(true), 'primary')));
    rows.push(qr, hint('ให้เพื่อนสแกน QR หรือส่งลิงก์ให้ แล้วเปิดหน้านี้ค้างไว้'), input,
      el('div', { className: 'row' }, btn('คัดลอกลิงก์', copy, 'primary'), ...(navigator.share ? [btn('ส่งให้เพื่อน', () => navigator.share({ title: 'เข้าห้อง VTuber Maker', url: link() }).catch(() => {}), '')] : [])), btn('ปิดห้อง', () => leave()),
      hint('อย่าโชว์ QR บนไลฟ์ ใครสแกนก็ขอเข้าห้องได้'));
  } else if (role === 'guest') rows.push(el('p', { className: 'state', textContent: SAY[state] || 'กำลังต่อ …' }), btn('ออกจากห้อง', () => leave()));
  else {
    const name = el('input', { type: 'text', maxLength: 24, value: me.name, placeholder: 'ชื่อที่ให้เพื่อนเห็น', oninput: () => put({ name: name.value }) }); name.setAttribute('aria-label', 'ชื่อของคุณ');
    const to = el('input', { type: 'text', placeholder: 'วางลิงก์ห้องของเพื่อน', onchange: () => { const id = readCode(to.value); if (id) { state = ''; join.show(id); } else if (to.value.trim()) app.status('ลิงก์ห้องไม่ถูกต้อง', 4000); } }); to.setAttribute('aria-label', 'ลิงก์ห้องของเพื่อน');
    rows.push(hint('ชวนเพื่อนเอาตัวละครมายืนข้างกัน ขยับตามหน้าใครหน้ามัน และคุยเสียงกันได้ (2 คน)'), name, btn('เปิดห้อง ชวนเพื่อนด้วย QR', host, 'wide primary'), to);
  }
  box.replaceChildren(...rows);
}
VT.party = {
  draw, get on() { return inRoom(); }, get state() { return state; }, get mate() { return mate; }, get place() { return place; }, audio,
  // ตัวเราเขยิบไปอีกข้างเมื่อมีเพื่อน
  get shift() { return visible() ? -0.23 * place.side : 0; },
  get fit() { return visible() ? fit : 1; },
  paint(g, x, y, w, h) { if (visible()) g.drawImage(canvas, x, y, w, h); },
  check, readCode, join,
};
render(); byHash();
})();
