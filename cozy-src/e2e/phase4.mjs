// Phase 4 acceptance test in a real browser (Playwright + fake clock, Bangkok time zone).
// Usage: npm run build && npx vite preview --port 4173 &  then  node e2e/phase4.mjs http://127.0.0.1:4173/ [shotsDir]
// Covers: task-name typing, keystroke counter, break activities + crafting, meals (takeaway,
// cooking, hunger debuff), pets (limits, food, tap to play) and save migration v2 -> v3.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.argv[2] ?? 'http://127.0.0.1:4173/';
const URL = `${BASE}?e2e`;
const SHOTS = process.argv[3] ?? null;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const results = [];
const errors = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const IGNORE = /GPU stall|THREE\.Clock|GL Driver|Download the React DevTools/;
const shot = async (pg, name) => { if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${name}.png` }); };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Bangkok' });
const p = await ctx.newPage();
p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !IGNORE.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
p.on('pageerror', e => errors.push(`pageerror: ${e.message}`));

const G = (fn, arg) => p.evaluate(([f, a]) => new Function('g', 'a', `return (${f})(g, a)`)(window.__cozyGame(), a), [fn.toString(), arg]);
const save = () => p.evaluate(() => window.__cozyGame().save);
const coins = async () => (await save()).wallet.coins;
const char = () => p.evaluate(() => { const s = window.__cozyGame().save; return window.__cozyChars[s.player.id]; });
const waitAnim = async (anims, ms = 30000) => {
  try { await p.waitForFunction(a => { const s = window.__cozyGame().save; return a.includes(window.__cozyChars[s.player.id]?.anim); }, anims, { timeout: ms, polling: 200 }); return true; } catch { return false; }
};
const menu = async id => { await p.click('[data-testid=nav-menu]'); await p.click(`[data-testid=nav-${id}]`); };
const closePanels = () => G(g => g.setPanel(null));
/** buy an item and let the room editor find it a free spot, then save the room */
async function buyAndPlace(itemId) {
  const uid = await p.evaluate(async id => window.__cozyGame().buyItem(id, `e2e-${id}-${Math.random()}`), itemId);
  if (!uid) return null;
  await p.evaluate(u => window.__cozyGame().startEdit(u), uid);
  const placed = await p.evaluate(u => !!window.__cozyGame().edit?.draft.some(x => x.uid === u), uid);
  await p.evaluate(() => window.__cozyGame().finishEdit(true));
  await p.waitForTimeout(150);
  return placed ? uid : null;
}
/** jump the clock in steps (each step one game tick; < 2 minutes counts as "watching") */
async function advance(ms, step = 60_000) {
  for (let left = ms; left > 0; left -= step) { await p.clock.fastForward(Math.min(step, left)); await p.waitForTimeout(30); }
}

const T0 = new Date('2026-12-03T09:00:00+07:00');
await p.clock.install({ time: T0 });
await p.goto(URL);
await p.waitForSelector('canvas', { timeout: 60000, state: 'attached' });
await p.waitForFunction(() => !document.body.innerText.includes('กำลังจัดห้อง') && !!window.__cozyProject, null, { timeout: 90000, polling: 250 });
const creator = p.locator('[data-testid=creator]');
await creator.waitFor({ timeout: 15000 });
await p.click('[data-testid=char-save]');
await creator.waitFor({ state: 'detached' });

// ---------------------------------------------------------------- 1. task name typing (bug fix)
await p.click('[data-testid=open-focus]');
await p.click('[data-testid=task-input]');
const NAME = 'เขียนรายงานบทที่ 3';
await p.keyboard.type(NAME, { delay: 35 });
check('task name can be typed in one go (input keeps focus)', (await p.inputValue('[data-testid=task-input]')) === NAME);
check('focus stays in the input while typing', await p.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'task-input'));

// ---------------------------------------------------------------- 2. keystroke counter
await p.click('[data-testid=preset-15-5]');
await p.click('[data-testid=start-focus]');
await p.waitForSelector('[data-testid=keyboard]');
await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
for (const k of 'cozyLIFE12'.split('')) await p.keyboard.press(k === k.toUpperCase() && /[A-Z]/.test(k) ? `Shift+${k}` : k);
await p.keyboard.press('Space');
await p.keyboard.down('a'); await p.keyboard.down('a'); await p.keyboard.up('a'); // held key: counted once
const kc = Number(await p.textContent('[data-testid=key-count]'));
check('keyboard overlay counts key presses (repeats ignored)', kc === 12, `${kc}`);
const lifeKeys = (await save()).life.keys;
check('only the count is stored, never which keys', Object.keys(lifeKeys).sort().join() === 'count,session,total' && lifeKeys.count === 12);
await p.fill('[data-testid=notes]', 'abc');
await p.keyboard.type('de');
check('typing in the notepad also counts', Number(await p.textContent('[data-testid=key-count]')) >= 14);
await shot(p, '01-keyboard');
await G(g => g.setSettings({ showKeyboard: false }));
await p.waitForTimeout(100);
check('keyboard can be hidden, counter stays', (await p.locator('[data-testid=notes]').count()) === 0 && (await p.locator('[data-testid=key-count]').count()) === 1);
await G(g => g.setSettings({ showKeyboard: true }));
await G(g => g.pause());
const before = Number(await p.textContent('[data-testid=key-count]'));
await p.keyboard.press('x');
check('keys are not counted while paused', Number(await p.textContent('[data-testid=key-count]')) === before);
await G(g => g.resume());
await advance(15 * MIN + 5000, 60_000);
await p.waitForSelector('[data-testid=reward-ok]');
check('reward shows keystrokes', /พิมพ์ไป/.test(await p.textContent('[data-testid=reward-keys]')));
const hist = (await save()).history[0];
check('session history keeps the keystroke count', hist.keys >= 14, `${hist.keys}`);
await p.click('[data-testid=reward-ok]');

// ---------------------------------------------------------------- 3. new furniture + break activities + crafting
await G(async g => { const d = JSON.parse(g.exportSave()); d.wallet.coins = 6000; await g.importSave(JSON.stringify(d)); });
await G(g => g.cancel()); // end the break from round 1
const placed = {};
for (const id of ['easel', 'tv', 'sofa_big', 'mini_fridge', 'gas_stove']) placed[id] = await buyAndPlace(id);
check('new furniture can be bought and placed (easel, TV, sofa, mini fridge, gas stove)', Object.values(placed).every(Boolean), JSON.stringify(Object.fromEntries(Object.entries(placed).map(([k, v]) => [k, !!v]))));
const shopHas = await p.evaluate(() => { const s = window.__cozyGame(); s.setPanel('shop'); return true; });
await p.waitForTimeout(200);
const shopText = await p.textContent('body');
check('shop lists the new categories', shopHas && /งานอดิเรก/.test(shopText) && /บ้านสัตว์เลี้ยง/.test(shopText));
await closePanels();

// a 1-minute focus with a 12-minute break, drawing on the break
await G(g => g.startFocus({ task: 'วาดรูป', activity: 'typing', presetId: 'custom', focusMin: 1, breakMin: 12 }));
await advance(65_000, 30_000);
await p.waitForSelector('[data-testid=reward-ok]');
await p.click('[data-testid=reward-ok]');
await p.click('[data-testid=open-leisure]');
await p.waitForSelector('[data-testid=leisure]');
check('break activity list marks what the house lacks', /🔒/.test(await p.textContent('[data-testid=leisure-chess]')));
await shot(p, '02-leisure');
await p.click('[data-testid=leisure-draw]');
check('choosing an activity is saved', (await save()).life.leisure === 'draw');
await closePanels();
check('character walks to the easel and paints', await waitAnim(['paint']));
await shot(p, '03-painting');
const itemsBefore = (await save()).items.filter(i => i.itemId === 'painting').length;
await advance(11 * MIN, 30_000);
const paintings = (await save()).items.filter(i => i.itemId === 'painting');
check('10 minutes of drawing makes a painting', paintings.length === itemsBefore + 1, `${paintings.length}`);
const c0 = await coins();
await G((g, uid) => g.sellItem(uid), paintings[0].uid);
check('a crafted painting sells for its full value (30)', (await coins()) - c0 === 30, `${(await coins()) - c0}`);
const bigKitchen = await p.evaluate(async () => window.__cozyGame().buyItem('kitchen_th', 'e2e-kitchen'));
check('full kitchens need a bigger house (level 2)', !bigKitchen);
const buyCrafted = await p.evaluate(async () => window.__cozyGame().buyItem('painting', 'e2e-crafted'));
check('crafted items cannot be bought', !buyCrafted);
// TV
await G(g => g.setLeisure('tv'));
check('TV activity: character watches', await waitAnim(['watch']));
await G(g => g.setLeisure('phone'));
check('phone activity', await waitAnim(['phone', 'phoneStand']));
await G(g => g.cancel());

// ---------------------------------------------------------------- 4. meals: takeaway when the fridge is empty
let s = await save();
check('a new life starts in the free first day', s.life.meals.every(m => m.source === 'home'));
const cA = await coins();
// two days later at 10:00 (away): only the last 3 meals are settled
await p.clock.setSystemTime(new Date('2026-12-05T10:00:00+07:00'));
await p.waitForTimeout(1500);
s = await save();
const recent = s.life.meals.filter(m => m.at > new Date('2026-12-04T09:00:00+07:00').getTime());
const spent = recent.reduce((a, m) => a + m.cost, 0);
check('away for 2 days: at most 3 meals settled, bought takeaway (fridge empty)', recent.length === 3 && recent.every(m => m.source === 'takeaway'), recent.map(m => `${m.source}:${m.name}`).join(', '));
check('takeaway cost is paid once per meal (ledger)', cA - s.wallet.coins >= spent && s.transactions.filter(t => String(t.refId).startsWith('meal:')).length === new Set(s.transactions.filter(t => String(t.refId).startsWith('meal:')).map(t => t.refId)).size, `spent ${spent}`);

// ---------------------------------------------------------------- 5. groceries + cooking
await p.evaluate(() => window.__cozyGame().setPanel('life'));
await p.waitForSelector('[data-testid=life-food]');
await shot(p, '04-food');
await p.click('[data-testid=life-tab-fridge]');
await p.click('[data-testid=basket]');
await p.click('[data-testid=buy-groceries]');
await p.waitForTimeout(150);
s = await save();
check('groceries go into the fridge', Object.values(s.life.fridge).reduce((a, n) => a + n, 0) > 0, JSON.stringify(s.life.fridge));
await shot(p, '05-fridge');
await closePanels();
// up to 12:29:30, then cross 12:30 while watching
await p.clock.setSystemTime(new Date('2026-12-05T12:29:00+07:00'));
await p.waitForTimeout(1500);
await advance(2 * MIN, 30_000);
s = await save();
check('lunch is cooked from the fridge', s.life.meals[0].source === 'cook', `${s.life.meals[0].source} ${s.life.meals[0].name}`);
check('character cooks at the kitchen, then eats', await waitAnim(['cook', 'eat'], 40000));
await shot(p, '06-cook');

// ---------------------------------------------------------------- 6. hunger debuff
await G(g => g.setMealPrefs({ recipes: ['english'], takeaway: 'none' })); // no oven -> cannot cook, buys nothing
await p.clock.setSystemTime(new Date('2026-12-06T10:00:00+07:00'));
await p.waitForTimeout(1500);
s = await save();
check('skipped meals are recorded', s.life.meals.slice(0, 3).filter(m => m.source === 'skip').length >= 2);
await p.waitForSelector('[data-testid=effect-hungry]', { timeout: 5000 }).catch(() => {});
check('HUD shows the hungry debuff', (await p.locator('[data-testid=effect-hungry]').count()) === 1);
await G(g => g.startFocus({ task: 'หิว', activity: 'reading', presetId: '15-5' }));
await advance(15 * MIN + 5000, 60_000);
await p.waitForSelector('[data-testid=reward-ok]');
const rw = await p.evaluate(() => window.__cozyGame().reward);
check('hungry: focus reward is reduced (-30% or more)', rw.factor <= 0.7 && rw.coins === Math.round(rw.base * rw.factor) && rw.coins < rw.base, JSON.stringify({ base: rw.base, factor: rw.factor, coins: rw.coins }));
check('reward explains the food effect', (await p.locator('[data-testid=reward-factor-note]').count()) === 1);
await p.click('[data-testid=reward-ok]');
await G(g => g.cancel());
await G(g => g.setMealPrefs({ recipes: [], takeaway: 'auto' }));

// ---------------------------------------------------------------- 7. pets
const bed1 = await buyAndPlace('pet_bed');
check('pet bed placed', !!bed1);
await G(g => g.setPanel('life'));
await p.click('[data-testid=life-tab-pets]');
await p.fill('[data-testid=pet-name-dog]', 'โบ้');
await p.click('[data-testid=adopt-dog]');
await p.waitForTimeout(150);
s = await save();
check('adopt a dog (paid, named, free food bag)', s.life.pets.length === 1 && s.life.pets[0].name === 'โบ้' && s.life.petFood > 0.99, JSON.stringify({ pets: s.life.pets, food: s.life.petFood }));
check('a second dog/cat needs another pet bed', await p.isDisabled('[data-testid=adopt-cat]'));
await closePanels();
await buyAndPlace('pet_bed');
await G(g => g.setPanel('life'));
await p.click('[data-testid=life-tab-pets]');
await p.click('[data-testid=adopt-cat]');
await p.waitForTimeout(150);
await buyAndPlace('pet_tank');
await G(g => g.setPanel('life'));
await p.click('[data-testid=life-tab-pets]');
check('maximum 2 pets', (await save()).life.pets.length === 2 && await p.isDisabled('[data-testid=adopt-turtle]') && /สูงสุด 2/.test(await p.textContent('[data-testid=adopt-card-turtle]')));
await shot(p, '07-pets-panel');
await closePanels();
await p.waitForTimeout(1500);
const pets = await p.evaluate(() => window.__cozyPets());
check('pets are in the room', Object.keys(pets).length === 2);
await shot(p, '08-pets-room');
// tap a pet
// pets keep walking: aim at the live position (a couple of tries for a moving target)
const pid = Object.keys(pets)[0];
let joy = null;
for (let i = 0; i < 4 && !joy; i++) {
  const [sx, sy] = await p.evaluate(id => { const q = window.__cozyPets()[id]; return window.__cozyProject(q.x, 0.15, q.z); }, pid);
  await p.mouse.click(sx, sy);
  await p.waitForTimeout(250);
  joy = await p.evaluate(() => window.__cozyGame().petJoy);
}
check('tapping a pet plays with it', joy?.id === pid, JSON.stringify(joy));
check('character comes over and pets it', await waitAnim(['petting'], 30000));
// food: 2 bags for 2 pets = 2 days
s = await save();
check('the free bag (2 pet-days) feeds two pets for 1 day', Math.abs(s.life.petFood - 1) < 0.01 && /1\.0 วัน|2[34] ชั่วโมง/.test(await (async () => { await G(g => g.setPanel('life')); await p.click('[data-testid=life-tab-pets]'); const t = await p.textContent('[data-testid=pet-food]'); await closePanels(); return t; })()), `${s.life.petFood}`);
await p.clock.setSystemTime(new Date((await p.evaluate(() => Date.now())) + 1.2 * DAY));
await p.waitForTimeout(1500);
check('pets get hungry when the food runs out', (await save()).life.petFood === 0 && (await p.locator('[data-testid=pets-hungry]').count()) === 1);
await p.click('[data-testid=pets-hungry]');
await p.click('[data-testid=buy-petfood-1]');
await p.waitForTimeout(200);
check('buying pet food fixes it', (await save()).life.petFood > 0.9 && (await p.locator('[data-testid=pets-hungry]').count()) === 0);
await closePanels();

// ---------------------------------------------------------------- 8. migration from a Phase 2 save
const old = await p.evaluate(() => { const d = JSON.parse(window.__cozyGame().exportSave()); d.version = 2; delete d.life; for (const h of d.history) { delete h.keys; delete h.factor; } return d; });
await p.evaluate(async d => window.__cozyGame().importSave(JSON.stringify(d)), old);
s = await save();
check('v2 save loads: coins, items, layout kept', s.wallet.coins === old.wallet.coins && s.items.length === old.items.length && s.house.layout.length === old.house.layout.length);
check('v2 save gets a fresh life (no pets, empty fridge)', s.life && s.life.pets.length === 0 && Object.keys(s.life.fridge).length === 0);
const bad = { ...old, version: 3, life: { fridge: { rice: -5, gold: 99, egg: 2.7 }, pets: [{ id: 'x', species: 'dragon' }, { id: 'y', species: 'cat', name: '<b>' + 'x'.repeat(50) }], petFood: 'lots', leisure: 'hack' } };
await p.evaluate(async d => window.__cozyGame().importSave(JSON.stringify(d)), bad);
s = await save();
check('tampered life data is cleaned', !('gold' in s.life.fridge) && (s.life.fridge.rice ?? 0) >= 0 && s.life.pets.length === 1 && s.life.pets[0].name.length <= 16 && s.life.leisure === null && s.life.petFood === 0, JSON.stringify(s.life.fridge));

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
