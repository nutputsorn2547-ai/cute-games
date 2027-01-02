'use strict';
// แยกเสียงคน: โครงข่ายจาก Resemblyzer (Resemble AI, Apache License 2.0) เขียนให้รันทีละเฟรมในเบราว์เซอร์ น้ำหนักบีบเป็น 8 บิต
const H = 256, MELS = 40, WIN = 400, HOP = 160, BINS = 201;
class Net {
  constructor(buffer) {
    let at = 0; const pad = () => { at = (at + 3) & ~3; };
    const vec = (n) => { const v = new Float32Array(buffer, at, n); at += n * 4; return v; };
    const mat = (r, c) => { const s = vec(r), q = new Int8Array(buffer, at, r * c), m = new Float32Array(r * c); at += r * c; pad(); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) m[i * c + j] = q[i * c + j] * s[i]; return m; };
    this.layers = [0, 1, 2].map((i) => { const n = i ? H : MELS, a = mat(4 * H, n), b = mat(4 * H, H), x = vec(4 * H), y = vec(4 * H); return { n, a, b, bias: x.map((v, k) => v + y[k]) }; });
    this.out = mat(H, H); this.off = vec(H); this.g = new Float32Array(4 * H);
  }
  fresh() { return this.layers.map(() => ({ h: new Float32Array(H), c: new Float32Array(H) })); }
  step(state, mel) {
    let x = mel; const g = this.g;
    for (let l = 0; l < 3; l++) {
      const { n, a, b, bias } = this.layers[l], { h, c } = state[l];
      for (let i = 0; i < 4 * H; i++) {
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0, p = i * n;
        for (let j = 0; j < n; j += 4, p += 4) { s0 += a[p] * x[j]; s1 += a[p + 1] * x[j + 1]; s2 += a[p + 2] * x[j + 2]; s3 += a[p + 3] * x[j + 3]; }
        p = i * H;
        for (let j = 0; j < H; j += 4, p += 4) { s0 += b[p] * h[j]; s1 += b[p + 1] * h[j + 1]; s2 += b[p + 2] * h[j + 2]; s3 += b[p + 3] * h[j + 3]; }
        g[i] = bias[i] + s0 + s1 + s2 + s3;
      }
      for (let i = 0; i < H; i++) { const I = 1 / (1 + Math.exp(-g[i])), f = 1 / (1 + Math.exp(-g[H + i])), o = 1 / (1 + Math.exp(-g[3 * H + i])); c[i] = f * c[i] + I * Math.tanh(g[2 * H + i]); h[i] = o * Math.tanh(c[i]); }
      x = h;
    }
  }
  embed(state) { const h = state[2].h, e = new Float32Array(H); let n = 0; for (let i = 0; i < H; i++) { let s = this.off[i]; for (let j = 0; j < H; j++) s += this.out[i * H + j] * h[j]; e[i] = Math.max(0, s); n += e[i] ** 2; } n = Math.sqrt(n) || 1; for (let i = 0; i < H; i++) e[i] /= n; return e; }
}
const COS = new Float32Array(WIN), SIN = new Float32Array(WIN), HANN = new Float32Array(WIN);
for (let i = 0; i < WIN; i++) { COS[i] = Math.cos((2 * Math.PI * i) / WIN); SIN[i] = Math.sin((2 * Math.PI * i) / WIN); HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN); }
const FILTER = (() => {
  const mel = (f) => (f >= 1000 ? 15 + (Math.log(f / 1000) * 27) / Math.log(6.4) : (f * 3) / 200), hz = (m) => (m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : (m * 200) / 3), top = mel(8000), e = Array.from({ length: MELS + 2 }, (_, i) => hz((top * i) / (MELS + 1)));
  return Array.from({ length: MELS }, (_, k) => { const list = []; for (let b = 0; b < BINS; b++) { const f = b * 40, v = Math.min((f - e[k]) / (e[k + 1] - e[k]), (e[k + 2] - f) / (e[k + 2] - e[k + 1])); if (v > 0) list.push([b, (v * 2) / (e[k + 2] - e[k])]); } return list; });
})();
const pow = new Float32Array(BINS), tmp = new Float32Array(WIN), re = new Float32Array(WIN), im = new Float32Array(WIN);
// DFT 400 จุด = 16 × 25 (แยกสองชั้น เร็วกว่าคิดตรง ๆ ราวสิบเท่า)
function spectrum(x) {
  for (let r = 0; r < 16; r++) for (let k = 0; k < 25; k++) { let a = 0, b = 0; for (let m = 0; m < 25; m++) { const v = x[m * 16 + r], t = (m * k * 16) % WIN; a += v * COS[t]; b -= v * SIN[t]; } re[r * 25 + k] = a; im[r * 25 + k] = b; }
  for (let k = 0; k < BINS; k++) { let a = 0, b = 0; const q = k % 25; for (let r = 0; r < 16; r++) { const t = (r * k) % WIN, c = COS[t], s = SIN[t], u = re[r * 25 + q], v = im[r * 25 + q]; a += u * c + v * s; b += v * c - u * s; } pow[k] = a * a + b * b; }
}
function melOf(x, gain, out) { for (let i = 0; i < WIN; i++) tmp[i] = x[i] * HANN[i]; spectrum(tmp); const g = gain * gain; for (let k = 0; k < MELS; k++) { let s = 0; for (const [b, w] of FILTER[k]) s += pow[b] * w; out[k] = s * g; } return out; }

/* ---------- ตัดสินว่าใช่เจ้าของเสียงไหม ---------- */
const dot = (a, b) => { let s = 0; for (let i = 0; i < H; i++) s += a[i] * b[i]; return s; };
const unit = (v) => { const n = Math.sqrt(dot(v, v)) || 1; return v.map((x) => x / n); };
// ยิ่งได้ยินนาน คะแนนยิ่งเชื่อได้ เกณฑ์ตามอายุ (เฟรม) มาจากการทดสอบกับเสียงคนจริง
const BAR = [[30, 0.585], [50, 0.63], [80, 0.68], [120, 0.69], [160, 0.695]];
const bar = (age) => { if (age <= 30) return BAR[0][1]; for (let i = 1; i < BAR.length; i++) if (age <= BAR[i][0]) { const [a, x] = BAR[i - 1], [b, y] = BAR[i]; return x + ((y - x) * (age - a)) / (b - a); } return 0.695; };
class Judge {
  constructor(net, two = true) { this.net = net; this.two = two; this.me = null; this.strict = 0.5; this.reset(); }
  reset() { this.floor = -60; this.quiet = 99; this.talk = 0; this.level = -40; this.streams = []; this.tail = new Float32Array(WIN - HOP); this.open = true; this.lastMe = -1e9; this.lastOther = -1e9; this.now = 0; this.score = null; this.sum = this.mass = 0; this.take = null; }
  // เริ่มเก็บเสียงตัวอย่าง: who = 'me' | 'other'
  learn(who, need) { this.take = { who, need, got: 0, list: [], pcm: [], energy: 0 }; this.streams = []; this.talk = 0; }
  // ป้อนทีละ 160 จุด (10 มิลลิวินาที) คืน { me, speech, score }
  feed(hop) {
    this.now++;
    const x = new Float32Array(WIN); x.set(this.tail); x.set(hop, WIN - HOP); this.tail = x.slice(HOP);
    let e = 0; for (const v of hop) e += v * v;
    const db = 10 * Math.log10(e / HOP + 1e-10);
    this.soft = this.soft === undefined ? db : this.soft + (db - this.soft) * (db > this.soft ? 0.6 : 0.12);
    this.floor = Math.min(-32, Math.max(-75, this.soft < this.floor ? this.floor + (this.soft - this.floor) * 0.08 : this.floor + 0.012));
    const loud = this.soft > Math.max(-58, this.floor + 9);
    if (loud) this.quiet = 0; else this.quiet++;
    const speech = this.quiet < 12;
    if (!speech) { if (this.quiet > 30 && this.talk) { this.talk = 0; this.streams = []; this.score = null; this.sum = this.mass = 0; } return this.say(false); }
    if (!this.talk) { this.streams = []; this.heard = 0; this.level = Math.max(db, this.me ? Math.min(this.me.level, db + 12) : -40); this.power = 10 ** (this.level / 10); if (this.me && !this.take) this.open = this.guess(db); }
    this.talk++;
    // ความดังเฉลี่ยตามพลังงานของช่วงพูดนี้ เริ่มจากค่าที่รู้อยู่แล้ว ไม่ให้ต้นประโยคเบา ๆ โดนขยายเกิน
    if (loud) { const k = Math.max(0.006, 1 / (this.heard + 60)); this.power += (e / HOP - this.power) * k; this.heard++; this.level = 10 * Math.log10(this.power + 1e-10); }
    if (this.take && !this.take.run) {
      const t = this.take; t.pcm.push(hop.slice()); if (loud) { t.got++; t.energy += e / HOP; }
      return { take: t.who, part: Math.min(1, t.got / t.need), done: t.got >= t.need, speech: true };
    }
    // สองสายเหลื่อมกันครึ่งหน้าต่าง: คนพูดต่อกันไม่เว้นจังหวะก็ยังจับได้ไว
    const every = this.two ? 80 : 160;
    if ((this.talk - 1) % every === 0) { this.streams.push({ s: this.net.fresh(), age: 0 }); if (this.streams.length > (this.two ? 2 : 1)) this.streams.shift(); }
    const gain = this.fix || Math.min(30, Math.max(0.1, 10 ** ((-30 - this.level) / 20))), mel = melOf(x, gain, this.mel ||= new Float32Array(MELS));
    for (const q of this.streams) { this.net.step(q.s, mel); q.age++; }
    const old = this.streams[0];
    if (this.me && old.age >= 30 && this.talk % 8 === 0) this.check(old);
    return this.say(true);
  }
  // ยังฟังไม่พอ: เดาจากคนที่เพิ่งพูด กับความดัง (คนอื่นในบ้านมักอยู่ไกลไมค์กว่า)
  guess(db) {
    const a = this.now - this.lastMe, b = this.now - this.lastOther, far = this.me.level - db;
    if (far > 20) return false;
    if (a < 400 && a < b) return far < 14;
    return far < (b < 400 ? 4 : 9);
  }
  check(q) {
    const e = this.net.embed(q.s), m = this.me, s = dot(e, m.print);
    let t = bar(q.age) + Math.max(-0.07, Math.min(0.03, 0.6 * (m.self - 0.87))) + (this.strict - 0.5) * 0.16;
    const far = m.level - this.level; if (far > 12) t += Math.min(0.1, (far - 12) * 0.012);
    // รวมหลักฐานหลายครั้งในช่วงพูดเดียวกัน ครั้งที่ฟังนานเชื่อมากกว่า
    const w = Math.min(1, q.age / 110), d0 = Math.min(s - t, ...(this.others || []).map((o) => (s - dot(e, o)) * 0.9 - 0.01)); // รู้จักคนอื่นในบ้าน: เหมือนเขามากกว่า = ไม่ใช่เรา
    this.sum = (this.sum || 0) * 0.72 + d0 * w; this.mass = (this.mass || 0) * 0.72 + w;
    const d = this.sum / this.mass; this.score = d;
    // มีระยะเผื่อ ไม่ให้เปิดปิดถี่ · ช่วงแรกที่ยังฟังไม่พอ ปิดเฉพาะเมื่อไม่เหมือนชัดเจน
    const edge = this.talk < 60 ? 0.06 : 0.022;
    if (d >= 0.004) { this.open = true; if (d > 0.02) this.lastMe = this.now; }
    else if (d < -edge) { this.open = false; this.lastOther = this.now; }
  }
  say(speech) { return { me: !this.me || this.open, speech, score: this.score }; }
  finish() {
    const t = this.take; this.take = null; this.talk = 0; this.streams = [];
    const level = 10 * Math.log10(t.energy / t.got + 1e-10), gain = Math.min(30, Math.max(0.1, 10 ** ((-30 - level) / 20)));
    let st = [], tail = new Float32Array(WIN);
    const mel = new Float32Array(MELS);
    t.pcm.forEach((hop, n) => {
      tail.copyWithin(0, HOP); tail.set(hop, WIN - HOP); melOf(tail, gain, mel);
      if (n % 80 === 0) { st.push({ s: this.net.fresh(), age: 0 }); if (st.length > 2) st.shift(); }
      for (const q of st) { this.net.step(q.s, mel); q.age++; if (q.age === 100 || q.age === 158) t.list.push(this.net.embed(q.s)); }
    });
    const mid = (L) => { let c = new Float32Array(H); for (const e of L) for (let i = 0; i < H; i++) c[i] += e[i]; return unit(c); };
    let L = t.list, c = mid(L); const near = L.filter((e) => dot(e, c) > 0.62); // ตัดช่วงที่มีเสียงอื่นแทรก
    const kept = near.length / L.length; if (near.length >= 4) { L = near; c = mid(L); }
    const self = L.map((e) => dot(e, c)).sort((a, b) => a - b), ok = L.length;
    return { who: t.who, print: Array.from(c, (v) => +v.toFixed(4)), self: self[self.length >> 1], kept, level, n: ok };
  }
}
if (typeof module !== 'undefined') module.exports = { Net, Judge, melOf, WIN, HOP, MELS, H, dot };
else {
  let judge = null, rest = new Float32Array(0), said = '', count = 0;
  const hear = (pcm) => {
    if (!judge) return;
    const all = new Float32Array(rest.length + pcm.length); all.set(rest); all.set(pcm, rest.length);
    let i = 0, r = null;
    if (all.length > 16000) i = all.length - 4800; // เครื่องตามไม่ทัน: ข้ามไปฟังปัจจุบัน
    for (; i + HOP <= all.length; i += HOP) { r = judge.feed(all.subarray(i, i + HOP)); if (r.done) { postMessage({ t: 'learned', ...judge.finish() }); r = null; } }
    rest = all.slice(i);
    if (!r) return;
    if (r.take) { if (++count % 5 === 0) postMessage({ t: 'part', part: r.part }); return; }
    const now = `${r.me}${r.speech}`; if (now !== said || ++count % 8 === 0) { said = now; postMessage({ t: 'who', me: r.me, speech: r.speech, score: r.score }); }
  };
  onmessage = async ({ data: d }) => {
    try {
      if (d.t === 'load') {
        const r = await fetch(d.url); if (!r.ok) throw new Error('โหลดไม่สำเร็จ');
        const net = new Net(await r.arrayBuffer()), s = net.fresh(), m = new Float32Array(MELS).fill(0.01); for (let i = 0; i < 20; i++) net.step(s, m);
        const t = performance.now(); for (let i = 0; i < 40; i++) net.step(s, m);
        const cost = (performance.now() - t) / 40; judge = new Judge(net, cost < 2.8); postMessage({ t: 'ready', cost });
      } else if (d.t === 'port') d.port.onmessage = (e) => hear(e.data);
      else if (d.t === 'set') { judge.me = d.me ? { ...d.me, print: Float32Array.from(d.me.print) } : null; judge.others = (d.others || []).map((o) => Float32Array.from(o)); judge.strict = d.strict; }
      else if (d.t === 'learn') judge.learn(d.who, d.need);
      else if (d.t === 'cancel') { judge.take = null; }
      else if (d.t === 'fresh') { rest = new Float32Array(0); judge.reset(); }
    } catch (err) { postMessage({ t: 'error', text: String(err?.message || err) }); }
  };
}
