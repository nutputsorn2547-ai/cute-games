// Phase 2 acceptance test in a real browser (Playwright + fake clock).
// Usage: npm run build && npx vite preview --port 4173 &  then  node e2e/phase2.mjs http://127.0.0.1:4173/ [shotsDir]
// `?e2e` turns on a read-only probe (world->screen projection + state snapshot) so real pointer drags can be aimed.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.argv[2] ?? 'http://127.0.0.1:4173/';
const URL = `${BASE}?e2e`;
const SHOTS = process.argv[3] ?? null;
const SAVE_KEY = 'cozy-life:save';
const DAY = 86_400_000;
const results = [];
const errors = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const IGNORE = /GPU stall|THREE\.Clock|GL Driver|Download the React DevTools/;
const shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${name}.png` }); };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function newPage(ctx) {
  const p = await ctx.newPage();
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !IGNORE.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  p.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  return p;
}
async function ready(pg) {
  await pg.waitForSelector('canvas', { timeout: 20000 });
  await pg.waitForFunction(() => !document.body.innerText.includes('กำลังจัดห้อง') && !!window.__cozyProject, null, { timeout: 40000, polling: 250 });
  // Phase 4 meals spend coins at meal times; the exact coin checks here are about rent and the
  // shop, so the daily-life system is switched off (it is covered by e2e/phase4.mjs)
  await pg.evaluate(() => window.__cozyGame().setSettings({ lifeSim: false }));
}
const state = pg => pg.evaluate(() => { const s = window.__cozyGame(); return { save: s.save, edit: s.edit, viewFloor: s.viewFloor }; });
const stored = pg => pg.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), SAVE_KEY);
const coins = async pg => Number((await pg.textContent('[data-testid=coins]')).replace(/[^\d]/g, ''));
// test setup through the game's own Import Save (Settings) path, so the running app doesn't overwrite it
const seedCoins = (pg, n) => pg.evaluate(async c => { const g = window.__cozyGame(); const d = JSON.parse(g.exportSave()); d.wallet.coins = c; await g.importSave(JSON.stringify(d)); }, n);
const menu = async (pg, id) => { await pg.click('[data-testid=nav-menu]'); await pg.click(`[data-testid=nav-${id}]`); };
const flushed = pg => pg.waitForFunction(k => { const s = window.__cozyGame(); const d = JSON.parse(localStorage.getItem(k) ?? 'null'); return d && JSON.stringify(d.house.layout) === JSON.stringify(s.save.house.layout) && d.wallet.coins === s.save.wallet.coins; }, SAVE_KEY, { timeout: 10000 });
const screenOf = (pg, pos) => pg.evaluate(([x, y, z]) => window.__cozyProject(x, y, z), pos);
/** press on an item, drag in small steps to a world point, release (mouse or touch) */
async function dragItem(pg, uid, to, { touch = null, during } = {}) {
  const st = await state(pg);
  const p = st.edit.draft.find(x => x.uid === uid);
  const [sx, sy] = await screenOf(pg, [p.pos[0], p.pos[1] + 0.25, p.pos[2]]);
  const [tx, ty] = await screenOf(pg, [to[0], p.pos[1], to[1]]);
  const steps = 12;
  if (touch) {
    const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(sx, sy) });
    for (let i = 1; i <= steps; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(sx + (tx - sx) * i / steps, sy + (ty - sy) * i / steps) });
    if (during) await during();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await pg.mouse.move(sx, sy);
    await pg.mouse.down();
    await pg.mouse.move(tx, ty, { steps });
    if (during) await during();
    await pg.mouse.up();
  }
  await pg.waitForTimeout(200);
  return (await state(pg)).edit.draft.find(x => x.uid === uid);
}

// ======================= desktop =======================
const T0 = new Date('2026-12-03T10:00:00+07:00').getTime();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
let p = await newPage(ctx);
await p.clock.install({ time: T0 });
await p.goto(URL);
await ready(p);

// 1) Character Creator on first run, with a live 3D preview
check('creator opens on first run', await p.locator('[data-testid=creator]').count() === 1);
check('creator shows 3D preview (canvas, not an image)', await p.locator('[data-testid=creator] [data-testid=character-preview] canvas').count() === 1);
await p.fill('[data-testid=char-name]', 'มะปราง');
await p.click('[data-testid=gender-female]');
await p.click('[data-testid=ctab-face]');
await p.click('[data-testid=eye-Sparkle]');
await p.click('[data-testid=mouth-Cat]');
await p.click('[data-testid=char-random]');
await p.click('[data-testid=ctab-body]');
const randomName = await p.inputValue('[data-testid=char-name]');
await p.click('[data-testid=char-reset]');
await p.click('[data-testid=ctab-body]');
check('randomize/reset keep the name', randomName === 'มะปราง' && (await p.inputValue('[data-testid=char-name]')) === 'มะปราง');
await p.click('[data-testid=ctab-face]');
await p.click('[data-testid=eye-Sparkle]');
await p.click('[data-testid=mouth-Cat]');
await p.click('[data-testid=ctab-body]');
await p.click('[data-testid=gender-female]');
await shot(p, 'p2-creator');
await p.click('[data-testid=char-save]');
await p.waitForSelector('[data-testid=creator]', { state: 'detached' });
await p.waitForTimeout(700);
let sv = await stored(p);
check('character saved', sv.character.name === 'มะปราง' && sv.character.gender === 'female' && sv.character.eyeStyle === 'Sparkle' && sv.character.mouthStyle === 'Cat' && sv.flags.characterCreated === true,
  `${sv.character.gender}/${sv.character.eyeStyle}/${sv.character.mouthStyle}`);

// test setup: give the wallet enough coins for the shop/upgrade checks (a real player earns these by focusing)
await seedCoins(p, 8000);
await p.reload();
await ready(p);
check('creator not shown again after reload', await p.locator('[data-testid=creator]').count() === 0);
check('name shown after reload', (await p.textContent('header')).includes('มะปราง'));
check('starter house: L1 with bathroom fixtures', (await state(p)).save.items.filter(i => i.fixtureOf === 'l1').length === 2);

// 2) Shop: preview, buy, coins deducted once, item to inventory
await p.click('[data-testid=nav-shop]');
await p.click('[data-testid=shopcat-wardrobes]');
await p.click('[data-testid=shop-item-dresser]');
check('shop item preview is 3D', await p.locator('[data-testid=shop] [data-testid=item-preview] canvas').count() === 1);
check('shop shows price from config', (await p.textContent('[data-testid=shop-item-price]')).includes('110'));
const c0 = await coins(p);
const n0 = (await state(p)).save.items.length;
await p.click('[data-testid=buy]');
// double-click the confirm: must charge once
await p.locator('[data-testid=confirm-buy]').dblclick().catch(() => {});
await p.waitForTimeout(300);
const c1 = await coins(p);
let st = await state(p);
check('buy deducts the price once', c0 - c1 === 110, `${c0} -> ${c1}`);
check('bought item added once (personal, owned by me)', st.save.items.length === n0 + 1 && st.save.items.at(-1).itemId === 'dresser' && st.save.items.at(-1).ownerId === st.save.player.id);
const dresserUid = st.save.items.at(-1).uid;
check('purchase transaction logged', st.save.transactions.some(t => t.amount === -110));
await shot(p, 'p2-shop');

// 3) Place now -> Edit Room
await p.click('[data-testid=place-now]');
await p.waitForSelector('[data-testid=editbar]');
st = await state(p);
check('place-now enters edit mode with the item placed', !!st.edit && st.edit.draft.some(x => x.uid === dresserUid) && st.edit.selected === dresserUid);
check('timer and nav hidden while editing', await p.locator('[data-testid=open-focus]').count() === 0 && await p.locator('[data-testid=nav-shop]').count() === 0);
const before = st.edit.draft.find(x => x.uid === dresserUid);

// drag to a free spot (mouse)
let sawGhost = '';
let after = await dragItem(p, dresserUid, [0.6, 1.6], { during: async () => { sawGhost = await p.textContent('[data-testid=edit-hint]'); await shot(p, 'p2-drag-ghost'); } });
check('drag shows a placement ghost hint', /วางตรงนี้ได้|🔴/.test(sawGhost), sawGhost);
check('drag moves the item and snaps to the grid', (after.pos[0] !== before.pos[0] || after.pos[2] !== before.pos[2]) && Math.abs(after.pos[1]) < 1e-6, `${before.pos} -> ${after.pos}`);
// drag onto the bed: red ghost, release does not move it
const bed = st.edit.draft.find(x => x.itemId === 'bed');
let redHint = '';
const kept = await dragItem(p, dresserUid, [bed.pos[0], bed.pos[2]], { during: async () => { redHint = await p.textContent('[data-testid=edit-hint]'); await shot(p, 'p2-drag-red'); } });
check('invalid spot shows red with a reason', redHint.includes('🔴'), redHint);
check('invalid drop does not move the item', kept.pos[0] === after.pos[0] && kept.pos[2] === after.pos[2]);
// rotate / undo / colour
const q0 = kept.q;
await p.click('[data-testid=edit-rotate]');
let q1 = (await state(p)).edit.draft.find(x => x.uid === dresserUid).q;
check('rotate in 90° steps', q1 === (q0 + 1) % 4, `${q0} -> ${q1}`);
await p.click('[data-testid=edit-undo]');
q1 = (await state(p)).edit.draft.find(x => x.uid === dresserUid).q;
check('undo restores the rotation', q1 === q0);
await p.click('[data-testid=edit-selected] [role=radio] >> nth=2');
const col = (await state(p)).edit.colors[dresserUid];
check('recolour a colourable item', typeof col === 'string' && col.startsWith('#'), col);
// nudge with buttons (no drag needed)
const pn = (await state(p)).edit.draft.find(x => x.uid === dresserUid).pos;
await p.click('[data-testid=nudge-right]');
const pn2 = (await state(p)).edit.draft.find(x => x.uid === dresserUid).pos;
check('arrow buttons move by one grid step', Math.abs(pn2[0] - pn[0] - 0.25) < 1e-6 || (await p.textContent('[data-testid=edit-hint]')).includes('🔴'), `${pn} -> ${pn2}`);
const finalPos = (await state(p)).edit.draft.find(x => x.uid === dresserUid).pos;
await shot(p, 'p2-edit');
await p.click('[data-testid=edit-save]');
await p.waitForSelector('[data-testid=editbar]', { state: 'detached' });
await flushed(p);
await p.reload();
await ready(p);
st = await state(p);
const placed = st.save.house.layout.find(x => x.uid === dresserUid);
check('placement + colour persist after reload', placed && placed.pos[0] === finalPos[0] && placed.pos[2] === finalPos[2] && st.save.items.find(i => i.uid === dresserUid).color === col);

// store from edit -> inventory; place again from inventory
await p.click('[data-testid=nav-edit]');
const dp = st.save.house.layout.find(x => x.uid === dresserUid);
const [dx, dy] = await screenOf(p, [dp.pos[0], 0.4, dp.pos[2]]);
await p.mouse.click(dx, dy);
check('tap an item in edit mode selects it', (await state(p)).edit.selected === dresserUid);
await p.click('[data-testid=edit-store]');
check('store removes it from the room', !(await state(p)).edit.draft.some(x => x.uid === dresserUid));
// cancel with changes asks first; confirm discards
await p.click('[data-testid=edit-cancel]');
await p.click('[data-testid=confirm-leave]');
check('cancel discards unsaved edits', (await state(p)).save.house.layout.some(x => x.uid === dresserUid));

// 4) Inventory: store from house, filter, sort, place again
await menu(p, 'inventory');
await p.click('[data-testid=invtab-furniture]').catch(() => {});
await p.selectOption('[data-testid=inv-where]', 'placed');
check('inventory lists placed furniture', await p.locator('[data-testid=inv-item-dresser]').count() === 1);
await p.locator('[data-testid=inv-item-dresser] [data-testid=inv-store]').click();
await p.selectOption('[data-testid=inv-where]', 'stored');
check('stored item appears in the inventory', await p.locator('[data-testid=inv-item-dresser]').count() === 1);
await p.selectOption('[data-testid=inv-sort]', { index: 1 });
await shot(p, 'p2-inventory');
await p.locator('[data-testid=inv-item-dresser] [data-testid=inv-place]').click();
await p.waitForSelector('[data-testid=editbar]');
check('place from inventory goes back to edit mode', (await state(p)).edit.draft.some(x => x.uid === dresserUid));
await p.click('[data-testid=edit-save]');

// 5) Wardrobe: buy clothing, try on, wear, saved outfit
await p.click('[data-testid=nav-wardrobe]');
await p.waitForSelector('[data-testid=wardrobe]');
check('wardrobe has a 3D preview', await p.locator('[data-testid=wardrobe] [data-testid=character-preview] canvas').count() === 1);
await p.click('[data-testid=wslot-accessory]');
const cw = await coins(p);
await p.click('[data-testid=buy-cloth-accessory-Bow]');
await p.click('[data-testid=confirm-buy-cloth]');
await p.waitForTimeout(200);
check('buy clothing deducts coins once', cw - (await coins(p)) === 40);
await p.click('[data-testid=try-accessory-Bow]');
await p.fill('[data-testid=outfit-name]', 'ชุดโบว์');
await p.click('[data-testid=outfit-save]');
await p.click('[data-testid=wear-look]');
await p.waitForSelector('[data-testid=wardrobe]', { state: 'detached' }).catch(() => {});
await p.waitForTimeout(700);
sv = await stored(p);
check('worn look + outfit saved', sv.character.accessory.style === 'Bow' && sv.wardrobe.outfits.some(o => o.name === 'ชุดโบว์') && sv.wardrobe.owned.includes('accessory:Bow'));
await p.keyboard.press('Escape');

// 6) Rent: bill 1 day early, pay once, overdue when unpaid, nothing confiscated
await menu(p, 'house');
await p.click('[data-testid=htab-rent]');
check('auto-pay is on by default', await p.locator('[data-testid=autopay]').isChecked());
await p.click('[data-testid=autopay]');
await p.keyboard.press('Escape');
await p.clock.fastForward(6 * DAY + 60_000);
await p.waitForSelector('[data-testid=rent-banner]', { timeout: 15000 });
check('rent notice appears before the due date', (await p.textContent('[data-testid=rent-banner]')).includes('200'));
await p.click('[data-testid=rent-banner]');
await p.click('[data-testid=htab-rent]');
const cr = await coins(p);
await p.click('[data-testid=pay-rent]');
await p.waitForTimeout(200);
check('pay rent deducts the share once', cr - (await coins(p)) === 200);
check('rent history shows paid', (await p.textContent('[data-testid=rent-history]')).includes('จ่ายแล้ว'));
check('pay button gone after paying', await p.locator('[data-testid=pay-rent]').count() === 0);
await shot(p, 'p2-rent');
const layoutCount = (await state(p)).save.house.layout.length;
await p.clock.fastForward(7 * DAY + 2 * DAY);
await p.waitForTimeout(6000);
await p.clock.fastForward(6000);
check('unpaid bill becomes overdue', (await p.textContent('[data-testid=rent-status]')).includes('ค้างชำระ'));
check('overdue never removes furniture', (await state(p)).save.house.layout.length === layoutCount);
st = await state(p);
check('only one unpaid bill (no stacking)', st.save.house.rent.records.filter(r => r.status === 'unpaid').length === 1);
await p.click('[data-testid=htab-move]');
check('cannot move house while overdue', await p.locator('[data-testid=move-2]').isDisabled());
await p.click('[data-testid=htab-rent]');
await p.click('[data-testid=pay-rent]');
check('late payment clears overdue', (await p.textContent('[data-testid=rent-status]')).includes('ไม่มีค่าเช่าค้าง'));
// auto-pay back on: the next bill is paid by itself
await p.click('[data-testid=autopay]');
const ca = await coins(p);
const paidBefore = (await state(p)).save.house.rent.records.filter(r => r.status === 'paid').length;
await p.clock.fastForward(7 * DAY);
await p.waitForTimeout(6000);
await p.clock.fastForward(6000);
st = await state(p);
check('auto-pay pays the next bill once', st.save.house.rent.records.filter(r => r.status === 'paid').length === paidBefore + 1 && ca - (await coins(p)) === 200, `${ca} -> ${await coins(p)}`);

// 7) Shared home prep: simulated roommate, beds, offline sleeps in own bed
await p.click('[data-testid=htab-members]');
await p.click('[data-testid=add-roommate]');
await p.waitForSelector('[data-testid=member-sim]');
st = await state(p);
const sim = st.save.house.members.find(m => m.simulated);
check('roommate added with member data', !!sim && sim.characterId && sim.userId && sim.presence === 'online');
const beds = st.save.house.members.map(m => m.bedUid).filter(Boolean);
check('never two members in one bed', new Set(beds).size === beds.length, beds.join(','));
await p.click('[data-testid=member-sim] [data-testid=toggle-presence]');
check('roommate shows offline', (await p.textContent('[data-testid=member-sim] [data-testid=presence]')) === 'ออฟไลน์');
await p.keyboard.press('Escape');
// let the roommate walk to bed (fake clock drives the frames)
for (let i = 0; i < 12; i++) { await p.clock.fastForward(2500); await p.waitForTimeout(150); }
check('offline roommate label shown', (await p.textContent('body')).includes('ออฟไลน์'));
await shot(p, 'p2-roommate-offline');
await p.click('[data-testid=nav-menu]');
await p.click('[data-testid=nav-house]');
await p.click('[data-testid=htab-members]');
await p.click('[data-testid=member-sim] [data-testid=toggle-presence]');
check('roommate back online', (await p.textContent('[data-testid=member-sim] [data-testid=presence]')) === 'ออนไลน์');

// 8) Move / upgrade house: items keep, nothing lost
const itemsBefore = (await state(p)).save.items.filter(i => !i.fixtureOf).map(i => i.uid).sort();
await p.click('[data-testid=htab-move]');
const cm = await coins(p);
await p.click('[data-testid=move-2]');
await p.click('[data-testid=confirm-move]');
await p.waitForTimeout(500);
st = await state(p);
check('upgrade to L2 charges the configured cost', cm - (await coins(p)) === 1500);
check('L2 has its own fixtures; personal items all kept', st.save.house.level === 2 && JSON.stringify(st.save.items.filter(i => !i.fixtureOf).map(i => i.uid).sort()) === JSON.stringify(itemsBefore));
await p.keyboard.press('Escape');
await p.waitForTimeout(1500);
await shot(p, 'p2-house-l2');
await menu(p, 'house');
await p.click('[data-testid=htab-move]');
await p.click('[data-testid=move-3]');
await p.click('[data-testid=confirm-move]');
await p.keyboard.press('Escape');
await p.waitForTimeout(2500);
st = await state(p);
check('upgrade to L3 (2 floors)', st.save.house.level === 3 && await p.locator('[data-testid=floor-1]').count() === 1);
await p.click('[data-testid=floor-1]');
await p.waitForTimeout(800);
check('floor switch works', (await state(p)).viewFloor === 1);
await shot(p, 'p2-house-l3-floor2');
await p.click('[data-testid=floor-0]');
await p.waitForTimeout(800);
await shot(p, 'p2-house-l3');
await flushed(p);
await p.reload();
await ready(p);
check('house level persists after reload', (await state(p)).save.house.level === 3);

// 9) Phase 1 still works: focus -> reward
const cf = await coins(p);
await p.click('[data-testid=open-focus]');
await p.click('[data-testid=preset-15-5]');
await p.click('[data-testid=start-focus]');
await p.clock.fastForward(15 * 60_000 + 2000);
await p.waitForSelector('[data-testid=reward-coins]', { timeout: 10000 });
await p.click('[data-testid=reward-ok]');
check('Pomodoro still pays coins', (await coins(p)) - cf === 15);
await ctx.close();

// ======================= Phase 1 save migration =======================
const PHASE1_SAVE = {
  version: 1, createdAt: T0 - 5 * DAY, updatedAt: T0 - DAY,
  character: { name: 'มะลิ', body: 'slim', skin: '#f2c09c', hairStyle: 'Long', hairColor: '#e8c27a', eyeColor: '#3b2a2a', browColor: '#5a3c2e',
    top: { style: 'Shirt', color: '#ffb5c0' }, bottom: { style: 'Skirt', color: '#c7b3e6' }, shoes: { style: 'Sandal', color: '#ffffff' } },
  wallet: { coins: 140, gems: 0 },
  transactions: [{ id: 'tx-1', kind: 'focus_reward', currency: 'coins', amount: 90, balanceAfter: 140, refId: 'focus-1', note: '', at: T0 - DAY }],
  timer: { phase: 'idle', sessionId: null, task: '', activity: 'typing', focusMs: 0, breakMs: 0, phaseStartedAt: 0, pausedAt: null, pausedMs: 0, focusStartedAt: 0, focusPausedMs: 0 },
  history: [{ id: 'focus-1', task: 'อ่านหนังสือ', status: 'completed', plannedMin: 90, focusedMs: 90 * 60000, startedAt: T0 - DAY - 90 * 60000, endedAt: T0 - DAY, coins: 90 }],
  house: { level: 1, layout: [
    { uid: 'f-bed', defId: 'bed', pos: [-1.95, 0, -1.99], q: 0 }, { uid: 'f-desk', defId: 'desk', pos: [-2.63, 0, 1.0], q: 1 },
    { uid: 'f-computer', defId: 'computer', pos: [-2.55, 0.75, 1.05], q: 1 }, { uid: 'f-lamp', defId: 'lamp_desk', pos: [-2.75, 0.75, 0.45], q: 1 },
    { uid: 'f-mug', defId: 'mug', pos: [-2.45, 0.75, 1.55], q: 1 }, { uid: 'f-chair', defId: 'chair', pos: [-1.95, 0, 1.0], q: 3 },
    { uid: 'f-shelf', defId: 'bookshelf', pos: [-0.3, 0, -2.78], q: 0 }, { uid: 'f-wardrobe', defId: 'wardrobe', pos: [1.0, 0, -2.66], q: 0 },
    { uid: 'f-plant', defId: 'plant', pos: [2.4, 0, -2.55], q: 0 }, { uid: 'f-rug', defId: 'rug', pos: [0.6, 0, 0.5], q: 0 },
    { uid: 'f-clock', defId: 'clock', pos: [-0.3, 1.85, -2.96], q: 0 },
  ] },
  inventory: [],
  settings: { theme: { presetId: 'sage-garden', mode: 'dark', custom: { light: {}, dark: {} } }, sound: false, volume: 0.3, notifications: false, lastPresetId: '50-10', customFocusMin: 30, customBreakMin: 5 },
};
const mctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await mctx1.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, JSON.stringify(PHASE1_SAVE)]);
p = await newPage(mctx1);
await p.clock.install({ time: T0 });
await p.goto(URL);
await ready(p);
st = await state(p);
check('Phase 1 save loads: no creator, name/coins/history kept', await p.locator('[data-testid=creator]').count() === 0 && st.save.character.name === 'มะลิ' && st.save.wallet.coins === 140 && st.save.history.length === 1);
check('Phase 1 furniture kept (placed or in inventory)', ['f-bed', 'f-desk', 'f-computer', 'f-lamp', 'f-mug', 'f-chair', 'f-shelf', 'f-wardrobe', 'f-plant', 'f-rug', 'f-clock'].every(u => st.save.items.some(i => i.uid === u)));
check('Phase 1 save backed up before migration', await p.evaluate(k => !!localStorage.getItem(`${k}:v1`), SAVE_KEY));
check('migrated save written as the current version', (await stored(p)).version >= 2);
await shot(p, 'p2-migrated');
await mctx1.close();

// ======================= mobile (touch) =======================
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const mp = await newPage(mctx);
await mp.clock.install({ time: T0 });
await mp.goto(URL);
await ready(mp);
const cbox = await mp.locator('[data-testid=creator] > div').last().boundingBox();
check('creator fits phone width', !!cbox && cbox.x >= 0 && cbox.x + cbox.width <= 391);
await mp.tap('[data-testid=char-save]');
await seedCoins(mp, 500);
await mp.reload();
await ready(mp);
await mp.tap('[data-testid=nav-shop]');
const sbox = await mp.locator('[data-testid=shop]').boundingBox();
check('shop dock leaves the 3D room visible on phone', !!sbox && sbox.y > 844 * 0.3 && sbox.width <= 391, `top ${Math.round(sbox?.y ?? 0)}`);
await mp.tap('[data-testid=shopcat-chairs]');
await mp.tap('[data-testid=shop-item-stool]');
await mp.tap('[data-testid=buy]');
await mp.tap('[data-testid=confirm-buy]');
await shot(mp, 'p2-mobile-shop');
await mp.tap('[data-testid=place-now]');
await mp.waitForSelector('[data-testid=editbar]');
const stoolUid = (await state(mp)).edit.selected;
const cdp = await mctx.newCDPSession(mp);
const sb = (await state(mp)).edit.draft.find(x => x.uid === stoolUid);
const sa = await dragItem(mp, stoolUid, [0.1, 1.9], { touch: cdp });
check('touch drag moves an item', sa.pos[0] !== sb.pos[0] || sa.pos[2] !== sb.pos[2], `${sb.pos} -> ${sa.pos}`);
const ebox = await mp.locator('[data-testid=editbar]').boundingBox();
check('edit bar fits phone', !!ebox && ebox.x >= 0 && ebox.x + ebox.width <= 391);
await shot(mp, 'p2-mobile-edit');
await mp.tap('[data-testid=edit-save]');
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check('no horizontal scroll on phone', !overflow);
await mp.tap('[data-testid=nav-menu]');
await mp.tap('[data-testid=nav-house]');
await shot(mp, 'p2-mobile-house');
await mctx.close();

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED:', failed.map(f => f.name).join(' | '));
process.exit(failed.length ? 1 : 0);
