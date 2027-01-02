'use strict';
// ของเพิ่มในแท็บใช้งาน: แลบลิ้น ไมค์ขยับปาก รูปพื้นหลัง ถ่ายรูป อัดคลิป
(() => {
const VT = window.VT, app = VT.app, el = app.el, clamp = app.clamp, $ = (s) => document.querySelector(s);
const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ใช้ได้แค่รอบนี้ */ } } };
const range = (label, value, min, max, step, run) => { const i = el('input', { type: 'range', min, max, step }); i.value = value; i.oninput = () => run(+i.value); return el('label', { className: 'slider' }, el('span', { textContent: label }), i); };
const tick = (label, on, run) => { const i = el('input', { type: 'checkbox', checked: on, onchange: () => run(i.checked) }); return el('label', { className: 'check' }, i, ' ' + label); };
const btn = (textContent, onclick, className = 'wide') => el('button', { type: 'button', textContent, onclick, className });
const hint = (textContent) => el('p', { className: 'hint', textContent });
VT.ui = { range, tick, btn, hint, keep };
const typing = (e) => e.target.matches?.('input[type=text], textarea, select');

// บันทึกไฟล์ได้ทั้งเว็บทั่วไปและหน้าบน claude.ai
VT.saveFile = async (filename, blob) => {
  if (!window.claude?.use) {
    const a = el('a', { href: URL.createObjectURL(blob), download: filename });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    return app.status(`บันทึก ${filename} แล้ว ดูในโฟลเดอร์ดาวน์โหลด`, 5000);
  }
  try {
    const dl = await Promise.race([window.claude.use('downloads'), new Promise((ok) => setTimeout(ok, 5000))]);
    if (!dl) { app.status('หน้านี้บันทึกไฟล์ไม่ได้ ลองเปิดเว็บใน Chrome หรือ Safari', 7000); return false; }
    await dl.save({ filename, data: blob });
    app.status('บันทึกแล้ว', 4000);
  } catch { app.status('ยังไม่ได้บันทึกไฟล์', 4000); return false; }
};

/* ---------- แลบลิ้น ---------- */
const tongueBox = $('#tongueBox');
const tongueOn = () => VT.tongueUse(app.model?.settings) === 'all';
function setTongue(on) { if (on && !tongueOn()) app.status('ตั้งไว้ว่าไม่ใช้ลิ้น เปิดได้ที่ ใช้งาน > เล่น > ลิ้น', 3500); app.manual.tongue = on && tongueOn(); renderTongue(); }
VT.toggleTongue = () => setTongue(!app.manual.tongue);
const LOOKS = [['ห้อยเฉย ๆ', { wag: 0, roll: 0, curl: 0, twist: 0, x: 0 }], ['ส่าย', { wag: 0.9, roll: 0, curl: 0, twist: 0, x: 0 }], ['ห่อลิ้น', { wag: 0.1, roll: 0.85, curl: 0, twist: 0, x: 0 }], ['ม้วนปลาย', { wag: 0.1, roll: 0, curl: 0.85, twist: 0, x: 0 }], ['กลิ้งลิ้น', { wag: 0.25, roll: 0, curl: 0, twist: 0.9, x: 0 }]];
function renderTongue() {
  const s = app.model?.settings;
  if (!s) return;
  const c = VT.tongueOf(s), on = !!app.manual.tongue, mine = app.model.layers.find((l) => l.part === 'tongue_out');
  const put = (v, build) => { s.tongue = { ...s.tongue, ...v }; app.changed(); if (build) app.rebuildSoon(); };
  const row = (label, key, min, max, build) => range(label, c[key], min, max, 0.02, (v) => put({ [key]: v }, build));
  const same = (v) => Object.entries(v).every(([k, x]) => Math.abs(c[k] - x) < 0.011);
  const color = el('input', { type: 'color', value: c.color || s.ready?.tongue || '#ee7f90', oninput: () => put({ color: color.value }, true) });
  const file = el('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', hidden: true, onchange: () => { if (file.files[0]) ownTongue(file.files[0]); } });
  const use = VT.tongueUse(s), pick = el('div', { className: 'chips' }, ...[['all', 'ใช้ลิ้น'], ['in', 'ไม่แลบลิ้น'], ['none', 'ไม่มีลิ้นเลย']].map(([k, t]) => el('button', { type: 'button', textContent: t, className: use === k ? 'on' : '', onclick: () => { s.tongue = { ...s.tongue, use: k }; if (k !== 'all') app.manual.tongue = false; app.changed(); renderTongue(); } })));
  $('#tongueCamBox').hidden = $('#tongueQuick').hidden = use !== 'all';
  if (use !== 'all') return tongueBox.replaceChildren(pick, hint(use === 'in' ? 'ปุ่ม T อีโมท และกล้องจะไม่ทำให้แลบลิ้น ลิ้นในปากตอนอ้ายังอยู่' : 'ไม่แลบลิ้น และซ่อนลิ้นในปากตอนอ้าด้วย'));
  tongueBox.replaceChildren(pick,
    btn(on ? 'เก็บลิ้น (T)' : 'แลบลิ้น (T)', () => setTongue(!on), 'wide' + (on ? ' primary' : '')),
    el('div', { className: 'chips' }, ...LOOKS.map(([t, v]) => el('button', { type: 'button', textContent: t, className: same(v) ? 'on' : '', onclick: () => { put(v); setTongue(true); } }))),
    ...(mine ? [] : [el('p', { className: 'lead', textContent: 'ทรงลิ้น' }), el('div', { className: 'chips' }, ...[['ปลายมน U', { shape: 'U', fork: false }], ['ปลายแหลม V', { shape: 'V', fork: false }], ['U มีแฉก', { shape: 'U', fork: true }], ['V มีแฉก (งู)', { shape: 'V', fork: true }]].map(([t, v]) => el('button', { type: 'button', textContent: t, className: c.shape === v.shape && c.fork === v.fork ? 'on' : '', onclick: () => { put(v, true); setTongue(true); } }))), ...(c.fork ? [row('แฉกตื้น–ลึก', 'split', 0.25, 1, true)] : [])]),
    row('สั้น–ยาว', 'len', 0.4, 4), row('แคบ–กว้าง', 'width', 0.3, 2), row('แบน–หนา', 'thick', 0.1, 2.2),
    row('ชี้ซ้าย–ขวา', 'x', -1, 1), row('ส่าย', 'wag', 0, 1), row('ส่ายช้า–เร็ว', 'speed', 0.2, 2.5), row('ห่อลิ้น', 'roll', 0, 1), row('ม้วนปลาย ลง–ขึ้น', 'curl', -1, 1), row('กลิ้งลิ้น', 'twist', -1, 1),
    el('details', { className: 'fold' }, el('summary', { textContent: 'สีและรูปลิ้นของคุณ' }),
      row('อ้าปากแค่ไหน', 'open', 0.05, 1),
      ...(mine ? [] : [el('label', { className: 'tone' }, color, el('span', { textContent: 'สีลิ้น' }))]),
      btn(mine ? 'เปลี่ยนรูปลิ้น' : 'ใช้รูปลิ้นที่วาดเอง', () => file.click()), file,
      ...(mine ? [btn('เลิกใช้รูปนี้', () => { app.model.layers = app.model.layers.filter((l) => l !== mine); app.rebuild(); app.renderLists(); app.changed(); renderTongue(); })] : []),
      hint('รูปลิ้น: วาดลิ้นห้อยตรงลงมา พื้นใส โคนอยู่บน ปลายอยู่ล่าง โปรแกรมทำให้เป็นก้อนหนาและขยับให้ · ใน PSD ตั้งชื่อเลเยอร์ว่า “ลิ้นแลบ” ก็ได้ · ทรงปลายและแฉกของรูปคุณเป็นตามที่วาด')));
}
async function ownTongue(blob) {
  try {
    const img = await createImageBitmap(blob), k = Math.min(1, 1024 / Math.max(img.width, img.height)), c = VT.makeCanvas(img.width * k, img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const l = VT.makeLayer('ลิ้นแลบ', c), m = app.model, H = VT.headFrame(m);
    if (!l) throw new Error('รูปนี้ว่าง');
    const corner = l.canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3] > 250 && l.w === c.width && l.h === c.height;
    m.layers = m.layers.filter((x) => x.part !== 'tongue_out');
    l.scale = (H.rx * 0.36) / l.w; l.x = H.cx - l.w / 2; l.y = H.cy + H.ry * 0.5 + (l.h * l.scale) / 2 - l.h / 2; l.part = 'tongue_out';
    const at = Math.max(m.layers.map((x) => VT.PARTS[x.part]?.group).lastIndexOf('mouth'), m.layers.map((x) => x.part).lastIndexOf('face')) + 1;
    m.layers.splice(at, 0, l);
    app.rebuild(); app.renderLists(); app.changed(); setTongue(true);
    app.status(corner ? 'ใส่รูปลิ้นแล้ว แต่รูปนี้ไม่มีพื้นใส จะเห็นเป็นสี่เหลี่ยม แนะนำใช้ PNG พื้นใส' : 'ใส่รูปลิ้นแล้ว', 6000);
  } catch (err) { console.error(err); app.status('ใช้รูปนี้ไม่ได้: ' + err.message, 6000); }
}
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || app.tab === 'paint' || !app.model) return;
  if (app.model.settings.emotes?.some((x) => x.key === 'KeyT') || app.model.settings.wear?.items?.some((x) => x.key === 'KeyT')) return;
  setTongue(!app.manual.tongue);
});

/* ---------- ไมค์ขยับปาก ---------- */
const mic = (VT.mic = { on: false, stream: null, open: 0, o: 0, wide: 0, level: 0 });
const pref = { gain: 1, gate: 0.3, vowel: true, only: false, device: '', ...keep.get('vtm-mic', {}) };
let ctx = null, node = null, wave = null, bins = null, floor = -60, meter = null;
async function startMic(quiet) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('เบราว์เซอร์นี้ใช้ไมค์ไม่ได้ ลองเปิดด้วย Chrome หรือ Safari');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, ...(pref.device ? { deviceId: { exact: pref.device } } : {}) } });
    stopMic();
    ctx ||= new AudioContext();
    await ctx.resume();
    node = ctx.createAnalyser(); node.fftSize = 1024; node.smoothingTimeConstant = 0.35;
    mic.source = ctx.createMediaStreamSource(stream); mic.source.connect(node);
    wave = new Float32Array(node.fftSize); bins = new Float32Array(node.frequencyBinCount);
    Object.assign(mic, { on: true, stream }); floor = -60;
    stream.getAudioTracks()[0].onended = () => { stopMic(); renderMic(); };
    if (!quiet) app.status('ไมค์พร้อมแล้ว ลองพูดดู', 4000);
  } catch (err) {
    console.error(err);
    app.status(err.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้ไมค์ กรุณาอนุญาตในเบราว์เซอร์' : err.name === 'NotFoundError' || err.name === 'OverconstrainedError' ? 'ไม่พบไมค์ที่เลือก' : 'เปิดไมค์ไม่ได้: ' + err.message, 8000);
    if (err.name === 'OverconstrainedError') pref.device = '';
  }
  renderMic();
}
VT.startMic = startMic;
function stopMic() {
  mic.source?.disconnect();
  mic.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  Object.assign(mic, { on: false, stream: null, source: null, open: 0, o: 0, wide: 0, level: 0 });
}
function listen(dt) {
  node.getFloatTimeDomainData(wave);
  let sum = 0;
  for (const v of wave) sum += v * v;
  const db = 10 * Math.log10(sum / wave.length + 1e-9);
  // พื้นเสียงห้อง: ลงตามไว ขึ้นช้า เสียงพัดลมจึงไม่ทำให้ปากขยับ
  floor = clamp(db < floor ? floor + (db - floor) * Math.min(1, dt * 6) : floor + dt * 1.2, -62, -32);
  const from = floor + 5 + pref.gate * 18, raw = clamp((db - from) / (34 / pref.gain), 0, 1);
  const open = raw > 0 ? 0.12 + 0.88 * raw ** 0.75 : 0;
  mic.level = clamp((db + 70) / 60, 0, 1); mic.gate = clamp((from + 70) / 60, 0, 1);
  mic.open += (open - mic.open) * Math.min(1, dt * (open > mic.open ? 38 : 16));
  if (pref.vowel && open > 0.1) {
    node.getFloatFrequencyData(bins);
    const hz = ctx.sampleRate / node.fftSize, band = (a, b) => { let n = 0, c = 0; for (let i = Math.floor(a / hz); i <= b / hz; i++) { n += 10 ** (bins[i] / 10); c++; } return n / c; };
    // สระอี-เอ มีเสียงแหลมเยอะ ปากกว้าง · สระอู-โอ เสียงอยู่ต่ำ ปากกลม
    const ratio = Math.log10((band(1700, 3400) + 1e-12) / (band(250, 800) + 1e-12)), k = Math.min(1, dt * 12);
    mic.o += (clamp((-2.1 - ratio) / 0.7, 0, 1) - mic.o) * k; mic.wide += (clamp((ratio + 1.3) / 0.9, 0, 1) - mic.wide) * k;
  } else { mic.o *= 0.9; mic.wide *= 0.9; }
  if (meter?.isConnected) { meter.firstChild.style.width = `${mic.level * 100}%`; meter.lastChild.style.left = `${mic.gate * 100}%`; meter.classList.toggle('talk', mic.open > 0.1); }
}
app.hooks.target.add((t, source, dt) => {
  if (!mic.on) return;
  listen(dt);
  const mine = VT.voiceGate ? VT.voiceGate(dt) : 1; // จำเสียง: คนอื่นพูดอยู่ ปากไม่ขยับ
  if (mine < 0.999) { mic.open = Math.min(mic.open, mic.open * mine + 0.0001); }
  t.mouthOpen = source && !pref.only ? Math.max(t.mouthOpen * 0.75, mic.open) : Math.max(source ? 0 : t.mouthOpen, mic.open);
  if (pref.vowel && mic.open > 0.1) { t.mouthO = Math.max(source && !pref.only ? t.mouthO : 0, mic.o * 0.8); t.mouthForm = clamp(t.mouthForm + mic.wide * 0.35, -1, 1); }
});
const micBox = $('#micBox');
async function renderMic() {
  const save = (v) => { Object.assign(pref, v); keep.set('vtm-mic', pref); };
  const rows = [btn(mic.on ? 'ปิดไมค์' : 'เปิดไมค์ ให้ปากขยับตามเสียง', () => { if (mic.on) { stopMic(); renderMic(); } else startMic(); }, 'wide' + (mic.on ? '' : ' primary'))];
  if (mic.on) {
    meter = el('div', { className: 'micbar' }, el('i'), el('b'));
    const sel = el('select', {}, el('option', { value: '', textContent: 'ไมค์เริ่มต้น' }));
    for (const [i, d] of ((await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((x) => x.kind === 'audioinput' && x.deviceId && x.deviceId !== 'default')).entries()) sel.append(el('option', { value: d.deviceId, textContent: d.label || `ไมค์ ${i + 1}` }));
    sel.value = pref.device; sel.onchange = () => { save({ device: sel.value }); startMic(true); };
    sel.setAttribute('aria-label', 'เลือกไมค์');
    rows.push(meter, sel, range('ปากอ้า น้อย–มาก', pref.gain, 0.4, 2.5, 0.05, (v) => save({ gain: v })), range('ตัดเสียงรบกวน', pref.gate, 0, 1, 0.02, (v) => save({ gate: v })),
      tick('ทำรูปปากตามสระ (อี กว้าง · โอ กลม)', pref.vowel, (v) => save({ vowel: v })), tick('ตอนเปิดกล้อง ให้ปากฟังเสียงอย่างเดียว', pref.only, (v) => save({ only: v })),
      hint('ขีดในแถบคือระดับที่ปากเริ่มขยับ ถ้าปากขยับเองตอนเงียบ ให้เพิ่ม “ตัดเสียงรบกวน” · เสียงใช้ในเครื่องนี้เท่านั้น ยกเว้นตอนกดเปิดเสียงคุยในห้อง'));
  } else rows.push(hint('ใช้ได้ทั้งตอนเปิดและไม่เปิดกล้อง'));
  if (VT.voice) { VT.voice.render(); rows.push(VT.voice.host); }
  micBox.replaceChildren(...rows);
}
VT.renderMic = renderMic;

/* ---------- พื้นหลัง ---------- */
const pic = $('#bgPic'), bgBox = $('#bgBox');
let back = { on: false, zoom: 1, x: 0, y: 0, blur: 0 }, shown = '';
function placeBack() {
  const on = back.on && !!back.data;
  pic.hidden = !on;
  if (!on) return;
  if (shown !== back.data) { pic.src = back.data; shown = back.data; }
  pic.style.transform = `translate(${back.x * 100}%, ${back.y * 100}%) scale(${back.zoom})`;
  pic.style.filter = back.blur ? `blur(${back.blur}px)` : '';
}
let saving = 0;
function putBack(v) { Object.assign(back, v); placeBack(); clearTimeout(saving); saving = setTimeout(() => VT.store.put('backdrop', back).catch(() => {}), 500); }
async function pickBack(file) {
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 1920 / Math.max(img.width, img.height)), c = VT.makeCanvas(img.width * k, img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    putBack({ data: c.toDataURL('image/jpeg', 0.88), on: true, zoom: 1, x: 0, y: 0, blur: 0 });
    renderBack();
  } catch { app.status('เปิดรูปนี้ไม่ได้ ลองใช้ JPG หรือ PNG', 6000); }
}
function renderBack() {
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (file.files[0]) pickBack(file.files[0]); } }), on = back.on && back.data;
  bgBox.replaceChildren(file, btn(back.data ? 'เปลี่ยนรูปพื้นหลัง' : 'ใส่รูปพื้นหลัง (ห้อง ฉาก)', () => file.click()),
    ...(back.data ? [tick('แสดงรูปพื้นหลัง', back.on, (v) => { putBack({ on: v }); renderBack(); })] : []),
    ...(on ? [range('ขยาย', back.zoom, 1, 4, 0.02, (v) => putBack({ zoom: v })), range('เลื่อน ↔', back.x, -1, 1, 0.01, (v) => putBack({ x: v })), range('เลื่อน ↕', back.y, -1, 1, 0.01, (v) => putBack({ y: v })), range('เบลอ', back.blur, 0, 20, 0.5, (v) => putBack({ blur: v })),
      btn('ลบรูปพื้นหลัง', () => { putBack({ data: null, on: false }); shown = ''; renderBack(); })] : []),
    hint('สีล้วนและพื้นใส (ลายตาราง) เลือกที่แถบใต้ตัวละคร'));
}
VT.backdrop = { get now() { return { ...back }; }, set(v) { putBack(v); if (!back.data) shown = ''; renderBack(); } };
if (!VT.obsPage) VT.store.get('backdrop').then((b) => { if (b) { back = { ...back, ...b }; placeBack(); renderBack(); } }).catch(() => {});

/* ---------- ถ่ายรูป / อัดคลิป ---------- */
const SHAPES = { full: ['ตามจอ', 0], tall: ['แนวตั้ง 9:16', 9 / 16], square: ['จัตุรัส', 1], wide: ['แนวนอน 16:9', 16 / 9] };
const cap = { shape: 'full', clear: false, mic: true, ...keep.get('vtm-cap', {}) };
const guide = $('#capFrame'), capBox = $('#capBox'), capGroup = $('#capGroup');
// กรอบที่จะถ่าย เป็นสัดส่วนของจอตัวละคร
function crop() {
  const c = app.canvas, W = c.clientWidth || 1, H = c.clientHeight || 1, a = SHAPES[cap.shape]?.[1] || W / H, w = Math.min(W, H * a), h = w / a;
  return { x: (W - w) / 2 / W, y: (H - h) / 2 / H, w: w / W, h: h / H, a };
}
function showGuide() {
  const on = (rec || (capGroup.open && capGroup.offsetParent && app.tab === 'live')) && cap.shape !== 'full', r = crop();
  guide.hidden = !on;
  if (on) Object.assign(guide.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' });
}
function compose(g, W, H, r, clear) {
  g.clearRect(0, 0, W, H);
  const SW = W / r.w, SH = H / r.h, ox = -r.x * SW, oy = -r.y * SH, bg = app.model.settings.bg;
  if (!clear) {
    if (bg !== 'transparent') { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
    if (!pic.hidden && pic.naturalWidth) {
      const k = Math.max(SW / pic.naturalWidth, SH / pic.naturalHeight) * back.zoom, w = pic.naturalWidth * k, h = pic.naturalHeight * k;
      if (back.blur) g.filter = `blur(${(back.blur * SW) / (app.canvas.clientWidth || SW)}px)`;
      g.drawImage(pic, ox + SW / 2 + back.x * SW - w / 2, oy + SH / 2 + back.y * SH - h / 2, w, h);
      g.filter = 'none';
    }
  }
  g.drawImage(app.canvas, ox, oy, SW, SH);
  VT.party?.paint(g, ox, oy, SW, SH);
}
async function photo() {
  if (!app.model || app.renderer.lost) return;
  const c = app.canvas, old = [c.width, c.height], r = crop(), k = clamp(2400 / Math.max(...old), 1, 3), v = app.view, big = { scale: v.scale * k, x: v.x * k, y: v.y * k };
  const out = VT.makeCanvas(old[0] * k * r.w, old[1] * k * r.h), g = out.getContext('2d');
  const clear = cap.clear || app.model.settings.bg === 'transparent' && pic.hidden;
  const fine = app.renderer.detail; VT.eco.full = true; app.renderer.detail = 1; // รูปนิ่งใช้ภาพเต็ม แม้อยู่ในโหมดประหยัด
  app.renderer.noScene = cap.clear; // ขอรูปพื้นใส: ไม่วาดฉากแสงทึบ
  c.width = Math.round(old[0] * k); c.height = Math.round(old[1] * k);
  for (let i = 0; i < 20; i++) app.renderer.draw(app.rig, big, null); // ให้รูปละเอียดขึ้นครบทุกชิ้นก่อน
  VT.party?.draw(big);
  compose(g, out.width, out.height, r, clear);
  app.renderer.noScene = VT.eco.full = false; app.renderer.detail = fine;
  [c.width, c.height] = old; app.renderer.draw(app.rig, v, null); VT.party?.draw(v);
  const blob = await new Promise((ok) => out.toBlob(ok, 'image/png'));
  show(blob, `vtuber-${stamp()}.png`, 'image');
}
const stamp = () => new Date().toLocaleString('sv').replace(/[: ]/g, '-');
let rec = null;
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
async function record() {
  if (rec) return rec.stop();
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return app.status('เบราว์เซอร์นี้อัดคลิปไม่ได้ ลองใช้ Chrome หรือ Safari รุ่นใหม่', 7000);
  if (cap.mic && !mic.on) await startMic(true);
  const r = crop(), long = 1280, W = Math.round((r.a >= 1 ? long : long * r.a) / 2) * 2, H = Math.round((r.a >= 1 ? long / r.a : long) / 2) * 2, out = VT.makeCanvas(W, H), g = out.getContext('2d');
  const clear = app.model.settings.bg === 'transparent' && pic.hidden;
  const draw = () => compose(g, W, H, r, clear);
  draw();
  const stream = out.captureStream(30);
  if (cap.mic && mic.on) for (const t of mic.stream.getAudioTracks()) stream.addTrack(t.clone());
  const type = (clear ? TYPES.slice(3) : TYPES).find((t) => MediaRecorder.isTypeSupported(t));
  const m = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 8e6 }), parts = [], from = performance.now();
  m.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const clock = setInterval(() => { const s = Math.floor((performance.now() - from) / 1000); const b = capBox.querySelector('.rec'); if (b) b.textContent = `■ หยุดอัด ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 180) rec?.stop(); }, 250);
  rec = { stop() { if (m.state !== 'inactive') m.stop(); } };
  m.onerror = (e) => { app.status('อัดคลิปไม่สำเร็จ: ' + (e.error?.message || ''), 7000); rec?.stop(); };
  m.onstop = () => {
    clearInterval(clock); app.hooks.frame.delete(draw); stream.getTracks().forEach((t) => t.stop()); rec = null; renderCap();
    const mime = (m.mimeType || 'video/webm').split(';')[0];
    if (parts.length) show(new Blob(parts, { type: mime }), `vtuber-${stamp()}.${mime.includes('mp4') ? 'mp4' : 'webm'}`, 'video');
  };
  app.hooks.frame.add(draw);
  m.start(500);
  renderCap();
}
const sheet = $('#capShow');
function show(blob, name, kind) {
  const url = URL.createObjectURL(blob), close = () => { sheet.hidden = true; sheet.replaceChildren(); URL.revokeObjectURL(url); };
  const view = kind === 'video' ? el('video', { src: url, controls: true, loop: true, autoplay: true, playsInline: true }) : el('img', { src: url, alt: 'ภาพที่ถ่าย' });
  const file = new File([blob], name, { type: blob.type }), share = navigator.canShare?.({ files: [file] });
  sheet.replaceChildren(el('div', { className: 'box' }, el('h2', { textContent: kind === 'video' ? 'คลิปที่อัด' : 'รูปที่ถ่าย' }), view,
    el('div', { className: 'row' }, btn('บันทึก', () => VT.saveFile(name, blob), 'primary'), ...(share ? [btn('แชร์', () => navigator.share({ files: [file] }).catch(() => {}), '')] : []), btn('ปิด', close, '')),
    hint(`${name.split('.').pop().toUpperCase()} · ${(blob.size / 1e6).toFixed(1)} MB` + (name.endsWith('webm') ? ' · ถ้าแอปอื่นเปิดไฟล์ WEBM ไม่ได้ ลองอัดใน Chrome รุ่นใหม่หรือ Safari จะได้ MP4' : ''))));
  sheet.hidden = false;
  sheet.onclick = (e) => { if (e.target === sheet) close(); };
  sheet.querySelector('button').focus({ preventScroll: true });
}
sheet.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') [...sheet.querySelectorAll('button')].at(-1).click(); });
function renderCap() {
  const save = (v) => { Object.assign(cap, v); keep.set('vtm-cap', cap); renderCap(); };
  capBox.replaceChildren(
    el('div', { className: 'chips' }, ...Object.entries(SHAPES).map(([k, [t]]) => el('button', { type: 'button', textContent: t, disabled: !!rec, className: cap.shape === k ? 'on' : '', onclick: () => save({ shape: k }) }))),
    btn('ถ่ายรูป (PNG)', photo), tick('รูปพื้นใส ไม่เอาพื้นหลัง', cap.clear, (v) => save({ clear: v })),
    btn(rec ? '■ หยุดอัด 0:00' : '● อัดคลิป', record, 'wide rec' + (rec ? ' primary' : '')), tick('อัดเสียงไมค์ด้วย', cap.mic, (v) => save({ mic: v })),
    hint('อัดได้ครั้งละไม่เกิน 3 นาที ระหว่างอัดอย่าสลับไปแท็บอื่น ภาพจะหยุด'));
  showGuide();
}
capGroup.addEventListener('toggle', showGuide); window.addEventListener('vt-seg', showGuide);
window.addEventListener('resize', showGuide);
$('#tabs').addEventListener('click', showGuide);

(VT.extras ||= []).push(renderTongue);
renderTongue(); renderMic(); renderBack(); renderCap();
if (!VT.obsPage) VT.tongueCam.mount();
})();
