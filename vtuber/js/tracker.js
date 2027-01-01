'use strict';
// จับใบหน้าจากกล้องด้วย MediaPipe Face Landmarker (ประมวลผลในเครื่อง)
(() => {
const VT = window.VT;
const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// แปลงผลจากกล้อง → ค่าดิบ (มุมมองแบบกระจก: ซ้ายจอ = ตาซ้ายของผู้ใช้)
VT.rawFromFace = function (blend, m, marks, aspect = 4 / 3) {
  const b = (n) => blend[n] || 0;
  // ช่องว่างริมฝีปากเทียบความสูงหน้า: ตอบสนองการพูดได้ไวกว่าค่ากราม
  const gap = (i, j) => Math.hypot(marks[i].x - marks[j].x, marks[i].y - marks[j].y);
  // ปากเอียง: แนวมุมปากเทียบแนวหางตา (+ = มุมขวาจอยกขึ้น) รวมกับแรงยิ้มที่ต่างกันสองข้าง
  const slope = (i, j) => Math.atan2(marks[j].y - marks[i].y, (marks[j].x - marks[i].x) * aspect);
  return {
    smirk: (marks ? (slope(61, 291) - slope(33, 263)) / 0.16 : 0) + (b('mouthSmileRight') - b('mouthSmileLeft')) * 0.8,
    lip: marks ? gap(13, 14) / Math.max(1e-6, gap(10, 152)) : 0,
    yaw: -Math.atan2(m[8], m[10]), pitch: Math.asin(clamp(m[9], -1, 1)), roll: -Math.atan2(m[4], m[5]),
    x: -m[12], y: -m[13],
    blinkL: b('eyeBlinkLeft'), blinkR: b('eyeBlinkRight'),
    jaw: b('jawOpen'),
    smile: (b('mouthSmileLeft') + b('mouthSmileRight')) / 2,
    frown: (b('mouthFrownLeft') + b('mouthFrownRight')) / 2 + b('mouthShrugLower') * 0.35,
    pucker: Math.max(b('mouthPucker'), b('mouthFunnel')),
    gazeX: (b('eyeLookOutRight') + b('eyeLookInLeft') - b('eyeLookOutLeft') - b('eyeLookInRight')) / 2,
    gazeY: (b('eyeLookDownLeft') + b('eyeLookDownRight') - b('eyeLookUpLeft') - b('eyeLookUpRight')) / 2,
    // คิ้วแต่ละข้าง: + ยก, - ขมวดลง
    browL: (b('browInnerUp') + b('browOuterUpLeft')) / 2 - b('browDownLeft'),
    browR: (b('browInnerUp') + b('browOuterUpRight')) / 2 - b('browDownRight'),
    anger: (b('browDownLeft') + b('browDownRight')) / 2 + (b('noseSneerLeft') + b('noseSneerRight')) / 4,
    sadness: Math.max(0, b('browInnerUp') - (b('browOuterUpLeft') + b('browOuterUpRight')) / 2),
  };
};

// ค่าดิบ → พารามิเตอร์ของโมเดล โดยลบท่าหน้าตรง (neutral) ออก
VT.paramsFromRaw = function (r, neutral, opt) {
  const n = neutral || { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0 };
  const sens = opt.sensitivity, face = opt.faceSensitivity || 1;
  // เทียบกับหน้าปกติของผู้ใช้ตอนตั้งหน้าตรง
  const from = (key) => (r[key] || 0) - (n[key] || 0);
  const restBlink = (key) => clamp(n[key] || 0, 0, 0.4);
  const cal = opt.calib, blinkSens = opt.blinkSens || 1, mouthSens = opt.mouthSens || 1;
  const eye = (key) => {
    if (cal) {
      const k = (r[key] - cal.rest[key]) / Math.max(0.08, cal.closed[key] - cal.rest[key]);
      return 1 - clamp((k * blinkSens - 0.2) / 0.5, 0, 1);
    }
    return 1 - clamp(((r[key] - restBlink(key)) * blinkSens - 0.08) / 0.28, 0, 1);
  };
  const mouth = () => {
    if (cal) {
      const jaw = (r.jaw - cal.rest.jaw) / Math.max(0.08, cal.open.jaw - cal.rest.jaw);
      const lip = ((r.lip || 0) - cal.rest.lip) / Math.max(0.025, cal.open.lip - cal.rest.lip);
      return clamp((Math.max(jaw, lip) * mouthSens - 0.06) / 0.8, 0, 1);
    }
    const lip = r.lip ? (r.lip - 0.018) / 0.08 : 0;
    return clamp(Math.max((r.jaw - 0.03) / 0.3, lip) * mouthSens, 0, 1);
  };
  const smile = clamp((from('smile') * face - 0.2) / 0.35, 0, 1);
  const angry = clamp((from('anger') * face - 0.1) / 0.35, 0, 1) * (1 - smile);
  const sad = clamp((from('sadness') * face - 0.2) / 0.4, 0, 1) * (1 - smile) * (1 - angry);
  const brow = (key) => clamp(from(key) * 1.8 * face, -1, 1);
  const p = {
    angleX: clamp(((r.yaw - n.yaw) / 0.5) * sens, -1, 1),
    angleY: clamp(((r.pitch - n.pitch) / 0.35) * sens, -1, 1),
    angleZ: clamp(((r.roll - n.roll) / 0.785) * sens, -1, 1),
    posX: clamp((r.x - n.x) / 15, -1, 1),
    posY: clamp((r.y - n.y) / 15, -1, 1),
    eyeL: eye('blinkL'), eyeR: eye('blinkR'),
    smileL: smile, smileR: smile,
    mouthOpen: mouth(),
    mouthForm: clamp(0.1 + from('smile') * 2.2 * face - from('frown') * 2.8 * face - angry * 1.2 - sad * 0.8, -1, 1),
    mouthO: r.pucker > 0.45 && r.smile < 0.25 ? 1 : 0,
    gazeX: clamp(r.gazeX * 1.6, -1, 1), gazeY: clamp(r.gazeY * 1.6, -1, 1),
    browL: brow('browL'), browR: brow('browR'), angry, sad,
  };
  // ยิ้มมุมปาก: ข้ามค่าน้อย ๆ ที่สั่นเอง และลดลงเมื่อหันข้างเพราะมุมกล้องทำให้ปากดูเอียง
  const skew = from('smirk') * face * clamp(1.4 - Math.abs(r.yaw - n.yaw) / 0.4, 0, 1);
  p.mouthTilt = Math.sign(skew) * clamp((Math.abs(skew) - 0.22) / 0.6, 0, 1);
  if (opt.linkEyes) p.eyeL = p.eyeR = (p.eyeL + p.eyeR) / 2;
  // กระพริบปกติสองตาปิดไม่พร้อมกันเป๊ะ: ถ้าหรี่ทั้งคู่ให้ปิดตามข้างที่ปิดกว่า
  else if (Math.max(p.eyeL, p.eyeR) < 0.45) p.eyeL = p.eyeR = Math.min(p.eyeL, p.eyeR);
  else if (Math.abs(p.eyeL - p.eyeR) > 0.35) {
    // ขยิบตาข้างเดียว: กล้องมักอ่านว่าอีกข้างหรี่ตาม จึงขยายความต่างให้ชัด
    const [lo, hi] = p.eyeL < p.eyeR ? ['eyeL', 'eyeR'] : ['eyeR', 'eyeL'];
    p[lo] = clamp(p[lo] * 1.6 - 0.35, 0, 1);
    p[hi] = clamp(p[hi] * 1.5, 0, 1);
  }
  // ยิ้มกว้างแบบหุบปาก
  p.grin = p.mouthOpen < 0.14 ? clamp((smile - 0.55) / 0.3, 0, 1) : 0;
  if (!opt.mirror) {
    [p.browL, p.browR] = [p.browR, p.browL];
    for (const k of ['angleX', 'angleZ', 'posX', 'gazeX', 'mouthTilt']) p[k] = -p[k];
    [p.eyeL, p.eyeR] = [p.eyeR, p.eyeL];
  }
  return p;
};

VT.Tracker = class {
  constructor(video) { this.video = video; this.running = false; this.raw = null; this.lastSeen = 0; }

  async start(deviceId) {
    this.stop();
    const ticket = (this.ticket = (this.ticket || 0) + 1);
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('หน้านี้ใช้กล้องไม่ได้ ลองเปิดด้วย Google Chrome');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }) },
    });
    if (ticket !== this.ticket) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
    if (!this.landmarker) {
      const base = VT.visionFiles?.base || BASE; // รุ่นลิงก์ claude.ai มีไฟล์ติดมาเอง
      const vision = await import(`${base}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
      const source = async () => (VT.visionFiles?.model ? { modelAssetBuffer: await VT.visionFiles.model() } : { modelAssetPath: MODEL });
      const make = async (delegate) => vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: { ...(await source()), delegate }, runningMode: 'VIDEO', numFaces: 1,
        outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
      });
      this.landmarker = await make('GPU').catch(() => make('CPU'));
    }
    if (ticket === this.ticket) this.running = true;
  }

  // เรียกทุกเฟรม; คืนค่าดิบเมื่อเจอหน้า
  poll(now) {
    if (!this.running || this.video.readyState < 2 || this.video.currentTime === this.lastFrame) return;
    if (now - (this.polled || 0) < (VT.eco?.cam || 0)) return; // โหมดประหยัด: อ่านกล้องห่างขึ้น
    this.polled = now;
    this.lastFrame = this.video.currentTime;
    const res = this.landmarker.detectForVideo(this.video, now);
    if (!res.faceBlendshapes?.length || !res.facialTransformationMatrixes?.length) return;
    const blend = Object.fromEntries(res.faceBlendshapes[0].categories.map((c) => [c.categoryName, c.score]));
    this.raw = VT.rawFromFace(blend, res.facialTransformationMatrixes[0].data, res.faceLandmarks?.[0], this.video.videoWidth / this.video.videoHeight || undefined);
    if (res.faceLandmarks?.[0] && (VT.tongueCam?.want || VT.app?.camOnly)) try { Object.assign(this.raw, VT.tongueCam.read(this.video, res.faceLandmarks[0]) || { tongueOk: 0 }); } catch (err) { console.error(err); }
    this.lastSeen = now;
  }

  stop() {
    this.ticket = (this.ticket || 0) + 1;
    this.running = false;
    this.raw = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
};
})();
