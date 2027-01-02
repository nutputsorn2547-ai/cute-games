'use strict';
// กันงานหาย: สำรองทุกตัวละครเป็นไฟล์เดียว กู้คืน และเตือนเมื่อแก้ไปเยอะแล้วยังไม่ได้สำรอง
// ไฟล์ = บรรทัดละหนึ่งรายการ (JSON) บรรทัดแรกบอกชนิด บรรทัดสุดท้ายบอกจำนวน ไฟล์ขาดกลางทางจะรู้ได้
(() => {
const VT = window.VT, app = VT.app, el = app.el, store = VT.store;
const MARK = 'vtuber-maker-backup', KEY = 'vtm-backup', NAMES = { last: 'งานล่าสุด', 'example-mine': 'มะลิ', 'example-firefly': 'หิ่งห้อย' };
const MINUTES = 10, DAY = 864e5;
const read = () => { try { return { at: 0, edits: {}, later: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { at: 0, edits: {}, later: 0 }; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...v })); } catch { /* เตือนได้แค่รอบนี้ */ } };
const goodId = (id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id);
// ลายนิ้วมือของงาน ใช้ดูว่าเคยกู้คืนชิ้นนี้ไปแล้วหรือยัง
function print(text) { let a = 5381, b = 52711; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return `${text.length.toString(36)}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`; }
const chars = async () => (await store.get('chars')) || [];

/* ---------- สำรอง ---------- */
async function make() {
  await app.saveNow(true);
  const list = await chars(), wears = (await store.get('wears')) || [], parts = [];
  let n = 0;
  const line = (key, value) => { if (value === undefined || value === null) return; parts.push(JSON.stringify({ key, value }) + '\n'); n++; };
  for (const c of list) line(`char:${c.id}`, await store.get(`char:${c.id}`));
  for (const k of Object.keys(NAMES)) line(k, await store.get(k));
  for (const w of wears) line(`wear:${w.id}`, await store.get(`wear:${w.id}`));
  line('backdrop', await store.get('backdrop'));
  // รูปพื้นหลังของฉากไลฟ์ เก็บเฉพาะที่ยังมีฉากใช้อยู่
  for (const id of new Set(parts.flatMap((t) => (t.startsWith('{"key":"wear:') ? [] : [...t.matchAll(/\\"pic\\":\\"([a-z0-9]{6,20})\\"/g)].map((m) => m[1]))))) line(`showpic:${id}`, await store.get(`showpic:${id}`));
  parts.unshift(JSON.stringify({ app: MARK, version: 1, at: Date.now(), chars: list, wears }) + '\n');
  parts.push(JSON.stringify({ end: true, n }) + '\n');
  return { blob: new Blob(parts, { type: 'application/json' }), count: list.length };
}
let busy = false;
async function save() {
  if (busy) return false;
  busy = true; render();
  app.status('กำลังรวมทุกตัวละคร …', 0);
  try {
    navigator.storage?.persist?.().catch(() => {});
    const { blob, count } = await make(), name = `vtuber-maker-backup-${new Date().toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', '')}.json`;
    if (await VT.saveFile(name, blob) === false) return false;
    write({ at: Date.now(), edits: {}, later: 0 });
    app.status(`สำรอง ${count ? `${count} ตัวละคร` : 'งานที่เปิดอยู่'} แล้ว (${(blob.size / 1e6).toFixed(1)} MB) ดูในโฟลเดอร์ดาวน์โหลด แล้วเก็บไว้ในไดรฟ์ด้วยจะปลอดภัยกว่า`, 9000);
    window.dispatchEvent(new Event('vt-backup'));
    return true;
  } catch (err) { console.error(err); app.status('สำรองไม่สำเร็จ: ' + err.message, 9000); return false; } finally { busy = false; render(); }
}

/* ---------- กู้คืน ---------- */
// อ่านทีละท่อน ไฟล์ใหญ่จะได้ไม่กินแรมทีเดียว
async function* lines(file) {
  const dec = new TextDecoder(), STEP = 4 << 20;
  let rest = [];
  for (let i = 0; i < file.size; i += STEP) {
    const bits = dec.decode(await file.slice(i, i + STEP).arrayBuffer(), { stream: i + STEP < file.size }).split('\n');
    rest.push(bits[0]);
    for (let j = 1; j < bits.length; j++) { const t = rest.join(''); rest = [bits[j]]; if (t.trim()) yield t; }
  }
  const t = rest.join(''); if (t.trim()) yield t;
}
VT.isBackup = async (file) => (await file.slice(0, 200).text()).includes(`"${MARK}"`);
// ตัวเริ่มต้นที่ไม่เคยแก้ ไม่ต้องเพิ่มเป็นตัวใหม่
async function untouched(key, text) {
  const id = { 'example-mine': 'example', 'example-firefly': 'firefly' }[key]; if (!id) return false;
  const plain = async (t) => { const m = await VT.deserialize(t); delete m.settings.example; delete m.settings.view; delete m.charId; return VT.serialize(m); };
  return await plain(text) === await plain(JSON.stringify(await app.starterData(id)));
}
async function addChar(key, text, meta, seen) {
  if (typeof text !== 'string') return 'bad';
  const mark = print(text), id = key.startsWith('char:') ? key.slice(5) : '';
  if (seen.has(mark)) return 'same';
  const data = JSON.parse(text);
  if (data.app !== 'vtuber-maker' || !Array.isArray(data.layers) || !data.layers.length) return 'bad';
  if (!id && await untouched(key, text)) return 'same';
  const all = await chars(), taken = !id || !goodId(id) || all.some((c) => c.id === id) || !!await store.get(`char:${id}`);
  const now = taken ? Date.now().toString(36) + Math.random().toString(36).slice(2, 5) : id;
  data.charId = now; delete data.settings?.example;
  const out = taken ? JSON.stringify(data) : text, model = await VT.deserialize(out); // เปิดไม่ได้จะหยุดตรงนี้ ไม่เขียนทับอะไร
  let name = String(meta?.name || NAMES[key] || 'ตัวละคร').slice(0, 60);
  if (all.some((c) => c.name === name)) { let i = 1; const base = `${name} (จากไฟล์สำรอง`; do { name = `${base}${i > 1 ? ' ' + i : ''})`; i++; } while (all.some((c) => c.name === name)); }
  await store.put(`char:${now}`, out);
  await store.put('chars', [...all, { id: now, name, thumb: VT.library.thumb(model), from: mark }]);
  seen.add(mark);
  return 'new';
}
async function restore(file) {
  if (busy) return;
  busy = true;
  const count = { new: 0, same: 0, bad: 0, wear: 0 };
  let head = null, end = null, n = 0, stop = '';
  try {
    app.status('กำลังกู้คืน … อย่าเพิ่งปิดหน้านี้', 0);
    await app.saveNow(true);
    const seen = new Set(); // ทุกงานที่มีอยู่แล้วในเครื่องนี้
    for (const c of await chars()) { if (c.from) seen.add(c.from); const t = await store.get(`char:${c.id}`); if (t) seen.add(print(t)); }
    for (const k of Object.keys(NAMES)) { const t = await store.get(k); if (t) seen.add(print(t)); }
    for await (const t of lines(file)) {
      let d; try { d = JSON.parse(t); } catch { count.bad++; continue; }
      if (!head) { if (d.app !== MARK) throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ VTuber Maker'); head = d; continue; }
      if (d.end) { end = d; continue; }
      n++;
      const key = String(d.key || '');
      try {
        if (key.startsWith('char:') || key in NAMES) {
          const r = await addChar(key, d.value, (head.chars || []).find((c) => `char:${c.id}` === key), seen);
          count[r]++;
          app.status(`กำลังกู้คืน … ${count.new} ตัวละคร`, 0);
        } else if (key.startsWith('wear:')) {
          const w = (head.wears || []).find((x) => `wear:${x.id}` === key), mine = (await store.get('wears')) || [];
          if (w && goodId(w.id) && typeof d.value === 'string' && !mine.some((x) => x.id === w.id)) { await store.put(key, d.value); await store.put('wears', [...mine, w]); count.wear++; }
        } else if (/^showpic:[a-z0-9]{6,20}$/.test(key)) { if (typeof d.value === 'string' && d.value.startsWith('data:image/') && !await store.get(key)) await store.put(key, d.value);
        } else if (key === 'backdrop' && !await store.get('backdrop') && typeof d.value?.data === 'string' && d.value.data.startsWith('data:image/')) await store.put('backdrop', d.value);
      } catch (err) {
        console.error(err); count.bad++;
        if (err?.name === 'QuotaExceededError') { stop = 'พื้นที่ในเบราว์เซอร์เต็ม'; break; }
      }
    }
    if (!head) throw new Error('ไฟล์ว่างหรืออ่านไม่ได้');
    const cut = !stop && (!end || end.n !== n);
    app.status([`กู้คืนแล้ว ${count.new} ตัวละคร`, count.same && `มีอยู่แล้ว ${count.same}`, count.wear && `ของในตู้เสื้อผ้า ${count.wear}`, count.bad && `อ่านไม่ได้ ${count.bad}`, cut && 'ไฟล์สำรองไม่ครบ อาจดาวน์โหลดไม่เสร็จ', stop].filter(Boolean).join(' · '), 12000);
    if (count.wear) VT.wardrobe?.reload?.();
    VT.library.open();
  } catch (err) { console.error(err); app.status('กู้คืนไม่ได้: ' + err.message, 9000); } finally { busy = false; }
  return { ...count, whole: !!end && end.n === n };
}

/* ---------- เตือน ---------- */
const bar = el('div', { id: 'remind', hidden: true });
bar.setAttribute('role', 'status');
document.querySelector('aside').append(bar);
let minute = 0;
app.hooks.change.add(() => {
  const m = Math.floor(Date.now() / 60000), k = app.model?.charId || app.model?.settings.example || 'last';
  if (m === minute || !app.model) return;
  minute = m;
  const e = read().edits; e[k] = (e[k] || 0) + 1; write({ edits: e });
});
const worked = () => Object.values(read().edits).reduce((a, b) => a + b, 0);
const quiet = () => document.hidden || document.body.matches('.clean, .campage, .obs') || app.tab === 'paint' || VT.lightPen?.on || VT.coach?.on || VT.party?.on || !!document.querySelector('.party-sheet:not([hidden])') || app.camOn || !document.querySelector('#chars').hidden;
async function check() {
  const s = read();
  if (!bar.hidden) { if (quiet()) bar.hidden = true; return; }
  if (VT.obsPage || busy || quiet() || Date.now() < s.later) return;
  const n = worked(), list = await chars();
  const never = !s.at && list.length > 0, old = s.at && n >= 3 && Date.now() - s.at > 7 * DAY;
  if (n < MINUTES && !never && !old) return;
  const later = () => { write({ later: Date.now() + DAY }); bar.hidden = true; };
  bar.replaceChildren(el('p', {}, el('strong', { textContent: never && n < MINUTES ? `มี ${list.length} ตัวละครที่ยังไม่เคยสำรอง` : 'แก้ไปเยอะแล้ว สำรองเก็บไว้ไหม' }), 'งานอยู่ในเบราว์เซอร์นี้เท่านั้น ล้างข้อมูลเว็บแล้วหายหมด'),
    el('div', { className: 'row' }, el('button', { type: 'button', className: 'primary', textContent: 'สำรองเป็นไฟล์', onclick: async () => { if (await save()) bar.hidden = true; } }), el('button', { type: 'button', textContent: 'เตือนพรุ่งนี้', onclick: later })));
  bar.hidden = false;
}
if (!VT.obsPage) { setTimeout(check, 20000); setInterval(check, 15000); }

/* ---------- ในหน้าต่างเลือกตัวละคร ---------- */
let host = null;
function render() {
  if (!host) return;
  const s = read(), n = worked();
  host.replaceChildren(el('h3', { textContent: 'กันงานหาย' }),
    el('p', { className: 'hint', textContent: 'ตัวละครเก็บอยู่ในเบราว์เซอร์เครื่องนี้ ถ้าล้างข้อมูลเว็บหรือเปลี่ยนเครื่อง จะหายไป' }),
    el('p', { className: 'state' + (s.at && !n ? ' good' : ''), textContent: !s.at ? 'ยังไม่เคยสำรอง' : `สำรองล่าสุด ${new Date(s.at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}${n ? ' · มีการแก้หลังจากนั้น' : ' · ยังไม่มีการแก้ใหม่'}` }),
    el('button', { type: 'button', className: 'wide primary', disabled: busy, textContent: busy ? 'กำลังสำรอง …' : 'สำรองทุกตัวละครเป็นไฟล์เดียว', onclick: save }),
    el('button', { type: 'button', className: 'wide', textContent: 'กู้คืนจากไฟล์สำรอง', onclick: () => document.querySelector('#projFile').click() }));
}
// ส่งออกทีละตัวก็นับว่าตัวนั้นสำรองแล้ว
const single = app.exportFile;
app.exportFile = async () => { await single(); if (window.claude?.use) return; const e = read().edits; delete e[app.model?.charId || app.model?.settings.example || 'last']; write({ edits: e }); };
VT.backup = { save, restore, make, check, box() { host = el('div', { className: 'keepsafe' }); render(); return host; }, get info() { return { ...read(), worked: worked() }; } };
})();
