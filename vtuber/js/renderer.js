'use strict';
// วาด mesh ด้วย WebGL; เลเยอร์ที่เลือกครอบตัดจะถูกตัดตามความทึบของเลเยอร์ฐาน
(() => {
const VT = window.VT;
const VS = `attribute vec2 p; attribute vec2 t; uniform vec4 view; varying vec2 v;
void main(){ v=t; gl_Position=vec4(p.x*view.x+view.z, p.y*view.y+view.w, 0.0, 1.0); }`;
// โหมดผสม (สูตรตามมาตรฐาน compositing) ต้องอ่านภาพด้านหลังจากสำเนาเฟรม
const FS = `#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec2 v; uniform sampler2D s; uniform float alpha; uniform float cut; uniform float glow; uniform vec3 tint;
uniform int mode; uniform sampler2D back; uniform vec2 size;
// ขอบภาพที่ถูกตัดชิดลายเส้น: ไล่จางหนึ่งพิกเซลจอ ไม่เป็นขั้นบันได · masked = ครอบตัดด้วยความทึบของฐาน ขอบจึงนุ่มตาม
uniform float masked; uniform sampler2D mask; uniform vec2 screen;
float soft1(){ vec2 e = min(v, 1.0-v)/max(fwidth(v)*1.25, vec2(1e-6)); vec2 k = clamp(e, 0.0, 1.0); float a = k.x*k.y; if(masked>0.5) a *= texture2D(mask, gl_FragCoord.xy/screen).r; return a; }
float soft(float b, float c){
  if(c<=0.5) return b-(1.0-2.0*c)*b*(1.0-b);
  float d = b<=0.25 ? ((16.0*b-12.0)*b+4.0)*b : sqrt(b);
  return b+(2.0*c-1.0)*(d-b);
}
vec3 hard(vec3 b, vec3 c){ return mix(2.0*b*c, 1.0-2.0*(1.0-b)*(1.0-c), step(0.5, c)); }
float dodge(float b, float c){ if(b<=0.0) return 0.0; return c>=1.0 ? 1.0 : min(1.0, b/(1.0-c)); }
vec3 blend(vec3 b, vec3 c){
  if(mode==1) return b*c;
  if(mode==2) return b+c-b*c;
  if(mode==3) return min(b+c, 1.0);
  if(mode==4) return hard(c, b);
  if(mode==5) return vec3(soft(b.r,c.r), soft(b.g,c.g), soft(b.b,c.b));
  if(mode==6) return hard(b, c);
  if(mode==7) return min(b, c);
  if(mode==8) return max(b, c);
  return vec3(dodge(b.r,c.r), dodge(b.g,c.g), dodge(b.b,c.b));
}
void main(){ vec4 c=texture2D(s,v); if(c.a<cut) discard; c*=alpha*soft1();
c.rgb=mix(c.rgb, tint*c.a, glow);
if(mode>0){
  vec4 d=texture2D(back, gl_FragCoord.xy/size);
  vec3 cs = c.a>0.0 ? c.rgb/c.a : vec3(0.0), cb = d.a>0.0 ? d.rgb/d.a : vec3(0.0);
  c = vec4(c.rgb*(1.0-d.a) + d.rgb*(1.0-c.a) + c.a*d.a*blend(cb, cs), c.a + d.a*(1.0-c.a));
}
if(mode<0) c = vec4(1.0-c.a+c.rgb, 1.0);
gl_FragColor=c; }`;
// ชิ้นทั่วไป (เกือบทั้งหมด) ใช้เชดเดอร์สั้น ๆ เบากว่ามาก
const PLAIN = `#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec2 v; uniform sampler2D s; uniform float alpha; uniform float cut; uniform float glow; uniform vec3 tint;
// ขอบภาพที่ถูกตัดชิดลายเส้น: ไล่จางหนึ่งพิกเซลจอ ไม่เป็นขั้นบันได · masked = ครอบตัดด้วยความทึบของฐาน ขอบจึงนุ่มตาม
uniform float masked; uniform sampler2D mask; uniform vec2 screen;
float soft1(){ vec2 e = min(v, 1.0-v)/max(fwidth(v)*1.25, vec2(1e-6)); vec2 k = clamp(e, 0.0, 1.0); float a = k.x*k.y; if(masked>0.5) a *= texture2D(mask, gl_FragCoord.xy/screen).r; return a; }
void main(){ vec4 c=texture2D(s,v); if(c.a<cut) discard; c*=alpha*soft1(); c.rgb=mix(c.rgb, tint*c.a, glow); gl_FragColor=c; }`;
// ลำดับตรงกับ mode ในเชดเดอร์ · op คือชื่อโหมดของแคนวาส 2D
VT.BLENDS = [
  { id: 'normal', label: 'ปกติ', op: 'source-over' },
  { id: 'multiply', label: 'คูณ (Multiply)', op: 'multiply' },
  { id: 'screen', label: 'สกรีน (Screen)', op: 'screen' },
  { id: 'add', label: 'เพิ่ม (Add)', op: 'lighter' },
  { id: 'overlay', label: 'ซ้อนทับ (Overlay)', op: 'overlay' },
  { id: 'soft-light', label: 'แสงอ่อน (Soft Light)', op: 'soft-light' },
  { id: 'hard-light', label: 'แสงจ้า (Hard Light)', op: 'hard-light' },
  { id: 'darken', label: 'ทำให้มืด (Darken)', op: 'darken' },
  { id: 'lighten', label: 'ทำให้สว่าง (Lighten)', op: 'lighten' },
  { id: 'color-dodge', label: 'สว่างจ้า (Color Dodge)', op: 'color-dodge' },
];
const MODE = new Map(VT.BLENDS.map((b, i) => [b.id, i]));
VT.blendOp = (l) => (VT.BLENDS.find((b) => b.id === l.blend) || VT.BLENDS[0]).op;

VT.Renderer = class {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'high-performance' });
    this.detail = 1; // น้อยกว่า 1 = ใช้รูปย่อเร็วขึ้น
    // ไม่มี WebGL: วาดตัวละครไม่ได้ แต่ส่วนอื่น (วาดแก้ จัดเลเยอร์ ส่งออก เป็นกล้อง) ยังใช้ได้
    if (!this.gl) { this.lost = this.missing = true; this.textures = new Map(); this.merged = new Map(); return; }
    // การ์ดจอทิ้งภาพได้เมื่อหน่วยความจำไม่พอหรือเครื่องหลับ: ขอคืนแล้วสร้างใหม่ทั้งหมด
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.owned = []; this.setup(); this.lost = false; });
    this.setup();
  }

  setup() {
    const gl = this.gl;
    gl.getExtension('OES_standard_derivatives');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      return s;
    };
    const link = (fs) => {
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(prog, 0, 'p');
      gl.bindAttribLocation(prog, 1, 't');
      gl.linkProgram(prog);
      return { prog, ...Object.fromEntries(['view', 'alpha', 'cut', 'glow', 'tint', 'mode', 'back', 'size', 'masked', 'mask', 'screen'].map((n) => [n, gl.getUniformLocation(prog, n)])) };
    };
    this.plain = link(PLAIN);
    this.mixer = link(FS);
    this.u = null;
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.cache = new WeakMap();
    this.textures = new Map();
    this.merged = new Map();
    this.plan = null;
    this.backSize = '';
    this.posBuf = gl.createBuffer();
    // สำเนาภาพด้านหลังสำหรับโหมดผสม (เท็กซ์เจอร์ช่อง 1)
    this.use(this.mixer);
    gl.uniform1i(this.u.back, 1);
    for (const u of [this.plain, this.mixer]) { this.use(u); gl.uniform1i(u.mask, 2); }
    // ภาพหน้ากากของฐานที่ใช้ครอบตัด (เท็กซ์เจอร์ช่อง 2)
    gl.activeTexture(gl.TEXTURE2);
    this.maskTex = gl.createTexture();
    this.maskSize = '';
    this.maskBox = null;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.maskBuf = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    this.backTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE0);
  }

  use(u) { if (this.u !== u) { this.u = u; this.gl.useProgram(u.prog); } }

  // ชื่อการ์ดจอ และเบราว์เซอร์กำลังให้ซีพียูวาดแทนการ์ดจอหรือไม่
  get device() {
    if (this.missing) return { name: '', software: false };
    const gl = this.gl, ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    return { name, software: /swiftshader|llvmpipe|software|basic render/i.test(name) };
  }

  // ช่อง mesh ที่ภาพโปร่งใสทั้งช่องไม่ต้องวาด (ผมยาว ชุด มักมีที่ว่างเยอะ)
  solidIdx(mesh, layer) {
    if (layer.live) return mesh.idx; // ภาพที่วาดใหม่ตลอด ช่องว่างเปลี่ยนไปเรื่อย ๆ
    const w = layer.canvas.width, h = layer.canvas.height, B = 8, W = Math.ceil(w / B), H = Math.ceil(h / B);
    const block = VT.memo(layer, 'blocks', () => {
      const d = layer.canvas.getContext('2d').getImageData(0, 0, w, h).data, out = new Uint8Array(W * H);
      for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) if (d[i]) out[(y >> 3) * W + (x >> 3)] = 1;
      return out;
    });
    const I = mesh.idx, uv = mesh.uv, out = [];
    for (let k = 0; k < I.length; k += 6) {
      const a = I[k] * 2, e = I[k + 4] * 2; // มุมบนซ้าย และล่างขวาของช่อง
      const x0 = Math.max(0, Math.floor((uv[a] * w) / B) - 1), x1 = Math.min(W - 1, Math.floor((uv[e] * w) / B) + 1);
      const y0 = Math.max(0, Math.floor((uv[a + 1] * h) / B) - 1), y1 = Math.min(H - 1, Math.floor((uv[e + 1] * h) / B) + 1);
      let hit = false;
      for (let y = y0; y <= y1 && !hit; y++) for (let x = x0; x <= x1; x++) if (block[y * W + x]) { hit = true; break; }
      if (hit) for (let n = 0; n < 6; n++) out.push(I[k + n]);
    }
    return new Uint16Array(out);
  }

  res(mesh, layer) {
    const gl = this.gl;
    let r = this.cache.get(mesh);
    if (r) return r;
    const uv = gl.createBuffer(), idx = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uv); gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx); const solid = this.solidIdx(mesh, layer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, solid, gl.STATIC_DRAW);
    r = { uv, idx, count: solid.length };
    this.cache.set(mesh, r);
    (this.owned ||= []).push(r);
    return r;
  }

  // ภาพของเลเยอร์บนการ์ดจอ: ส่งเป็นรูปย่อที่คมพอดีกับขนาดบนจอ ซูมเข้าแล้วค่อยเปลี่ยนเป็นรูปละเอียด
  // (ต้นฉบับยังอยู่ครบในแรม ใช้ตอนวาด เซฟ และส่งออก)
  // clips = เลเยอร์ที่ครอบอยู่บนชิ้นนี้และขยับเหมือนกันทุกอย่าง รวมเป็นภาพเดียวก่อนส่ง
  texture(layer, clips) {
    const gl = this.gl, src = layer.canvas, box = clips ? this.merged : this.textures, old = box.get(src);
    const version = clips ? [layer.version, ...clips.map(({ layer: l }) => `${VT.layerSig(l)},${l.opacity},${l.blend}`)].join('|') : layer.version;
    const fresh = old && old.version === version;
    let level = 1;
    if (Math.max(src.width, src.height) > 128 || layer.w * layer.scale * (this.scale || 1) > src.width * 1.3) {
      const need = ((this.scale || 1) * layer.scale * layer.w * this.detail) / src.width;
      while (level > 0.125 && level * 0.5 >= need * 1.25) level /= 2;
      // ซูมใกล้กว่าความละเอียดของรูป: ขยายรูปแบบเกลี่ยเนียนไว้ก่อน ไม่ให้เห็นเป็นเม็ด
      while (level >= 1 && level < 4 && need > level * 1.3 && src.width * src.height * level * level * 4 <= 5e6) level *= 2;
    }
    if (fresh) {
      // เปลี่ยนความละเอียดทีละไม่กี่ชิ้นต่อเฟรม ภาพจะได้ไม่สะดุด · เล็กลงแค่ขั้นเดียวไม่ต้องเปลี่ยน
      if (level === old.level || level === old.level / 2 || this.swaps >= 3) return old.tex;
      this.swaps++;
    }
    let img = src;
    // ตาและปากถูกบีบแบนตอนหลับ/หุบ: ใช้ภาพย่อหลายขั้น (ต้องกว้างยาวเป็นกำลังสอง) เส้นจะไม่แตกเป็นฟันเลื่อย
    const fine = /^(mouth|mp_|lash|lid|eye|iris|brow)/.test(layer.part || ''), size = (v) => Math.ceil(v * level), pot = (v) => Math.min(2048, 2 ** Math.ceil(Math.log2(Math.max(1, size(v)))));
    if (level !== 1 || clips || fine) {
      img = fine ? VT.makeCanvas(pot(src.width), pot(src.height)) : VT.makeCanvas(size(src.width), size(src.height));
      const g = img.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, img.width, img.height);
      if (clips) {
        const o = VT.layerPoint(layer, 0, 0), px = VT.layerPoint(layer, 1, 0), py = VT.layerPoint(layer, 0, 1);
        g.setTransform(new DOMMatrix([(px.x - o.x) / img.width, (px.y - o.y) / img.width, (py.x - o.x) / img.height, (py.y - o.y) / img.height, o.x, o.y]).inverse());
        for (const { layer: l } of clips) { g.globalAlpha = l.opacity; g.globalCompositeOperation = VT.blendOp(l); VT.drawLayer(g, l); }
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(src, 0, 0, img.width, img.height);
      }
    }
    const tex = old?.tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (!old) for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (fine) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    box.set(src, { tex, version, level, pixels: img.width * img.height });
    if (img !== src) img.width = img.height = 0;
    return tex;
  }

  // ทิ้งภาพที่ริกใหม่ไม่ได้ใช้แล้ว
  sweep(items) {
    const used = new Set(items.map((it) => it.layer.canvas));
    for (const box of [this.textures, this.merged]) for (const [canvas, { tex }] of box) if (!used.has(canvas)) { if (!this.lost) this.gl.deleteTexture(tex); box.delete(canvas); }
  }

  // คืนหน่วยความจำ GPU ก่อนสร้างริกใหม่
  release() {
    const gl = this.gl;
    if (!this.lost) for (const r of this.owned || []) { gl.deleteBuffer(r.uv); gl.deleteBuffer(r.idx); }
    this.owned = [];
    this.cache = new WeakMap();
  }

  // เลเยอร์แสง เงา ลาย ที่ครอบตัดอยู่บนชิ้นเดียวกันและขยับเหมือนกัน วาดรวมทีเดียวได้ ไม่ต้องวาดซ้อนทีละชั้น
  planFor(rig) {
    if (this.plan?.rig === rig && this.plan.rev === rig.shapeRev) return this.plan;
    const s = rig.model.settings, own = new Set([...(s.glues || []).flatMap((g) => [g.a, g.b]), ...VT.rodsOf(rig.model).flatMap((r) => r.keys), ...VT.cagesOf(rig.model).flatMap((c) => c.keys)]), shows = new Set((s.emotes || []).map((e) => e.show).filter(Boolean));
    const free = (l) => !l.shapes && !shows.has(l.name) && !(l.key && own.has(l.key));
    const clips = new Map(), skip = new Set(), items = rig.items;
    for (let i = 0; i < items.length; i++) {
      const a = items[i], A = a.layer, got = [];
      if (a.virtual || skip.has(a) || A.clip || !A.visible || A.opacity < 0.999 || A.shapes || ['eye', 'mouth'].includes(a.def.group)) continue;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j], B = b.layer, from = b.shadeOf || b.castOf;
        if (from === a) continue;
        if (from && got.includes(from)) { skip.add(b); continue; }
        if (b.virtual || B.clip !== A.id || B.part !== A.part || a.side !== b.side || (B.depthAdj || 0) !== (A.depthAdj || 0) || B.bones || !free(B)) break;
        if (B.visible) got.push(b);
        skip.add(b);
      }
      if (got.length) clips.set(a, got);
    }
    // เงาของชิ้นที่รวมไปแล้วอาจอยู่ก่อนหน้า (เงาบนใบหน้า)
    for (const it of items) if (it.castOf && skip.has(it.castOf)) skip.add(it);
    return (this.plan = { rig, rev: rig.shapeRev, clips, skip });
  }

  // กรอบของชิ้นนี้บนจอ (พิกเซล) หรือ null ถ้าอยู่นอกจอทั้งชิ้น
  screenBox(item, view, W, H) {
    const P = item.mesh.pos;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 2) {
      const x = P[i], y = P[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    x0 = Math.max(0, Math.floor(x0 * view.scale + view.x) - 1); x1 = Math.min(W, Math.ceil(x1 * view.scale + view.x) + 1);
    y0 = Math.max(0, Math.floor(y0 * view.scale + view.y) - 1); y1 = Math.min(H, Math.ceil(y1 * view.scale + view.y) + 1);
    return x1 > x0 && y1 > y0 ? { x: x0, y: H - y1, w: x1 - x0, h: y1 - y0 } : null;
  }

  // วาดฐานลงภาพหน้ากาก
  makeMask(base, box, W, H, outer) {
    const gl = this.gl;
    if (this.maskSize !== `${W}x${H}`) {
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskBuf);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTex, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.maskSize = `${W}x${H}`;
      this.maskBox = null;
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskBuf);
    // ห้ามอ่านภาพหน้ากากระหว่างกำลังเขียน
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    if (this.maskBox) { const m = this.maskBox; gl.enable(gl.SCISSOR_TEST); gl.scissor(m.x, m.y, m.w, m.h); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); }
    this.maskOn = 0;
    const tint = this.tint; // หน้ากากอ่านจากช่องแดง วาดฐานเป็นสีขาว
    if (box && outer) {
      // ฐานเองก็ถูกครอบอยู่ (ลายบนตาดำ → ตาดำ → ตาขาว): เหลือเฉพาะส่วนที่ซ้อนกันทั้งคู่
      // ความทึบของชั้นนอกเก็บในช่องอัลฟา ผลคูณเก็บในช่องแดง พื้นที่นอกรูปฐานจึงเป็นศูนย์เสมอ ไม่เหลือเป็นขอบสี่เหลี่ยม
      gl.enable(gl.SCISSOR_TEST); gl.scissor(box.x, box.y, box.w, box.h);
      this.tint = [0, 0, 0]; this.drawItem(outer, 1, 0, 1);
      gl.blendFunc(gl.DST_ALPHA, gl.ZERO);
      this.tint = [1, 1, 1]; this.drawItem(base, 1, 0, 1);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.SCISSOR_TEST);
    } else if (box) { this.tint = [1, 1, 1]; this.drawItem(base, 1, 0, 1); }
    this.tint = tint;
    this.maskBox = box;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.maskTex); gl.activeTexture(gl.TEXTURE0);
  }

  drawItem(item, alpha, cut, glow, blend, box, clips) {
    const gl = this.gl, r = this.res(item.mesh, item.layer);
    if (!r.count) return;
    const tex = this.texture(item.layer, clips), W = this.canvas.width, H = this.canvas.height;
    const kind = MODE.get(blend) || 0;
    // คูณ และ สกรีน การ์ดจอผสมให้ตรง ๆ ได้ผลเท่ากัน ที่เหลือต้องอ่านภาพด้านหลัง คัดลอกเฉพาะกรอบของชิ้นนั้น
    const copy = kind > 2;
    this.use(copy || kind === 1 ? this.mixer : this.plain);
    gl.uniform3fv(this.u.tint, this.tint);
    gl.uniform1f(this.u.masked, this.maskOn || 0);
    if (this.maskOn) gl.uniform2f(this.u.screen, W, H);
    if (copy) {
      gl.activeTexture(gl.TEXTURE1);
      if (this.backSize !== `${W}x${H}`) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.backSize = `${W}x${H}`; }
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, box.x, box.y, box.x, box.y, box.w, box.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(this.u.size, W, H);
      gl.disable(gl.BLEND);
    }
    if (this.u === this.mixer) gl.uniform1i(this.u.mode, copy ? kind : 0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, item.mesh.pos, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, r.uv);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.idx);
    gl.uniform1f(this.u.alpha, alpha);
    gl.uniform1f(this.u.cut, cut);
    gl.uniform1f(this.u.glow, glow);
    const go = () => gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_SHORT, 0);
    if (kind === 1) {
      gl.uniform1i(this.u.mode, -1);
      gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE);
      go();
      gl.uniform1i(this.u.mode, 0);
      gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else if (kind === 2) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    go();
    if (kind === 1 || kind === 2) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (copy) gl.enable(gl.BLEND);
  }

  // ก้อนนูนที่พลิกด้านได้ (ลิ้น): แต่ละจุดมีความสว่างกับบอกว่าเห็นด้านไหน สามเหลี่ยมเรียงหลังไปหน้ามาแล้ว
  drawSolid(item, view, alpha) {
    const gl = this.gl, { width: W, height: H } = this.canvas, S = item.solid;
    if (!this.lit || !gl.isProgram(this.lit.prog)) {
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, make(gl.VERTEX_SHADER, `attribute vec2 p; attribute vec2 t; attribute vec3 l; uniform vec4 view; varying vec2 v; varying vec3 w;
void main(){ v=t; w=l; gl_Position=vec4(p.x*view.x+view.z, p.y*view.y+view.w, 0.0, 1.0); }`));
      gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 v; varying vec3 w; uniform sampler2D s; uniform vec4 under; uniform float alpha; uniform float shadow;
void main(){ vec4 c=texture2D(s,v); if(c.a<0.01) discard; if(shadow>0.0){ gl_FragColor=vec4(0.0,0.0,0.0,c.a*shadow*alpha); return; }
c.rgb=mix(c.rgb, under.rgb*c.a, smoothstep(0.35,0.65,w.y)*under.a); c.rgb=min(c.rgb*w.x+vec3(w.z)*c.a, vec3(c.a)); gl_FragColor=c*alpha; }`));
      gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 't'); gl.bindAttribLocation(prog, 2, 'l');
      gl.linkProgram(prog);
      this.lit = { prog, ...Object.fromEntries(['view', 'under', 'alpha', 'shadow'].map((n) => [n, gl.getUniformLocation(prog, n)])), pos: gl.createBuffer(), uv: gl.createBuffer(), light: gl.createBuffer(), idx: gl.createBuffer() };
    }
    const tex = this.texture(item.layer), L = this.lit, put = (buf, at, size, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); };
    this.use(L);
    gl.enableVertexAttribArray(2);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    put(L.pos, 0, 2, item.mesh.pos); put(L.uv, 1, 2, item.mesh.uv); put(L.light, 2, 3, S.light);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, L.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, S.idx, gl.DYNAMIC_DRAW);
    gl.uniform4f(L.under, ...S.under, S.flat ? 0 : 1);
    gl.uniform1f(L.alpha, alpha);
    const at = (dx, dy) => gl.uniform4f(L.view, (2 * view.scale) / W, (-2 * view.scale) / H, (2 * (view.x + dx)) / W - 1, 1 - (2 * (view.y + dy)) / H);
    // เงาตกบนคาง แล้วค่อยวาดตัวลิ้น
    for (const k of S.cast) { at(0, S.drop * k * view.scale); gl.uniform1f(L.shadow, 0.07); gl.drawElements(gl.TRIANGLES, S.idx.length, gl.UNSIGNED_SHORT, 0); }
    at(0, 0); gl.uniform1f(L.shadow, 0);
    gl.drawElements(gl.TRIANGLES, S.idx.length, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(2);
  }

  // view = { scale, x, y } : พิกัดเอกสาร → พิกเซลบนแคนวาส
  draw(rig, view, highlight) {
    if (this.lost) return;
    const gl = this.gl, { width: W, height: H } = this.canvas;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.maskOn = 0;
    if (!rig) return;
    this.scale = view.scale;
    this.swaps = this.hold ? 9 : 0; // กำลังวาดภาพตัวอย่างเล็ก ไม่ต้องเปลี่ยนรูปบนการ์ดจอ
    this.tint = [0.45, 0.35, 1];
    for (const u of [this.plain, this.mixer]) { this.use(u); gl.uniform4f(u.view, (2 * view.scale) / W, (-2 * view.scale) / H, (2 * view.x) / W - 1, 1 - (2 * view.y) / H); }
    const byId = new Map(rig.items.map((i) => [i.layer.id, i]));
    const plan = highlight ? null : this.planFor(rig); // กำลังชี้เลเยอร์อยู่ต้องแยกให้เห็นทีละชั้น
    const brows = () => { for (const it of rig.items) if (it.layer.part === 'brow' && it.layer.visible) this.drawItem(it, it.layer.opacity * 0.6, 0.004, 0); };
    let browsDue = rig.model.settings.browThrough;
    let held = null; // หน้ากากที่ค้างอยู่ใช้ต่อได้ถ้าฐานเดิม
    for (const item of rig.items) {
      const { layer } = item;
      if (plan?.skip.has(item)) continue;
      if (browsDue && layer.part === 'hat' && layer.visible) { brows(); browsDue = false; } // คิ้วทะลุผมได้ แต่ไม่ทะลุหมวก
      // highlight เป็นรหัสเลเยอร์เดียว หรือตาราง { รหัส: { tint, glow, alpha }, rest }
      const mark = highlight && typeof highlight === 'object' ? highlight[layer.id] || highlight[layer.from] || highlight.rest : null;
      const alpha = item.alpha * layer.opacity * (mark ? mark.alpha : 1);
      if (!layer.visible || alpha <= 0.001) continue;
      const glow = mark ? mark.glow : (highlight === layer.id || (layer.from && highlight === layer.from)) ? 0.55 : 0;
      this.tint = mark ? mark.tint : [0.45, 0.35, 1];
      const clip = layer.clip || (rig.rawMouth ? null : item.clipTo);
      const base = clip ? byId.get(clip) : null;
      // ฐานไม่แสดง (เช่น ปากรูปอื่น) เลเยอร์ที่ครอบอยู่ก็ไม่แสดง
      if (base && (!base.layer.visible || base.alpha * base.layer.opacity <= 0.001)) continue;
      const box = this.screenBox(item, view, W, H);
      if (!box) continue;
      if (item.solid) { this.drawSolid(item, view, alpha); continue; }
      if (base && held !== base) { this.makeMask(base, this.screenBox(base, view, W, H), W, H, base.white && !rig.rawMouth ? byId.get(base.clipTo) : null); held = base; }
      this.maskOn = base ? 1 : 0;
      this.drawItem(item, alpha, 0.004, glow, layer.blend, box, plan?.clips.get(item));
      this.maskOn = 0;
    }
    // คิ้วทะลุผม (แบบอนิเมะ) จะได้เห็นสีหน้าแม้หน้าม้าบัง
    if (browsDue) brows();
  }
};
})();
