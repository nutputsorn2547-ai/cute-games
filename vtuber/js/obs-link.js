'use strict';
// ส่งตัวละครไป OBS แบบพื้นใสจริง: หน้าเว็บที่เปิดใน OBS รับตัวละครและท่าทางจากหน้าหลัก (WebRTC ตรงถึงกัน)
(() => {
const VT = window.VT, app = VT.app, el = app.el, box = document.querySelector('#obsBox'), PREFIX = 'vtuber-maker-obs-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const { btn, hint } = VT.ui;
const onClaude = !!window.claude?.use;
if (onClaude || !window.isSecureContext || !location.protocol.startsWith('http')) {
  box.replaceChildren(hint('ส่วนนี้ใช้ได้ที่เว็บหลักเท่านั้น เปิด nutputsorn2547-ai.github.io ใน Chrome บนคอมเครื่องที่ใช้ OBS งานที่ทำไว้ย้ายไปได้ด้วยการส่งออกเป็นไฟล์ .vtm'));
  return;
}
const load = (src) => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => fail(new Error('โหลดตัวเชื่อมไม่ได้ ตรวจอินเทอร์เน็ต')) })));
const lib = () => (window.Peer ? Promise.resolve() : load('vendor/peerjs.min.js'));
const KEYS = Object.keys(VT.neutralParams());
// เสียงพูดชัดกว่าค่าเดิมของเบราว์เซอร์ (โดยปกติบีบไว้ราว 32 kbps)
const clear = (sdp) => sdp.replace(/a=fmtp:(\d+) ([^\r\n]*useinbandfec=1[^\r\n]*)/g, 'a=fmtp:$1 $2;maxaveragebitrate=96000');

/* ---------- หน้าที่เปิดใน OBS ---------- */
if (VT.obsPage) {
  const note = el('div', { id: 'obsNote', textContent: 'กำลังรอหน้า VTuber Maker …' });
  document.querySelector('#stage').append(note);
  const sound = el('audio', { autoplay: true }), tap = el('button', { type: 'button', id: 'obsTap', textContent: 'แตะเพื่อเปิดเสียง', onclick: () => sound.play().then(() => tap.remove(), () => {}) });
  let voice = null, peer = null, conn = null, again = 0, parts = [], heard = 0, count = 0;
  const target = (VT.obsState = { params: { ...VT.neutralParams() }, shown: new Set() });
  async function got(d) {
    heard = performance.now();
    if (++count % 8 === 0) conn?.send({ t: 'ok', n: count }); // บอกต้นทางว่ารับถึงไหนแล้ว จะได้ไม่ส่งท่วม
    if (d.t === 'm') { // ตัวละครมาเป็นท่อน ๆ
      if (d.i === 0) parts = [];
      parts[d.i] = d.d;
      if (d.i < d.n - 1) { note.textContent = `กำลังรับตัวละคร ${Math.round((d.i / d.n) * 100)}%`; note.hidden = false; return; }
      const text = parts.join(''); parts = [];
      try { app.setModel(await VT.deserialize(text), 'live', false); note.hidden = true; } catch (err) { console.error(err); note.textContent = 'รับตัวละครไม่ครบ กำลังขอใหม่ …'; conn?.send({ t: 'again' }); }
    } else if (d.t === 's' && app.model) { if (d.i === 0) parts = []; parts[d.i] = d.d; if (d.i < d.n - 1) return; const s = JSON.parse(parts.join('')); parts = []; const old = app.model.settings; app.model.settings = { ...old, ...s }; app.rebuild(); }
    else if (d.t === 'v' && app.model) app.model.settings.view = d.v;
    else if (d.t === 'p') { KEYS.forEach((k, i) => { if (Number.isFinite(d.v[i])) target.params[k] = d.v[i]; }); target.shown = new Set(d.s || []); if (app.model && !note.hidden) note.hidden = true; }
  }
  function dial() {
    clearTimeout(again);
    if (conn?.open) return;
    if (!peer || peer.destroyed) {
      const me = (peer = new window.Peer(window.VT_PEER_OPTIONS));
      me.on('open', dial);
      // เสียงไมค์จากหน้าหลัก: รับเฉพาะจากเจ้าของลิงก์นี้
      me.on('call', (m) => {
        if (m.peer !== PREFIX + VT.obsPage) return m.close();
        m.answer(undefined, { sdpTransform: clear });
        m.on('stream', (s) => {
          sound.srcObject = s; VT.obsSound = sound;
          sound.play().then(() => tap.remove(), () => document.querySelector('#stage').append(tap)); // เปิดในเบราว์เซอร์ธรรมดาต้องแตะก่อน ใน OBS ดังเอง
        });
        m.on('close', () => { if (voice === m) { sound.srcObject = null; tap.remove(); } });
        voice?.close(); voice = m;
      });
      me.on('error', () => { if (peer === me) { clearTimeout(again); again = setTimeout(dial, 2500); } });
      me.on('disconnected', () => setTimeout(() => { if (peer === me && !me.destroyed) me.reconnect(); }, 1000));
      return;
    }
    if (!peer.open) { again = setTimeout(dial, 2500); return; }
    conn?.close();
    count = 0;
    const c = (conn = peer.connect(PREFIX + VT.obsPage, { serialization: 'json', reliable: true }));
    again = setTimeout(() => { if (conn === c && !c.open) dial(); }, 12000);
    c.on('open', () => { clearTimeout(again); heard = performance.now(); });
    c.on('data', got);
    c.on('close', () => { if (conn === c) { conn = null; again = setTimeout(dial, 1500); } });
  }
  // หน้าหลักเงียบไป: ค้างท่าล่าสุดไว้ แล้วพยายามต่อใหม่
  setInterval(() => { if (conn?.open && performance.now() - heard > 8000) { conn.close(); conn = null; dial(); } }, 3000);
  lib().then(dial, (err) => (note.textContent = err.message));
  return;
}

/* ---------- หน้าหลัก ---------- */
const keep = VT.ui.keep;
let code = keep.get('vtm-obs', ''), host = null, state = 'off', ticker = null;
const conns = new Set();
const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ABC[b % ABC.length]).join('');
const link = () => `${location.origin}${location.pathname}#obs-${code}`;
// จำนวนชิ้นที่ส่งไปแล้วแต่ปลายทางยังไม่ตอบรับ (ค่า bufferedAmount ของบางเบราว์เซอร์ค้าง ใช้ไม่ได้)
const waiting = (c) => (c.sent || 0) - (c.took || 0);
const post = (c, d) => { c.sent = (c.sent || 0) + 1; c.send(d); };
const shape = () => app.model.layers.map((l) => { const { canvas, ...rest } = l; return JSON.stringify(rest); }).join('|') + app.model.width;
const look = () => { const { view, wear, emotes, example, shows, ...rest } = app.model.settings; return JSON.stringify(rest); };
let sentShape = '', sentLook = '', sentView = '', due = 0;
async function sendModel(c) {
  c.ready = false; const job = (c.job = (c.job || 0) + 1);
  await VT.encodeLayers(app.model);
  const text = VT.serialize(app.model), size = 4000, n = Math.ceil(text.length / size);
  for (let i = 0; i < n; i++) {
    while (c.open && waiting(c) > 90) await new Promise((ok) => setTimeout(ok, 15));
    if (!c.open || c.job !== job) return;
    post(c, { t: 'm', i, n, d: text.slice(i * size, (i + 1) * size) });
  }
  c.ready = true;
}
// งานเปลี่ยน: รูปเปลี่ยนส่งใหม่ทั้งตัว ค่าเปลี่ยนส่งเฉพาะค่า
function update() {
  if (!conns.size || !app.model) return;
  const a = shape(), b = look();
  if (a !== sentShape) { sentShape = a; sentLook = b; for (const c of conns) sendModel(c); }
  else if (b !== sentLook) { sentLook = b; for (const c of conns) if (c.ready) for (let i = 0, n = Math.ceil(b.length / 4000); i < n; i++) post(c, { t: 's', i, n, d: b.slice(i * 4000, (i + 1) * 4000) }); } // ก้อนใหญ่เกิน 16 KB ตัวเชื่อมไม่ส่ง
}
app.hooks.change.add(() => { if (conns.size) { clearTimeout(due); due = setTimeout(update, 400); } });
let sentAt = 0;
app.hooks.frame.add((now) => {
  if (!conns.size || now - sentAt < 30) return;
  sentAt = now;
  const v = KEYS.map((k) => Math.round(app.params[k] * 1000) / 1000), s = [...(app.rig.shown || [])], view = JSON.stringify(app.model.settings.view);
  for (const c of conns) if (c.ready && c.open && waiting(c) < 40) { post(c, { t: 'p', v, s }); if (view !== sentView) post(c, { t: 'v', v: JSON.parse(view) }); }
  sentView = view;
});
/* ---------- เสียงไมค์ไปกับลิงก์ ---------- */
const talk = { on: false, loud: 1, ...keep.get('vtm-obs-mic', {}) };
let mute = false, pipe = null, calls = new Map(), micWas = null;
function route() { // ต่อไมค์ → ความดัง → สายที่ส่งออก เปลี่ยนไมค์กลางทางได้โดยสายไม่หลุด
  const src = VT.mic?.source;
  if (pipe && pipe.src !== src) { try { pipe.src?.disconnect(pipe.gain); } catch { /* ไมค์เก่าปิดไปแล้ว */ } pipe.src = null; }
  if (!src) return;
  const ctx = src.context;
  if (!pipe) { const gain = ctx.createGain(), end = ctx.createMediaStreamDestination(); end.channelCount = 1; gain.connect(end); pipe = { ctx, gain, end, src: null }; }
  if (pipe.src !== src) { src.connect(pipe.gain); pipe.src = src; }
  pipe.gain.gain.setTargetAtTime(talk.on && !mute ? talk.loud : 0, ctx.currentTime, 0.03);
}
function sound() {
  const live = talk.on && !!VT.mic?.on;
  route();
  for (const [c, m] of calls) if (!live || !conns.has(c) || !m.open && performance.now() - m.at > 9000) { calls.delete(c); m.close(); }
  if (live && pipe) for (const c of conns) if (c.ready && c.open && !calls.has(c)) { const m = host?.call(c.peer, pipe.end.stream, { sdpTransform: clear }); if (m) { m.at = performance.now(); calls.set(c, m); m.on('close', () => { if (calls.get(c) === m) calls.delete(c); }); m.on('error', () => { if (calls.get(c) === m) calls.delete(c); }); } }
  const now = `${!!VT.mic?.on}${calls.size > 0}`; if (now !== micWas) { micWas = now; render(); }
}
setInterval(() => { if (state !== 'off' && (talk.on || calls.size)) sound(); }, 700);
const saveTalk = (v) => { Object.assign(talk, v); keep.set('vtm-obs-mic', talk); sound(); };
function talkRows() {
  const t = el('input', { type: 'checkbox', checked: talk.on, onchange: async () => { saveTalk({ on: t.checked }); if (t.checked && !VT.mic?.on) await VT.startMic?.(true); sound(); render(); } });
  const rows = [el('label', { className: 'check' }, t, ' ส่งเสียงไมค์ไปกับลิงก์ด้วย')];
  if (!talk.on) return rows;
  if (!VT.mic?.on) rows.push(el('p', { className: 'warn', textContent: '○ ไมค์ยังปิดอยู่ เสียงยังไม่ออก' }), btn('เปิดไมค์', async () => { await VT.startMic?.(true); sound(); render(); }, 'wide primary'));
  else {
    rows.push(el('p', { className: 'voicelamp' + (mute ? ' no' : calls.size ? ' me' : ''), textContent: mute ? '○ ปิดเสียงอยู่ คนดูไม่ได้ยิน' : calls.size ? '● เสียงของคุณกำลังออก' : 'ไมค์พร้อม รอ OBS เปิดลิงก์' }),
      btn(mute ? 'เปิดเสียงต่อ' : 'ปิดเสียงชั่วคราว', () => { mute = !mute; route(); render(); }),
      VT.ui.range('ความดัง', talk.loud, 0, 2, 0.05, (v) => saveTalk({ loud: v })));
  }
  rows.push(el('ul', { className: 'hint' }, ...['OBS: คลิกขวาที่ Browser source › Properties › ติ๊ก “Control audio via OBS”', 'ปิดเสียงช่อง Mic ตัวเดิมใน OBS ไม่งั้นเสียงจะซ้อนกัน', 'กล้องเสมือนของ OBS ส่งได้แต่ภาพ ถ้าไลฟ์ผ่านกล้องเสมือน ให้เลือกไมค์ในโปรแกรมไลฟ์เอง'].map((x) => el('li', { textContent: x }))));
  return rows;
}
VT.obsTalk = { get state() { return { on: talk.on, mute, calls: calls.size, mic: !!VT.mic?.on }; }, route };

function open() {
  const me = (host = new window.Peer(PREFIX + code, window.VT_PEER_OPTIONS));
  state = 'wait'; render();
  me.on('connection', (c) => {
    c.on('open', () => { conns.add(c); state = 'live'; render(); if (app.model) { sentShape = shape(); sentLook = look(); sendModel(c); } awake(); });
    c.on('data', (d) => { if (d?.t === 'again') sendModel(c); else if (d?.t === 'ok') c.took = d.n; });
    const drop = () => { if (conns.delete(c)) { c.job = -1; if (!conns.size && host) { state = 'wait'; awake(); } render(); } };
    c.on('close', drop); c.on('error', drop);
  });
  me.on('disconnected', () => setTimeout(() => { if (host === me && !me.destroyed) me.reconnect(); }, 1500));
  me.on('error', (err) => {
    if (host !== me) return;
    if (err.type === 'unavailable-id') { me.destroy(); state = 'busy'; render(); setTimeout(() => host === me && open(), 3000); }
    else if (/network|server-error|socket/.test(err.type)) { state = 'net'; render(); }
  });
  me.on('open', () => { if (!conns.size) { state = 'wait'; render(); } });
}
// แท็บนี้ถูกบังอยู่หลัง OBS เบราว์เซอร์จะหยุดวาด: ใช้นาฬิกาอีกตัวคิดท่าต่อไป
function awake() {
  if (!conns.size) { ticker?.terminate(); ticker = null; return; }
  if (ticker) return;
  ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
  ticker.onmessage = () => { if (document.hidden) try { VT.debug.step(performance.now()); } catch { /* เฟรมนี้ข้าม */ } };
}
async function start() {
  try { await lib(); if (!code) { code = fresh(); keep.set('vtm-obs', code); } keep.set('vtm-obs-on', true); open(); } catch (err) { app.status(err.message, 7000); }
}
function stop() { const old = host; host = null; keep.set('vtm-obs-on', false); conns.clear(); calls.clear(); awake(); old?.destroy(); state = 'off'; render(); }
const SAY = { wait: 'พร้อมแล้ว รอ OBS เปิดลิงก์', live: '● กำลังส่งตัวละครไป OBS', busy: 'มีแท็บอื่นของเว็บนี้ส่งอยู่แล้ว ปิดแท็บนั้นก่อน กำลังลองใหม่…', net: 'ต่ออินเทอร์เน็ตไม่ได้ กำลังลองใหม่…' };
function render() {
  if (state === 'off') return box.replaceChildren(hint('ได้ตัวละครพื้นใสจริงใน OBS ไม่ต้องเจาะสีเขียว ขอบผมไม่ติดเขียว'), btn('สร้างลิงก์สำหรับ OBS', start, 'wide primary'));
  const input = el('input', { type: 'text', readOnly: true, value: link(), onfocus: () => input.select() });
  input.setAttribute('aria-label', 'ลิงก์สำหรับ OBS');
  const steps = el('ol', { className: 'hint' }, ...['ใน OBS กด + ที่ Sources แล้วเลือก Browser', 'วางลิงก์นี้ในช่อง URL', 'ตั้ง Width 1080 Height 1920 (หรือเท่าจอไลฟ์) แล้วกด OK', 'เปิดหน้านี้ค้างไว้ระหว่างไลฟ์ ขยับที่นี่ ตัวใน OBS ขยับตาม'].map((t) => el('li', { textContent: t })));
  box.replaceChildren(el('p', { className: 'hint', textContent: SAY[state] }), input,
    el('div', { className: 'row' }, btn('คัดลอกลิงก์', () => navigator.clipboard.writeText(link()).then(() => app.status('คัดลอกแล้ว', 2500), () => { input.focus(); input.select(); app.status('กดค้างที่ช่องลิงก์เพื่อคัดลอก', 4000); }), 'primary'), btn('หยุดส่ง', stop, '')), steps, ...talkRows(),
    hint('ลิงก์นี้ใช้ได้ตลอด ตั้งใน OBS ครั้งเดียว · ใครมีลิงก์จะเห็นตัวละครของคุณได้' + (talk.on ? ' และได้ยินเสียงไมค์ด้วย' : '') + ' อย่าโชว์บนไลฟ์'),
    btn('เปลี่ยนลิงก์ใหม่ (ลิงก์เก่าใช้ไม่ได้)', () => { const old = host; host = null; conns.clear(); calls.clear(); awake(); old?.destroy(); code = fresh(); keep.set('vtm-obs', code); open(); }));
}
render();
if (keep.get('vtm-obs-on', false) && !/^#camera-/.test(location.hash)) start();
})();
