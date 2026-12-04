import { describe, expect, it } from 'vitest';
import { LIFE, PET_LIMITS, PETS } from '../config/life';
import {
  addCraftTime, adoptPet, adoptReason, assignPetHomes, buyGroceries, buyPetFood, countKey, feedPets, leisureAvailable, leisureSpots, mealTimesBetween,
  newLife, nutrition, petsHungry, planMeal, playWithPet, sanitizeLife, sessionKeys, settleMeals, toolsInHouse, type LifeState, type MealRecord,
} from './life';
import type { Placement } from './placement';

const T0 = new Date(2026, 11, 3, 10, 0).getTime(); // 3 Dec 10:00 local
const H = 3_600_000, DAY = 24 * H;
const P = (uid: string, itemId: string): Placement => ({ uid, itemId, floor: 0, pos: [0, 0, 0], q: 0, parent: null });
const funds = (coins = 100) => ({ wallet: { coins, gems: 0 }, transactions: [] as import('./economy').Transaction[] });
let n = 0;
const txId = () => `tx${n++}`;
/** a life that is past its first free day */
const settled = (patch: Partial<LifeState> = {}): LifeState => ({ ...newLife(T0 - 3 * DAY), mealCheckedAt: T0, ...patch });

describe('meal times', () => {
  it('lists breakfast, lunch and dinner between two times', () => {
    const t = mealTimesBetween(T0, T0 + DAY);
    expect(t.map(x => new Date(x.at).getHours())).toEqual([12, 19, 8]);
    expect(t.map(x => x.slot)).toEqual([1, 2, 0]);
  });
  it('never walks back further than a few days', () => {
    expect(mealTimesBetween(T0 - 400 * DAY, T0).length).toBeLessThanOrEqual(12);
  });
});

describe('meals', () => {
  it('the first day after moving in is free home food', () => {
    const life = newLife(T0);
    const r = settleMeals({ ...funds(), life }, { now: T0 + 12 * H, tools: new Set(), txId });
    expect(r.eaten.map(e => e.source)).toEqual(['home', 'home']);
    expect(r.wallet.coins).toBe(100);
  });
  it('cooks from the fridge when the kitchen has the tools', () => {
    const life = settled({ fridge: { rice: 2, egg: 2 } });
    const r = settleMeals({ ...funds(), life }, { now: T0 + 3 * H, tools: toolsInHouse([P('s', 'gas_stove')]), txId });
    expect(r.eaten[0]).toMatchObject({ source: 'cook', dishId: 'khaopad' });
    expect(r.life.fridge).toEqual({ rice: 1, egg: 1 });
    expect(r.wallet.coins).toBe(100);
  });
  it('without a stove only no-cook dishes are possible', () => {
    const life = settled({ fridge: { rice: 2, egg: 2, bread: 1 } });
    expect(planMeal(life, new Set())?.id).toBe('sandwich');
  });
  it('picks the dish the body needs most', () => {
    const veggieless: MealRecord[] = Array.from({ length: 6 }, (_, i) => ({ at: T0 - i * H, slot: 0, source: 'cook', dishId: 'khaopad', name: '', groups: { carb: 1, protein: 1 }, cost: 0, extra: null }));
    const life = settled({ meals: veggieless, fridge: { rice: 3, egg: 3, veg: 3, tofu: 1 } });
    expect(planMeal(life, toolsInHouse([P('k', 'kitchen_th')]))?.id).toBe('padpak');
  });
  it('buys food when nothing can be cooked, paying once per meal', () => {
    const life = settled();
    const r = settleMeals({ ...funds(50), life }, { now: T0 + 3 * H, tools: new Set(), txId });
    expect(r.eaten[0].source).toBe('takeaway');
    expect(r.wallet.coins).toBe(50 - r.eaten[0].cost);
    // settling again at the same time does nothing
    const again = settleMeals({ wallet: r.wallet, transactions: r.transactions, life: r.life }, { now: T0 + 3 * H, tools: new Set(), txId });
    expect(again.eaten).toEqual([]);
    expect(again.wallet.coins).toBe(r.wallet.coins);
  });
  it('skips the meal when buying is off or coins are short', () => {
    const off = settleMeals({ ...funds(50), life: settled({ prefs: { ...newLife(0).prefs, takeaway: 'none' } }) }, { now: T0 + 3 * H, tools: new Set(), txId });
    expect(off.eaten[0].source).toBe('skip');
    const broke = settleMeals({ ...funds(2), life: settled() }, { now: T0 + 3 * H, tools: new Set(), txId });
    expect(broke.eaten[0].source).toBe('skip');
    expect(broke.wallet.coins).toBe(2);
  });
  it('a week away settles only the last few meals (no pile of bills)', () => {
    const r = settleMeals({ ...funds(500), life: settled() }, { now: T0 + 7 * DAY, tools: new Set(), txId });
    expect(r.eaten.length).toBe(LIFE.catchUpMeals);
  });
  it('fruit after the meal comes from the fridge', () => {
    const life = settled({ fridge: { rice: 1, egg: 1, fruit: 1 } });
    const r = settleMeals({ ...funds(), life }, { now: T0 + 3 * H, tools: toolsInHouse([P('s', 'stove')]), txId });
    expect(r.eaten[0].groups.fruit).toBe(1);
    expect(r.life.fridge.fruit).toBeUndefined();
  });
});

describe('nutrition effects', () => {
  const rec = (g: MealRecord['groups'], source: MealRecord['source'] = 'cook'): MealRecord => ({ at: 0, slot: 0, source, dishId: null, name: '', groups: g, cost: 0, extra: null });
  it('new players are not judged yet', () => {
    expect(nutrition(newLife(T0)).settling).toBe(true);
  });
  it('skipping meals makes the character hungry (-30%)', () => {
    const n2 = nutrition(settled({ meals: [rec({}, 'skip'), rec({}, 'skip'), rec({ carb: 1 })] }));
    expect(n2.effects).toContain('hungry');
    expect(n2.factor).toBe(0.7);
  });
  it('only rice for two days: weak + no vitamins', () => {
    const n2 = nutrition(settled({ meals: Array.from({ length: 6 }, () => rec({ carb: 1 })) }));
    expect(n2.effects).toEqual(['weak', 'vitamin']);
    expect(n2.factor).toBe(0.8);
  });
  it('balanced meals give a bonus (+10%)', () => {
    const meals = Array.from({ length: 6 }, (_, i) => rec({ carb: 1, protein: 1, veg: 1, fruit: i === 0 ? 1 : 0 }));
    const n2 = nutrition(settled({ meals }));
    expect(n2.effects).toEqual(['healthy']);
    expect(n2.factor).toBe(1.1);
  });
});

describe('fridge', () => {
  it('needs a fridge and respects its size', () => {
    expect(() => buyGroceries({ ...funds(), life: settled() }, { egg: 1 }, { capacity: 0, intentId: 'g1', txId: 'x', now: T0 })).toThrow(/ตู้เย็น/);
    expect(() => buyGroceries({ ...funds(), life: settled() }, { egg: 11 }, { capacity: 10, intentId: 'g1', txId: 'x', now: T0 })).toThrow(/ใส่ได้อีก 10/);
    const r = buyGroceries({ ...funds(), life: settled() }, { egg: 2, rice: 1 }, { capacity: 10, intentId: 'g1', txId: 'x', now: T0 });
    expect(r.cost).toBe(9);
    expect(r.wallet.coins).toBe(91);
    // the same order twice is charged once
    const again = buyGroceries({ wallet: r.wallet, transactions: r.transactions, life: r.life }, { egg: 2, rice: 1 }, { capacity: 10, intentId: 'g1', txId: 'y', now: T0 });
    expect(again.wallet.coins).toBe(91);
    expect(again.life.fridge).toEqual({ egg: 2, rice: 1 });
  });
  it('break activities follow the furniture in the house', () => {
    const none = leisureSpots([]);
    expect(leisureAvailable('phone', none)).toBe(true);
    expect(leisureAvailable('tv', none)).toBe(false);
    const sp = leisureSpots([P('d', 'desk'), { ...P('c', 'computer'), parent: 'd' }, P('e', 'easel'), P('t', 'tv')]);
    expect(['tv', 'pcGame', 'draw', 'knit'].map(id => leisureAvailable(id as 'tv', sp))).toEqual([true, true, true, false]);
  });
});

describe('pets', () => {
  const layout = [P('b1', 'pet_bed'), P('c1', 'bird_cage')];
  it('needs a free home of the right kind and enough coins', () => {
    expect(adoptReason(settled(), [], 'dog', 999)).toMatch(/เบาะ/);
    expect(adoptReason(settled(), layout, 'turtle', 999)).toMatch(/ตู้เลี้ยง/);
    expect(adoptReason(settled(), layout, 'dog', 10)).toMatch(/เหรียญไม่พอ/);
    expect(adoptReason(settled(), layout, 'cat', 999)).toBeNull();
  });
  it('adopts once per intent, gives a first bag of food, max two pets', () => {
    let s = { ...funds(1000), life: settled() };
    const a = adoptPet(s, 'cat', 'มอมแมม', { layout, intentId: 'p1', txId: 't1', now: T0 });
    expect(a.wallet.coins).toBe(1000 - PETS.cat.price);
    expect(a.pet.homeUid).toBe('b1');
    expect(a.life.petFood).toBe(1);
    const dup = adoptPet({ wallet: a.wallet, transactions: a.transactions, life: a.life }, 'cat', 'x', { layout, intentId: 'p1', txId: 't2', now: T0 });
    expect(dup.wallet.coins).toBe(a.wallet.coins);
    expect(adoptReason(a.life, layout, 'dog', 999)).toMatch(/เบาะ/); // the only pet bed is taken
    s = { wallet: a.wallet, transactions: a.transactions, life: a.life };
    const b = adoptPet(s, 'bird', '', { layout, intentId: 'p2', txId: 't3', now: T0 });
    expect(b.life.pets.length).toBe(2);
    expect(adoptReason(b.life, [...layout, P('b2', 'pet_bed')], 'dog', 999)).toMatch(/สูงสุด 2/);
  });
  it('one bag feeds one pet for two days; hungry pets will not play', () => {
    const life = settled({ pets: [{ id: 'p', species: 'dog', name: 'โบ้', adoptedAt: T0, homeUid: null, lastPlayedAt: 0 }], petFood: 1, petFoodAt: T0 });
    expect(feedPets(life, T0 + DAY).petFood).toBeCloseTo(0.5);
    const empty = feedPets(life, T0 + 3 * DAY);
    expect(empty.petFood).toBe(0);
    expect(petsHungry(empty)).toBe(true);
    expect(playWithPet(empty, 'p', T0 + 3 * DAY).ok).toBe(false);
    const fed = buyPetFood({ ...funds(), life: empty }, 2, { intentId: 'f1', txId: 'x', now: T0 });
    expect(fed.wallet.coins).toBe(100 - 2 * PET_LIMITS.foodPackPrice);
    expect(playWithPet(fed.life, 'p', T0 + 3 * DAY).ok).toBe(true);
  });
  it('a stored home frees the pet (it sleeps on the floor until a home is placed)', () => {
    const pets = assignPetHomes([{ id: 'p', species: 'dog', name: '', adoptedAt: 0, homeUid: 'b1', lastPlayedAt: 0 }], []);
    expect(pets[0].homeUid).toBeNull();
  });
});

describe('crafting + keys', () => {
  it('break time turns into handmade items', () => {
    const r = addCraftTime(settled(), [], { activity: 'draw', ms: 6 * 60_000, now: T0, ownerId: 'me', rnd: () => 0.5 });
    expect(r.made.length).toBe(0);
    const r2 = addCraftTime(r.life, r.items, { activity: 'draw', ms: 5 * 60_000, now: T0, ownerId: 'me', rnd: () => 0.5 });
    expect(r2.made.map(m => m.itemId)).toEqual(['painting']);
    expect(r2.life.craft.draw).toBeCloseTo(1);
    expect(addCraftTime(settled(), [], { activity: 'tv', ms: 60 * 60_000, now: T0, ownerId: 'me', rnd: Math.random }).made).toEqual([]);
  });
  it('counts key presses per focus session', () => {
    let l = settled();
    l = countKey(countKey(l, 's1'), 's1');
    l = countKey(l, 's2');
    expect(sessionKeys(l, 's2')).toBe(1);
    expect(l.keys.total).toBe(3);
  });
  it('broken saves become a safe life state', () => {
    const l = sanitizeLife({ fridge: { egg: -3, rice: 2, bomb: 9 }, pets: [{ id: 'a', species: 'dragon' }, { id: 'b', species: 'cat' }], mealCheckedAt: T0 + 99 * DAY, leisure: 'hack' }, T0);
    expect(l.fridge).toEqual({ rice: 2 });
    expect(l.pets.map(p => p.species)).toEqual(['cat']);
    expect(l.mealCheckedAt).toBe(T0);
    expect(l.leisure).toBeNull();
  });
});

describe('save v2 -> v3', () => {
  it('keeps the Phase 2/3 save and adds a fresh life with a free first day', async () => {
    const { migrate, newSave } = await import('./save/schema');
    const v2 = JSON.parse(JSON.stringify(newSave(T0 - 10 * DAY))) as Record<string, unknown>;
    v2.version = 2;
    delete v2.life;
    (v2.wallet as { coins: number }).coins = 777;
    const d = migrate(v2, T0);
    expect(d.version).toBe(3);
    expect(d.wallet.coins).toBe(777);
    expect(d.items.length).toBe((v2.items as unknown[]).length);
    expect(d.life.startedAt).toBe(T0);
    expect(d.settings.lifeSim).toBe(true);
    const r = settleMeals({ wallet: d.wallet, transactions: d.transactions, life: d.life }, { now: T0 + 12 * H, tools: new Set(), txId });
    expect(r.wallet.coins).toBe(777); // the first day is free
  });
});
