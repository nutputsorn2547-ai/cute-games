/**
 * Daily life rules (Phase 4), pure and tested: meals + nutrition, the fridge, pets,
 * break-time crafting and the keystroke counter. Time always comes in as `now`, so
 * everything also settles correctly after the game was closed for a while.
 *
 * Money rules (same as the rest of the game): every payment is a transaction with an
 * idempotency key, so a meal / pet / grocery order can never be paid twice.
 */
import { FURNITURE, ITEM_COLORS, type CookTool, type LeisureId, type PetSpecies } from '../config/furniture';
import {
  FOOD_GROUPS, INGREDIENT, LEISURE_BY_ID, LIFE, MEALS, PET_LIMITS, PETS, RECIPE, RECIPES, TAKEAWAY, TAKEAWAYS,
  type EffectId, type FoodGroup, type Recipe, type Servings, type Takeaway,
} from '../config/life';
import { applyTransaction, EconomyError, type Transaction, type Wallet } from './economy';
import type { OwnedItem } from './house';
import type { Placement } from './placement';

export class LifeError extends EconomyError {}

export interface MealRecord {
  /** the meal time this record settles (epoch ms) */
  at: number;
  /** 0 breakfast, 1 lunch, 2 dinner */
  slot: number;
  source: 'cook' | 'takeaway' | 'home' | 'skip';
  dishId: string | null;
  name: string;
  groups: Servings;
  cost: number;
  /** e.g. fruit eaten after the meal */
  extra: string | null;
}

export interface Pet {
  id: string;
  species: PetSpecies;
  name: string;
  adoptedAt: number;
  /** placed home (pet bed / tank / cage) this pet sleeps in */
  homeUid: string | null;
  lastPlayedAt: number;
}

export interface MealPrefs {
  /** dishes the character may cook (empty = any) */
  recipes: string[];
  /** what to buy when nothing can be cooked: 'auto' picks what the body needs, 'none' skips the meal */
  takeaway: string;
  /** eat a piece of fruit after a meal when there is fruit in the fridge */
  fruitAfter: boolean;
  /** buy a bag of pet food automatically when it runs out */
  petFoodAuto: boolean;
}

export interface LifeState {
  startedAt: number;
  fridge: Record<string, number>;
  /** newest first */
  meals: MealRecord[];
  /** every meal time up to here is settled */
  mealCheckedAt: number;
  prefs: MealPrefs;
  pets: Pet[];
  /** bags of pet food left (fractions = partly eaten) */
  petFood: number;
  petFoodAt: number;
  /** chosen break / free-time activity */
  leisure: LeisureId | null;
  /** minutes of break time spent on each craft so far */
  craft: Record<string, number>;
  /** keystrokes typed in the game window while focusing at the computer */
  keys: { session: string | null; count: number; total: number };
}

export const DEFAULT_PREFS: MealPrefs = { recipes: [], takeaway: 'auto', fruitAfter: true, petFoodAuto: false };

export function newLife(now: number): LifeState {
  return {
    startedAt: now, fridge: {}, meals: [], mealCheckedAt: now, prefs: { ...DEFAULT_PREFS },
    pets: [], petFood: 0, petFoodAt: now, leisure: null, craft: {}, keys: { session: null, count: 0, total: 0 },
  };
}

// ---------------------------------------------------------------- sanitize (saves are untrusted)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number, min = -Infinity, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const SAFE_ID = /^[\w:.-]{1,80}$/;

function servings(v: unknown): Servings {
  const out: Servings = {};
  if (isObj(v)) for (const g of FOOD_GROUPS) if (typeof v[g] === 'number') out[g] = num(v[g], 0, 0, 5);
  return out;
}

export function sanitizeLife(v: unknown, now: number): LifeState {
  if (!isObj(v)) return newLife(now);
  const fridge: Record<string, number> = {};
  if (isObj(v.fridge)) for (const [k, n] of Object.entries(v.fridge)) if (INGREDIENT[k]) { const c = Math.round(num(n, 0, 0, 99)); if (c > 0) fridge[k] = c; }
  const meals: MealRecord[] = Array.isArray(v.meals) ? v.meals.filter(isObj).slice(0, LIFE.mealLog).map(m => ({
    at: num(m.at, 0), slot: Math.round(num(m.slot, 0, 0, 2)),
    source: (['cook', 'takeaway', 'home', 'skip'].includes(m.source as string) ? m.source : 'skip') as MealRecord['source'],
    dishId: typeof m.dishId === 'string' ? m.dishId.slice(0, 30) : null,
    name: typeof m.name === 'string' ? m.name.slice(0, 60) : '',
    groups: servings(m.groups), cost: Math.round(num(m.cost, 0, 0, 1000)),
    extra: typeof m.extra === 'string' ? m.extra.slice(0, 40) : null,
  })) : [];
  const p = isObj(v.prefs) ? v.prefs : {};
  const prefs: MealPrefs = {
    recipes: Array.isArray(p.recipes) ? p.recipes.filter((r): r is string => typeof r === 'string' && !!RECIPE[r]) : [],
    takeaway: typeof p.takeaway === 'string' && (p.takeaway === 'auto' || p.takeaway === 'none' || TAKEAWAY[p.takeaway]) ? p.takeaway : 'auto',
    fruitAfter: p.fruitAfter !== false,
    petFoodAuto: p.petFoodAuto === true,
  };
  const seen = new Set<string>();
  const pets: Pet[] = (Array.isArray(v.pets) ? v.pets : []).filter(isObj)
    .filter(x => typeof x.id === 'string' && SAFE_ID.test(x.id) && !seen.has(x.id) && typeof x.species === 'string' && x.species in PETS && seen.add(x.id as string))
    .slice(0, PET_LIMITS.max)
    .map(x => ({
      id: x.id as string, species: x.species as PetSpecies,
      name: (typeof x.name === 'string' ? x.name : '').trim().slice(0, PET_LIMITS.nameMax) || PETS[x.species as PetSpecies].name,
      adoptedAt: num(x.adoptedAt, now), homeUid: typeof x.homeUid === 'string' ? x.homeUid : null, lastPlayedAt: num(x.lastPlayedAt, 0),
    }));
  const craft: Record<string, number> = {};
  if (isObj(v.craft)) for (const [k, n] of Object.entries(v.craft)) if (LEISURE_BY_ID[k as LeisureId]?.craft) craft[k] = num(n, 0, 0, 600);
  const k = isObj(v.keys) ? v.keys : {};
  const startedAt = num(v.startedAt, now, 0, now);
  return {
    startedAt,
    fridge,
    meals,
    // a checkpoint in the future (edited save / clock change) is pulled back to now
    mealCheckedAt: num(v.mealCheckedAt, now, 0, now),
    prefs,
    pets,
    petFood: num(v.petFood, 0, 0, 999),
    petFoodAt: num(v.petFoodAt, now, 0, now),
    leisure: typeof v.leisure === 'string' && LEISURE_BY_ID[v.leisure as LeisureId] ? (v.leisure as LeisureId) : null,
    craft,
    keys: {
      session: typeof k.session === 'string' ? k.session.slice(0, 80) : null,
      count: Math.round(num(k.count, 0, 0, 1e7)),
      total: Math.round(num(k.total, 0, 0, 1e10)),
    },
  };
}

// ---------------------------------------------------------------- house equipment
export function toolsInHouse(layout: Placement[]): Set<CookTool> {
  const s = new Set<CookTool>();
  for (const p of layout) for (const t of FURNITURE[p.itemId]?.cook ?? []) s.add(t);
  return s;
}
export function fridgeCapacity(layout: Placement[]): number {
  return layout.reduce((a, p) => a + (FURNITURE[p.itemId]?.fridge ?? 0), 0);
}
export const fridgeCount = (f: Record<string, number>) => Object.values(f).reduce((a, n) => a + n, 0);

// ---------------------------------------------------------------- meals
/** Meal times in (from, to], oldest first. */
export function mealTimesBetween(from: number, to: number): { at: number; slot: number }[] {
  if (!(to > from)) return [];
  // only the last few days can matter (catch-up is capped), so never walk further back
  const start = Math.max(from, to - 3 * 86_400_000);
  const out: { at: number; slot: number }[] = [];
  const d = new Date(start);
  for (let day = 0; day < 5; day++) {
    for (let i = 0; i < MEALS.length; i++) {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, MEALS[i].hour, MEALS[i].minute).getTime();
      if (t > to) return out;
      if (t > start) out.push({ at: t, slot: i });
    }
  }
  return out;
}

export function addServings(a: Servings, b: Servings): Servings {
  const o: Servings = { ...a };
  for (const g of FOOD_GROUPS) if (b[g]) o[g] = (o[g] ?? 0) + (b[g] ?? 0);
  return o;
}

/** How much of each group is still missing over the nutrition window. */
export function deficits(meals: MealRecord[]): Record<FoodGroup, number> {
  let tot: Servings = {};
  for (const m of meals.slice(0, LIFE.window)) tot = addServings(tot, m.groups);
  const out = {} as Record<FoodGroup, number>;
  for (const g of FOOD_GROUPS) out[g] = Math.max(0, LIFE.targets[g] - (tot[g] ?? 0));
  return out;
}

/** Usefulness of a dish right now: servings of groups the body is missing count most. */
function score(groups: Servings, need: Record<FoodGroup, number>): number {
  let s = 0;
  for (const g of FOOD_GROUPS) {
    const v = groups[g] ?? 0;
    s += Math.min(v, need[g]) * 3 + v;
  }
  return s;
}

export function canCook(r: Recipe, fridge: Record<string, number>, tools: Set<CookTool>): boolean {
  return r.tools.every(t => tools.has(t)) && Object.entries(r.needs).every(([k, n]) => (fridge[k] ?? 0) >= n);
}

export function planMeal(life: LifeState, tools: Set<CookTool>): Recipe | null {
  const need = deficits(life.meals);
  const allowed = life.prefs.recipes.length ? RECIPES.filter(r => life.prefs.recipes.includes(r.id)) : RECIPES;
  let best: Recipe | null = null, bestS = -1;
  for (const r of allowed) {
    if (!canCook(r, life.fridge, tools)) continue;
    const s = score(r.groups, need);
    if (s > bestS) { best = r; bestS = s; }
  }
  return best;
}

export function pickTakeaway(prefs: MealPrefs, meals: MealRecord[], coins: number): Takeaway | null {
  if (prefs.takeaway === 'none') return null;
  if (prefs.takeaway !== 'auto') {
    const t = TAKEAWAY[prefs.takeaway];
    return t && t.price <= coins ? t : null;
  }
  const need = deficits(meals);
  let best: Takeaway | null = null, bestV = -1;
  for (const t of TAKEAWAYS) {
    // a meal should fill the stomach: fruit alone is only a dessert
    if (t.price > coins || !t.groups.carb && !t.groups.protein) continue;
    const v = score(t.groups, need) / t.price;
    if (v > bestV || (v === bestV && best && t.price < best.price)) { best = t; bestV = v; }
  }
  return best;
}

const HOME_MEAL: Servings = { carb: 1, protein: 1, veg: 1 };

export interface Funds { wallet: Wallet; transactions: Transaction[] }

/**
 * Settle every meal time that passed since the last check. Cook from the fridge when
 * possible, otherwise buy (per prefs), otherwise the meal is skipped. After a long time
 * away only the latest few meals count (no pile of bills, no penalty for being away).
 */
export function settleMeals(s: Funds & { life: LifeState }, ctx: { now: number; tools: Set<CookTool>; txId: () => string }):
  Funds & { life: LifeState; eaten: MealRecord[] } {
  const times = mealTimesBetween(s.life.mealCheckedAt, ctx.now).slice(-LIFE.catchUpMeals);
  let { wallet, transactions } = s;
  let life: LifeState = { ...s.life, mealCheckedAt: Math.max(s.life.mealCheckedAt, ctx.now) };
  const eaten: MealRecord[] = [];
  for (const t of times) {
    let rec: MealRecord;
    if (t.at < life.startedAt + LIFE.graceMs) {
      rec = { at: t.at, slot: t.slot, source: 'home', dishId: null, name: 'กับข้าวที่บ้านฝากมา', groups: HOME_MEAL, cost: 0, extra: null };
    } else {
      const r = planMeal(life, ctx.tools);
      if (r) {
        const fridge = { ...life.fridge };
        for (const [k, n] of Object.entries(r.needs)) { fridge[k] -= n; if (fridge[k] <= 0) delete fridge[k]; }
        life = { ...life, fridge };
        rec = { at: t.at, slot: t.slot, source: 'cook', dishId: r.id, name: r.name, groups: r.groups, cost: 0, extra: null };
      } else {
        const tk = pickTakeaway(life.prefs, life.meals, wallet.coins);
        if (tk) {
          const res = applyTransaction(wallet, transactions, {
            id: ctx.txId(), kind: 'purchase', currency: 'coins', amount: -tk.price, refId: `meal:${t.at}`, note: `ซื้อ${tk.name} (${MEALS[t.slot].label})`, at: t.at,
          });
          wallet = res.wallet; transactions = res.log;
          rec = { at: t.at, slot: t.slot, source: 'takeaway', dishId: tk.id, name: tk.name, groups: tk.groups, cost: tk.price, extra: null };
        } else {
          rec = { at: t.at, slot: t.slot, source: 'skip', dishId: null, name: 'อดข้าว', groups: {}, cost: 0, extra: null };
        }
      }
      // a piece of fruit after the meal (from the fridge)
      if (rec.source !== 'skip' && life.prefs.fruitAfter && !rec.groups.fruit && (life.fridge.fruit ?? 0) > 0) {
        const fridge: Record<string, number> = { ...life.fridge, fruit: life.fridge.fruit - 1 };
        if (fridge.fruit <= 0) delete fridge.fruit;
        life = { ...life, fridge };
        rec = { ...rec, groups: addServings(rec.groups, { fruit: 1 }), extra: 'ผลไม้ล้างปาก' };
      }
    }
    life = { ...life, meals: [rec, ...life.meals].slice(0, LIFE.mealLog) };
    eaten.push(rec);
  }
  return { wallet, transactions, life, eaten };
}

export interface Nutrition {
  /** too few meals yet to judge (new player) */
  settling: boolean;
  effects: EffectId[];
  /** focus reward multiplier */
  factor: number;
  totals: Record<FoodGroup, number>;
  need: Record<FoodGroup, number>;
  skipped: number;
}

export function nutrition(life: LifeState): Nutrition {
  const win = life.meals.slice(0, LIFE.window);
  const totals = {} as Record<FoodGroup, number>;
  for (const g of FOOD_GROUPS) totals[g] = win.reduce((a, m) => a + (m.groups[g] ?? 0), 0);
  const need = deficits(life.meals);
  const skipped = win.filter(m => m.source === 'skip').length;
  if (win.length < 3) return { settling: true, effects: [], factor: 1, totals, need, skipped };
  const effects: EffectId[] = [];
  if (life.meals.slice(0, 3).filter(m => m.source === 'skip').length >= 2) effects.push('hungry');
  // the other effects need a full window of meals to be fair
  if (win.length >= LIFE.window) {
    if (need.protein > 0) effects.push('weak');
    if (need.veg > 0 || need.fruit > 0) effects.push('vitamin');
    if (need.carb > 0) effects.push('lowEnergy');
    if (!effects.length && skipped === 0) effects.push('healthy');
  }
  const f = 1 + effects.reduce((a, e) => a + LIFE.effects[e].reward, 0);
  return { settling: false, effects, factor: Math.max(LIFE.minRewardFactor, Math.round(f * 100) / 100), totals, need, skipped };
}

/** Coins for a finished focus after the food effects (whole coins, never below half). */
export const applyFactor = (coins: number, factor: number) => Math.max(0, Math.round(coins * factor));

// ---------------------------------------------------------------- groceries
export function buyGroceries(s: Funds & { life: LifeState }, cart: Record<string, number>, o: { capacity: number; intentId: string; txId: string; now: number }):
  Funds & { life: LifeState; cost: number } {
  const lines = Object.entries(cart).filter(([k, n]) => INGREDIENT[k] && Number.isInteger(n) && n > 0);
  if (!lines.length) throw new LifeError('ยังไม่ได้เลือกของ');
  if (o.capacity <= 0) throw new LifeError('ต้องวางตู้เย็นในบ้านก่อนจึงจะซื้อของสดเก็บไว้ได้');
  const add = lines.reduce((a, [, n]) => a + n, 0);
  if (fridgeCount(s.life.fridge) + add > o.capacity) throw new LifeError(`ตู้เย็นใส่ได้อีก ${Math.max(0, o.capacity - fridgeCount(s.life.fridge))} ชิ้น`);
  const cost = lines.reduce((a, [k, n]) => a + INGREDIENT[k].price * n, 0);
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'purchase', currency: 'coins', amount: -cost, refId: o.intentId, at: o.now,
    note: `ซื้อของเข้าตู้เย็น ${add} ชิ้น`,
  });
  if (!res.applied) return { ...s, cost: 0 };
  const fridge = { ...s.life.fridge };
  for (const [k, n] of lines) fridge[k] = (fridge[k] ?? 0) + n;
  return { wallet: res.wallet, transactions: res.log, life: { ...s.life, fridge }, cost };
}

// ---------------------------------------------------------------- pets
export function petHomes(layout: Placement[], species: PetSpecies): Placement[] {
  return layout.filter(p => FURNITURE[p.itemId]?.petHome?.includes(species));
}

/** Give every pet a placed home of its kind (one pet per home); keep current homes when still valid. */
export function assignPetHomes(pets: Pet[], layout: Placement[]): Pet[] {
  const used = new Set<string>();
  const out = pets.map(p => {
    const ok = p.homeUid && petHomes(layout, p.species).some(h => h.uid === p.homeUid) && !used.has(p.homeUid);
    if (ok) { used.add(p.homeUid!); return p; }
    return { ...p, homeUid: null };
  });
  return out.map(p => {
    if (p.homeUid) return p;
    const free = petHomes(layout, p.species).find(h => !used.has(h.uid));
    if (!free) return p;
    used.add(free.uid);
    return { ...p, homeUid: free.uid };
  });
}

export function adoptReason(life: LifeState, layout: Placement[], species: PetSpecies, coins: number): string | null {
  if (life.pets.length >= PET_LIMITS.max) return `เลี้ยงได้สูงสุด ${PET_LIMITS.max} ตัว`;
  const homes = petHomes(layout, species);
  const used = assignPetHomes(life.pets, layout).filter(p => p.homeUid && homes.some(h => h.uid === p.homeUid)).length;
  if (homes.length <= used) return `ต้องวาง${PETS[species].home}ที่ว่างอยู่ในบ้านก่อน`;
  if (coins < PETS[species].price) return `เหรียญไม่พอ (ขาดอีก ${PETS[species].price - coins})`;
  return null;
}

export function adoptPet(s: Funds & { life: LifeState }, species: PetSpecies, name: string, o: { layout: Placement[]; intentId: string; txId: string; now: number }):
  Funds & { life: LifeState; pet: Pet } {
  const id = `pet-${o.intentId}`;
  const existing = s.life.pets.find(p => p.id === id);
  if (existing) return { ...s, pet: existing };
  const why = adoptReason(s.life, o.layout, species, s.wallet.coins);
  if (why) throw new LifeError(why);
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'purchase', currency: 'coins', amount: -PETS[species].price, refId: o.intentId, at: o.now,
    note: `รับเลี้ยง${PETS[species].name}`,
  });
  const pet: Pet = { id, species, name: name.trim().slice(0, PET_LIMITS.nameMax) || PETS[species].name, adoptedAt: o.now, homeUid: null, lastPlayedAt: 0 };
  // the first bag of food comes with the pet when the bowl is empty
  const life = { ...s.life, pets: assignPetHomes([...s.life.pets, pet], o.layout), petFood: s.life.pets.length ? s.life.petFood : Math.max(s.life.petFood, 1), petFoodAt: o.now };
  return { wallet: res.wallet, transactions: res.log, life, pet: life.pets.find(p => p.id === id)! };
}

export function buyPetFood(s: Funds & { life: LifeState }, packs: number, o: { intentId: string; txId: string; now: number }): Funds & { life: LifeState } {
  if (!Number.isInteger(packs) || packs < 1 || packs > 20) throw new LifeError('จำนวนไม่ถูกต้อง');
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'purchase', currency: 'coins', amount: -PET_LIMITS.foodPackPrice * packs, refId: o.intentId, at: o.now,
    note: `อาหารสัตว์ ${packs} ถุง`,
  });
  if (!res.applied) return s;
  return { wallet: res.wallet, transactions: res.log, life: { ...s.life, petFood: s.life.petFood + packs } };
}

/** Pets eat continuously: one bag lasts one pet `foodPackDays` days. */
export function feedPets(life: LifeState, now: number): LifeState {
  const dt = now - life.petFoodAt;
  if (dt <= 0) return dt < 0 ? { ...life, petFoodAt: now } : life;
  if (!life.pets.length) return { ...life, petFoodAt: now };
  const eaten = (life.pets.length * dt) / (PET_LIMITS.foodPackDays * 86_400_000);
  return { ...life, petFood: Math.max(0, life.petFood - eaten), petFoodAt: now };
}

export const petsHungry = (life: LifeState) => life.pets.length > 0 && life.petFood <= 0;
/** Days of food left for all pets together. */
export const petFoodDays = (life: LifeState) => (life.pets.length ? (life.petFood * PET_LIMITS.foodPackDays) / life.pets.length : Infinity);

export function playWithPet(life: LifeState, petId: string, now: number): { life: LifeState; ok: boolean; reason?: string } {
  const p = life.pets.find(x => x.id === petId);
  if (!p) return { life, ok: false, reason: 'ไม่พบสัตว์เลี้ยงตัวนี้' };
  if (petsHungry(life)) return { life, ok: false, reason: `${p.name}หิว ขอข้าวก่อนนะ (ซื้ออาหารสัตว์ที่ร้าน)` };
  if (now - p.lastPlayedAt < PET_LIMITS.playCooldownMs) return { life, ok: false, reason: `${p.name}ขอพักแป๊บนึง` };
  return { life: { ...life, pets: life.pets.map(x => (x.id === petId ? { ...x, lastPlayedAt: now } : x)) }, ok: true };
}

export type PetMood = 'hungry' | 'happy' | 'calm';
export function petMood(life: LifeState, p: Pet, now: number): PetMood {
  if (petsHungry(life)) return 'hungry';
  // a new pet is happy to have a home
  return now - Math.max(p.lastPlayedAt, p.adoptedAt) < PET_LIMITS.happyMs ? 'happy' : 'calm';
}

// ---------------------------------------------------------------- break activities + crafting
export interface LeisureSpots {
  /** item ids placed in the house */
  items: Set<string>;
  hasWorkComputer: boolean;
  hasSeat: boolean;
  hasBed: boolean;
}

export function leisureSpots(layout: Placement[]): LeisureSpots {
  const items = new Set(layout.map(p => p.itemId));
  const desks = new Set(layout.filter(p => FURNITURE[p.itemId]?.workDesk).map(p => p.uid));
  return {
    items,
    hasWorkComputer: layout.some(p => (p.itemId === 'computer' || p.itemId === 'laptop') && p.parent != null && desks.has(p.parent)),
    hasSeat: layout.some(p => !!FURNITURE[p.itemId]?.sit),
    hasBed: layout.some(p => !!FURNITURE[p.itemId]?.lie),
  };
}

export function leisureAvailable(id: LeisureId, s: LeisureSpots): boolean {
  switch (id) {
    case 'phone': return true;
    case 'tv': return s.items.has('tv');
    case 'pcMovie': case 'pcGame': return s.hasWorkComputer;
    case 'draw': return s.items.has('easel');
    case 'chess': return s.items.has('chess_table');
    case 'knit': return s.items.has('knit_corner');
    case 'garden': return s.items.has('garden_table');
    case 'read': return s.hasSeat;
    case 'nap': return s.hasBed;
  }
}

/**
 * Break time spent on a craft turns into items: every `minutes` of it makes one
 * (a painting, a knitted doll, a terrarium) that goes into the inventory.
 */
export function addCraftTime(life: LifeState, items: OwnedItem[], o: { activity: LeisureId; ms: number; now: number; ownerId: string; rnd: () => number }):
  { life: LifeState; items: OwnedItem[]; made: OwnedItem[] } {
  const c = LEISURE_BY_ID[o.activity]?.craft;
  if (!c || !(o.ms > 0)) return { life, items, made: [] };
  let mins = (life.craft[o.activity] ?? 0) + Math.min(o.ms, 10 * 60_000) / 60_000;
  const made: OwnedItem[] = [];
  while (mins >= c.minutes) {
    mins -= c.minutes;
    const def = FURNITURE[c.itemId];
    made.push({
      uid: `craft-${o.now.toString(36)}-${made.length}-${Math.floor(o.rnd() * 1e6).toString(36)}`, itemId: c.itemId, ownerId: o.ownerId,
      scope: 'personal', fixtureOf: null, acquiredAt: o.now, pricePaid: def.price,
      color: def.colorable ? ITEM_COLORS[Math.floor(o.rnd() * ITEM_COLORS.length)] : null,
    });
  }
  return { life: { ...life, craft: { ...life.craft, [o.activity]: Math.round(mins * 1000) / 1000 } }, items: [...items, ...made], made };
}

// ---------------------------------------------------------------- keystrokes
/** Count one key press for the running focus session (key content is never stored). */
export function countKey(life: LifeState, sessionId: string): LifeState {
  const same = life.keys.session === sessionId;
  return { ...life, keys: { session: sessionId, count: (same ? life.keys.count : 0) + 1, total: life.keys.total + 1 } };
}
export const sessionKeys = (life: LifeState, sessionId: string) => (life.keys.session === sessionId ? life.keys.count : 0);
