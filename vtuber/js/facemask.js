'use strict';
// หน้ากากเทียบสีหน้า: วาดหน้ากลาง ๆ จากค่าที่จับได้เท่านั้น ไม่ใช้ภาพหรือรูปหน้าจริงของผู้ใช้
(() => {
const VT = window.VT;
const box = document.querySelector('#mask'), canvas = box.querySelector('canvas'), label = box.querySelector('span');
const g = canvas.getContext('2d');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const REST = { yaw: 0, pitch: 0, roll: 0, posX: 0, posY: 0, eyeL: 1, eyeR: 1, smile: 0, mouthOpen: 0, mouthForm: 0.1, mouthO: 0, mouthTilt: 0, grin: 0, gazeX: 0, gazeY: 0, browL: 0, browR: 0, angry: 0, sad: 0, seen: 0 };
const cur = { ...REST };
let expanded = false;

/* ---------- รูปทรงหน้ากาก (x ขวา, y ขึ้น, z เข้าหาจอ) ---------- */
const ROWS = [[-1.15, 0.24], [-0.95, 0.46], [-0.65, 0.68], [-0.3, 0.83], [0.05, 0.9], [0.4, 0.92], [0.72, 0.86], [1, 0.66], [1.14, 0.42]];
const COLS = 10, ARC = 1.3;
function width(y) {
  for (let i = 1; i < ROWS.length; i++) if (y <= ROWS[i][0]) {
    const [y0, w0] = ROWS[i - 1], [y1, w1] = ROWS[i];
    return w0 + (w1 - w0) * clamp((y - y0) / (y1 - y0), 0, 1);
  }
  return ROWS.at(-1)[1];
}
function depth(x, y) {
  const s = clamp(x / width(y), -1, 1) * Math.sin(ARC);
  return 0.72 * Math.sqrt(1 - s * s) * (1 - 0.2 * y * y) + 0.24 * Math.exp(-((x / 0.13) ** 2) - ((y + 0.14) / 0.2) ** 2);
}

function draw() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
  if (!W || !H) return;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = cur, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const jaw = c.mouthOpen * 0.2;
  const turn = (x, y, z) => {
    const y1 = y * cp + z * sp, z1 = z * cp - y * sp;
    return [x * cy + z1 * sy, y1, z1 * cy - x * sy];
  };
  const flat = ([x, y, z]) => { const k = 4.5 / (4.5 - z); return [x * k, -y * k]; };
  const on = (x, y, lift = 0.015) => flat(turn(x, y, depth(x, y) + lift));
  const S = Math.min(W / 2.55, H / 2.95);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  g.translate(W / 2 + c.posX * W * 0.06, H * 0.49 - c.posY * H * 0.04);
  g.rotate(c.roll);
  g.scale(S, S);
  g.globalAlpha = 0.35 + 0.65 * c.seen;
  g.lineJoin = g.lineCap = 'round';
  const path = (pts, close) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (close) g.closePath(); };

  // ผิวหน้าแบบเหลี่ยม ลงเงาตามทิศที่หัน
  const grid = ROWS.map(([y, w]) => Array.from({ length: COLS + 1 }, (_, i) => {
    const x = (w * Math.sin((i / COLS * 2 - 1) * ARC)) / Math.sin(ARC);
    return turn(x, y - jaw * clamp((-0.4 - y) / 0.4, 0, 1), depth(x, y));
  }));
  const faces = [];
  for (let r = 0; r < ROWS.length - 1; r++) for (let i = 0; i < COLS; i++) {
    const q = [grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i]];
    const a = q[2].map((v, k) => v - q[0][k]), b = q[3].map((v, k) => v - q[1][k]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    if (n[2] <= 0) continue;
    const len = Math.hypot(...n), light = clamp((n[0] * -0.25 + n[1] * 0.45 + n[2] * 0.86) / len, 0, 1);
    faces.push({ q, light, z: q[0][2] + q[1][2] + q[2][2] + q[3][2] });
  }
  faces.sort((p, q) => p.z - q.z);
  g.lineWidth = 0.012;
  for (const f of faces) {
    const k = 0.42 + 0.58 * f.light;
    path(f.q.map(flat), true);
    g.fillStyle = `rgb(${255 * k | 0},${226 * k | 0},${200 * k | 0})`;
    g.fill();
    g.strokeStyle = '#b8500f66';
    g.stroke();
  }

  const INK = '#3a2316';
  // แก้มแดงเมื่อยิ้ม
  if (c.smile > 0.05) for (const s of [-1, 1]) {
    path(Array.from({ length: 16 }, (_, i) => on(s * 0.52 + Math.cos(i * Math.PI / 8) * 0.15, -0.16 + Math.sin(i * Math.PI / 8) * 0.08)), true);
    g.fillStyle = `rgba(240,95,80,${0.45 * c.smile})`;
    g.fill();
  }
  for (const [s, open, brow] of [[-1, c.eyeL, c.browL], [1, c.eyeR, c.browR]]) {
    const ex = s * 0.38, ey = 0.17, hw = 0.21, T = Array.from({ length: 13 }, (_, i) => i / 6 - 1);
    const arc = 1 - Math.min(1, open);
    // เปลือกตาบนเลื่อนลงมาหาเปลือกตาล่าง ตายิ้มดันเปลือกตาล่างขึ้น
    const low = (t) => (-0.12 + 0.13 * c.smile) * (1 - t * t);
    const up = (t) => { const o = 0.16 * (1 - t * t); return o + (Math.max(low(t), -0.1 * (1 - t * t)) - o) * arc; };
    const top = T.map((t) => on(ex + t * hw, ey + up(t)));
    if (up(0) - low(0) > 0.035) {
      const bottom = T.map((t) => on(ex + t * hw, ey + Math.min(low(t), up(t)))).reverse();
      g.save();
      path([...top, ...bottom], true);
      g.fillStyle = '#fff';
      g.fill();
      g.clip();
      const ix = ex + c.gazeX * 0.09, iy = ey + 0.015 - c.gazeY * 0.06;
      for (const [r, color] of [[0.115, '#b8500f'], [0.055, INK]]) {
        path(Array.from({ length: 20 }, (_, i) => on(ix + Math.cos(i * Math.PI / 10) * r, iy + Math.sin(i * Math.PI / 10) * r)), true);
        g.fillStyle = color;
        g.fill();
      }
      g.restore();
    }
    g.strokeStyle = INK;
    g.lineWidth = 0.055;
    path(top);
    g.stroke();
    // คิ้ว: โมโหหัวคิ้วกดลง เศร้าหัวคิ้วยกขึ้น
    g.lineWidth = 0.075;
    path(T.map((t) => {
      const inner = (1 - s * t) / 2;
      return on(ex + t * 0.22, 0.47 + brow * 0.13 + 0.05 * (1 - t * t) + (c.sad * 0.15 - c.angry * 0.17) * (inner - 0.3));
    }));
    g.stroke();
  }

  // ปาก
  const mw = (0.25 + 0.07 * c.smile + 0.05 * c.grin) * (1 - 0.5 * c.mouthO), open = Math.max(c.mouthOpen, c.mouthO * 0.35);
  const T = Array.from({ length: 17 }, (_, i) => i / 8 - 1), my = -0.52, form = c.mouthForm * (1 - c.mouthO);
  const lip = (t) => my + form * 0.13 * (t * t - 0.4) + open * 0.05 * (1 - t * t) + c.mouthTilt * (0.05 * t + 0.09 * Math.max(0, t * Math.sign(c.mouthTilt)) ** 2 * Math.sign(c.mouthTilt));
  const top = T.map((t) => on(t * mw, lip(t)));
  const drop = Math.max(open * 0.36, c.grin * 0.12);
  g.strokeStyle = INK;
  g.lineWidth = 0.05;
  if (drop > 0.025) {
    const bottom = T.map((t) => on(t * mw, lip(t) - drop * Math.sqrt(1 - t * t))).reverse();
    path([...top, ...bottom], true);
    g.fillStyle = c.grin > 0.5 ? '#fff' : '#8f2f2a';
    g.fill();
  } else path(top);
  g.stroke();
}

function describe(p) {
  const out = [];
  if (p.angry > 0.4) out.push('โมโห');
  else if (p.sad > 0.4) out.push('เศร้า');
  else if (p.smileL > 0.4) out.push('ยิ้ม');
  if (Math.abs(p.mouthTilt) > 0.4) out.push(p.mouthTilt < 0 ? 'ยิ้มมุมซ้าย' : 'ยิ้มมุมขวา');
  if (p.eyeL < 0.3 && p.eyeR < 0.3) out.push('หลับตา');
  else if (p.eyeL < 0.3) out.push('ขยิบซ้าย');
  else if (p.eyeR < 0.3) out.push('ขยิบขวา');
  if (p.mouthO > 0.5) out.push('ปากโอ');
  else if (p.mouthOpen > 0.3) out.push('อ้าปาก');
  if ((p.browL + p.browR) / 2 > 0.4) out.push('เลิกคิ้ว');
  return out.join(' · ') || 'ปกติ';
}

VT.faceMask = {
  show(active, open) {
    if (box.hidden && active) Object.assign(cur, REST);
    expanded = open;
    box.hidden = !active;
    box.classList.toggle('open', open);
    box.setAttribute('aria-expanded', open);
    box.title = open ? 'กดเพื่อย่อหน้ากาก' : 'ดูหน้ากากเทียบสีหน้า';
  },
  // p = ค่าสีหน้าที่จับได้ (null = ไม่เจอหน้า)
  update(p, raw, neutral, dt, ready) {
    if (box.hidden || !expanded) return;
    const to = { ...REST };
    if (p) {
      for (const k of Object.keys(REST)) if (k in p) to[k] = p[k];
      // มุมหันจริง ไม่คูณความไว จะได้เทียบกับหน้าตัวเองได้ตรง ส่วนซ้าย-ขวาใช้ทิศเดียวกับโมเดล
      const dir = document.querySelector('#mirror').checked ? 1 : -1;
      to.yaw = clamp((raw.yaw - neutral.yaw) * dir, -1.1, 1.1);
      to.pitch = clamp(raw.pitch - neutral.pitch, -0.8, 0.8);
      to.roll = clamp((raw.roll - neutral.roll) * dir, -0.9, 0.9);
      to.smile = p.smileL;
      to.seen = 1;
    }
    for (const k of Object.keys(cur)) cur[k] += (to[k] - cur[k]) * (1 - Math.exp(-dt * (/^(eye|mouthOpen)/.test(k) ? 40 : 16)));
    const text = p ? describe(p) : ready ? 'ไม่เจอใบหน้า' : 'กำลังเปิดกล้อง…';
    if (label.textContent !== text) label.textContent = text;
    draw();
  },
};
})();
