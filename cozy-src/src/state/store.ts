/**
 * Game store. `save` is the persisted SaveData; everything else is runtime UI
 * state. All game rules live in src/core (pure + tested); this file only wires
 * them together, plays feedback and schedules autosave.
 */
import { create } from 'zustand';
import { DEFAULT_APPEARANCE, type Appearance } from '../config/character';
import { focusRewardCoins } from '../config/economy';
import { FURNITURE, type LeisureId, type PetSpecies } from '../config/furniture';
import { LEISURE_BY_ID, MEALS, PET_LIMITS, PETS } from '../config/life';
import { houseByLevel } from '../config/houses';
import { CUSTOM_LIMITS, PRESETS, TASK_NAME_MAX, HISTORY_LIMIT, type FocusActivity } from '../config/pomodoro';
import type { ThemeSettings } from '../config/themes';
import { applyTransaction } from '../core/economy';
import {
  assignBeds, inventoryOf, relocate, setBed as setBedRule, storeItem, validateLayout, type HouseMember, type Presence,
} from '../core/house';
import { evaluate, findFreeSpot, moveWithChildren, type Candidate, type Placement, type Verdict } from '../core/placement';
import * as T from '../core/pomodoro';
import { accrueRent, markShare, payRentShare, rentStatus, resplitUnpaid, unpaidBill } from '../core/rent';
import { migrate, newSave, sanitizeAppearance, type SaveData, type Settings } from '../core/save/schema';
import { LocalSaveRepository, SAVE_KEY, type SaveRepository } from '../core/save/repository';
import { buyClothing, buyItem, lockedIn, outfitFrom, saveOutfit, sellItem, wearOutfit, type Outfit } from '../core/shop';
import type { SessionRecord } from '../core/stats';
import { chime, notify, uid } from '../lib/feedback';
import * as L from '../core/life';

export type Panel = null | 'focus' | 'stats' | 'settings' | 'actions' | 'character' | 'shop' | 'inventory' | 'wardrobe' | 'house' | 'more'
  | 'account' | 'friends' | 'chat'
  // daily life (Phase 4)
  | 'life' | 'leisure';
export type CharacterCommand = 'sleep' | 'stretch' | 'drink' | 'read' | 'celebrate' | 'wander'
  // social (Phase 3)
  | 'wave' | 'hello' | 'heart' | 'clap' | 'cheer' | 'smile' | 'sitWith'
  // daily life (Phase 4)
  | 'meal' | 'petPlay';

/**
 * Online mode (Phase 3): the server owns coins, furniture, house, rent and clothing. While a
 * bridge is set, those actions go to the server instead of the local rules; everything else
 * (timer, settings, character brain) stays local. Guest mode never sets a bridge.
 */
export interface NetBridge {
  buyItem(itemId: string, intentId: string, opts: { scope: 'personal' | 'house'; payFrom: 'personal' | 'fund' }): Promise<string | null>;
  sellItem(uid: string): Promise<void>;
  setItemScope(uid: string, scope: 'personal' | 'house'): Promise<void>;
  /** null = this player may move / store / recolour it, else the reason why not */
  canEdit(uid: string): string | null;
  saveLayout(saved: Placement[], draft: Placement[], colors: Record<string, string | null>): Promise<'ok' | 'conflict' | 'error'>;
  payRent(): Promise<void>;
  moveHouse(level: number, layout: Placement[]): Promise<void>;
  removeMember(userId: string): Promise<void>;
  setBed(bedUid: string | null): Promise<void>;
  buyClothing(id: string): Promise<boolean>;
  saveProfile(a: Appearance): Promise<boolean>;
  setAutoPay(on: boolean): Promise<void>;
  focusStarted(sessionId: string, task: string, plannedMin: number): void;
  focusCancelled(sessionId: string): void;
  focusCompleted(sessionId: string): Promise<number | null>;
}
let net: NetBridge | null = null;
export const netBridge = () => net;
export function setNetBridge(b: NetBridge | null) { net = b; }

export interface Toast { id: string; text: string; tone: 'info' | 'good' | 'warn' }
export interface RewardInfo {
  sessionId: string; coins: number; minutes: number; task: string; whileAway: boolean;
  /** Phase 4: base reward before food effects, the multiplier and keystrokes */
  base?: number; factor?: number; keys?: number;
}

/** Edit Room session: changes live in `draft` until saved; every change can be undone. */
export interface EditState {
  draft: Placement[];
  colors: Record<string, string | null>;
  undo: { draft: Placement[]; colors: Record<string, string | null> }[];
  selected: string | null;
  /** candidate being dragged / rotated (shown as the green/red ghost) */
  ghost: { cand: Candidate; verdict: Verdict } | null;
  dirty: boolean;
}

interface State {
  loaded: boolean;
  save: SaveData;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  panel: Panel;
  toasts: Toast[];
  reward: RewardInfo | null;
  /** last character command from the actions menu (with a nonce so repeats retrigger) */
  command: { cmd: CharacterCommand; at: number; target?: { x: number; z: number; floor: number }; meal?: L.MealRecord['source']; petId?: string } | null;
  /** bumps when a focus completes, the character celebrates */
  celebrateAt: number;
  now: number;
  /** floor shown in two-storey houses */
  viewFloor: number;
  edit: EditState | null;
  /** purchase intents in flight (a second click is ignored) */
  busy: string[];
  /** last key pressed while focusing at the computer (on-screen keyboard) */
  lastKey: { key: string; at: number } | null;
  /** the player tapped a pet: it plays (cleared after a few seconds) */
  petJoy: { id: string; at: number } | null;
  /** which tab the food & pets panel opens on */
  lifeTab: 'food' | 'fridge' | 'pets' | null;

  init(repo?: SaveRepository): Promise<void>;
  setPanel(p: Panel): void;
  toast(text: string, tone?: Toast['tone']): void;
  dismissToast(id: string): void;
  closeReward(): void;

  startFocus(o: { task: string; activity: FocusActivity; presetId: string; focusMin?: number; breakMin?: number }): void;
  pause(): void;
  resume(): void;
  cancel(): void;
  tick(): void;

  sendCommand(cmd: CharacterCommand): void;
  setTheme(t: Partial<ThemeSettings>): void;
  setSettings(s: Partial<Settings>): void;
  setAppearance(a: Partial<Appearance>): void;
  exportSave(): string;
  importSave(text: string): Promise<void>;
  resetSave(): Promise<void>;

  // character + wardrobe
  saveCharacter(a: Appearance): boolean;
  buyClothing(id: string, intentId: string): Promise<boolean>;
  wearLook(a: Appearance): boolean;
  saveOutfit(name: string, look: Appearance, id?: string): boolean;
  deleteOutfit(id: string): void;
  wearOutfit(o: Outfit): boolean;

  // shop + inventory
  buyItem(itemId: string, intentId: string, opts?: { scope: 'personal' | 'house'; payFrom: 'personal' | 'fund' }): Promise<string | null>;
  sellItem(uid: string): void;
  setItemScope(uid: string, scope: 'personal' | 'house'): void;
  storeFromHouse(uid: string): void;

  // edit room
  setViewFloor(f: number): void;
  startEdit(placeUid?: string): void;
  editPlace(uid: string): void;
  editSelect(uid: string | null): void;
  editGhost(cand: Candidate | null): Verdict | null;
  editCommitGhost(): boolean;
  editNudge(dx: number, dz: number): void;
  editRotate(): void;
  editStore(): void;
  editColor(color: string | null): void;
  editUndo(): void;
  editRevertAll(): void;
  finishEdit(save: boolean): Promise<void>;

  // house
  payRent(): void;
  moveHouse(level: number): void;
  addRoommate(): void;
  removeMember(userId: string): void;
  setPresence(userId: string, p: Presence): void;
  setBed(userId: string, bedUid: string | null): void;

  // daily life (Phase 4)
  pressKey(key: string): void;
  setLeisure(id: LeisureId | null): void;
  setMealPrefs(p: Partial<L.MealPrefs>): void;
  buyGroceries(cart: Record<string, number>, intentId: string): boolean;
  adoptPet(species: PetSpecies, name: string, intentId: string): boolean;
  buyPetFood(packs: number, intentId: string): boolean;
  playPet(id: string): void;
  renamePet(id: string, name: string): void;
  releasePet(id: string): void;
}

let repo: SaveRepository | null = null;
let handleTimerEventsExternal: (ev: T.TimerEvent[]) => void = () => {};
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let applyingExternal = false;

const memoryKV = new Map<string, string>();
function storage() {
  try {
    const k = '__cozy_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return { getItem: (k: string) => memoryKV.get(k) ?? null, setItem: (k: string, v: string) => void memoryKV.set(k, v), removeItem: (k: string) => void memoryKV.delete(k) };
  }
}

const ROOMMATE_NAMES = ['น้องถั่วแดง', 'น้องพุดดิ้ง', 'น้องโมโม่'];
const MEAL_LABEL = (m: L.MealRecord) => MEALS[m.slot]?.label ?? 'มื้ออาหาร';
/** where each pet is right now (written by the 3D scene, read when the character goes to play) */
export const petPositions = new Map<string, { x: number; z: number; floor: number }>();

export const useGame = create<State>((set, get) => {
  /** Apply timer events: rewards (idempotent), history, feedback. */
  function handleEvents(events: T.TimerEvent[], whileAway: boolean) {
    for (const ev of events) {
      const { save } = get();
      if (ev.type === 'focus-completed') {
        if (save.history.some(h => h.id === ev.sessionId)) continue;
        const minutes = Math.round(ev.focusMs / 60000);
        const base = focusRewardCoins(minutes);
        // Phase 4: what the character ate changes the reward (single-player; online the server pays)
        const nut = !net && save.settings.lifeSim ? L.nutrition(save.life) : null;
        const factor = nut && !nut.settling ? nut.factor : 1;
        const coins = L.applyFactor(base, factor);
        const keys = L.sessionKeys(save.life, ev.sessionId);
        let wallet = save.wallet, transactions = save.transactions;
        // online: the server checks the real elapsed time and pays the reward (once)
        if (net) void net.focusCompleted(ev.sessionId);
        try {
          if (coins > 0 && !net) {
            const r = applyTransaction(wallet, transactions, {
              id: uid('tx'), kind: 'focus_reward', currency: 'coins', amount: coins, refId: ev.sessionId,
              note: `โฟกัส ${minutes} นาที${ev.task ? ` · ${ev.task}` : ''}`, at: ev.endedAt,
            });
            wallet = r.wallet; transactions = r.log;
          }
        } catch (e) {
          get().toast(`รับรางวัลไม่สำเร็จ: ${(e as Error).message}`, 'warn');
        }
        const rec: SessionRecord = {
          id: ev.sessionId, task: ev.task, status: 'completed', plannedMin: minutes,
          focusedMs: ev.focusMs, startedAt: ev.startedAt, endedAt: ev.endedAt, coins,
          ...(keys ? { keys } : {}), ...(factor !== 1 ? { factor } : {}),
        };
        set({
          save: { ...save, wallet, transactions, history: [rec, ...save.history].slice(0, HISTORY_LIMIT) },
          reward: { sessionId: ev.sessionId, coins, minutes, task: ev.task, whileAway, base, factor, keys },
          celebrateAt: Date.now(),
        });
        if (!whileAway) {
          if (save.settings.sound) chime('focus-done', save.settings.volume);
          notify('โฟกัสเสร็จแล้ว! 🎉', `ได้ ${coins} เหรียญ ได้เวลาพัก`);
        }
      } else if (ev.type === 'focus-cancelled') {
        if (save.history.some(h => h.id === ev.sessionId)) continue;
        net?.focusCancelled(ev.sessionId);
        const rec: SessionRecord = {
          id: ev.sessionId, task: ev.task, status: 'cancelled', plannedMin: Math.round(ev.focusMs / 60000),
          focusedMs: ev.workedMs, startedAt: ev.startedAt, endedAt: ev.endedAt, coins: 0,
          ...(L.sessionKeys(save.life, ev.sessionId) ? { keys: L.sessionKeys(save.life, ev.sessionId) } : {}),
        };
        set({ save: { ...save, history: [rec, ...save.history].slice(0, HISTORY_LIMIT) } });
        get().toast('ยกเลิกรอบนี้แล้ว เหรียญที่มีอยู่ไม่หายนะ', 'info');
      } else if (ev.type === 'break-completed') {
        if (!whileAway) {
          if (save.settings.sound) chime('break-done', save.settings.volume);
          notify('หมดเวลาพักแล้ว', 'พร้อมโฟกัสรอบต่อไปไหม?');
          get().toast('หมดเวลาพักแล้ว พร้อมเริ่มรอบใหม่ได้เลย', 'good');
        }
      }
    }
  }

  function setTimer(timer: T.TimerState) {
    set(s => ({ save: { ...s.save, timer } }));
  }

  function guard<R>(fn: () => R): R | undefined {
    try {
      return fn();
    } catch (e) {
      get().toast((e as Error).message, 'warn');
      return undefined;
    }
  }

  const patchSave = (fn: (s: SaveData) => SaveData) => set(st => ({ save: fn(st.save) }));

  /** Rent: make the bill when it is time; roommates' simulated shares + auto-pay. */
  function rentTick(now: number) {
    if (net) return; // online: the server issues bills (and pays auto-pay) on heartbeat
    const s = get().save;
    const tpl = houseByLevel(s.house.level);
    const ids = s.house.members.map(m => m.userId);
    const r = accrueRent(s.house.rent, ids, tpl.rent, now);
    if (!r.created) {
      if (r.rent !== s.house.rent) patchSave(sv => ({ ...sv, house: { ...sv.house, rent: r.rent } }));
      return;
    }
    let rent = r.rent;
    // simulated roommates pay their own share (real members will pay from their own wallet in Phase 3)
    for (const m of s.house.members) if (m.simulated) rent = markShare(rent, r.created.id, m.userId, now);
    let wallet = s.wallet, transactions = s.transactions;
    let auto = false;
    const share = r.created.shares.find(x => x.userId === s.player.id);
    if (s.settings.autoPayRent && share && wallet.coins >= share.amount) {
      try {
        const p = payRentShare(rent, wallet, transactions, r.created.id, s.player.id, now, uid('tx'));
        rent = p.rent; wallet = p.wallet; transactions = p.transactions; auto = true;
      } catch { /* stays unpaid, shown as due */ }
    }
    set({ save: { ...s, wallet, transactions, house: { ...s.house, rent } } });
    if (auto) get().toast(`จ่ายค่าเช่าอัตโนมัติ ${share!.amount} เหรียญแล้ว`, 'info');
    else {
      get().toast(`บิลค่าเช่ามาแล้ว ${share?.amount ?? r.created.amount} เหรียญ · ไปที่เมนู บ้าน เพื่อจ่าย`, 'warn');
      notify('ค่าเช่าครบกำหนดแล้ว', `ส่วนของคุณ ${share?.amount ?? r.created.amount} เหรียญ`);
    }
  }

  /**
   * Daily life (Phase 4, single-player): meals at meal times, pets eating, crafting in breaks.
   * Online the server owns the coins, so these stay off there (the UI says so).
   */
  let lastLifeCheck = 0;
  let lastCraftAt = 0;
  function lifeTick(now: number, whileAway: boolean) {
    if (net) return;
    const s = get().save;
    let { life, wallet, transactions } = s;
    const layout = s.house.layout;
    const pets = L.assignPetHomes(life.pets, layout);
    if (pets.some((p, i) => p !== life.pets[i])) life = { ...life, pets };
    const notes: { text: string; tone: Toast['tone'] }[] = [];
    let meal: L.MealRecord | null = null;
    if (s.settings.lifeSim) {
      const wasHungry = L.petsHungry(life);
      life = L.feedPets(life, now);
      if (L.petsHungry(life) && life.prefs.petFoodAuto) {
        try {
          const r = L.buyPetFood({ wallet, transactions, life }, 1, { intentId: uid('petfood'), txId: uid('tx'), now });
          wallet = r.wallet; transactions = r.transactions; life = r.life;
          notes.push({ text: `ซื้ออาหารสัตว์อัตโนมัติ 1 ถุง (${PET_LIMITS.foodPackPrice} เหรียญ)`, tone: 'info' });
        } catch { /* not enough coins: the pets stay hungry */ }
      }
      if (!wasHungry && L.petsHungry(life)) {
        notes.push({ text: 'อาหารสัตว์หมดแล้ว! สัตว์เลี้ยงหิว ซื้อได้ที่เมนู ชีวิตประจำวัน → สัตว์เลี้ยง', tone: 'warn' });
        if (!whileAway) notify('สัตว์เลี้ยงหิวแล้ว 🐾', 'อาหารสัตว์หมด ซื้อเพิ่มได้ในเกม');
      }
      const r = L.settleMeals({ wallet, transactions, life }, { now, tools: L.toolsInHouse(layout), txId: () => uid('tx') });
      wallet = r.wallet; transactions = r.transactions; life = r.life;
      if (r.eaten.length) {
        meal = r.eaten[r.eaten.length - 1];
        const skipped = r.eaten.filter(e => e.source === 'skip').length;
        if (!whileAway) {
          notes.push(meal.source === 'skip'
            ? { text: `${MEAL_LABEL(meal)}: ไม่มีอะไรกิน 😢 ไม่มีของในตู้เย็นและซื้อไม่ได้`, tone: 'warn' }
            : { text: `${MEAL_LABEL(meal)}: ${meal.source === 'cook' ? 'ทำ' : meal.source === 'takeaway' ? `ซื้อ (${meal.cost} เหรียญ) ` : ''}${meal.name}${meal.extra ? ` + ${meal.extra}` : ''}`, tone: 'good' });
        } else if (r.eaten.length) {
          notes.push({ text: `ระหว่างที่ไม่อยู่ ตัวละครกินไป ${r.eaten.length - skipped} มื้อ${skipped ? ` อด ${skipped} มื้อ` : ''}`, tone: skipped ? 'warn' : 'info' });
        }
      }
    } else {
      // relaxed mode: keep the clocks moving so switching back on never settles the past
      life = { ...life, mealCheckedAt: now, petFoodAt: now };
    }
    // crafting: break time spent on a hobby turns into items
    let items = s.items;
    const t = s.timer;
    const leisure = life.leisure;
    const crafting = s.settings.lifeSim && t.phase === 'break' && !T.isPaused(t) && leisure && LEISURE_BY_ID[leisure].craft
      && L.leisureAvailable(leisure, L.leisureSpots(layout));
    if (crafting && lastCraftAt) {
      const r = L.addCraftTime(life, items, { activity: leisure!, ms: Math.min(now - lastCraftAt, 65_000), now, ownerId: s.player.id, rnd: Math.random });
      life = r.life; items = r.items;
      for (const m of r.made) notes.push({ text: `✨ ${FURNITURE[m.itemId].name} เสร็จแล้ว! เก็บไว้ในคลัง (วางหรือขายได้ ${FURNITURE[m.itemId].price} เหรียญ)`, tone: 'good' });
    }
    lastCraftAt = crafting ? now : 0;
    if (life !== s.life || wallet !== s.wallet || items !== s.items) {
      set({ save: { ...get().save, life, wallet, transactions, items } });
    }
    for (const n of notes) get().toast(n.text, n.tone);
    // show the meal: cook / order, then sit down and eat (waits until a focus ends)
    if (meal && !whileAway) set({ command: { cmd: 'meal', at: Date.now(), meal: meal.source } });
  }

  let lastRentCheck = 0;
  handleTimerEventsExternal = ev => handleEvents(ev, true);

  // ---------- edit helpers ----------
  const tplNow = () => houseByLevel(get().save.house.level);
  function pushUndo(e: EditState): EditState['undo'] {
    return [...e.undo.slice(-40), { draft: e.draft, colors: e.colors }];
  }
  function editSet(fn: (e: EditState) => Partial<EditState> | null) {
    const e = get().edit;
    if (!e) return;
    const p = fn(e);
    if (p) set({ edit: { ...e, ...p } });
  }
  function commitVerdict(uidv: string, v: Verdict, floor: number) {
    editSet(e => ({
      undo: pushUndo(e),
      draft: e.draft.some(p => p.uid === uidv)
        ? moveWithChildren(e.draft, uidv, v, floor)
        : [...e.draft, { uid: uidv, itemId: get().save.items.find(i => i.uid === uidv)!.itemId, floor, pos: v.pos, q: v.q, parent: v.parent }],
      ghost: null,
      dirty: true,
    }));
  }

  return {
    loaded: false,
    save: newSave(Date.now()),
    saveStatus: 'idle',
    saveError: null,
    panel: null,
    toasts: [],
    reward: null,
    command: null,
    celebrateAt: 0,
    now: Date.now(),
    viewFloor: 0,
    edit: null,
    busy: [],
    lastKey: null,
    petJoy: null,
    lifeTab: null,

    async init(r) {
      repo = r ?? new LocalSaveRepository(storage());
      const now = Date.now();
      let data: SaveData;
      let migrated = false;
      try {
        const res = await repo.load();
        data = res.data ?? newSave(now);
        if (res.warning) get().toast(res.warning, 'warn');
        if (res.info) { get().toast(res.info, 'good'); migrated = true; }
      } catch (e) {
        data = newSave(now);
        get().toast(`โหลดข้อมูลไม่สำเร็จ เริ่มใหม่ชั่วคราว: ${(e as Error).message}`, 'warn');
      }
      set({ save: data, now, loaded: true, panel: data.flags.characterCreated ? null : 'character' });
      // finish whatever happened while the game was closed
      const r2 = T.tick(data.timer, now);
      if (r2.events.length) {
        setTimer(r2.state);
        handleEvents(r2.events, true);
      }
      rentTick(now);
      lifeTick(now, true);
      startAutosave();
      // an older save was upgraded: write the new version now (the old one is already backed up)
      if (migrated) await flush();
    },

    setPanel(p) {
      if (get().edit && p && p !== 'inventory') { get().toast('บันทึกหรือยกเลิกการจัดห้องก่อนนะ', 'info'); return; }
      set({ panel: p });
    },
    toast(text, tone = 'info') {
      const id = uid('toast');
      set(s => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
      setTimeout(() => get().dismissToast(id), tone === 'warn' ? 6000 : 3500);
    },
    dismissToast(id) { set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })); },
    closeReward() { set({ reward: null }); },

    startFocus(o) {
      guard(() => {
        const { save } = get();
        const preset = PRESETS.find(p => p.id === o.presetId);
        const clamp = (v: number, l: { min: number; max: number }) => Math.round(Math.min(l.max, Math.max(l.min, v)));
        const focusMin = preset ? preset.focusMin : clamp(o.focusMin ?? save.settings.customFocusMin, CUSTOM_LIMITS.focusMin);
        const breakMin = preset ? preset.breakMin : clamp(o.breakMin ?? save.settings.customBreakMin, CUSTOM_LIMITS.breakMin);
        let timer = save.timer;
        // starting a new focus during a break ends the break first
        if (timer.phase === 'break') timer = T.cancel(timer, Date.now()).state;
        const next = T.startFocus(timer, {
          task: o.task.trim().slice(0, TASK_NAME_MAX), activity: o.activity,
          focusMs: focusMin * 60000, breakMs: breakMin * 60000, sessionId: net ? crypto.randomUUID() : uid('focus'),
        }, Date.now());
        if (net && next.phase === 'focus' && next.sessionId) net.focusStarted(next.sessionId, next.task, focusMin);
        set({
          save: {
            ...save, timer: next,
            settings: { ...save.settings, lastPresetId: o.presetId, ...(preset ? {} : { customFocusMin: focusMin, customBreakMin: breakMin }) },
          },
          panel: null,
          now: Date.now(),
        });
      });
    },
    pause() { guard(() => setTimer(T.pause(get().save.timer, Date.now()))); },
    resume() { guard(() => setTimer(T.resume(get().save.timer, Date.now()))); },
    cancel() {
      guard(() => {
        const r = T.cancel(get().save.timer, Date.now());
        setTimer(r.state);
        handleEvents(r.events, false);
      });
    },
    tick() {
      const now = Date.now();
      const r = T.tick(get().save.timer, now);
      if (r.events.length) {
        setTimer(r.state);
        handleEvents(r.events, false);
      }
      if (Math.abs(now - lastRentCheck) > 5000) { lastRentCheck = now; rentTick(now); }
      // whole seconds are plenty for meals / pets / crafting (and the hidden-tab catch-up counts as away)
      if (Math.abs(now - lastLifeCheck) > 1000) { const away = now - lastLifeCheck > 120_000 && lastLifeCheck > 0; lastLifeCheck = now; lifeTick(now, away); }
      set({ now });
    },

    sendCommand(cmd) {
      const ph = get().save.timer.phase;
      if (ph === 'focus' && !T.isPaused(get().save.timer)) {
        get().toast('ตอนนี้กำลังโฟกัสอยู่ เดี๋ยวพักแล้วค่อยทำนะ', 'info');
        return;
      }
      set({ command: { cmd, at: Date.now() }, panel: null });
    },
    setTheme(t) { patchSave(s => ({ ...s, settings: { ...s.settings, theme: { ...s.settings.theme, ...t } } })); },
    setSettings(p) {
      if (net && p.autoPayRent !== undefined) void net.setAutoPay(p.autoPayRent);
      patchSave(s => ({ ...s, settings: { ...s.settings, ...p } }));
    },
    setAppearance(a) { patchSave(s => ({ ...s, character: sanitizeAppearance({ ...s.character, ...a }) })); },

    exportSave() { return JSON.stringify(get().save, null, 2); },
    async importSave(text) {
      if (net) { get().toast('ตอนเข้าสู่ระบบอยู่ นำเข้าไฟล์เซฟไม่ได้ (ข้อมูลอยู่บนเซิร์ฟเวอร์)', 'warn'); return; }
      const data = migrate(JSON.parse(text), Date.now());
      set({ save: data, edit: null });
      await flush();
      get().toast('นำเข้าข้อมูลเรียบร้อย', 'good');
    },
    async resetSave() {
      if (net) { get().toast('ตอนเข้าสู่ระบบอยู่ ล้างข้อมูลบัญชีจากเครื่องไม่ได้', 'warn'); return; }
      if (repo) await repo.clear();
      set({ save: newSave(Date.now()), reward: null, command: null, edit: null, panel: 'character', viewFloor: 0 });
      await flush();
      get().toast('เริ่มเกมใหม่แล้ว', 'info');
    },

    // ---------- character + wardrobe ----------
    saveCharacter(a) {
      const s = get().save;
      const clean = sanitizeAppearance(a);
      const locked = lockedIn(clean, s.wardrobe.owned);
      if (locked.length) { get().toast('มีชุดที่ยังไม่ได้ซื้อ ไปซื้อที่ตู้เสื้อผ้าก่อนนะ', 'warn'); return false; }
      if (net) {
        void net.saveProfile(clean).then(ok => { if (ok) { set({ panel: null }); get().toast('บันทึกตัวละครแล้ว', 'good'); } });
        return true;
      }
      set({
        save: {
          ...s, character: clean, flags: { ...s.flags, characterCreated: true },
          house: { ...s.house, members: s.house.members.map(m => (m.userId === s.player.id ? { ...m, name: clean.name } : m)) },
        },
        panel: null,
      });
      get().toast('บันทึกตัวละครแล้ว', 'good');
      return true;
    },
    async buyClothing(id, intentId) {
      if (get().busy.includes(intentId)) return false;
      set(s => ({ busy: [...s.busy, intentId] }));
      try {
        if (net) {
          const ok = await net.buyClothing(id);
          if (ok) { get().toast('ซื้อแล้ว ใส่ได้เลย', 'good'); if (get().save.settings.sound) chime('coin', get().save.settings.volume); }
          return ok;
        }
        const r = guard(() => {
          const s = get().save;
          return buyClothing({ wallet: s.wallet, transactions: s.transactions, owned: s.wardrobe.owned }, id, { intentId, now: Date.now(), txId: uid('tx') });
        });
        if (!r) return false;
        patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, wardrobe: { ...s.wardrobe, owned: r.owned } }));
        if (!r.duplicate) { get().toast('ซื้อแล้ว ใส่ได้เลย', 'good'); if (get().save.settings.sound) chime('coin', get().save.settings.volume); }
        return true;
      } finally {
        set(s => ({ busy: s.busy.filter(b => b !== intentId) }));
      }
    },
    wearLook(a) {
      const s = get().save;
      if (lockedIn(a, s.wardrobe.owned).length) { get().toast('ชุดนี้มีของที่ยังไม่ได้ซื้อ', 'warn'); return false; }
      patchSave(sv => ({ ...sv, character: sanitizeAppearance({ ...sv.character, hairStyle: a.hairStyle, hairColor: a.hairColor, top: a.top, bottom: a.bottom, shoes: a.shoes, accessory: a.accessory }) }));
      if (net) void net.saveProfile(get().save.character);
      get().toast('เปลี่ยนชุดแล้ว', 'good');
      return true;
    },
    saveOutfit(name, look, id) {
      const r = guard(() => {
        const s = get().save;
        if (lockedIn(look, s.wardrobe.owned).length) throw new Error('บันทึกได้เฉพาะชุดที่มีครบแล้ว');
        return saveOutfit(s.wardrobe.outfits, outfitFrom(look, id ?? uid('outfit'), name.trim().slice(0, 20) || 'ชุดของฉัน'));
      });
      if (!r) return false;
      patchSave(s => ({ ...s, wardrobe: { ...s.wardrobe, outfits: r } }));
      get().toast('บันทึกชุดแล้ว', 'good');
      return true;
    },
    deleteOutfit(id) { patchSave(s => ({ ...s, wardrobe: { ...s.wardrobe, outfits: s.wardrobe.outfits.filter(o => o.id !== id) } })); },
    wearOutfit(o) {
      const r = guard(() => wearOutfit(get().save.character, o, get().save.wardrobe.owned));
      if (!r) return false;
      patchSave(s => ({ ...s, character: r }));
      if (net) void net.saveProfile(r);
      get().toast(`ใส่ชุด "${o.name}" แล้ว`, 'good');
      return true;
    },

    // ---------- shop + inventory ----------
    async buyItem(itemId, intentId, opts) {
      if (get().busy.includes(intentId)) return null;
      set(s => ({ busy: [...s.busy, intentId] }));
      try {
        if (net) {
          const u = await net.buyItem(itemId, intentId, opts ?? { scope: 'personal', payFrom: 'personal' });
          if (u) {
            get().toast(`ซื้อ ${FURNITURE[itemId].name} แล้ว อยู่ในคลังของ`, 'good');
            if (get().save.settings.sound) chime('coin', get().save.settings.volume);
          }
          return u;
        }
        const r = guard(() => {
          const s = get().save;
          return buyItem({ wallet: s.wallet, transactions: s.transactions, items: s.items }, itemId,
            { intentId, ownerId: s.player.id, houseLevel: s.house.level, now: Date.now(), txId: uid('tx') });
        });
        if (!r) return null;
        if (!r.duplicate) {
          patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, items: r.items }));
          get().toast(`ซื้อ ${FURNITURE[itemId].name} แล้ว อยู่ในคลังของ`, 'good');
          if (get().save.settings.sound) chime('coin', get().save.settings.volume);
        }
        return r.item.uid;
      } finally {
        set(s => ({ busy: s.busy.filter(b => b !== intentId) }));
      }
    },
    sellItem(uidv) {
      if (net) { void net.sellItem(uidv); return; }
      const r = guard(() => {
        const s = get().save;
        return sellItem({ wallet: s.wallet, transactions: s.transactions, items: s.items }, uidv,
          { placed: new Set(s.house.layout.map(p => p.uid)), userId: s.player.id, now: Date.now(), txId: uid('tx') });
      });
      if (!r) return;
      patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, items: r.items }));
      get().toast(`ขายแล้ว ได้คืน ${r.refund} เหรียญ`, 'good');
    },
    setItemScope(uidv, scope) {
      if (net) { void net.setItemScope(uidv, scope); return; }
      patchSave(s => ({ ...s, items: s.items.map(i => (i.uid === uidv && !i.fixtureOf && i.ownerId === s.player.id ? { ...i, scope } : i)) }));
    },
    storeFromHouse(uidv) {
      const s = get().save;
      const r = storeItem(s.house.layout, uidv);
      if (net) {
        const why = net.canEdit(uidv);
        if (why) { get().toast(why, 'warn'); return; }
        void net.saveLayout(s.house.layout, r.layout, {}).then(res => { if (res === 'ok') get().toast('เก็บเข้าคลังแล้ว', 'good'); });
        return;
      }
      set({ save: { ...s, house: { ...s.house, layout: r.layout, members: assignBeds(s.house.members, r.layout) } } });
      get().toast(r.stored.length > 1 ? `เก็บเข้าคลังแล้ว (รวมของที่วางอยู่บนนั้น ${r.stored.length - 1} ชิ้น)` : 'เก็บเข้าคลังแล้ว', 'good');
    },

    // ---------- edit room ----------
    setViewFloor(f) { set({ viewFloor: Math.max(0, Math.min(tplNow().floors.length - 1, f)) }); },
    startEdit(placeUid) {
      const s = get().save;
      if (!get().edit) {
        const colors: Record<string, string | null> = {};
        for (const i of s.items) colors[i.uid] = i.color;
        set({ edit: { draft: s.house.layout, colors, undo: [], selected: null, ghost: null, dirty: false }, panel: null });
      }
      if (placeUid) get().editPlace(placeUid);
    },
    editPlace(uidv) {
      const e = get().edit;
      const s = get().save;
      const it = s.items.find(i => i.uid === uidv);
      if (!e || !it) return;
      const why = net?.canEdit(uidv);
      if (why) { get().toast(why, 'warn'); return; }
      if (e.draft.some(p => p.uid === uidv)) { get().editSelect(uidv); return; }
      const floor = get().viewFloor;
      const tpl = tplNow();
      const b = tpl.floors[floor].bounds;
      const v = findFreeSpot(tpl, e.draft, uidv, it.itemId, floor, [(b.minX + b.maxX) / 2 + 0.5, (b.minZ + b.maxZ) / 2 + 0.5]);
      if (!v) { get().toast('ไม่มีที่ว่างพอบนชั้นนี้ ลองเก็บของบางชิ้นก่อน', 'warn'); return; }
      commitVerdict(uidv, v, floor);
      set(st => ({ edit: st.edit && { ...st.edit, selected: uidv }, panel: null }));
    },
    editSelect(uidv) {
      const why = uidv ? net?.canEdit(uidv) : null;
      if (why) { get().toast(why, 'warn'); editSet(() => ({ selected: null, ghost: null })); return; }
      editSet(() => ({ selected: uidv, ghost: null }));
    },
    editGhost(cand) {
      const e = get().edit;
      if (!e) return null;
      if (cand && net?.canEdit(cand.uid)) return null;
      if (!cand) { set({ edit: { ...e, ghost: null } }); return null; }
      const verdict = evaluate(tplNow(), e.draft, cand, { snap: true });
      set({ edit: { ...e, ghost: { cand, verdict } } });
      return verdict;
    },
    editCommitGhost() {
      const e = get().edit;
      if (!e?.ghost) return false;
      const { cand, verdict } = e.ghost;
      if (!verdict.ok) { get().toast(verdict.reason ?? 'วางตรงนี้ไม่ได้', 'warn'); set({ edit: { ...e, ghost: null } }); return false; }
      commitVerdict(cand.uid, verdict, cand.floor);
      return true;
    },
    editNudge(dx, dz) {
      const e = get().edit;
      const p = e?.draft.find(x => x.uid === e.selected);
      if (!e || !p) return;
      const base = e.ghost?.cand.uid === p.uid ? e.ghost.cand : { uid: p.uid, itemId: p.itemId, floor: p.floor, x: p.pos[0], y: p.pos[1], z: p.pos[2], q: p.q };
      const wall = FURNITURE[p.itemId]?.placements.includes('wall');
      // on a wall, "up/down" moves the item vertically
      const cand = wall
        ? { ...base, x: base.x + (base.q === 0 ? dx * 0.2 : 0), z: base.z + (base.q === 1 ? dx * 0.2 : 0), y: base.y - dz * 0.2 }
        : { ...base, x: base.x + dx * 0.25, z: base.z + dz * 0.25 };
      const v = get().editGhost(cand);
      if (v?.ok) get().editCommitGhost();
    },
    editRotate() {
      const e = get().edit;
      const p = e?.draft.find(x => x.uid === e.selected);
      if (!e || !p) return;
      const base = e.ghost?.cand.uid === p.uid ? e.ghost.cand : { uid: p.uid, itemId: p.itemId, floor: p.floor, x: p.pos[0], y: p.pos[1], z: p.pos[2], q: p.q };
      const wall = FURNITURE[p.itemId]?.placements.includes('wall');
      const b = tplNow().floors[p.floor].bounds;
      // wall items swap between the back wall and the left wall
      const cand = wall
        ? (base.q === 0 ? { ...base, q: 1, x: b.minX, z: b.minZ + 1 } : { ...base, q: 0, z: b.minZ, x: b.minX + 1 })
        : { ...base, q: (base.q + 1) % 4 };
      const v = get().editGhost(cand);
      if (v?.ok) get().editCommitGhost();
      else get().toast(`${v?.reason ?? 'หมุนตรงนี้ไม่ได้'} · ลากไปที่ว่างแล้วจะวางได้`, 'info');
    },
    editStore() {
      editSet(e => {
        if (!e.selected) return null;
        const r = storeItem(e.draft, e.selected);
        return { undo: pushUndo(e), draft: r.layout, selected: null, ghost: null, dirty: true };
      });
    },
    editColor(color) {
      editSet(e => (e.selected ? { undo: pushUndo(e), colors: { ...e.colors, [e.selected]: color }, dirty: true } : null));
    },
    editUndo() {
      editSet(e => {
        const last = e.undo[e.undo.length - 1];
        if (!last) return null;
        return { draft: last.draft, colors: last.colors, undo: e.undo.slice(0, -1), ghost: null, dirty: e.undo.length > 1 };
      });
    },
    editRevertAll() {
      const s = get().save;
      const colors: Record<string, string | null> = {};
      for (const i of s.items) colors[i.uid] = i.color;
      editSet(() => ({ draft: s.house.layout, colors, undo: [], ghost: null, selected: null, dirty: false }));
    },
    async finishEdit(saveIt) {
      const e = get().edit;
      if (!e) return;
      if (saveIt && net) {
        if (get().busy.includes('layout')) return;
        set(st => ({ busy: [...st.busy, 'layout'] }));
        try {
          const res = await net.saveLayout(get().save.house.layout, e.draft, e.colors);
          if (res === 'ok') { get().toast('บันทึกการจัดห้องแล้ว', 'good'); set({ edit: null }); }
          // someone else rearranged first: their version is loaded, start again from it
          else if (res === 'conflict') set({ edit: null });
        } finally {
          set(st => ({ busy: st.busy.filter(b => b !== 'layout') }));
        }
        return;
      }
      if (saveIt) {
        const s = get().save;
        // final safety net: only valid placements are written to the save
        const checked = validateLayout(houseByLevel(s.house.level), e.draft);
        set({
          save: {
            ...s,
            items: s.items.map(i => (i.uid in e.colors ? { ...i, color: e.colors[i.uid] } : i)),
            house: { ...s.house, layout: checked.layout, members: assignBeds(s.house.members, checked.layout) },
          },
        });
        get().toast(checked.stored.length ? `บันทึกแล้ว (${checked.stored.length} ชิ้นกลับเข้าคลัง)` : 'บันทึกการจัดห้องแล้ว', 'good');
      }
      set({ edit: null });
    },

    // ---------- house ----------
    payRent() {
      if (net) { void net.payRent(); return; }
      const s = get().save;
      const bill = unpaidBill(s.house.rent);
      if (!bill) { get().toast('ไม่มีค่าเช่าค้างจ่าย', 'info'); return; }
      const r = guard(() => payRentShare(s.house.rent, s.wallet, s.transactions, bill.id, s.player.id, Date.now(), uid('tx')));
      if (!r) return;
      set({ save: { ...s, wallet: r.wallet, transactions: r.transactions, house: { ...s.house, rent: r.rent } } });
      if (r.paid) get().toast(`จ่ายค่าเช่า ${r.paid} เหรียญแล้ว ขอบคุณนะ`, 'good');
    },
    moveHouse(level) {
      const s = get().save;
      const from = houseByLevel(s.house.level);
      const to = houseByLevel(level);
      if (to.level === from.level) return;
      const st = rentStatus(s.house.rent, s.player.id, Date.now());
      if (st.state === 'overdue') { get().toast('จ่ายค่าเช่าที่ค้างก่อนจึงจะย้ายบ้านได้', 'warn'); return; }
      if (s.house.members.length > to.capacity) { get().toast(`บ้านนี้อยู่ได้ ${to.capacity} คน`, 'warn'); return; }
      const cost = to.level > from.level ? to.upgradeCost : 0;
      const r = guard(() => {
        const pay = cost > 0
          ? applyTransaction(s.wallet, s.transactions, { id: uid('tx'), kind: 'purchase', currency: 'coins', amount: -cost, refId: uid('move'), note: `ย้ายไป ${to.name}`, at: Date.now() })
          : { wallet: s.wallet, log: s.transactions };
        return { pay, moved: relocate(from, to, s.items, s.house.layout, s.player.id, Date.now()) };
      });
      if (!r) return;
      const layout = r.moved.layout;
      if (net) { void net.moveHouse(to.level, layout); set({ panel: null }); return; }
      set({
        save: {
          ...s, wallet: r.pay.wallet, transactions: r.pay.log, items: r.moved.items,
          house: {
            ...s.house, level: to.level, layout,
            members: assignBeds(s.house.members.map(m => ({ ...m, floor: 0, pos: null })), layout),
            // the new rent applies from the next bill; the current cycle is unchanged
            rent: { ...s.house.rent, amount: to.rent },
          },
        },
        viewFloor: 0, panel: null,
      });
      get().toast(`ย้ายเข้า ${to.name} แล้ว!${r.moved.stored.length ? ` (${r.moved.stored.length} ชิ้นอยู่ในคลัง)` : ''}`, 'good');
    },
    addRoommate() {
      if (net) { get().toast('ตอนออนไลน์ ชวนเพื่อนจริงได้ที่เมนู เพื่อน → ชวนเข้าบ้าน', 'info'); return; }
      const s = get().save;
      const tpl = houseByLevel(s.house.level);
      if (s.house.members.length >= tpl.capacity) { get().toast(`บ้านนี้อยู่ได้สูงสุด ${tpl.capacity} คน`, 'warn'); return; }
      const n = s.house.members.filter(m => m.simulated).length;
      const id = uid('sim');
      const look: Appearance = {
        ...DEFAULT_APPEARANCE, name: ROOMMATE_NAMES[n % ROOMMATE_NAMES.length], gender: n % 2 ? 'male' : 'female',
        hairStyle: n % 2 ? 'Short' : 'Bun', hairColor: n % 2 ? '#3b2a26' : '#f2a7b8', eyeStyle: 'Sparkle',
        top: { style: n % 2 ? 'Shirt' : 'TShirt', color: n % 2 ? '#a8c8f0' : '#f7d58b' }, bottom: { style: n % 2 ? 'Pants' : 'Skirt', color: '#c7b3e6' },
        shoes: { style: 'Sneaker', color: '#ffffff' }, accessory: { style: n % 2 ? 'Glasses' : 'Bow', color: '#ff8fa3' },
      };
      const m: HouseMember = {
        userId: id, characterId: `char-${id}`, name: look.name, role: 'member', presence: 'online', lastActiveAt: Date.now(),
        activity: 'idle', room: null, floor: 0, bedUid: null, pos: null, appearance: look, simulated: true,
      };
      const members = assignBeds([...s.house.members, m], s.house.layout);
      set({ save: { ...s, house: { ...s.house, members, rent: resplitUnpaid(s.house.rent, members.map(x => x.userId)) } } });
      get().toast(`${look.name} ย้ายเข้ามาแล้ว (จำลอง)${members.find(x => x.userId === id)?.bedUid ? '' : ' · ยังไม่มีเตียง จะนอนที่มุมพักแทน'}`, 'good');
    },
    removeMember(userId) {
      const s = get().save;
      if (userId === s.player.id) return;
      if (net) { void net.removeMember(userId); return; }
      const members = s.house.members.filter(m => m.userId !== userId);
      set({ save: { ...s, house: { ...s.house, members: assignBeds(members, s.house.layout), rent: resplitUnpaid(s.house.rent, members.map(x => x.userId)) } } });
    },
    setPresence(userId, presence) {
      const s = get().save;
      if (userId === s.player.id || net) return; // online status comes from the server only
      patchSave(sv => ({ ...sv, house: { ...sv.house, members: sv.house.members.map(m => (m.userId === userId ? { ...m, presence, lastActiveAt: Date.now(), activity: presence === 'offline' ? 'sleep' : 'idle' } : m)) } }));
    },
    // ---------- daily life (Phase 4) ----------
    pressKey(key) {
      const s = get().save;
      const t = s.timer;
      if (t.phase !== 'focus' || T.isPaused(t) || t.activity !== 'typing' || !t.sessionId) return;
      set({ save: { ...s, life: L.countKey(s.life, t.sessionId) }, lastKey: { key, at: Date.now() } });
    },
    setLeisure(id) {
      patchSave(s => ({ ...s, life: { ...s.life, leisure: id } }));
      lastCraftAt = 0;
      if (id) {
        const sp = L.leisureSpots(get().save.house.layout);
        const def = LEISURE_BY_ID[id];
        if (!L.leisureAvailable(id, sp)) get().toast(`${def.icon} ${def.label}: ${def.needs} (ตอนนี้จะพักแบบอื่นไปก่อน)`, 'info');
        else get().toast(`ตอนพัก ตัวละครจะ${def.label} ${def.icon}${def.craft ? ` · ทุก ${def.craft.minutes} นาทีได้ของ 1 ชิ้น` : ''}`, 'good');
      }
    },
    setMealPrefs(p) { patchSave(s => ({ ...s, life: { ...s.life, prefs: { ...s.life.prefs, ...p } } })); },
    buyGroceries(cart, intentId) {
      if (net) { get().toast('ระบบอาหารใช้ได้ในโหมดเล่นคนเดียวก่อนนะ', 'info'); return false; }
      const r = guard(() => {
        const s = get().save;
        return L.buyGroceries({ wallet: s.wallet, transactions: s.transactions, life: s.life }, cart,
          { capacity: L.fridgeCapacity(s.house.layout), intentId, txId: uid('tx'), now: Date.now() });
      });
      if (!r) return false;
      patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, life: r.life }));
      if (r.cost) { get().toast(`ซื้อของเข้าตู้เย็นแล้ว (${r.cost} เหรียญ)`, 'good'); if (get().save.settings.sound) chime('coin', get().save.settings.volume); }
      return true;
    },
    adoptPet(species, name, intentId) {
      if (net) { get().toast('สัตว์เลี้ยงใช้ได้ในโหมดเล่นคนเดียวก่อนนะ', 'info'); return false; }
      const r = guard(() => {
        const s = get().save;
        return L.adoptPet({ wallet: s.wallet, transactions: s.transactions, life: s.life }, species, name,
          { layout: s.house.layout, intentId, txId: uid('tx'), now: Date.now() });
      });
      if (!r) return false;
      const gift = r.life.petFood > get().save.life.petFood;
      patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, life: r.life }));
      get().toast(`${PETS[species].icon} ${r.pet.name} มาอยู่บ้านแล้ว!${gift ? ' แถมอาหาร 1 ถุง' : ' อย่าลืมซื้ออาหารเพิ่มนะ'}`, 'good');
      if (get().save.settings.sound) chime('coin', get().save.settings.volume);
      return true;
    },
    buyPetFood(packs, intentId) {
      if (net) return false;
      const r = guard(() => {
        const s = get().save;
        return L.buyPetFood({ wallet: s.wallet, transactions: s.transactions, life: L.feedPets(s.life, Date.now()) }, packs, { intentId, txId: uid('tx'), now: Date.now() });
      });
      if (!r) return false;
      patchSave(s => ({ ...s, wallet: r.wallet, transactions: r.transactions, life: r.life }));
      get().toast(`ซื้ออาหารสัตว์ ${packs} ถุงแล้ว 🐾`, 'good');
      return true;
    },
    playPet(id) {
      const s = get().save;
      const now = Date.now();
      const r = L.playWithPet(s.settings.lifeSim ? s.life : { ...s.life, petFood: Math.max(1, s.life.petFood) }, id, now);
      if (!r.ok) { get().toast(r.reason!, 'info'); return; }
      patchSave(sv => ({ ...sv, life: { ...sv.life, pets: r.life.pets } }));
      set({ petJoy: { id, at: now } });
      // the character comes over to pet it (unless busy focusing)
      const ph = s.timer;
      const pos = petPositions.get(id);
      if (pos && !(ph.phase === 'focus' && !T.isPaused(ph))) set({ command: { cmd: 'petPlay', at: now, target: pos, petId: id }, panel: null });
    },
    renamePet(id, name) {
      const n = name.trim().slice(0, 16);
      if (!n) return;
      patchSave(s => ({ ...s, life: { ...s.life, pets: s.life.pets.map(p => (p.id === id ? { ...p, name: n } : p)) } }));
    },
    releasePet(id) {
      const p = get().save.life.pets.find(x => x.id === id);
      patchSave(s => ({ ...s, life: { ...s.life, pets: s.life.pets.filter(x => x.id !== id) } }));
      if (p) get().toast(`${p.name} ไปอยู่บ้านใหม่ที่อบอุ่นแล้ว 💌`, 'info');
    },

    setBed(userId, bedUid) {
      if (net) {
        if (userId !== get().save.player.id) { get().toast('เลือกเตียงได้เฉพาะของตัวเอง', 'info'); return; }
        void net.setBed(bedUid); return;
      }
      patchSave(s => ({ ...s, house: { ...s.house, members: setBedRule(s.house.members, s.house.layout, userId, bedUid) } }));
    },
  };
});

/** Stored items (not placed) of the current save. */
export const selectInventory = (s: State) => {
  const inv = inventoryOf(s.save.items, s.save.house);
  // online: other members' stored things are theirs, not shown in my storage
  return net ? inv.filter(i => !(i.scope === 'personal' && i.ownerId !== s.save.player.id)) : inv;
};

/**
 * Switch which save the game runs on (guest save <-> an account's local cache).
 * The current one is written first; nothing of the other is touched.
 */
export async function switchSave(r: SaveRepository, fallback: (now: number) => SaveData, adjust?: (d: SaveData) => SaveData) {
  if (saveTimer) await flush();
  repo = r;
  const now = Date.now();
  let data: SaveData;
  try { data = (await r.load()).data ?? fallback(now); } catch { data = fallback(now); }
  if (adjust) data = adjust(data);
  applyingExternal = true;
  useGame.setState({ save: data, edit: null, reward: null, command: null, viewFloor: 0, now });
  applyingExternal = false;
  const t = T.tick(data.timer, now);
  if (t.events.length) {
    useGame.setState(st => ({ save: { ...st.save, timer: t.state } }));
    handleTimerEventsExternal(t.events);
  }
  await flush();
}

/** Replace server-owned parts of the save without triggering anything else. */
export function applyServerSave(fn: (s: SaveData) => SaveData) {
  useGame.setState(st => ({ save: fn(st.save) }));
}
export function guestRepository(): SaveRepository { return new LocalSaveRepository(storage()); }
export function accountRepository(userId: string): SaveRepository { return new LocalSaveRepository(storage(), Date.now, `cozy-life:account:${userId}`); }

async function flush() {
  if (!repo) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  useGame.setState({ saveStatus: 'saving' });
  try {
    await repo.save({ ...useGame.getState().save, updatedAt: Date.now() });
    useGame.setState({ saveStatus: 'saved', saveError: null });
  } catch (e) {
    const msg = (e as Error).message;
    if (useGame.getState().saveError !== msg) useGame.getState().toast(msg, 'warn');
    useGame.setState({ saveStatus: 'error', saveError: msg });
  }
}

let autosaveStarted = false;
function startAutosave() {
  if (autosaveStarted) return;
  autosaveStarted = true;
  useGame.subscribe((s, prev) => {
    if (s.save === prev.save || applyingExternal) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void flush(), 400);
  });
  const flushNow = () => { if (saveTimer) void flush(); };
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushNow();
    else useGame.getState().tick();
  });
  // another tab saved: adopt its state so two tabs never pay or overwrite each other
  window.addEventListener('storage', e => {
    if (net || e.key !== SAVE_KEY || !e.newValue) return;
    try {
      applyingExternal = true;
      useGame.setState({ save: migrate(JSON.parse(e.newValue), Date.now()) });
    } catch { /* ignore */ } finally {
      applyingExternal = false;
    }
  });
}

export const selectTimer = (s: State) => s.save.timer;

// dev-only handle for debugging in the browser console
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __cozy: typeof useGame }).__cozy = useGame;
