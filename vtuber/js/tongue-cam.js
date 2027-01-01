'use strict';
// จับการแลบลิ้นจากกล้อง: ตัวจับหน้าไม่มีค่าลิ้น จึงอ่านสีใต้ริมฝีปากบนลงไปถึงคาง เทียบกับสีแก้ม
// แล้วเรียนจากสามท่าของผู้ใช้ (หุบปาก อ้าปาก แลบลิ้น) · ภาพอยู่ในเครื่อง ส่งต่อเฉพาะตัวเลข
(() => {
const VT = window.VT, W = 36, H = 36, ROWS = 5;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// ค่าที่อ่านได้ต่อเฟรม: ความแดงและความสว่างของแต่ละแถบเทียบแก้ม กับแนวซ้าย-ขวาของส่วนที่แดง
VT.TONGUE_KEYS = [...Array.from({ length: ROWS }, (_, i) => 'tr' + i), ...Array.from({ length: ROWS }, (_, i) => 'tl' + i), 'tongueAt'];
const USE = [...VT.TONGUE_KEYS.slice(0, -1), 'jaw', 'lip'];
const red = (r, g) => Math.log((r + 14) / (g + 14)), lum = (r, g, b) => Math.log(0.3 * r + 0.59 * g + 0.11 * b + 14);
let pad = null;
const cam = (VT.tongueCam = {
  want: false,
  // video + จุดบนใบหน้า → ตัวเลข (ใส่เพิ่มใน raw)
  read(video, marks) {
    const vw = video.videoWidth || video.width, vh = video.videoHeight || video.height, at = (i) => ({ x: marks[i].x * vw, y: marks[i].y * vh });
    const a = at(33), b = at(263), lip = at(13), E = Math.hypot(b.x - a.x, b.y - a.y), turn = Math.atan2(b.y - a.y, b.x - a.x);
    if (!(E > 24)) return null; // หน้าเล็กเกินไป สีเชื่อไม่ได้
    if (!pad) { pad = document.createElement('canvas'); pad.width = W + 4; pad.height = H; }
    const g = pad.getContext('2d', { willReadFrequently: true });
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W + 4, H);
    // แปะเฉพาะช่องปากถึงคาง หมุนให้ตั้งตรง กว้าง 0.8 สูง 0.75 ของระยะหางตา
    const kx = W / (E * 0.8), ky = H / (E * 0.75);
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    g.translate(W / 2, 0); g.scale(kx, ky); g.rotate(-turn); g.translate(-lip.x, -lip.y); g.drawImage(video, 0, 0, vw, vh); g.restore();
    const s = E * 0.1;
    [205, 425].forEach((i, n) => { const c = at(i); g.drawImage(video, c.x - s / 2, c.y - s / 2, s, s, W, n * 8, 4, 4); });
    const d = g.getImageData(0, 0, W + 4, H).data, px = (x, y) => (y * (W + 4) + x) * 4;
    let skinR = 0, skinL = 0;
    for (const top of [0, 8]) for (let y = 0; y < 4; y++) for (let x = W; x < W + 4; x++) { const i = px(x, top + y); skinR += red(d[i], d[i + 1]) / 32; skinL += lum(d[i], d[i + 1], d[i + 2]) / 32; }
    const out = {};
    let sum = 0, side = 0;
    for (let r = 0; r < ROWS; r++) {
      const y0 = Math.round((r * H) / ROWS), y1 = Math.round(((r + 1) * H) / ROWS);
      let R = 0, L = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = 2; x < W - 2; x++) {
        const i = px(x, y), k = red(d[i], d[i + 1]) - skinR, u = (x + 0.5) / W - 0.5;
        if (Math.abs(u) < 0.15) { R += k; L += lum(d[i], d[i + 1], d[i + 2]) - skinL; n++; }
        if (r >= 2) { const m = Math.max(0, k - 0.12); sum += m; side += m * u; }
      }
      out['tr' + r] = R / n; out['tl' + r] = clamp(L / n, -2.5, 2);
    }
    out.tongueAt = sum > 1 ? clamp(side / sum / 0.16, -1.5, 1.5) : 0;
    return out;
  },
  USE,
});

/* ---------- เรียนจากสามท่า ---------- */
const vec = (r) => USE.map((k) => r[k] || 0);
const mean = (L) => L[0].map((_, i) => L.reduce((n, v) => n + v[i], 0) / L.length);
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// หาทิศที่แยก "แลบลิ้น" ออกจากทุกระยะระหว่างหุบปากกับอ้าปาก
cam.learn = (rest, open, out) => {
  const a = rest.map(vec), b = open.map(vec), c = out.map(vec), A = mean(a), B = mean(b), C = mean(c);
  const no = [...a, ...b, ...a.map((v, i) => { const t = (i + 0.5) / a.length; return v.map((x, k) => x + (B[k] - A[k]) * t); })], N = mean(no), n = USE.length;
  const S = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => no.reduce((m, v) => m + (v[i] - N[i]) * (v[j] - N[j]), 0) / no.length + c.reduce((m, v) => m + (v[i] - C[i]) * (v[j] - C[j]), 0) / c.length + (i === j ? 0.0025 : 0)));
  const w = solve(S, C.map((v, i) => v - N[i])), dot = (v) => v.reduce((m, x, i) => m + x * w[i], 0), lo = dot(N), k = 1 / (dot(C) - lo);
  const score = (v) => (dot(v) - lo) * k, q = (L, t) => L.map(score).sort((x, y) => x - y)[Math.round((L.length - 1) * t)];
  const top = q(no, 0.95), low = q(c, 0.1), far = Math.max(...[A, B].map((m) => Math.hypot(...m.map((x, i) => x - C[i])))), near = Math.min(...[A, B].map((m) => Math.hypot(...m.map((x, i) => (i < ROWS * 2 ? x - C[i] : 0)))));
  const area = (m) => m.slice(1, ROWS).reduce((x, y) => x + y, 0), jaw = clamp((C[n - 2] - A[n - 2]) / Math.max(0.05, B[n - 2] - A[n - 2]), 0, 1), more = area(C) - area(A) - (area(B) - area(A)) * jaw; // ต้องเห็นสีแดงกว้างกว่าปากที่อ้าเท่ากันแต่ไม่แลบลิ้น
  const at = out.map((r) => r.tongueAt || 0).sort((x, y) => x - y)[out.length >> 1];
  return { more, ok: more > 0.2 && Number.isFinite(k) && far > 0 && near > 0.12 && low - top > 0.3, fit: { w, lo, k, cut: (top + low) / 2, at } };
};
cam.score = (fit, r) => ('tr0' in r ? (vec(r).reduce((m, x, i) => m + x * fit.w[i], 0) - fit.lo) * fit.k : 0);

/* ---------- หน้าจอและการใช้ ---------- */
cam.mount = () => {
  const app = VT.app, el = app.el, { btn, hint, range, tick, keep } = VT.ui, box = document.querySelector('#tongueCamBox');
  const pref = { on: false, sens: 0, fit: null, ...keep.get('vtm-tongue-cam', {}) };
  const save = (v) => { Object.assign(pref, v); keep.set('vtm-tongue-cam', pref); cam.want = pref.on || busy; };
  let busy = false, meter = null, out = 0, held = false, side = 0, seenRaw = null, hits = 0, now = 0;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), { beep } = VT.faceCalib;
  async function pose(text) {
    for (let n = 3; n > 0; n--) { app.status(`${text} … ${n}`, 0); await wait(1000); }
    beep(1); app.status(`${text} ค้างไว้`, 0);
    const got = [], end = performance.now() + 2000;
    let last = null, any = false;
    while (performance.now() < end) { const r = app.faceRaw(); if (r && r !== last) { last = r; any = true; if (Number.isFinite(r.tr0) && r.tongueOk !== 0) got.push(r); } await wait(25); }
    beep(2);
    if (got.length < 10) throw new Error(any ? 'กล้องเห็นปากไม่ชัด ขยับหน้าเข้าใกล้กล้องอีกนิด แล้วลองใหม่ (ถ้าใช้มือถือเป็นกล้อง รีเฟรชหน้าบนมือถือด้วย)' : 'กล้องยังไม่เจอใบหน้า ลองใหม่อีกครั้ง');
    return got;
  }
  async function teach() {
    if (busy) return;
    if (!app.faceRaw()) return app.status('เปิดกล้องหรือเชื่อมมือถือก่อน แล้วให้กล้องเห็นใบหน้า', 5000);
    busy = true; cam.want = true; render(); beep(0);
    try {
      const rest = await pose('หุบปากเฉย ๆ'), open = await pose('อ้าปากกว้าง เก็บลิ้นไว้ข้างใน'), stick = await pose('แลบลิ้นยาว ๆ ตรงลงมา');
      const { ok, fit } = cam.learn(rest, open, stick);
      if (!ok) throw new Error('กล้องแยกลิ้นกับปากไม่ออก ลองเพิ่มแสงที่หน้า เข้าใกล้กล้องอีกนิด แล้วแลบลิ้นให้ยาวขึ้น');
      busy = false; save({ fit, on: true });
      app.status('ตั้งค่าลิ้นแล้ว ลองแลบลิ้นดูได้เลย', 6000);
    } catch (err) { app.status(err.message, 9000); }
    busy = false; save({}); render();
  }
  function render() {
    meter = el('meter', { min: 0, max: 1 });
    const go = btn(busy ? 'กำลังตั้งค่า ทำตามข้อความบนภาพ' : pref.fit ? 'ตั้งค่าลิ้นใหม่ (3 ท่า)' : 'ตั้งค่าลิ้นกับกล้อง (3 ท่า)', teach, 'wide' + (pref.fit ? '' : ' primary'));
    go.disabled = busy;
    box.replaceChildren(el('p', { className: 'lead', textContent: 'แลบลิ้นตามกล้อง' }), go,
      ...(pref.fit ? [tick('แลบลิ้นตามกล้อง', pref.on, (v) => save({ on: v })), range('จับยาก–จับง่าย', pref.sens, -1, 1, 0.05, (v) => save({ sens: v })), el('label', { className: 'slider' }, el('span', { textContent: 'เห็นลิ้น' }), meter)] : []),
      hint(pref.fit ? 'ย้ายที่นั่งหรือเปลี่ยนไฟแล้วจับเพี้ยน ให้ตั้งค่าใหม่ · กล้องจับแลบ เก็บ และซ้าย–ขวา ส่วนห่อ ม้วน กลิ้ง ใช้ท่าที่เลือกด้านบน' : 'เปิดกล้องก่อน แล้วทำตาม 3 ท่า: หุบปาก อ้าปาก แลบลิ้น ใช้เวลาราว 15 วินาที ภาพไม่ถูกส่งออกจากเครื่อง'));
  }
  app.hooks.target.add((t, source, dt) => {
    const r = pref.on && pref.fit && !busy ? source?.raw && app.faceRaw() : null;
    if (r && r !== seenRaw) {
      seenRaw = r;
      if ('tr0' in r && r.tongueOk !== 0 && Math.abs(r.yaw) < 0.6) {
        now = cam.score(pref.fit, r);
        const cut = pref.fit.cut - pref.sens * 0.25, yes = now > cut + (held ? -0.12 : 0.06);
        hits = yes === held ? 0 : hits + 1; // ต้องเห็นติดกันสองภาพ กันกะพริบ
        if (hits >= 2) { held = yes; hits = 0; }
        if (held) side += (clamp(-(r.tongueAt - pref.fit.at) * 1.3, -1, 1) - side) * 0.35;
      }
    }
    if (!r) { held = false; now = 0; }
    if (meter?.isConnected) meter.value = clamp(now, 0, 1);
    out += ((held ? 1 : 0) - out) * (1 - Math.exp(-dt * 22));
    if (!held) side *= Math.exp(-dt * 6);
    if (out < 0.02) return;
    const c = VT.tongueOf(app.model.settings), mirror = document.querySelector('#mirror').checked ? 1 : -1;
    Object.assign(t, { tongue: Math.max(t.tongue, out), tongueX: clamp(c.x + side * mirror, -1, 1), tongueWag: c.wag, tongueRoll: c.roll, tongueCurl: c.curl, tongueTwist: c.twist });
  });
  save({}); render();
};
})();
