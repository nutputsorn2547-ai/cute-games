// Phase 3 multiplayer acceptance test: REAL accounts in SEPARATE browser contexts (separate storage =
// separate browsers) against a running Supabase (local: npm run db:start). Every check reads what the
// OTHER player's browser shows (its own state / 3D scene / DOM), never a shared window.
// Usage: npm run build && npx vite preview --port 4173 &
//        node e2e/phase3.mjs http://127.0.0.1:4173/ http://127.0.0.1:54321 <anonKey> [shotsDir]
// Test setup that needs money or time (coins for shopping, a rent bill due now) is done with psql on the
// local DB container and is printed as SETUP; every game action itself goes through the UI.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.argv[2] ?? 'http://127.0.0.1:4173/';
const API = process.argv[3] ?? 'http://127.0.0.1:54321';
const KEY = process.argv[4] ?? process.env.SUPABASE_ANON_KEY;
const SHOTS = process.argv[5] ?? null;
if (!KEY) throw new Error('anon key needed');
const URL = `${BASE}?e2e`;
const run = Date.now().toString(36).slice(-6);
const results = [];
const errors = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const IGNORE = /GPU stall|THREE\.Clock|GL Driver|React DevTools|Failed to load resource|ERR_INTERNET_DISCONNECTED|WebSocket|net::ERR|refresh failed|status of 4\d\d/;
const sql = q => { console.log(`SETUP  ${q.slice(0, 110)}`); return execFileSync('docker', ['exec', 'supabase_db_cozy-life', 'psql', '-U', 'postgres', '-tAc', q]).toString().trim(); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (pl, name) => { if (SHOTS) await pl.pg.screenshot({ path: `${SHOTS}/${name}-${pl.tag}.png` }); };
const until = async (fn, ms = 20000, step = 300) => {
  const end = Date.now() + ms;
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch { /* page busy */ }
    if (Date.now() > end) return false;
    await sleep(step);
  }
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function openPage(pl) {
  const pg = await pl.ctx.newPage();
  pg.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(`${pl.tag}: ${m.text().slice(0, 200)}`); });
  pg.on('pageerror', e => errors.push(`${pl.tag} pageerror: ${e.message}`));
  await pg.goto(URL);
  await pg.waitForSelector('canvas', { timeout: 30000 });
  await pg.waitForFunction(() => !document.body.innerText.includes('กำลังจัดห้อง') && !!window.__cozyGame, null, { timeout: 60000, polling: 300 });
  return pg;
}
async function newPlayer(tag) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await ctx.route('**/net-config.json', r => r.fulfill({ json: { url: API, anonKey: KEY } }));
  const pl = { tag, ctx, email: `${tag}-${run}@example.test`, password: 'cozy-pass-123', username: `${tag}_${run}` };
  pl.pg = await openPage(pl);
  return pl;
}
const game = (pl, fn) => pl.pg.evaluate(fn);
const S = pl => pl.pg.evaluate(() => { const g = window.__cozyGame(); const n = window.__cozyNet.state(); return { save: g.save, edit: g.edit, panel: g.panel, mode: n.mode, conn: n.conn, active: n.active, snap: n.snap, chat: n.chat }; });
const chars = (pl, id) => pl.pg.evaluate(i => window.__cozyChars?.[i] ?? null, id);
const count = (pl, id) => pl.pg.evaluate(i => window.__cozyCount(`character:${i}`), id);
const click = (pl, sel) => pl.pg.click(`[data-testid=${sel}]`);
const closePanel = async pl => { if ((await S(pl)).panel) await pl.pg.keyboard.press('Escape'); };
const openPanel = async (pl, id) => game(pl, `window.__cozyGame().setPanel(${JSON.stringify(id)})`);
const lastToast = pl => pl.pg.evaluate(() => window.__cozyGame().toasts.map(t => t.text).join(' | '));

async function passCreator(pl) {
  const c = pl.pg.locator('[data-testid=creator]');
  if (await c.count()) { await click(pl, 'char-save'); await c.waitFor({ state: 'detached' }); }
}
async function register(pl, bring) {
  await passCreator(pl);
  await click(pl, 'net-chip');
  await click(pl, 'acct-register');
  await pl.pg.fill('[data-testid=acct-email]', pl.email);
  await pl.pg.fill('[data-testid=acct-password]', pl.password);
  await click(pl, 'acct-submit');
  await pl.pg.waitForSelector('[data-testid=acct-username]', { timeout: 20000 });
  await pl.pg.fill('[data-testid=acct-username]', pl.username);
  if (!bring) await pl.pg.uncheck('[data-testid=acct-bring]');
  await click(pl, 'acct-create');
  await until(async () => (await S(pl)).mode === 'online', 30000);
  pl.id = (await S(pl)).snap?.me;
}
async function login(pl) {
  await passCreator(pl);
  await click(pl, 'net-chip');
  await pl.pg.fill('[data-testid=acct-email]', pl.email);
  await pl.pg.fill('[data-testid=acct-password]', pl.password);
  await click(pl, 'acct-submit');
  return until(async () => (await S(pl)).mode === 'online', 30000);
}
const near = (a, b, d = 0.35) => !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) < d && a.floor === b.floor;

// =============================================================== 1. A creates a house, invites B
const A = await newPlayer('aa');
const B = await newPlayer('bb');
await register(A, true);
await register(B, false);
let sa = await S(A), sb = await S(B);
check('[1] A and B registered (separate accounts, separate browsers)', sa.mode === 'online' && sb.mode === 'online' && A.id && B.id && A.id !== B.id);
check('[1] A has a house with the starter room from the server', sa.snap.house.owner_id === A.id && sa.save.house.layout.length >= 10);
check('[1] guest character + room were brought into A’s account', sa.snap.profile.local_import_at !== null && sa.snap.items.some(i => i.paid_from === 'import'));
check('[1] profile shows username', (await A.pg.textContent('[data-testid=profile-username]'))?.includes(A.username));
await closePanel(A); await closePanel(B);

// friend request (UI): A searches B, B accepts
await click(A, 'open-friends'); await click(A, 'ftab-search');
await A.pg.fill('[data-testid=search-input]', B.username);
await click(A, 'search-go');
await A.pg.click(`[data-testid=result-${B.username}] [data-testid=add-friend]`);
await click(B, 'open-friends');
await click(B, 'ftab-requests');
check('[1] B receives A’s friend request in realtime', !!(await until(() => B.pg.locator('[data-testid=req-in]').count(), 15000)));
await B.pg.click('[data-testid=req-in] [data-testid=req-accept]');
await click(A, 'ftab-friends');
check('[1] A sees B in the friends list', !!(await until(() => A.pg.locator(`[data-testid=friend-${B.username}]`).count(), 15000)));
check('[1] friend status shows Online', !!(await until(async () => /ออนไลน์|อยู่ในบ้านร่วม/.test(await A.pg.textContent(`[data-testid=friend-${B.username}] [data-testid=friend-status]`)), 15000)));
await A.pg.click(`[data-testid=friend-${B.username}] [data-testid=invite-friend]`);
await click(B, 'ftab-invites');
check('[1] B receives the house invitation', !!(await until(() => B.pg.locator('[data-testid=invite-in]').count(), 15000)));
await B.pg.click('[data-testid=invite-in] [data-testid=invite-accept]');
const joined = await until(async () => (await S(B)).snap?.house.id === sa.snap.house.id && (await S(A)).snap.members.length === 2, 20000);
check('[1] B joined A’s house; A’s house now has 2 members', !!joined);
await closePanel(A); await closePanel(B);

// =============================================================== 2. both online together
const mateA = await until(async () => (await B.pg.getAttribute(`[data-testid=mate-${A.username}]`, 'data-status')) !== 'offline' && 'ok', 20000);
const mateB = await until(async () => (await A.pg.getAttribute(`[data-testid=mate-${B.username}]`, 'data-status')) !== 'offline' && 'ok', 20000);
check('[2] A and B see each other online in the house', !!mateA && !!mateB);
check('[2] each browser draws exactly one character per player', (await count(A, A.id)) === 1 && (await count(A, B.id)) === 1 && (await count(B, A.id)) === 1 && (await count(B, B.id)) === 1);
const streamOk = await until(async () => (await chars(A, B.id))?.streamed && (await chars(B, A.id))?.streamed, 20000);
check('[2] each sees the other’s character from the live stream', !!streamOk);
await shot(A, '02-together'); await shot(B, '02-together');

// =============================================================== 3. A walks to the desk, B sees it
await click(A, 'open-focus');
await click(A, 'preset-25-5');
await click(A, 'start-focus');
const seated = await until(async () => { const c = await chars(A, A.id); return c && c.anim === 'typing' && c; }, 40000);
check('[3] A walks to the desk and works (A’s own view)', !!seated);
const seenAtDesk = await until(async () => { const c = await chars(B, A.id); return c && c.streamed && c.anim === 'typing' && near(c, seated) && c; }, 15000);
check('[3] B sees A at the desk, typing', !!seenAtDesk, seenAtDesk ? `B sees (${seenAtDesk.x.toFixed(2)}, ${seenAtDesk.z.toFixed(2)}) vs A (${seated.x.toFixed(2)}, ${seated.z.toFixed(2)})` : '');
check('[3] B sees A’s status as Focusing', !!(await until(async () => (await B.pg.getAttribute(`[data-testid=mate-${A.username}]`, 'data-status')) === 'focus', 20000)));
await shot(B, '03-A-at-desk');
await click(A, 'cancel'); await click(A, 'confirm-cancel');

// emotes + chat ride the same channels
await sleep(1500);
await click(A, 'open-emotes'); await click(A, 'emote-wave');
check('[+] B sees A wave', !!(await until(async () => (await chars(B, A.id))?.anim === 'wave', 8000)));
await click(A, 'open-chat');
await A.pg.fill('[data-testid=chat-input]', 'สวัสดี B มาจัดบ้านกัน');
await click(A, 'chat-send');
check('[+] B gets the chat bubble + message', !!(await until(async () => (await B.pg.locator(`[data-testid=say-${A.id}]`).count()) > 0 && (await S(B)).chat.some(m => m.body.includes('มาจัดบ้าน')), 10000)));
await A.pg.fill('[data-testid=chat-input]', 'fuck นี่คำหยาบ');
await click(A, 'chat-send');
check('[+] bad words are masked by the server', !!(await until(async () => (await S(B)).chat.some(m => m.body === '**** นี่คำหยาบ'), 10000)));
await closePanel(A);

// =============================================================== 8. A buys shared furniture, B sees it
sql(`update wallets set coins = 2000 where user_id in ('${A.id}','${B.id}')`);
await until(async () => (await S(A)).save.wallet.coins === 2000 && (await S(B)).save.wallet.coins === 2000, 15000);
await click(A, 'nav-shop'); await click(A, 'shopcat-sofas'); await click(A, 'shop-item-sofa');
await click(A, 'buy-scope-house'); await click(A, 'buy'); await click(A, 'confirm-buy');
await A.pg.waitForSelector('[data-testid=place-now]', { timeout: 15000 });
await click(A, 'place-now');
await until(async () => (await S(A)).edit?.selected, 5000);
await click(A, 'edit-save');
const sofa = await until(async () => { const s = await S(A); const it = s.snap.items.find(i => i.item_id === 'sofa'); return it && s.snap.placements.some(p => p.uid === it.uid) && it; }, 15000);
check('[8] A bought a sofa as a shared item and placed it', !!sofa && sofa.scope === 'house' && (await S(A)).save.wallet.coins === 1820);
const bSeesSofa = await until(async () => { const s = await S(B); return s.save.items.some(i => i.uid === sofa.uid && i.scope === 'house') && s.save.house.layout.some(p => p.uid === sofa.uid); }, 15000);
check('[8] B sees the new shared sofa in the room', !!bSeesSofa);
check('[8] B’s coins untouched by A’s purchase', (await S(B)).save.wallet.coins === 2000);
await shot(B, '08-shared-sofa');

// =============================================================== 4. A moves the sofa, B sees the new position
const before = (await S(A)).save.house.layout.find(p => p.uid === sofa.uid);
await click(A, 'nav-edit');
await game(A, `window.__cozyGame().editSelect(${JSON.stringify(sofa.uid)})`);
let moved = null;
for (const dir of ['nudge-right', 'nudge-left', 'nudge-up', 'nudge-down']) {
  await click(A, dir); await click(A, dir);
  const d = (await S(A)).edit.draft.find(p => p.uid === sofa.uid);
  if (d && Math.hypot(d.pos[0] - before.pos[0], d.pos[2] - before.pos[2]) > 0.2) { moved = d; break; }
}
await click(A, 'edit-save');
await until(async () => !(await S(A)).edit, 10000);
const bAfter = await until(async () => { const p = (await S(B)).save.house.layout.find(x => x.uid === sofa.uid); return p && moved && Math.abs(p.pos[0] - moved.pos[0]) < 1e-3 && Math.abs(p.pos[2] - moved.pos[2]) < 1e-3 && p; }, 15000);
check('[4] A moved the sofa; B sees it at the new position', !!bAfter, moved ? `(${before.pos[0].toFixed(2)},${before.pos[2].toFixed(2)}) -> (${moved.pos[0].toFixed(2)},${moved.pos[2].toFixed(2)})` : 'no free spot');
check('[4] furniture history records who moved it', !!(await until(async () => (await S(B)).snap.history.some(h => h.item_uid === sofa.uid && h.action === 'move' && h.user_id === A.id), 10000)));

// A (owner) upgrades the house to L2 (more room); every member moves along
const itemsBeforeMove = (await S(A)).snap.items.filter(i => !i.fixture_of).map(i => i.uid).sort().join();
await click(A, 'nav-menu'); await click(A, 'nav-house'); await click(A, 'htab-move');
await click(A, 'move-2'); await click(A, 'confirm-move');
const upB = await until(async () => { const s = await S(B); return s.save.house.level === 2 && s.snap.members.length === 2; }, 20000);
check('[+] owner upgrades to L2; B moves along and sees the new house', !!upB && (await S(A)).save.wallet.coins === 320);
check('[+] house move kept every item (placed or stored), seen from B', (await S(B)).snap.items.filter(i => !i.fixture_of).map(i => i.uid).sort().join() === itemsBeforeMove);
await closePanel(A);

// B gets a personal bed (needed for 5/6/9)
await click(B, 'nav-shop'); await click(B, 'shopcat-beds'); await click(B, 'shop-item-bed');
if (await B.pg.locator('[data-testid=buy-scope-personal]').count()) await click(B, 'buy-scope-personal');
await click(B, 'buy'); await click(B, 'confirm-buy');
await B.pg.waitForSelector('[data-testid=place-now]', { timeout: 15000 });
await click(B, 'place-now');
const placing = await until(async () => (await S(B)).edit?.selected, 6000);
if (placing) { await click(B, 'edit-save'); await until(async () => !(await S(B)).edit, 10000); } else { await closePanel(B); const s = await S(B); if (s.edit) await click(B, 'edit-cancel'); }
let bBed = await until(async () => { const s = await S(B); const it = s.snap.items.find(i => i.item_id === 'bed' && i.owner_id === B.id); return it && s.snap.placements.some(p => p.uid === it.uid) && it; }, 15000);
if (bBed) {
  await click(B, 'nav-menu'); await click(B, 'nav-house'); await click(B, 'htab-members');
  await B.pg.selectOption(`[data-testid=member-${B.username}] [data-testid=bed-select]`, bBed.uid);
  const ok = await until(async () => (await S(B)).snap.members.find(m => m.user_id === B.id)?.bed_uid === bBed.uid, 10000);
  if (!ok) console.log('bed select:', await lastToast(B));
  await closePanel(B);
}
const bMember = (await S(A)).snap.members.find(m => m.user_id === B.id);
check('[+] B has an own bed (one bed per person)', !!bBed && bMember?.bed_uid === bBed.uid && (await S(A)).snap.members.find(m => m.user_id === A.id).bed_uid !== bBed.uid);

// =============================================================== 9. A tries to edit B's personal furniture
if (bBed) {
  await click(A, 'nav-edit');
  await game(A, `window.__cozyGame().editSelect(${JSON.stringify(bBed.uid)})`);
  const st = await S(A);
  check('[9] A cannot select B’s bed in Edit Room (UI refuses)', st.edit && st.edit.selected === null && /ของส่วนตัวของ/.test(await lastToast(A)));
  await click(A, 'edit-cancel');
  const pl = st.snap.placements.find(p => p.uid === bBed.uid);
  const res = await A.pg.evaluate(async ([uid, ver, pos]) => {
    try { await window.__cozyNet.rpc('save_layout', { p_expected_version: ver, p_changes: [{ uid, placed: true, floor: 0, pos: [pos[0] + 0.5, 0, pos[2]], q: 0, parent: null }] }); return 'accepted'; }
    catch (e) { return `${e.code}:${e.message}`; }
  }, [bBed.uid, st.snap.house.layout_version, pl.pos]);
  check('[9] server refuses A moving B’s bed with A’s real session (42501)', res.startsWith('42501'), res);
  const sell = await A.pg.evaluate(async uid => { try { await window.__cozyNet.rpc('sell_item', { p_uid: uid }); return 'sold'; } catch (e) { return e.message; } }, bBed.uid);
  check('[9] server refuses A selling B’s bed', sell !== 'sold', sell);
  const still = (await S(B)).snap.placements.find(p => p.uid === bBed.uid);
  check('[9] B’s bed is unchanged', still && still.pos[0] === pl.pos[0] && still.pos[2] === pl.pos[2]);
}

// =============================================================== 7. rent: A pays, B sees
for (const pl of [A, B]) {
  await click(pl, 'nav-menu'); await click(pl, 'nav-house'); await click(pl, 'htab-rent');
  if (await pl.pg.isChecked('[data-testid=autopay]')) await pl.pg.uncheck('[data-testid=autopay]');
}
await until(async () => (await S(A)).snap.members.every(m => !m.auto_pay), 10000);
sql(`update houses set next_due_at = now() + interval '12 hours' where id='${sa.snap.house.id}'`);
await A.pg.evaluate(() => window.__cozyNet.rpc('house_tick'));
const bill = await until(async () => (await S(B)).snap.bills.find(b => b.status === 'unpaid'), 15000);
check('[7] a rent bill arrives, split equally (175/175 of L2 rent 350)', !!bill && bill.amount === 350 && bill.shares.every(s => s.amount === 175));
const coinsBeforeRent = (await S(A)).save.wallet.coins;
await A.pg.waitForSelector('[data-testid=pay-rent]', { timeout: 10000 });
await click(A, 'pay-rent');
const bSees = await until(async () => {
  const t = await B.pg.textContent('[data-testid=rent-shares]').catch(() => '');
  return /จ่ายแล้ว/.test((await B.pg.textContent('[data-testid=share-other] [data-testid=share-state]').catch(() => '')) ?? '') && t;
}, 15000);
check('[7] B sees A’s share paid (and own share still due)', !!bSees && /ยังไม่จ่าย|ค้าง/.test(await B.pg.textContent('[data-testid=share-me] [data-testid=share-state]')));
check('[7] A charged exactly once', !!(await until(async () => (await S(A)).save.wallet.coins === coinsBeforeRent - 175, 8000)) && sql(`select count(*) from transactions where user_id='${A.id}' and kind='rent'`) === '1');
await shot(B, '07-rent');
await closePanel(A); await closePanel(B);

// =============================================================== 5. B closes the browser, A sees B go to bed
const bedPl = bBed ? (await S(A)).save.house.layout.find(p => p.uid === bBed.uid) : null;
await B.pg.close({ runBeforeUnload: true });
await sleep(300);
await B.ctx.close();
const offline = await until(async () => (await A.pg.getAttribute(`[data-testid=mate-${B.username}]`, 'data-status')) === 'offline', 20000);
check('[5] A sees B offline right after B closed the browser', !!offline);
const asleep = await until(async () => { const c = await chars(A, B.id); return c && c.anim === 'sleep' && c.lie > 0.9 && c; }, 45000);
check('[5] B’s character walks to bed and sleeps (A’s view)', !!asleep);
if (bedPl && asleep) check('[5] ... in B’s own bed', Math.hypot(asleep.x - bedPl.pos[0], asleep.z - bedPl.pos[2]) < 1.0, `dist ${Math.hypot(asleep.x - bedPl.pos[0], asleep.z - bedPl.pos[2]).toFixed(2)}`);
await shot(A, '05-B-asleep');
check('[5] nobody can control the offline character (no stream, brain only)', (await chars(A, B.id))?.streamed === false);

// =============================================================== 6. B comes back, wakes up, is controllable
const B2 = { ...B, tag: 'bb2', ctx: await browser.newContext({ viewport: { width: 1000, height: 700 } }) };
await B2.ctx.route('**/net-config.json', r => r.fulfill({ json: { url: API, anonKey: KEY } }));
B2.pg = await openPage(B2);
await login(B2);
const startsAsleep = await until(async () => { const c = await chars(B2, B.id); return c && c.lie > 0.9 && c; }, 8000, 100);
check('[6] B’s own view: starts in bed', !!startsAsleep);
const awake = await until(async () => { const c = await chars(B2, B.id); return c && c.lie < 0.05 && c.anim !== 'sleep' && c; }, 30000);
check('[6] B wakes up and gets up', !!awake);
await game(B2, `window.__cozyGame().sendCommand('stretch')`);
check('[6] B is controllable again (command works)', !!(await until(async () => (await chars(B2, B.id))?.anim === 'stretching', 10000)));
check('[6] A sees B online and awake via the stream', !!(await until(async () => { const c = await chars(A, B.id); return c?.streamed && c.lie < 0.05; }, 20000)));
check('[6] no duplicate characters after return', (await count(A, B.id)) === 1 && (await count(B2, B.id)) === 1 && (await count(B2, A.id)) === 1);

// =============================================================== 10. connection drop + return, no duplicate data
const chatBefore = (await S(A)).chat.length;
await A.ctx.setOffline(true);
await sleep(3000);
await click(B2, 'open-chat');
await B2.pg.fill('[data-testid=chat-input]', 'ส่งตอนเธอหลุด');
await click(B2, 'chat-send');
const sofaNow = (await S(B2)).save.house.layout.find(p => p.uid === sofa.uid);
await sleep(6000);
await A.ctx.setOffline(false);
const caught = await until(async () => (await S(A)).chat.some(m => m.body === 'ส่งตอนเธอหลุด'), 30000);
check('[10] after reconnect A has the chat sent while offline', !!caught);
const sa2 = await S(A);
check('[10] no duplicate chat messages', new Set(sa2.chat.map(m => m.id)).size === sa2.chat.length && sa2.chat.length === chatBefore + 1);
check('[10] members not duplicated (2)', sa2.snap.members.length === 2 && sa2.save.house.members.length === 2);
check('[10] furniture not duplicated', new Set(sa2.save.house.layout.map(p => p.uid)).size === sa2.save.house.layout.length && sa2.save.house.layout.find(p => p.uid === sofa.uid)?.pos[0] === sofaNow.pos[0]);
check('[10] one character per player after reconnect', (await count(A, A.id)) === 1 && (await count(A, B.id)) === 1);
const live = await until(async () => (await S(A)).conn === 'live', 20000);
check('[10] connection status back to live', !!live);
// idempotent purchase over a flaky connection: same intent twice = one charge
const coins0 = (await S(A)).save.wallet.coins;
const intent = `retry-${run}`;
const r1 = await A.pg.evaluate(i => window.__cozyNet.rpc('purchase_item', { p_item: 'plant', p_intent: i, p_scope: 'personal', p_pay_from: 'personal' }), intent);
const r2 = await A.pg.evaluate(i => window.__cozyNet.rpc('purchase_item', { p_item: 'plant', p_intent: i, p_scope: 'personal', p_pay_from: 'personal' }), intent);
await until(async () => (await S(A)).save.wallet.coins !== coins0, 10000);
check('[10] a retried purchase is charged once', r1 === r2 && (await S(A)).save.wallet.coins === coins0 - 40);

// =============================================================== extra: third player, full house, takeover
const C = await newPlayer('cc');
await register(C, false);
await closePanel(C);
await click(A, 'open-friends'); await click(A, 'ftab-invites'); await click(A, 'code-create');
const code = (await A.pg.textContent('[data-testid=code-value]', { timeout: 10000 }))?.trim();
await click(C, 'open-friends'); await click(C, 'ftab-invites');
await C.pg.fill('[data-testid=code-input]', code);
await click(C, 'code-redeem');
check('[+] 3rd player redeems the invite code -> waits for the owner', !!(await until(() => C.pg.locator('[data-testid=my-join-request]').count(), 10000)));
await click(A, 'ftab-invites');
await A.pg.waitForSelector('[data-testid=join-request] [data-testid=join-approve]', { timeout: 15000 });
await A.pg.click('[data-testid=join-request] [data-testid=join-approve]');
const three = await until(async () => (await S(C)).snap?.house.id === sa.snap.house.id && (await S(B2)).snap.members.length === 3, 20000);
check('[+] owner approves; 3 players now share the house (seen by B)', !!three);
check('[+] C’s character appears for A and B (one each)', !!(await until(async () => (await count(A, C.id)) === 1 && (await count(B2, C.id)) === 1, 15000)));
await shot(B2, '12-three-players');
await closePanel(A); await closePanel(C);
const A2pg = await openPage(A);
const took = await until(async () => (await A.pg.locator('[data-testid=takeover]').count()) > 0, 40000);
check('[+] same account in a 2nd tab: the first tab hands over control (no double character)', !!took && (await count(B2, A.id)) === 1);
await A2pg.close();
await A.pg.click('[data-testid=play-here]');

console.log(`\nplayers: A, B (closed + returned), C · errors: ${errors.length}`);
for (const e of errors.slice(0, 10)) console.log('  ', e);
const failed = results.filter(x => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED:', failed.map(f => f.name).join(' | '));
await browser.close();
process.exit(failed.length || errors.length ? 1 : 0);
