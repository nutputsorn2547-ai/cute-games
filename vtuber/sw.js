// ใช้ได้ตอนเน็ตหลุด และเปิดเร็วขึ้น
// หน้าแรก: เอาของใหม่จากเน็ตก่อน ช้าหรือหลุดค่อยใช้ที่เก็บไว้ · ไฟล์ที่มีเลขรุ่น (?v=) ไม่เปลี่ยนแล้ว ใช้ที่เก็บไว้ได้ทันที
const APP = 'vtm-app', LIB = 'vtm-lib', ROOT = new URL('./', self.location).href, HOME = ROOT + 'index.html';
const LIBS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const isLib = (u) => LIBS.includes(u.hostname) || (u.hostname === 'storage.googleapis.com' && u.pathname.startsWith('/mediapipe-models/'));
const filesOf = (html) => [...html.matchAll(/(?:src|href)="((?:js|css|model|img|vendor)\/[^"]+|manifest\.webmanifest)"/g)].map((m) => new URL(m[1], ROOT).href);
// เก็บรุ่นใหม่ให้ครบก่อน แล้วค่อยเปลี่ยนหน้าแรก เน็ตหลุดกลางทางจะได้ไม่เหลือรุ่นครึ่ง ๆ
async function keep(html) {
  const c = await caches.open(APP), want = filesOf(html);
  const old = await c.match(HOME); if (old && (await old.text()) === html) return;
  await Promise.all(want.map(async (u) => { if (u.includes('?v=') && await c.match(u)) return; const r = await fetch(u, { cache: u.includes('?v=') ? 'default' : 'no-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); }));
  await c.put(HOME, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  const live = new Set(want);
  for (const k of await c.keys()) if (k.url.includes('?v=') && !live.has(k.url)) await c.delete(k);
}
self.addEventListener('install', (e) => e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then((r) => r.text()).then(keep).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
async function page(e) {
  const c = await caches.open(APP), net = fetch(e.request).then((r) => { if (r.ok) e.waitUntil(r.clone().text().then(keep).catch(() => {})); return r; });
  const saved = await c.match(HOME);
  if (!saved) return net;
  return Promise.race([net.catch(() => saved), new Promise((ok) => setTimeout(() => ok(saved), 3500))]).then((r) => (r.ok || r === saved ? r : saved));
}
async function file(e, versioned) {
  const c = await caches.open(APP), hit = await c.match(e.request.url);
  if (hit && versioned) return hit;
  const net = fetch(e.request).then((r) => { if (r.status === 200) e.waitUntil(c.put(e.request.url, r.clone())); return r; });
  if (!hit) return net;
  e.waitUntil(net.catch(() => {}));
  return hit;
}
async function lib(e) {
  const c = await caches.open(LIB), hit = await c.match(e.request.url);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (r.ok || r.type === 'opaque') e.waitUntil(c.put(e.request.url, r.clone()).catch(() => {}));
  return r;
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  const u = new URL(e.request.url);
  if (isLib(u)) return e.respondWith(lib(e));
  if (!u.href.startsWith(ROOT) || u.search.startsWith('?look')) return;
  if (e.request.mode === 'navigate') { if (u.pathname === new URL(ROOT).pathname || u.pathname.endsWith('/index.html')) e.respondWith(page(e)); return; }
  e.respondWith(file(e, u.search.startsWith('?v=')));
});
