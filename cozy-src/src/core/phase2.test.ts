import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE, STARTER_CLOTHING, randomAppearance } from '../config/character';
import { ECONOMY } from '../config/economy';
import { FURNITURE } from '../config/furniture';
import { HOUSES, houseByLevel } from '../config/houses';
import { EconomyError } from './economy';
import { assignBeds, inventoryOf, relocate, setBed, storeItem, validateLayout, type HouseMember } from './house';
import { checkPlaced, evaluate, findFreeSpot, moveWithChildren, type Placement } from './placement';
import { accrueRent, markShare, newRent, payRentShare, rentStatus, resplitUnpaid } from './rent';
import { migrate, newSave, SAVE_VERSION } from './save/schema';
import { buyClothing, buyItem, lockedIn, outfitFrom, saveOutfit, sellItem, wearOutfit } from './shop';

const T0 = Date.UTC(2026, 11, 3, 2, 0, 0);
const DAY = ECONOMY.rent.dayMs;
const L1 = houseByLevel(1);

/** A real Phase 1 save (shape written by the v1 game). */
const PHASE1_SAVE = {
  version: 1, createdAt: T0 - 5 * DAY, updatedAt: T0 - DAY,
  character: { name: 'มะลิ', body: 'slim', skin: '#f2c09c', hairStyle: 'Long', hairColor: '#e8c27a', eyeColor: '#3b2a2a', browColor: '#5a3c2e',
    top: { style: 'Shirt', color: '#ffb5c0' }, bottom: { style: 'Skirt', color: '#c7b3e6' }, shoes: { style: 'Sandal', color: '#ffffff' } },
  wallet: { coins: 140, gems: 0 },
  transactions: [{ id: 'tx-1', kind: 'focus_reward', currency: 'coins', amount: 90, balanceAfter: 140, refId: 'focus-1', note: '', at: T0 - DAY }],
  timer: { phase: 'idle', sessionId: null, task: '', activity: 'typing', focusMs: 0, breakMs: 0, phaseStartedAt: 0, pausedAt: null, pausedMs: 0, focusStartedAt: 0, focusPausedMs: 0 },
  history: [{ id: 'focus-1', task: 'อ่านหนังสือ', status: 'completed', plannedMin: 90, focusedMs: 90 * 60000, startedAt: T0 - DAY - 90 * 60000, endedAt: T0 - DAY, coins: 90 }],
  house: { level: 1, layout: [
    { uid: 'f-bed', defId: 'bed', pos: [-1.95, 0, -1.99], q: 0 },
    { uid: 'f-desk', defId: 'desk', pos: [-2.63, 0, 1.0], q: 1 },
    { uid: 'f-computer', defId: 'computer', pos: [-2.55, 0.75, 1.05], q: 1 },
    { uid: 'f-lamp', defId: 'lamp_desk', pos: [-2.75, 0.75, 0.45], q: 1 },
    { uid: 'f-mug', defId: 'mug', pos: [-2.45, 0.75, 1.55], q: 1 },
    { uid: 'f-chair', defId: 'chair', pos: [-1.95, 0, 1.0], q: 3 },
    { uid: 'f-shelf', defId: 'bookshelf', pos: [-0.3, 0, -2.78], q: 0 },
    { uid: 'f-wardrobe', defId: 'wardrobe', pos: [1.0, 0, -2.66], q: 0 },
    { uid: 'f-plant', defId: 'plant', pos: [2.4, 0, -2.55], q: 0 },
    { uid: 'f-rug', defId: 'rug', pos: [0.6, 0, 0.5], q: 0 },
    { uid: 'f-clock', defId: 'clock', pos: [-0.3, 1.85, -2.96], q: 0 },
  ] },
  inventory: [],
  settings: { theme: { presetId: 'sage-garden', mode: 'dark', custom: { light: {}, dark: {} } }, sound: false, volume: 0.3, notifications: false, lastPresetId: '50-10', customFocusMin: 30, customBreakMin: 5 },
};

describe('house templates', () => {
  it('every template fixture and starter item is valid in its own house', () => {
    for (const h of HOUSES) {
      const save = newSave(T0);
      const list = [...h.starter, ...h.fixtures];
      const layout: Placement[] = list.map((t, i) => ({ uid: `u${i}`, itemId: t.itemId, floor: t.floor, pos: t.pos, q: t.q, parent: t.parent != null ? `u${t.parent}` : null }));
      const r = validateLayout(h, layout);
      expect(r.stored, `level ${h.level}`).toEqual([]);
      expect(save.items.length).toBeGreaterThan(0);
    }
  });
});

describe('save v2 + migration from Phase 1', () => {
  it('new save has the starter room, fixtures, an owner with a bed and rent', () => {
    const s = newSave(T0);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.items.every(i => FURNITURE[i.itemId])).toBe(true);
    expect(s.house.layout.length).toBe(L1.starter.length + L1.fixtures.length);
    expect(s.house.members[0].role).toBe('owner');
    expect(s.house.members[0].bedUid).toBeTruthy();
    expect(s.house.rent.nextDueAt).toBe(T0 + 7 * DAY);
    expect(s.flags.characterCreated).toBe(false);
    expect(s.wardrobe.owned).toEqual(STARTER_CLOTHING);
  });

  it('keeps everything from a Phase 1 save', () => {
    const d = migrate(structuredClone(PHASE1_SAVE), T0);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.wallet.coins).toBe(140);
    expect(d.history).toHaveLength(1);
    expect(d.transactions).toHaveLength(1);
    expect(d.character.name).toBe('มะลิ');
    expect(d.character.hairStyle).toBe('Long');
    expect(d.character.eyeStyle).toBe('Round');
    expect(d.settings.theme.presetId).toBe('sage-garden');
    expect(d.settings.lastPresetId).toBe('50-10');
    expect(d.flags.characterCreated).toBe(true);
    // all 11 old items still owned; positions kept
    for (const it of PHASE1_SAVE.house.layout) expect(d.items.some(i => i.uid === it.uid && i.itemId === it.defId)).toBe(true);
    const bed = d.house.layout.find(p => p.uid === 'f-bed')!;
    expect(bed.pos).toEqual([-1.95, 0, -1.99]);
    // the computer now knows it stands on the desk
    expect(d.house.layout.find(p => p.uid === 'f-computer')!.parent).toBe('f-desk');
    // new bathroom fixtures were added; the one blocked by the old plant went to the inventory, not deleted
    expect(d.items.filter(i => i.fixtureOf === 'l1')).toHaveLength(2);
    const inv = inventoryOf(d.items, d.house);
    expect(d.house.layout.length + inv.length).toBe(d.items.length);
    // migrating again (another tab) is stable
    const again = migrate(JSON.parse(JSON.stringify(d)), T0 + 1000);
    expect(again.house.layout).toEqual(d.house.layout);
    expect(again.player.id).toBe(d.player.id);
  });

  it('drops invalid placements into the inventory instead of deleting them', () => {
    const s = newSave(T0);
    const bed = s.house.layout.find(p => p.itemId === 'bed')!;
    const broken = { ...s, house: { ...s.house, layout: s.house.layout.map(p => (p.uid === bed.uid ? { ...p, pos: [9, 0, 9] } : p)) } };
    const d = migrate(JSON.parse(JSON.stringify(broken)), T0);
    expect(d.house.layout.some(p => p.uid === bed.uid)).toBe(false);
    expect(d.items.some(i => i.uid === bed.uid)).toBe(true);
  });
});

describe('placement rules', () => {
  const base = () => newSave(T0).house.layout;
  const cand = (itemId: string, x: number, z: number, q = 0, y = 0, uid = 'new') => ({ uid, itemId, floor: 0, x, y, z, q });

  it('snaps to the grid and stays flush with walls', () => {
    const v = evaluate(L1, [], cand('wardrobe', -2.4, 2.4), { snap: true });
    expect(v.ok).toBe(true);
    expect(v.pos[1]).toBe(0);
    expect(Math.abs((v.pos[0] - 0.5) % 0.25)).toBeLessThan(1e-9);
  });

  it('rejects walls, partitions and overlaps', () => {
    expect(evaluate(L1, [], cand('wardrobe', -3.2, 0)).reason).toMatch(/ผนัง/);
    expect(evaluate(L1, [], cand('wardrobe', 1.6, -2.5)).reason).toMatch(/ผนังกั้น/);
    const lay = base();
    expect(evaluate(L1, lay, cand('plant', -1.95, -1.99)).ok).toBe(false);
    // a rug can go under furniture but not on another rug
    expect(evaluate(L1, lay, cand('rug_round', -1.9, -1.9)).ok).toBe(true);
    expect(evaluate(L1, lay, cand('rug_round', 0.6, 0.5)).ok).toBe(false);
  });

  it('puts table-top items on a surface at the right height, never floating', () => {
    const lay = base();
    const desk = lay.find(p => p.itemId === 'desk')!;
    const v = evaluate(L1, lay, cand('cactus', -2.85, 1.55, 0, 5), { snap: true });
    expect(v.ok).toBe(true);
    expect(v.parent).toBe(desk.uid);
    expect(v.pos[1]).toBeCloseTo(0.75);
    expect(evaluate(L1, lay, cand('cactus', 1.0, 1.5)).ok).toBe(false);
    // teddy may also stand on the floor
    expect(evaluate(L1, lay, cand('teddy', 1.0, 1.5)).ok).toBe(true);
  });

  it('hangs wall items on walls away from windows', () => {
    const lay = base();
    const ok = evaluate(L1, lay, cand('frame', -1.5, -3, 0, 1.6), { snap: true });
    expect(ok.ok).toBe(true);
    expect(ok.pos[2]).toBe(-3);
    expect(evaluate(L1, lay, cand('frame', -3, 1.0, 1, 1.5)).reason).toMatch(/หน้าต่าง/);
    expect(evaluate(L1, lay, cand('frame', -0.3, -3, 0, 1.85)).ok).toBe(false); // the clock is there
    expect(evaluate(L1, lay, cand('frame', 1.0, -3, 0, 1.5)).ok).toBe(false); // behind the tall wardrobe
  });

  it('keeps the get-in side of beds and chairs free', () => {
    const v = evaluate(L1, [], cand('chair', 0, -2.75, 0));
    expect(v.ok).toBe(false);
    expect(evaluate(L1, [], cand('chair', 0, -2.75, 2)).ok).toBe(true);
  });

  it('moves items on a table together with it', () => {
    const lay = base();
    const desk = lay.find(p => p.itemId === 'desk')!;
    const comp = lay.find(p => p.itemId === 'computer')!;
    const v = evaluate(L1, lay, { uid: desk.uid, itemId: 'desk', floor: 0, x: 0.5, y: 0, z: 2.5, q: 0 }, { snap: true });
    expect(v.ok).toBe(true);
    const moved = moveWithChildren(lay, desk.uid, v, 0);
    const c2 = moved.find(p => p.uid === comp.uid)!;
    expect(c2.q).toBe((comp.q + 3) % 4);
    expect(checkPlaced(L1, moved, c2).ok).toBe(true);
    const { layout, stored } = storeItem(moved, desk.uid);
    expect(stored).toContain(comp.uid);
    expect(layout.some(p => p.uid === comp.uid)).toBe(false);
  });

  it('finds a free spot when there is room', () => {
    const spot = findFreeSpot(L1, base(), 'x', 'sofa', 0);
    expect(spot?.ok).toBe(true);
  });
});

describe('shop + wardrobe', () => {
  const funds = () => { const s = newSave(T0); s.wallet.coins = 500; return { wallet: s.wallet, transactions: s.transactions, items: s.items }; };

  it('buys once per intent (no double charge on double click)', () => {
    const a = buyItem(funds(), 'sofa', { intentId: 'p1', ownerId: 'me', houseLevel: 1, now: T0, txId: 't1' });
    expect(a.wallet.coins).toBe(500 - FURNITURE.sofa.price);
    const b = buyItem(a, 'sofa', { intentId: 'p1', ownerId: 'me', houseLevel: 1, now: T0, txId: 't2' });
    expect(b.duplicate).toBe(true);
    expect(b.wallet.coins).toBe(a.wallet.coins);
    expect(b.items.filter(i => i.itemId === 'sofa')).toHaveLength(1);
  });

  it('refuses when coins are short or the item is locked', () => {
    const f = { ...funds(), wallet: { coins: 10, gems: 0 } };
    expect(() => buyItem(f, 'sofa', { intentId: 'p2', ownerId: 'me', houseLevel: 1, now: T0, txId: 't' })).toThrow(EconomyError);
    expect(() => buyItem(funds(), 'fridge', { intentId: 'p3', ownerId: 'me', houseLevel: 1, now: T0, txId: 't' })).toThrow(/เลเวล 2/);
  });

  it('sells stored personal items for half', () => {
    const a = buyItem(funds(), 'plant', { intentId: 'p4', ownerId: 'me', houseLevel: 1, now: T0, txId: 't1' });
    const s = sellItem(a, a.item.uid, { placed: new Set(), userId: 'me', now: T0, txId: 't2' });
    expect(s.refund).toBe(Math.floor(FURNITURE.plant.price / 2));
    expect(s.items.some(i => i.uid === a.item.uid)).toBe(false);
    expect(() => sellItem(a, a.item.uid, { placed: new Set([a.item.uid]), userId: 'me', now: T0, txId: 't3' })).toThrow();
  });

  it('clothing: buy once, outfits only with owned pieces', () => {
    const s = newSave(T0);
    const f = { wallet: { coins: 100, gems: 0 }, transactions: s.transactions, owned: s.wardrobe.owned };
    const a = buyClothing(f, 'top:Sweater', { intentId: 'c1', now: T0, txId: 't1' });
    expect(a.wallet.coins).toBe(20);
    const b = buyClothing(a, 'top:Sweater', { intentId: 'c2', now: T0, txId: 't2' });
    expect(b.wallet.coins).toBe(20);
    const look = { ...DEFAULT_APPEARANCE, top: { style: 'Sweater', color: '#ffffff' } };
    expect(lockedIn(look, s.wardrobe.owned)).toEqual(['top:Sweater']);
    const o = outfitFrom(look, 'o1', 'อุ่นๆ');
    expect(() => wearOutfit(DEFAULT_APPEARANCE, o, s.wardrobe.owned)).toThrow();
    expect(wearOutfit(DEFAULT_APPEARANCE, o, b.owned).top.style).toBe('Sweater');
    expect(saveOutfit([], o)).toHaveLength(1);
  });

  it('randomize only uses owned clothing', () => {
    const owned = new Set(STARTER_CLOTHING);
    for (let i = 0; i < 50; i++) expect(lockedIn(randomAppearance(DEFAULT_APPEARANCE, owned), STARTER_CLOTHING)).toEqual([]);
  });
});

describe('rent', () => {
  const ids = ['me'];
  it('bills once per cycle and pays idempotently', () => {
    let r = newRent(200, T0);
    expect(accrueRent(r, ids, 200, T0 + DAY).created).toBeNull();
    const a = accrueRent(r, ids, 200, T0 + 6 * DAY);
    expect(a.created?.amount).toBe(200);
    r = a.rent;
    expect(accrueRent(r, ids, 200, T0 + 6.5 * DAY).created).toBeNull(); // no second bill while unpaid
    const bill = a.created!;
    expect(rentStatus(r, 'me', T0 + 6.5 * DAY).state).toBe('due');
    expect(rentStatus(r, 'me', T0 + 8 * DAY).state).toBe('overdue');
    const w = { coins: 250, gems: 0 };
    const p1 = payRentShare(r, w, [], bill.id, 'me', T0 + 8 * DAY, 'tx1');
    expect(p1.wallet.coins).toBe(50);
    const p2 = payRentShare(p1.rent, p1.wallet, p1.transactions, bill.id, 'me', T0 + 8 * DAY, 'tx2');
    expect(p2.wallet.coins).toBe(50);
    expect(rentStatus(p2.rent, 'me', T0 + 8 * DAY).state).toBe('ok');
  });

  it('never takes coins below zero, the bill just stays overdue', () => {
    const a = accrueRent(newRent(200, T0), ids, 200, T0 + 7 * DAY);
    expect(() => payRentShare(a.rent, { coins: 20, gems: 0 }, [], a.created!.id, 'me', T0, 'x')).toThrow(EconomyError);
    expect(rentStatus(a.rent, 'me', T0 + 9 * DAY).state).toBe('overdue');
  });

  it('a long absence produces a single bill, next cycle counts from the return', () => {
    const back = T0 + 40 * DAY;
    const a = accrueRent(newRent(200, T0), ids, 200, back);
    expect(a.rent.records).toHaveLength(1);
    expect(a.rent.nextDueAt).toBeGreaterThan(back + 5 * DAY);
  });

  it('splits between members and re-splits when someone joins', () => {
    const a = accrueRent(newRent(201, T0), ['me', 'friend'], 201, T0 + 7 * DAY);
    expect(a.created!.shares.map(s => s.amount)).toEqual([101, 100]);
    let r = markShare(a.rent, a.created!.id, 'friend', T0);
    expect(r.records[0].status).toBe('unpaid');
    r = resplitUnpaid(r, ['me', 'friend', 'c']);
    expect(r.records[0].shares.reduce((s, x) => s + x.amount, 0)).toBe(201);
  });
});

describe('residents + beds', () => {
  const m = (userId: string): HouseMember => ({ userId, characterId: `c-${userId}`, name: userId, role: 'member', presence: 'online', lastActiveAt: 0, activity: 'idle', room: null, floor: 0, bedUid: null, pos: null, appearance: null, simulated: true });

  it('one bed per member, never shared; no bed -> rest spot (null)', () => {
    const lay = newSave(T0).house.layout;
    const r = assignBeds([m('a'), m('b')], lay);
    expect(r[0].bedUid).toBeTruthy();
    expect(r[1].bedUid).toBeNull();
    const spot = findFreeSpot(L1, lay, 'bed2', 'bed', 0)!;
    const lay2 = [...lay, { uid: 'bed2', itemId: 'bed', floor: 0, pos: spot.pos, q: spot.q, parent: null }];
    const r2 = assignBeds(r, lay2);
    expect(new Set(r2.map(x => x.bedUid)).size).toBe(2);
    const swapped = setBed(r2, lay2, 'b', r2[0].bedUid);
    expect(swapped[1].bedUid).toBe(r2[0].bedUid);
    expect(swapped[0].bedUid).toBe('bed2');
  });

  it('moving house keeps items against walls and never loses anything', () => {
    const s = newSave(T0);
    const r = relocate(L1, houseByLevel(2), s.items, s.house.layout, s.player.id, T0);
    const personal = s.items.filter(i => !i.fixtureOf).map(i => i.uid);
    for (const uid of personal) expect(r.items.some(i => i.uid === uid)).toBe(true);
    expect(r.items.some(i => i.fixtureOf === 'l1')).toBe(false);
    expect(r.items.filter(i => i.fixtureOf === 'l2').length).toBe(houseByLevel(2).fixtures.length);
    const bed = r.layout.find(p => p.itemId === 'bed' && personal.includes(p.uid));
    expect(bed).toBeTruthy();
    expect(validateLayout(houseByLevel(2), r.layout).stored).toEqual([]);
    const r3 = relocate(houseByLevel(2), houseByLevel(3), r.items, r.layout, s.player.id, T0 + 1);
    expect(validateLayout(houseByLevel(3), r3.layout).stored).toEqual([]);
    expect(r3.layout.length + r3.stored.length).toBe(r3.items.length);
  });
});
