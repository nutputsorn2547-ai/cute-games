'use strict';
// รุ่นเว็บทั่วไป (GitHub Pages): มือถือต่อกับเครื่องที่แสดงโมเดลโดยตรงด้วย WebRTC ไม่ต้องลงชื่อเข้าใช้
// PeerJS ใช้แค่ช่วยให้สองเครื่องหากันเจอ ส่งเฉพาะตัวเลขท่าทาง ไม่ส่งภาพ
(() => {
if (window.VT.obsPage || window.claude?.use || !window.isSecureContext || !location.protocol.startsWith('http')) return;
const VT = window.VT, app = VT.app, el = app.el, phone = VT.phone, $ = (s) => document.querySelector(s);
const PREFIX = 'vtuber-maker-v1-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const KEYS = ['lip', 'yaw', 'pitch', 'roll', 'x', 'y', 'blinkL', 'blinkR', 'jaw', 'smile', 'frown', 'pucker', 'gazeX', 'gazeY', 'browL', 'browR', 'anger', 'sadness', 'smirk', ...VT.TONGUE_KEYS, 'tongueOk'];
const LABEL = 'ใช้มือถือเป็นกล้อง (QR)';
const btn = $('#qrBtn'), box = $('#qrBox');
const load = (src) => new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => fail(new Error('โหลดตัวเชื่อมไม่ได้')) })));
let ready = null;
const libs = () => (ready ||= Promise.all([window.Peer || load('vendor/peerjs.min.js'), window.qrcode || load('vendor/qrcode.js')]).catch((e) => { ready = null; throw e; }));
const newPeer = (id) => new window.Peer(id, window.VT_PEER_OPTIONS); // ตัวเลือกใช้ตอนทดสอบเท่านั้น

/* ---------- เครื่องที่แสดงโมเดล ---------- */
let host = null, code = '', seen = 0, state = null;
const conns = new Set();
Object.defineProperty(phone, 'active', { get: () => !!host && performance.now() - seen < 3000, configurable: true });
const say = (t) => { if (state) state.textContent = t; };
// ใช้รหัสเดิมในแท็บนี้ รีเฟรชแล้วมือถือต่อกลับมาเองได้
function pickCode(fresh) {
  try { const old = sessionStorage.getItem('vtm-room'); if (old && !fresh) return old; } catch { /* สุ่มใหม่ */ }
  const next = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => ABC[b % ABC.length]).join('');
  try { sessionStorage.setItem('vtm-room', next); } catch { /* ใช้แค่รอบนี้ */ }
  return next;
}
const link = () => `${location.origin}${location.pathname}#camera-${code}`;
function drawQr() {
  const qr = window.qrcode(0, 'M');
  qr.addData(link());
  qr.make();
  box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  const help = el('p');
  help.innerHTML = '1. สแกน QR นี้ด้วยกล้องมือถือ (ไม่ต้องลงแอป ไม่ต้องลงชื่อเข้าใช้)<br>2. มือถือจะขึ้น <b>หน้ากล้อง</b> กด <b>“เริ่มกล้อง”</b> แล้วอนุญาตให้ใช้กล้อง';
  state = el('p');
  box.append(help, state);
}
function open(tries) {
  const me = (host = newPeer(PREFIX + code));
  say('กำลังเตรียมการเชื่อม…');
  me.on('open', () => say('พร้อมแล้ว รอมือถือสแกน…'));
  me.on('connection', (conn) => {
    conn.on('open', () => { conns.add(conn); say('มือถือเชื่อมแล้ว รอเปิดกล้อง…'); });
    conn.on('data', (d) => {
      const f = d?.f;
      if (!Array.isArray(f)) return;
      if (!phone.active) say('● กำลังรับสีหน้าจากมือถือ');
      seen = phone.lastSeen = performance.now();
      phone.raw = f.length >= 18 && f.every(Number.isFinite) ? Object.fromEntries(KEYS.map((k, i) => [k, f[i] || 0])) : null;
    });
    const drop = () => { if (conns.delete(conn) && !conns.size) { seen = 0; phone.raw = null; say('มือถือหลุด รอเชื่อมใหม่…'); } };
    conn.on('close', drop); conn.on('error', drop);
  });
  me.on('disconnected', () => setTimeout(() => { if (host === me && !me.destroyed) me.reconnect(); }, 1500));
  me.on('error', (err) => {
    if (host !== me) return;
    // เพิ่งรีเฟรช รหัสเดิมยังไม่ว่าง: รอแล้วลองใหม่ ถ้าไม่ได้ค่อยเปลี่ยนรหัส
    if (err.type === 'unavailable-id') {
      me.destroy();
      setTimeout(() => { if (host !== me) return; if (tries >= 4) { code = pickCode(true); drawQr(); open(0); } else open(tries + 1); }, 1500);
    } else if (/network|server-error|socket/.test(err.type)) say('ต่ออินเทอร์เน็ตไม่ได้ กำลังลองใหม่…');
  });
}
async function show() {
  btn.textContent = 'หยุดใช้มือถือเป็นกล้อง';
  box.hidden = false;
  box.replaceChildren(el('p', { textContent: 'กำลังเตรียม QR…' }));
  try {
    await libs();
    code = pickCode(false);
    drawQr();
    open(0);
  } catch (err) { console.error(err); hide(); box.hidden = false; box.replaceChildren(el('p', { textContent: `${err.message} ตรวจอินเทอร์เน็ตแล้วลองใหม่` })); }
}
function hide() {
  const old = host;
  host = null; seen = 0; phone.raw = null; state = null;
  conns.clear();
  old?.destroy();
  btn.textContent = LABEL;
  box.hidden = true;
}
btn.textContent = LABEL;
btn.onclick = () => (host ? hide() : show());

/* ---------- มือถือที่เป็นกล้อง ---------- */
let room = '', peer = null, conn = null, timer = 0, wake = null, again = 0, found = false, fails = 0;
function dial() {
  if (!room || conn?.open) return;
  clearTimeout(again);
  if (!peer || peer.destroyed) {
    const me = (peer = newPeer());
    me.on('open', dial);
    me.on('error', (err) => {
      if (peer !== me) return;
      if (err.type === 'peer-unavailable') found = false; // รหัสนี้ยังไม่มีเครื่องรออยู่
      else console.warn(err.type);
      clearTimeout(again); again = setTimeout(dial, 2500);
    });
    me.on('disconnected', () => setTimeout(() => { if (peer === me && !me.destroyed) me.reconnect(); }, 1000));
    return;
  }
  if (!peer.open) { again = setTimeout(dial, 2500); return; }
  conn?.close();
  const c = (conn = peer.connect(PREFIX + room, { serialization: 'json' }));
  // หาเส้นทางระหว่างสองเครือข่ายอาจใช้เวลาหลายวินาที ให้รอจนหมดหวังจริงก่อนเริ่มใหม่
  again = setTimeout(() => { if (conn === c && !c.open) { fails++; dial(); } }, 15000);
  const pc = c.peerConnection;
  pc?.addEventListener('signalingstatechange', () => { if (pc.remoteDescription) found = true; });
  c.on('open', () => { clearTimeout(again); found = true; fails = 0; cam.draw(); });
  c.on('close', () => { if (conn !== c) return; conn = null; found = false; again = setTimeout(dial, 1200); });
}
function send() {
  clearInterval(timer);
  let quiet = 0;
  timer = setInterval(() => {
    if (!conn?.open || (conn.dataChannel?.bufferedAmount || 0) > 20000) return;
    const r = app.faceRaw();
    if (!r && ++quiet % 12 !== 1) return; // ไม่เจอหน้า: บอกเป็นระยะว่ายังเชื่อมอยู่
    if (r) quiet = 0;
    conn.send({ f: r ? KEYS.map((k) => Math.round(((k === 'tongueOk' ? 'tr0' in r : r[k]) || 0) * 1e4) / 1e4) : [] });
  }, 40);
  navigator.wakeLock?.request('screen').then((w) => (wake = w), () => {});
}
const cam = VT.camPage({
  target: () => (conn?.open ? 'เครื่องที่แสดงตัวละคร' : ''),
  linked: () => !!timer && !!conn?.open,
  busy: () => !!timer,
  link: async () => send(),
  stop() {
    clearInterval(timer); clearTimeout(again);
    timer = 0; room = ''; found = false; fails = 0;
    wake?.release?.().catch(() => {});
    wake = null;
    peer?.destroy();
    peer = conn = null;
  },
  get late() {
    if (found && fails) return 'เจออีกเครื่องแล้ว แต่เครือข่ายไม่ให้ต่อกัน: ลองให้สองเครื่องใช้ Wi-Fi เดียวกัน หรือปิด VPN กำลังลองใหม่…';
    if (found) return 'เจออีกเครื่องแล้ว กำลังต่อ…';
    return 'ยังไม่เจออีกเครื่อง: เปิด QR บนเครื่องนั้นค้างไว้ ถ้าเพิ่งปิดไปให้กดเปิดแล้วสแกนใหม่';
  },
});
function byHash() {
  const m = /^#camera-([a-z0-9]{10})$/.exec(location.hash);
  if (!m) return;
  room = m[1];
  cam.open();
  libs().then(dial, (err) => app.status(`${err.message} ตรวจอินเทอร์เน็ตแล้วโหลดหน้าใหม่`, 0));
}
window.addEventListener('hashchange', byHash);
byHash();
// ปิดจอแล้วเปิดใหม่: ขอให้จอติดค้างอีกครั้ง
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) navigator.wakeLock?.request('screen').then((w) => (wake = w), () => {}); });
})();
