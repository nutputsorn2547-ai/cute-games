'use strict';
// มือถือจอย / มือพิมพ์: เลเยอร์ธรรมดาที่มีค่า layer.hands ภาพวาดใหม่ตามปุ่มที่กด
// ท่ามือเดินทางไปกับ rig.shown เป็นข้อความสั้น ๆ (@k นิ้วกับแถว · @p ปุ่มจอย) จึงขยับบน OBS และห้องเพื่อนด้วย · ไม่เก็บและไม่ส่งว่ากดตัวอักษรอะไร
(() => {
const VT = window.VT, app = VT.app, clamp = app.clamp, KINDS = ['pad', 'keys'], HEX = /^#[0-9a-f]{6}$/i;
const clean = (h) => { const o = { kind: KINDS.includes(h?.kind) ? h.kind : 'pad', flip: !!h?.flip, long: clamp(Number.isFinite(h?.long) ? h.long : VT.HANDS.long, 0, 1) }; for (const k of ['color', 'skin', 'nail']) o[k] = HEX.test(h?.[k]) ? h[k] : VT.HANDS[k] || VT.HANDS[o.kind]; return o; };
const has = (kind) => !!app.model?.layers.some((l) => l.hands && l.visible && (!kind || l.hands.kind === kind));

/* ---------- วาดตามท่า ---------- */
Object.assign(VT.Rig.prototype, {
  prepareHands() {
    this.hands = [];
    for (const it of this.items) {
      const l = it.layer; if (!l.hands || it.virtual) continue;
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
        const on = new Map((K ? K.split('.') : []).map(Number).filter((n) => n >= 0 && n < 50).map((n) => [Math.floor(n / 5), n % 5]));
        s.f.forEach((f, i) => { const r = on.get(i); if (r !== undefined) { if (r !== f.r) { f.a *= 0.4; f.r = r; } f.p += (1 - f.p) * quick; f.a += (1 - f.a) * quick; } else { f.p += -f.p * ease(22); f.a += -f.a * ease(7); } });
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
      const key = JSON.stringify([...s.b, ...s.x, ...s.t, ...s.aim, s.bob, ...s.f.flatMap((f) => [f.p, f.a, f.r])], (_, v) => (typeof v === 'number' ? Math.round(v * 60) : v));
      if (key === h.was) continue; h.was = key;
      VT.drawHands(h.it.layer.canvas, h.o, s); h.it.layer.version++;
    }
  },
});

/* ---------- อ่านปุ่มที่กด ---------- */
// ปุ่ม → นิ้ว (0 ก้อยซ้าย … 4 โป้งซ้าย 5 โป้งขวา … 9 ก้อยขวา) คูณ 5 บวกแถว (0 ตัวเลข … 4 เว้นวรรค)
const FINGER = {};
[['Backquote Digit1', 'Digit2', 'Digit3', 'Digit4 Digit5', '', '', 'Digit6 Digit7', 'Digit8', 'Digit9', 'Digit0 Minus Equal Backspace'], ['Tab KeyQ', 'KeyW', 'KeyE', 'KeyR KeyT', '', '', 'KeyY KeyU', 'KeyI ArrowUp', 'KeyO', 'KeyP BracketLeft BracketRight Backslash'], ['CapsLock KeyA', 'KeyS', 'KeyD', 'KeyF KeyG', '', '', 'KeyH KeyJ', 'KeyK', 'KeyL', 'Semicolon Quote Enter'], ['ShiftLeft KeyZ IntlBackslash', 'KeyX', 'KeyC', 'KeyV KeyB', '', '', 'KeyN KeyM ArrowLeft', 'Comma ArrowDown', 'Period ArrowRight', 'Slash ShiftRight'], ['ControlLeft', '', '', '', 'AltLeft MetaLeft', 'Space AltRight', '', '', '', 'ControlRight']].forEach((row, r) => row.forEach((codes, f) => { for (const c of codes.split(' ')) if (c) FINGER[c] = f * 5 + r; }));
const down = new Map(), HOLD = 90; // แตะสั้นมากก็ต้องเห็นนิ้วกด
let global = [], testing = 0;
window.addEventListener('keydown', (e) => { const n = FINGER[e.code]; if (n !== undefined && !e.repeat) down.set(e.code, { n, at: performance.now(), up: 0 }); }, true);
window.addEventListener('keyup', (e) => { const k = down.get(e.code); if (k) k.up = Math.max(performance.now(), k.at + HOLD); }, true);
window.addEventListener('blur', () => down.clear());
function pads() {
  let list = []; try { list = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected && p.buttons.length >= 10); } catch { /* เบราว์เซอร์ไม่ให้ใช้จอย */ }
  return list.sort((a, b) => b.timestamp - a.timestamp)[0] || null;
}
const tap = { bits: 0, until: 0 };
// เติมท่ามือลงในสิ่งที่ส่งไปทุกเฟรม
VT.handTokens = (set) => {
  const now = performance.now(), t = now / 1000, test = testing > now;
  if (has('keys')) {
    const on = []; for (const [c, k] of down) if (k.up && now >= k.up) down.delete(c); else on.push(k.n);
    on.push(...global); if (test) for (let i = 0; i < 10; i++) if (Math.sin(t * 9 + i * 2.4) > 0.86) on.push(i * 5 + (i === 4 || i === 5 ? 4 : Math.floor(t * 2 + i) % 4));
    if (on.length) set.add('@k' + [...new Set(on)].slice(0, 10).join('.'));
  }
  if (has('pad')) {
    const p = pads(); let bits = 0, x = [0, 0, 0, 0], tr = [0, 0];
    if (p) { p.buttons.slice(0, 17).forEach((b, i) => { if (b.pressed && i !== 6 && i !== 7) bits |= 1 << i; }); x = [0, 1, 2, 3].map((i) => { const v = p.axes[i] || 0; return Math.abs(v) < 0.12 ? 0 : v; }); tr = [p.buttons[6]?.value || 0, p.buttons[7]?.value || 0]; }
    if (test) { bits |= [1, 0, 2, 0, 8, 4096, 0, 16384, 32, 0][Math.floor(t * 4) % 10]; x = [Math.sin(t * 3), Math.cos(t * 2.3), Math.sin(t * 2) > 0.6 ? Math.sin(t * 5) : 0, 0]; tr = [Math.max(0, Math.sin(t * 4)), Math.max(0, -Math.sin(t * 3.1))]; }
    if (bits) { tap.bits = bits; tap.until = now + HOLD; } else if (now < tap.until) bits = tap.bits;
    const v = [bits, ...x.map((n) => Math.round(clamp(n, -1, 1) * 9)), ...tr.map((n) => Math.round(clamp(n, 0, 1) * 9))]; if (v.some(Boolean)) set.add('@p' + v.join('.'));
  }
  return set;
};

/* ---------- พิมพ์นอกหน้าเว็บ: ตัวช่วยในเครื่อง บอกแค่เลขนิ้วกับแถว ---------- */
const PORT = 'http://127.0.0.1:47616/', KEY = 'vtm-hands-desk', here = location.hostname.endsWith('github.io') || /[?&]pwa\b/.test(location.search), win = /Win/i.test(navigator.platform) || /[?&]pwa\b/.test(location.search);
const desk = { want: VT.ui.keep.get(KEY, 0) === 1, on: false, ok: here && win && !VT.obsPage, job: null, timer: 0, tries: 0 };
async function link() {
  clearTimeout(desk.timer); if (!desk.want || !desk.ok || desk.job) return;
  const job = (desk.job = new AbortController());
  try {
    const r = await fetch(PORT, { signal: job.signal, cache: 'no-store', credentials: 'omit' }); if (!r.ok || !r.body) throw new Error('ตอบผิด');
    desk.on = true; desk.tries = 0; VT.props.render();
    const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ''; ;) { const { value, done } = await read.read(); if (done) break; const lines = (rest + value).split('\n'); rest = lines.pop().slice(-200); if (lines.length) global = (lines.at(-1).match(/\d+/g) || []).map(Number).filter((n) => n < 50).slice(0, 10); }
  } catch { /* ตัวช่วยยังไม่เปิด */ }
  const was = desk.on; global = []; if (desk.job === job) desk.job = null; desk.on = false; if (was) VT.props.render();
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
function paintInto(l) { VT.drawHands(l.canvas, clean(l.hands), VT.handsRest()); l.version++; }
VT.hands = {
  make(kind, name) {
    const s = VT.props.spots(), H = s.H, b = VT.handsBox(kind), k = s.stage.k * 0.92, w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, ss = clamp(900 / w, 0.5, 2), canvas = VT.makeCanvas(Math.round(w * ss), Math.round(h * ss));
    const l = { ...VT.makeLayer(name, dot()), canvas, w: canvas.width, h: canvas.height, scale: 1 / ss, hands: clean({ kind, skin: faceSkin() }) };
    const x = H.cx, y = Math.min(s.stage.y + H.r * 1.15, app.model.height - h * 0.5);
    Object.assign(l, { x: x - l.w / 2, y: y - l.h / 2 }); paintInto(l); return l;
  },
  thumb(kind) { const b = VT.handsBox(kind), c = VT.makeCanvas(240, 240), d = VT.makeCanvas(240, Math.round((240 * (b[3] - b[1])) / (b[2] - b[0]))); VT.drawHands(d, clean({ kind }), VT.handsRest()); c.getContext('2d').drawImage(d, 0, (240 - d.height) / 2); return c.toDataURL(); },
  flip(l) { l.hands = { ...l.hands, flip: !l.hands.flip }; refresh(l); },
  controls(l) {
    const { btn, hint, range } = VT.ui, el = app.el, o = clean(l.hands), put = (v) => { l.hands = { ...clean(l.hands), ...v }; refresh(l); };
    const tone = (t, k) => { const i = el('input', { type: 'color', value: o[k], oninput: () => put({ [k]: i.value }) }); i.setAttribute('aria-label', t); return el('label', { className: 'tone' }, i, el('span', { textContent: t })); };
    const keys = o.kind === 'keys', p = !keys && pads();
    return [el('div', { className: 'tones' }, tone(keys ? 'สีคีย์บอร์ด' : 'สีจอย', 'color'), tone('สีผิว', 'skin'), tone('สีเล็บ', 'nail')),
      range('เล็บ สั้น–ยาว', o.long, 0, 1, 0.01, (long) => put({ long })),
      el('div', { className: 'row' }, btn('ใช้สีผิวจากหน้า', () => { put({ skin: faceSkin() }); VT.props.render(); }, ''), btn('ทดลองขยับ 5 วินาที', () => { testing = performance.now() + 5000; }, 'primary')),
      ...(keys ? [hint('พิมพ์ตอนอยู่ที่หน้านี้ นิ้วที่ใช้กดปุ่มนั้นจะขยับทันที · คนดูอาจเดาแถวของปุ่มได้ ตอนพิมพ์รหัสผ่านให้ซ่อนมือก่อน'), ...outside()]
        : [el('p', { className: 'state' + (p ? ' good' : ''), textContent: p ? '● เจอจอยแล้ว' : '○ ยังไม่เจอจอย' }), hint('ต่อจอยกับคอมผ่านสายหรือบลูทูธ แล้วกดปุ่มไหนก็ได้หนึ่งครั้งตอนอยู่ที่หน้านี้ · ตอนเล่นเกมอย่าย่อหน้าต่างนี้ลง')])];
  },
};
const dot = () => { const c = VT.makeCanvas(2, 2), g = c.getContext('2d'); g.fillRect(0, 0, 2, 2); return c; };
function refresh(l) { paintInto(l); app.rebuildSoon(); app.changed(); }
function outside() {
  const el = app.el, { hint, tick } = VT.ui; if (!desk.ok) return [hint('ให้ขยับตอนเล่นเกมหรือใช้โปรแกรมอื่นด้วย ทำได้ที่เว็บหลักบน Windows')];
  const rows = [tick('ขยับตามคีย์บอร์ดทั้งเครื่อง (ตอนอยู่ในเกมด้วย)', desk.want, turn)];
  if (desk.on) rows.push(hint('● เชื่อมแล้ว · อย่าย่อหน้าต่างนี้ลง'));
  else if (desk.want) rows.push(el('p', { className: 'warn', textContent: '○ ตัวช่วยยังไม่เปิด' }), el('ol', { className: 'steps' }, el('li', {}, el('a', { href: 'tools/vtuber-hands.bat', download: 'vtuber-hands.bat', textContent: 'ดาวน์โหลดตัวช่วยมือ' })), el('li', { textContent: 'ดับเบิลคลิกไฟล์นั้น แล้วเปิดค้างไว้' }), el('li', { textContent: 'ถ้าเบราว์เซอร์ถามเรื่องเข้าถึงแอปในเครื่อง กด “อนุญาต”' })), hint('ตัวช่วยแปลงปุ่มเป็น “นิ้วไหน แถวไหน” ในเครื่องคุณ ไม่บันทึกและไม่ส่งตัวอักษร · ถ้าแอนตี้ไวรัสเตือนแล้วไม่สบายใจ ไม่ต้องใช้ก็ได้ มือยังขยับตอนพิมพ์ในหน้านี้'));
  return rows;
}
let seen = ''; setInterval(() => { if (VT.obsPage || !has('pad')) return; const p = pads(), id = p ? p.id : ''; if (id !== seen) { seen = id; VT.props.render(); if (id) app.status('เจอจอยแล้ว มือจะขยับตามที่กด', 4000); } }, 1000);
})();
