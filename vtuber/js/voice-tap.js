// ส่งเสียงไมค์ 16 kHz ให้ตัวจำเสียงโดยตรง ไม่ผ่านหน้าเว็บ
class VoiceTap extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.at = 0; this.last = 0; this.out = new Float32Array(480); this.n = 0; this.port.onmessage = (e) => { if (e.data.port) this.to = e.data.port; if (e.data.end) this.end = true; }; }
  process([input]) {
    if (this.end) return false;
    const x = input[0]; if (!x || !this.to) return true;
    while (this.at < x.length) {
      const i = Math.floor(this.at), f = this.at - i, a = i ? x[i - 1] : this.last;
      this.out[this.n++] = a + (x[i] - a) * f; this.at += this.step;
      if (this.n === this.out.length) { const b = this.out; this.to.postMessage(b, [b.buffer]); this.out = new Float32Array(480); this.n = 0; }
    }
    this.at -= x.length; this.last = x[x.length - 1];
    return true;
  }
}
registerProcessor('voice-tap', VoiceTap);
