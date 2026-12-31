/* ส่วนเสริมสำหรับรันเป็นหน้าเว็บบน claude.ai */
(() => {
  if (!window.claude?.use) return; // เปิดจากที่อื่น (เช่น GitHub Pages) เบราว์เซอร์ทำได้เองครบ
  const q = (s) => document.querySelector(s);
  const say = (t, ms = 5000) => { const s = q('#status'); s.textContent = t; s.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => s.classList.remove('show'), ms); };

  // ตัวจับใบหน้าติดมากับหน้าเว็บ (หน้าเว็บนี้โหลดจากข้างนอกไม่ได้)
  const file = (p) => new URL(p, document.baseURI).href;
  window.VT.visionFiles = { base: file('vendor'), model: async () => {
    if (!window.VT_FACE_MODEL) await new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'), { src: file('vendor/face_model.js'), onload: ok, onerror: () => fail(new Error('โหลดตัวจับหน้าไม่ได้')) })));
    return Uint8Array.from(atob(window.VT_FACE_MODEL), (c) => c.charCodeAt(0));
  } };
  const cam = q('#camSelect');
  const note = document.createElement('p');
  note.className = 'hint';
  note.textContent = 'ครั้งแรกกดอนุญาตกล้อง หน้าอาจโหลดใหม่ ให้กดเปิดกล้องอีกครั้ง ถ้าเปิดไม่ได้ ให้เปิดลิงก์นี้ใน Chrome หรือ Safari แทนแอป Claude';
  cam.before(note);

  // ปุ่มตรวจตา: หลับตาให้ แล้วแสดงค่าจริงของเครื่องนี้ให้ถ่ายภาพส่งกลับมา
  const test = Object.assign(document.createElement('button'), { className: 'wide', textContent: 'ตรวจตา (ถ่ายภาพหน้าจอส่งให้คนแก้โปรแกรม)' });
  note.after(test);
  const report = () => {
    const { rig, model } = VT.app;
    const n = (v) => Math.round(v);
    const lines = ['ver 1 · layers ' + model.layers.length + '/' + VT.DEFAULT_MODEL.layers.length + ' · lid ' + model.settings.lidLevel + ' low ' + model.settings.lowerFollow];
    for (const side of ['L', 'R']) {
      const e = rig.eyes[side];
      lines.push(side + (e ? ` box ${n(e.x)},${n(e.y)},${n(e.w)}x${n(e.h)} open ${e.open ? 1 : 0} draw [${[...(e.drawn || [])]}]` : ' no eye'));
    }
    for (const it of rig.items) {
      if (it.def.group !== 'eye' && !/hair_(side|ear)/.test(it.layer.part)) continue;
      const P = it.mesh.pos, B = it.mesh.base;
      let x = 0, y = 0, bad = 0;
      for (let i = 0; i < P.length; i += 2) {
        if (!Number.isFinite(P[i]) || !Number.isFinite(P[i + 1])) { bad++; continue; }
        x += P[i] - B[i]; y += P[i + 1] - B[i + 1];
      }
      const c = P.length / 2;
      lines.push(`${it.side || '-'} ${it.layer.part} a${+it.alpha.toFixed(1)} d${n(x / c)},${n(y / c)} w${n(it.layer.w)}${bad ? ' BAD' + bad : ''}${it.layer.clip ? ' clip' : ''}${it.layer.visible ? '' : ' hid'}`);
    }
    return lines.join('\n');
  };
  test.onclick = () => {
    q('[data-e=closed]')?.click();
    say('รอสักครู่…', 1500);
    setTimeout(() => {
      const box = document.createElement('pre');
      box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:55vh;overflow:auto;margin:0;padding:8px;background:#fff;color:#000;font:10px/1.35 monospace;z-index:99';
      box.textContent = report() + '\n(แตะตรงนี้เพื่อปิด)';
      box.onclick = () => { box.remove(); q('[data-e=normal]')?.click(); };
      document.body.append(box);
      q('#stage')?.scrollIntoView();
    }, 1500);
  };

  // กล่อง confirm ใช้ไม่ได้ในหน้าเว็บ: ให้กดซ้ำเพื่อยืนยัน
  let last = '', at = 0;
  window.confirm = (msg) => {
    if (msg === last && Date.now() - at < 5000) { last = ''; return true; }
    last = msg; at = Date.now(); say(msg + ' — กดปุ่มเดิมอีกครั้งเพื่อยืนยัน');
    return false;
  };

  // บันทึก .vtm ผ่านความสามารถดาวน์โหลดของหน้าเว็บ
  const local = VT.app.exportFile;
  VT.app.exportFile = async () => {
    if (!window.claude?.use) return local();
    const dl = await window.claude.use('downloads');
    const data = VT.app?.serialize();
    if (!dl || !data) return say('หน้านี้บันทึกไฟล์ไม่ได้ในตอนนี้');
    try { await dl.save({ filename: 'my-vtuber.vtm.json', data }); say('บันทึกแล้ว'); }
    catch (e) { say('ไม่ได้บันทึกไฟล์'); }
  };
})();
