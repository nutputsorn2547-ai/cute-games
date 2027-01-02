'use strict';
// จำเสียงเจ้าของ: ปากขยับเฉพาะตอนเราพูด · คิดในเครื่องทั้งหมด ไม่ส่งและไม่เก็บเสียง เก็บแค่ลายเสียงเป็นตัวเลข
(() => {
const VT = window.VT, app = VT.app, el = app.el, { btn, hint, range } = VT.ui, KEY = 'vtm-voice';
const SAY = { me: 'พูดเสียงปกติที่ใช้ไลฟ์ เล่าอะไรก็ได้ เช่น “สวัสดีทุกคน วันนี้จะมาเล่นเกมกัน เมื่อวานไปกินข้าวมา อร่อยมาก แล้วก็แวะซื้อขนมด้วย ใครเคยกินบ้าง”', other: 'ให้คนนั้นพูดตรงที่เขาอยู่ตามปกติ ส่วนคุณเงียบไว้ก่อน' };
let saved = { on: false, strict: 0.5, me: null, others: [] };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* ยังไม่เคยตั้ง */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* จำได้แค่รอบนี้ */ } };
let worker = null, ready = null, tap = null, filters = [], task = '', part = 0, gate = 1, who = null, heard = 0, fail = '', linked = null, lamp = null, bar = null;
const need = () => saved.on && !!saved.me || !!task;

function start() {
  return ready ||= new Promise((ok, no) => {
    worker = new Worker(VT.voiceFile || 'js/voice-worker.js');
    worker.onerror = (e) => { no(new Error(e.message || 'เปิดตัวจำเสียงไม่ได้')); };
    worker.onmessage = ({ data: d }) => {
      if (d.t === 'ready') { send(); ok(); }
      else if (d.t === 'who') { who = d; heard = performance.now(); }
      else if (d.t === 'part') { part = d.part; if (bar?.isConnected) bar.style.width = part * 100 + '%'; }
      else if (d.t === 'learned') learned(d);
      else if (d.t === 'error') { console.error(d.text); no(new Error(d.text)); }
    };
    worker.postMessage({ t: 'load', url: new URL('voice/voice.bin', location.href).href });
  }).catch((err) => { worker?.terminate(); worker = null; ready = null; throw err; });
}
const send = () => worker?.postMessage({ t: 'set', me: saved.on ? saved.me : null, others: saved.others.map((o) => o.print), strict: saved.strict });
async function link() {
  const mic = VT.mic, src = mic.source;
  if (!src || linked === src) return;
  unlink(); linked = src;
  try {
    await start();
    const ctx = src.context; await (ctx.vtVoice ||= ctx.audioWorklet.addModule('js/voice-tap.js'));
    if (mic.source !== src) { linked = null; return; } // ปิดหรือเปลี่ยนไมค์ระหว่างรอ
    const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(); for (const f of [a, b]) { f.type = 'lowpass'; f.frequency.value = 7000; }
    tap = new AudioWorkletNode(ctx, 'voice-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
    const line = new MessageChannel(), mute = ctx.createGain(); mute.gain.value = 0;
    worker.postMessage({ t: 'fresh' }); worker.postMessage({ t: 'port', port: line.port1 }, [line.port1]); tap.port.postMessage({ port: line.port2 }, [line.port2]);
    src.connect(a); a.connect(b); b.connect(tap); tap.connect(mute); mute.connect(ctx.destination); // ต้องต่อปลายทาง ไม่งั้นบางเบราว์เซอร์ไม่เดิน
    filters = [a, b, mute]; fail = '';
  } catch (err) { console.error(err); linked = null; fail = navigator.onLine ? 'เปิดตัวจำเสียงในเบราว์เซอร์นี้ไม่ได้' : 'ครั้งแรกต้องมีอินเทอร์เน็ตเพื่อโหลดตัวจำเสียง'; if (task) { task = ''; app.status(fail, 6000); } saved.on = false; render(); }
}
function unlink() { tap?.port.postMessage({ end: true }); tap?.disconnect(); filters.forEach((f) => f.disconnect()); tap = null; filters = []; linked = null; who = null; }

async function learn(kind) {
  if (!VT.mic.on) { await VT.startMic(true); if (!VT.mic.on) return; }
  task = kind; part = 0; render();
  await link();
  if (task === kind && worker) worker.postMessage({ t: 'learn', who: kind, need: kind === 'me' ? 1200 : 600 });
}
function cancel() { task = ''; worker?.postMessage({ t: 'cancel' }); render(); }
function learned(d) {
  const kind = task; task = '';
  if (!kind || kind !== d.who) return render();
  if (d.n < 5 || d.kept < 0.7 || d.self < 0.7) { app.status('ได้ยินเสียงปนกันหลายเสียง ลองใหม่ตอนเงียบกว่านี้', 7000); return render(); }
  const sim = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  if (kind === 'me') { Object.assign(saved, { me: { print: d.print, self: d.self, level: d.level }, on: true }); app.status('จำเสียงคุณแล้ว ปากจะขยับเฉพาะตอนคุณพูด', 5000); }
  else if (saved.me && sim(d.print, saved.me.print) > 0.84) app.status('เสียงนี้เหมือนเสียงคุณมาก จึงไม่ได้บันทึก ให้คนอื่นพูดแทนนะ', 7000);
  else { saved.others.push({ print: d.print, name: `คนที่ ${saved.others.length + 1}` }); app.status('จำเสียงคนนี้แล้ว จะแยกจากคุณได้แม่นขึ้น', 5000); }
  keep(); send(); render();
}
// เรียกจากไมค์ทุกเฟรม: คืน 0..1 คูณกับปาก
VT.voiceGate = (dt) => {
  if (need() && !fail) link(); else if (linked && !need()) unlink();
  const on = saved.on && saved.me && tap && who && performance.now() - heard < 1500, goal = on && !who.me ? 0 : 1;
  gate += (goal - gate) * Math.min(1, dt * (goal ? 30 : 18));
  if (lamp?.isConnected) { const talk = on && who.speech, text = !tap ? 'กำลังเปิดตัวจำเสียง …' : !talk ? 'เงียบอยู่' : who.me ? '● เสียงคุณ' : '○ ไม่ใช่เสียงคุณ'; if (lamp.textContent !== text) { lamp.textContent = text; lamp.className = 'voicelamp' + (talk ? (who.me ? ' me' : ' no') : ''); } }
  return gate;
};
const host = el('div', { className: 'voice' });
function render() {
  lamp = bar = null;
  if (!VT.mic.on && task) { task = ''; worker?.postMessage({ t: 'cancel' }); }
  const out = [el('h3', { textContent: 'จำเสียงฉัน' })];
  if (task) {
    bar = el('i'); bar.style.width = part * 100 + '%';
    out.push(el('p', { className: 'warn', textContent: SAY[task] }), el('div', { className: 'voicebar' }, bar), hint(`แถบเดินเฉพาะตอนได้ยินเสียงพูด · พูดรวมประมาณ ${task === 'me' ? 12 : 6} วินาที`), btn('ยกเลิก', cancel));
  } else if (!saved.me) {
    out.push(hint('บ้านมีคนพูดเยอะ? ให้โปรแกรมจำเสียงคุณ ปากจะขยับเฉพาะตอนคุณพูด'), btn('เริ่มจำเสียงฉัน', () => learn('me'), 'wide primary'));
    if (fail) out.push(hint(fail));
  } else {
    const t = el('input', { type: 'checkbox', checked: saved.on, onchange: () => { saved.on = t.checked; fail = ''; keep(); send(); render(); } });
    out.push(el('label', { className: 'check' }, t, ' ขยับปากเฉพาะตอนฉันพูด'));
    if (fail) out.push(hint(fail));
    if (saved.on) {
      if (VT.mic.on) out.push((lamp = el('p', { className: 'voicelamp', textContent: '…' })));
      out.push(range('ผ่อน – เข้ม', saved.strict, 0, 1, 0.05, (v) => { saved.strict = v; keep(); send(); }), hint('ปากไม่ขยับตอนเราพูด เลื่อนไปทางผ่อน · ปากขยับตอนคนอื่นพูด เลื่อนไปทางเข้ม'));
    }
    out.push(btn('ให้จำเสียงคนอื่นในบ้านด้วย (แม่นขึ้น)', () => learn('other')));
    if (saved.others.length) out.push(el('div', { className: 'chips' }, ...saved.others.map((o) => { const b = btn(`${o.name} ✕`, () => { saved.others = saved.others.filter((x) => x !== o); keep(); send(); render(); }, ''); b.title = 'ลบเสียงนี้'; return b; })));
    out.push(el('div', { className: 'row' }, btn('จำเสียงฉันใหม่', () => learn('me'), ''), btn('ลบเสียงที่จำไว้', () => { saved = { on: false, strict: 0.5, me: null, others: [] }; try { localStorage.removeItem(KEY); } catch { /* ไม่มีอะไรให้ลบ */ } send(); render(); }, '')));
  }
  out.push(hint('ทำงานในเครื่องนี้ทั้งหมด ไม่ส่งเสียงไปไหน และไม่เก็บเสียงที่อัด · ใช้กับไมค์ตัวเดิมจะแม่นสุด'));
  host.replaceChildren(...out);
}
VT.voice = { host, render, learn, cancel, get state() { return { task, part, gate, who, on: saved.on, me: !!saved.me, others: saved.others.length, fail, linked: !!tap }; } };
render();
VT.renderMic?.();
})();
