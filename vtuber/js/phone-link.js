'use strict';
// ฝั่งคอม: แสดง QR และรับค่าท่าทางจากมือถือ (ใช้ได้เมื่อเปิดผ่าน start-phone.command)
(() => {
const VT = window.VT;
VT.phone = {
  raw: null,
  lastSeen: 0,
  url: null,
  get active() { return !!this.raw && performance.now() - this.lastSeen < 1500; },
};

async function poll() {
  let seq = 0;
  for (;;) {
    try {
      const r = await fetch(`/phone/poll?since=${seq}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      // ตัวเชื่อมถูกเปิดใหม่ เลขลำดับจะเริ่มนับใหม่
      seq = data.seq;
      if (data.raw) { VT.phone.raw = data.raw; VT.phone.lastSeen = performance.now(); }
    } catch {
      seq = 0;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
  }
}

async function findServer() {
  if (!location.protocol.startsWith('http')) return null;
  try {
    const r = await fetch('/phone/info', { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
const ready = findServer().then((info) => {
  if (info) { VT.phone.url = info.url; poll(); }
  return info;
});

async function showQr(box) {
  const info = await ready;
  const say = (html) => (box.innerHTML = html);
  if (!info) return say('<p>ปิดแท็บนี้ แล้วดับเบิลคลิกไฟล์ <b>start-phone.command</b> ในโฟลเดอร์โปรแกรม หน้าใหม่จะเปิดขึ้นเอง จากนั้นกดปุ่มนี้อีกครั้ง</p>');
  if (!info.url) return say('<p>คอมพิวเตอร์ยังไม่ได้ต่อ Wi-Fi หรือ LAN ต่อแล้วเปิด start-phone.command ใหม่</p>');
  try {
    const { default: qrcode } = await import('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm');
    const qr = qrcode(0, 'M');
    qr.addData(info.url);
    qr.make();
    say(qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true }));
  } catch {
    say('<p>สร้าง QR ไม่ได้ พิมพ์ลิงก์ด้านล่างในมือถือแทน</p>');
  }
  const link = document.createElement('code');
  link.textContent = info.url;
  const help = document.createElement('p');
  help.innerHTML = '1. มือถือต้องอยู่ Wi-Fi เดียวกับคอม<br>2. สแกนด้วยแอปกล้อง<br>3. ครั้งแรกจะเตือนว่าไม่ปลอดภัย เพราะคอมสร้างใบรับรองเอง: iPhone กด “แสดงรายละเอียด” → “เข้าชมเว็บไซต์นี้” · Android กด “ขั้นสูง” → “ดำเนินการต่อ”<br>4. กด “เปิดกล้องและเชื่อมต่อ”';
  box.append(link, help);
}

document.querySelector('#qrBtn').onclick = () => {
  const box = document.querySelector('#qrBox');
  box.hidden = !box.hidden;
  if (!box.hidden) showQr(box);
};
})();
