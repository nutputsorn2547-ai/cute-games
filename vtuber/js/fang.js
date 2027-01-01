'use strict';
// เขี้ยวเล็กที่ปาก: สามเหลี่ยมคว่ำเกาะริมฝีปากบน ใช้ได้กับปากทุกแบบ หรือใช้รูปเขี้ยวที่ผู้ใช้วาดเอง (ชนิด fang)
(() => {
const VT = window.VT, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// pts = มุมซ้ายบน มุมขวาบน ปลายล่าง (หน่วย = ขนาดเขี้ยว · ค่าของข้างขวาจอ อีกข้างกลับด้าน) · t = อยู่ตรงไหนของปาก 0 กลาง 1 มุม
VT.FANG = { on: false, side: 'R', pts: [[-0.5, 0], [0.5, 0], [0.08, 1.05]], size: 0.72, t: 0.5, y: 0, round: 0.35, color: '#ffffff', line: '', edge: false, shade: 0.5, thick: 0.75, only: false };
VT.fangOf = (s) => ({ ...VT.FANG, ...s.fang });
const PX = 220, hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
function frameOf(c) { const pad = 0.2 + 0.09 * c.thick, X = c.pts.map((p) => p[0]), Y = c.pts.map((p) => p[1]); return { x0: Math.min(...X) - pad, y0: Math.min(...Y) - pad, x1: Math.max(...X) + pad, y1: Math.max(...Y) + pad }; }
function draw(canvas, c, line, flip) {
  const g = canvas.getContext('2d'), F = frameOf(c), kx = PX / (F.x1 - F.x0), ky = PX / (F.y1 - F.y0), k = (kx + ky) / 2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, PX, PX);
  // วาดในพิกัดของเขี้ยว แล้วให้ผืนภาพยืดกลับเป็นสัดส่วนจริงบนตัวละคร
  g.setTransform(flip ? -kx : kx, 0, 0, ky, flip ? PX + F.x0 * kx : -F.x0 * kx, -F.y0 * ky);
  const [a, b, t] = c.pts, far = (p, q, d) => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, e = Math.min(0.5, d / n); return [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e]; };
  const r = c.round * 0.62, t1 = far(t, b, r), t2 = far(t, a, r), p = new Path2D();
  // ด้านข้างป่องนิด ๆ ให้ดูนุ่ม ปลายมนตามที่ตั้ง
  const puff = (p0, p1, s) => { const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, dx = p1[0] - p0[0], dy = p1[1] - p0[1]; return [mx + dy * 0.1 * s * (0.3 + c.round), my - dx * 0.1 * s * (0.3 + c.round)]; };
  const turn = Math.sign((b[0] - a[0]) * (t[1] - a[1]) - (b[1] - a[1]) * (t[0] - a[0])) || 1;
  p.moveTo(...a); p.lineTo(...b); p.quadraticCurveTo(...puff(b, t1, turn), ...t1); p.quadraticCurveTo(...t, ...t2); p.quadraticCurveTo(...puff(t2, a, turn), ...a); p.closePath();
  g.translate(0, 0.05); // พ้นเส้นปาก เส้นจะได้ไม่ขาด
  // ด้านบนไม่มีเงาและไม่มีเส้น จางหายเข้ากับผิว · ไล่จากขอบบน (0) ไปปลายเขี้ยว (1)
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ex = b[0] - a[0], ey = b[1] - a[1], e2 = ex * ex + ey * ey || 1, hit = ((t[0] - m[0]) * ex + (t[1] - m[1]) * ey) / e2, foot = [m[0] + ex * hit, m[1] + ey * hit];
  const fade = (from, to, col) => { const q = g.createLinearGradient(...foot, ...t), n = parseInt(col.slice(1), 16), C = (o) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${o})`; for (let n = 0; n <= 6; n++) q.addColorStop(from + (to - from) * n / 6, C(smooth(n / 6))); return q; };
  const mask = (from, to) => { g.save(); g.globalCompositeOperation = 'destination-in'; g.fillStyle = fade(from, to, '#000000'); g.fillRect(F.x0 - 1, F.y0 - 1, F.x1 - F.x0 + 2, F.y1 - F.y0 + 2); g.restore(); };
  if (!c.edge && c.shade > 0.01) { g.save(); g.globalAlpha = c.shade; g.shadowColor = '#8a4a58'; g.shadowBlur = 0.15 * k; g.shadowOffsetY = 0.045 * k; g.fillStyle = '#8a4a58'; g.fill(p); g.restore(); mask(0.2, 0.75); }
  g.fillStyle = c.color; g.fill(p);
  if (c.edge && c.thick > 0.02) {
    const o = new Path2D(); o.moveTo(...b); o.quadraticCurveTo(...puff(b, t1, turn), ...t1); o.quadraticCurveTo(...t, ...t2); o.quadraticCurveTo(...puff(t2, a, turn), ...a);
    g.strokeStyle = fade(0.12, 0.5, line); g.lineWidth = 0.13 * c.thick; g.lineJoin = g.lineCap = 'round'; g.stroke(o);
  }
  mask(0, 0.3);
  return k;
}
const dark = (layer) => VT.memo(layer, 'dark', () => {
  const d = layer.canvas.getContext('2d').getImageData(0, 0, layer.canvas.width, layer.canvas.height).data, list = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 170) list.push([d[i] + d[i + 1] + d[i + 2], i]);
  if (!list.length) return null;
  list.sort((a, b) => a[0] - b[0]); const n = Math.max(1, Math.floor(list.length * 0.2)), c = [0, 0, 0];
  for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) c[j] += d[list[k][1] + j] / n;
  return hex(c);
});

Object.assign(VT.Rig.prototype, {
  prepareFang() {
    this.fangs = [];
    const c = VT.fangOf(this.model.settings), own = this.items.filter((it) => it.layer.part === 'fang' && it.layer.visible), H = this.head;
    const shut = this.items.find((it) => /^mouth_(smile|frown)_closed$|^mouth_grin$/.test(it.layer.part) && it.layer.visible) || this.items.find((it) => /^mouth_/.test(it.layer.part) && it.layer.visible);
    const M = this.mouthSet, up = M && !M.ready && this.items.find((it) => it.shape && ['mp_line_upper', 'mp_lip_upper'].includes(it.layer.part));
    const box = shut && VT.boundsOf([shut.layer]), cx = M ? M.cx : box ? box.x + box.w / 2 : H.cx, half = M ? M.W : box ? box.w / 2 : H.rx * 0.2;
    this.fangUnit = clamp(half * 0.44, H.rx * 0.03, H.rx * 0.12);
    const restY = (x) => (up ? up.shape[up.layer.part === 'mp_line_upper' ? 'mid' : 'bottom'](x) : M ? M.cy : shut ? VT.mouthProfile(shut.layer).mid(x) : H.cy + H.ry * 0.5);
    for (const it of own) { const x = (it.mesh.x0 + it.mesh.x1) / 2; it.fang = { t: clamp((x - cx) / half, -1, 1), x, y: restY(x) }; this.fangs.push(it); }
    const ink = this.items.find((it) => it.layer.visible && ['mp_line_upper', 'mouth_smile_closed', 'mouth_frown_closed', 'mp_line_lower', 'mp_corner'].includes(it.layer.part) && !it.virtual);
    this.fangLine = (M?.ready && this.model.settings.ready?.line) || (ink && dark(ink.layer)) || '#5a3238';
    if (c.on && !own.length) for (const s of c.side === 'both' ? ['L', 'R'] : [c.side]) {
      const canvas = VT.layerCanvas(PX, PX), U = this.fangUnit, sign = s === 'L' ? -1 : 1;
      const layer = { id: s === 'L' ? -331 : -330, name: '', part: 'fang', canvas, x: cx + sign * half * 0.5 - U, y: H.cy, w: U * 2, h: U * 2, dx: 0, dy: 0, scale: 1, depthAdj: 0, opacity: 1, visible: true, version: 1, live: true };
      this.fangs.push({ layer, def: VT.PARTS.fang, mesh: VT.buildMesh(layer), side: s, alpha: 0, virtual: true, fang: { made: true, sign, drawn: '' } });
    }
    for (const it of this.fangs) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
    // อยู่หน้าปากและลิ้น แต่ยังอยู่หลังผม
    let at = this.items.reduce((n, it, i) => (it.def.group === 'mouth' ? i + 1 : n), 0);
    if (!at) at = this.items.map((it) => it.layer.part).lastIndexOf('face') + 1 || this.items.length;
    this.items.splice(at, 0, ...this.fangs);
  },

  // จุดบนริมฝีปากบน ณ ตำแหน่ง t (-1 … 1) ของท่าปากตอนนี้ และความเอียงตรงนั้น
  lipAt(t, mouth) {
    const M = this.mouthSet; let f;
    if (this.readyItem && this.ready) { const L = this.ready, c = Math.cos(L.r || 0), q = Math.sin(L.r || 0), my = L.mid[1]; f = (u) => { const x = u * L.w, y = L.upper(u) - my; return [M.cx + (L.ox + x * c - y * q) * M.W, M.cy + (L.oy + my + x * q + y * c) * M.W]; }; }
    else if (M && this.lips) { const L = this.lips; f = (u) => [L.cx + u * L.w, L.upper(u)]; }
    else {
      const it = this.items.find((o) => o.layer.part === mouth && o.layer.visible), b = this.mouthNow || it?.mesh;
      if (!it || !b) { const H = this.head; f = (u) => [H.cx + u * H.rx * 0.2, H.cy + H.ry * 0.5]; }
      else {
        const s = VT.mouthProfile, pr = VT.memoLast(it.layer, 'lip', VT.layerSig(it.layer), () => s(it.layer)), edge = /closed/.test(mouth) ? pr.mid : pr.top, B = pr.box;
        f = (u) => { const v = (u + 1) / 2; return [lerp(b.x0, b.x1, v), lerp(b.y0, b.y1, clamp((edge(B.x + v * B.w) - B.y) / (B.h || 1), 0, 1))]; };
      }
    }
    const e = 0.06, [x, y] = f(t), p = f(clamp(t - e, -1, 1)), q = f(clamp(t + e, -1, 1));
    return { x, y, a: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  },

  shapeFang(item, mouth, p) {
    const F = item.fang, P = item.mesh.pos, c = VT.fangOf(this.model.settings);
    if (!F) { item.alpha = 0; return; }
    if (this.rawMouth) { item.alpha = item.virtual ? 0 : 1; return; }
    item.alpha = c.only ? smooth(p.mouthOpen / 0.14) : 1;
    if (!F.made) {
      const L = this.lipAt(F.t, mouth), k = Math.cos(L.a * 0.5), q = Math.sin(L.a * 0.5);
      for (let i = 0; i < P.length; i += 2) { const x = P[i] - F.x, y = P[i + 1] - F.y; P[i] = L.x + x * k - y * q; P[i + 1] = L.y + x * q + y * k; }
      return;
    }
    const line = c.line || this.fangLine, key = JSON.stringify([c.pts, c.round, c.color, line, c.thick, c.edge, c.shade]);
    if (F.drawn !== key) { F.drawn = key; draw(item.layer.canvas, c, line, F.sign < 0); item.layer.version++; }
    const L = this.lipAt(c.t * F.sign, mouth), U = this.fangUnit * c.size, B = frameOf(c), uv = item.mesh.uv, a = L.a * 0.5, k = Math.cos(a), q = Math.sin(a);
    for (let i = 0; i < P.length; i += 2) {
      const u = F.sign < 0 ? 1 - uv[i] : uv[i], x = lerp(B.x0, B.x1, u) * U * F.sign, y = (lerp(B.y0, B.y1, uv[i + 1]) + c.y) * U;
      P[i] = L.x + x * k - y * q; P[i + 1] = L.y + x * q + y * k;
    }
  },
});
VT.fangFrame = frameOf;
})();
