// Phase 1 acceptance test in a real browser (Playwright + fake clock).
// Usage: npm run build && npx vite preview --port 4173 &  then  node e2e/phase1.mjs http://127.0.0.1:4173/
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.argv[2] ?? 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] ?? null;
const results = [];
const errors = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const secs = t => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
const IGNORE = /GPU stall|THREE\.Clock|GL Driver|Download the React DevTools/;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function newPage(ctx) {
  const p = await ctx.newPage();
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !IGNORE.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  p.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  return p;
}

// Phase 2: a brand-new save opens the Character Creator first; keep the default look
async function passCreator(pg, tap = false) {
  const c = pg.locator('[data-testid=creator]');
  await c.waitFor({ timeout: 15000 });
  await (tap ? pg.tap('[data-testid=char-save]') : pg.click('[data-testid=char-save]'));
  await c.waitFor({ state: 'detached' });
}
const menu = async (pg, id) => { await pg.click('[data-testid=nav-menu]'); await pg.click(`[data-testid=nav-${id}]`); };

const T0 = new Date('2026-12-03T10:00:00+07:00');
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
let p = await newPage(ctx);
await p.clock.install({ time: T0 });
await p.goto(URL);
await p.waitForSelector('canvas', { timeout: 20000 });
await p.waitForFunction(() => !document.body.innerText.includes('กำลังจัดห้อง'), null, { timeout: 30000, polling: 250 });
await passCreator(p);
check('3D scene canvas renders', await p.locator('canvas').count() === 1);
check('starting coins shown', (await p.textContent('[data-testid=coins]')) === '200');

// start a 15/5 focus
await p.click('[data-testid=open-focus]');
await p.fill('[data-testid=task-input]', 'ทดสอบงาน');
await p.click('[data-testid=preset-15-5]');
await p.click('[data-testid=start-focus]');
await p.waitForSelector('[data-testid=time-left]');
const t1 = secs(await p.textContent('[data-testid=time-left]'));
check('focus starts at 15:00', t1 >= 894 && t1 <= 900, `${t1}s (a few real seconds may pass)`);
check('task name shown', (await p.textContent('[data-testid=task-name]')) === 'ทดสอบงาน');
await p.clock.fastForward(60_000);
const t2 = secs(await p.textContent('[data-testid=time-left]'));
check('timer counts down correctly (1 min)', t2 <= t1 - 60 && t2 >= t1 - 64, `${t1}s -> ${t2}s (real seconds also pass)`);

// pause / resume
await p.click('[data-testid=pause]');
await p.waitForSelector('[data-testid=resume]');
const tp = secs(await p.textContent('[data-testid=time-left]'));
await p.clock.fastForward(120_000);
await p.waitForTimeout(500);
const t3 = secs(await p.textContent('[data-testid=time-left]'));
check('pause freezes the timer (2 min later)', t3 === tp, `${tp}s -> ${t3}s`);
await p.click('[data-testid=resume]');
await p.clock.fastForward(30_000);
const t4 = secs(await p.textContent('[data-testid=time-left]'));
check('resume continues', t4 >= t3 - 31 && t4 <= t3 - 29, `${t3}s -> ${t4}s`);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/e2e-focus.png` });

// refresh mid-session: timer survives
await p.reload();
await p.waitForSelector('[data-testid=time-left]');
const t5 = secs(await p.textContent('[data-testid=time-left]'));
check('refresh keeps running timer', t5 <= t4 && t4 - t5 <= 8, `${t4}s -> ${t5}s`);

// finish the session
await p.clock.fastForward(t5 * 1000 + 1500);
await p.waitForSelector('[data-testid=reward-coins]', { timeout: 10000 });
check('reward shown on completion', (await p.textContent('[data-testid=reward-coins]')).includes('+45'));
await p.click('[data-testid=reward-ok]');
check('coins credited (200 + 45)', (await p.textContent('[data-testid=coins]')) === '245');
check('break starts after focus', (await p.textContent('[data-testid=time-left]')).startsWith('05:00') || (await p.textContent('[data-testid=time-left]')).startsWith('04:5'));
if (SHOTS) { await p.clock.fastForward(2500); await p.screenshot({ path: `${SHOTS}/e2e-break.png` }); }

// refresh: coins + history persist, reward not paid twice
await p.reload();
await p.waitForSelector('[data-testid=coins]');
await p.waitForTimeout(500);
check('coins persist after refresh', (await p.textContent('[data-testid=coins]')) === '245');
check('no duplicate reward after refresh', await p.locator('[data-testid=reward-coins]').count() === 0);

// skip break, then cancel a session: no coins lost
await p.click('[data-testid=skip-break]');
await p.click('[data-testid=open-focus]');
await p.click('[data-testid=preset-25-5]');
await p.click('[data-testid=start-focus]');
await p.clock.fastForward(5 * 60_000);
await p.click('[data-testid=cancel]');
await p.click('[data-testid=confirm-cancel]');
check('cancel keeps existing coins', (await p.textContent('[data-testid=coins]')) === '245');
await menu(p, 'stats');
const hist = await p.textContent('[data-testid=history]');
check('history records completed + cancelled', hist.includes('+45') && hist.includes('ยกเลิก'));
await p.keyboard.press('Escape');

// theme change persists
await menu(p, 'settings');
await p.click('[data-testid=theme-lavender-dream]');
await p.click('[data-testid=mode-dark]');
const bg = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim());
check('theme applies (Lavender Dream dark)', bg === '#231f30', bg);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/e2e-settings-dark.png` });
await p.keyboard.press('Escape');
await p.waitForTimeout(600);
await p.reload();
await p.waitForSelector('[data-testid=coins]');
const bg2 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim());
check('theme persists after refresh', bg2 === '#231f30', bg2);
// custom colour
await menu(p, 'settings');
await p.locator('[data-testid=color-accent]').fill('#ff0000');
const acc = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim());
check('custom colour applies', acc === '#ff0000', acc);
await p.click('[data-testid=mode-light]');
await p.keyboard.press('Escape');

// browser closed during focus -> reopen later -> reward once
await p.click('[data-testid=open-focus]');
await p.click('[data-testid=preset-25-5]');
await p.click('[data-testid=start-focus]');
await p.waitForTimeout(600);
await p.close();
p = await newPage(ctx);
await p.clock.install({ time: new Date(T0.getTime() + 3 * 3600_000) });
await p.goto(URL);
await p.waitForSelector('[data-testid=reward-coins]', { timeout: 15000 });
check('session completed while browser closed is rewarded', (await p.textContent('[data-testid=reward-coins]')).includes('+75'));
await p.click('[data-testid=reward-ok]');
check('coins after offline completion (245 + 75)', (await p.textContent('[data-testid=coins]')) === '320');
check('break also finished while away (idle)', await p.locator('[data-testid=open-focus]').count() === 1);

// character actions
await menu(p, 'actions');
await p.click('[data-testid=act-sleep]');
await p.waitForTimeout(300);
check('action menu works', await p.locator('[role=dialog]').count() === 0);
await ctx.close();

// mobile layout
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const mp = await newPage(mctx);
await mp.goto(URL);
await passCreator(mp, true);
await mp.waitForSelector('[data-testid=open-focus]');
const navBox = await mp.locator('nav').boundingBox();
check('mobile nav fits screen', navBox && navBox.x >= 0 && navBox.x + navBox.width <= 390 && navBox.y + navBox.height <= 844);
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check('no horizontal scroll on mobile', !overflow);
await mp.tap('[data-testid=open-focus]');
const sheet = await mp.locator('[role=dialog]').boundingBox();
check('focus sheet fits mobile', sheet && sheet.width <= 390 && sheet.y >= 0);
await mp.tap('[data-testid=start-focus]');
check('start focus by touch', await mp.locator('[data-testid=time-left]').count() === 1);
await mp.waitForTimeout(8000);
if (SHOTS) await mp.screenshot({ path: `${SHOTS}/e2e-mobile.png` });
await mctx.close();

check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
