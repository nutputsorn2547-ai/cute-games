import {
  ACCESSORY_STYLES, BOTTOM_STYLES, BROW_STYLES, DEFAULT_APPEARANCE, EYE_STYLES, HAIR_STYLES, MOUTH_STYLES, NAME_MAX,
  OUTFIT_SLOTS_MAX, SHOE_STYLES, STARTER_CLOTHING, TOP_STYLES, clothingDef, type Appearance, type StyleDef,
} from '../../config/character';
import { ECONOMY } from '../../config/economy';
import { FURNITURE } from '../../config/furniture';
import { houseByLevel } from '../../config/houses';
import { HISTORY_LIMIT } from '../../config/pomodoro';
import { DEFAULT_THEME, THEMES, TOKENS, type ThemeSettings } from '../../config/themes';
import { IDLE_TIMER, sanitizeTimer, type TimerState } from '../pomodoro';
import { sanitizeWallet, TX_LOG_LIMIT, type Transaction, type Wallet } from '../economy';
import type { SessionRecord } from '../stats';
import { assignBeds, instantiate, placeAll, validateLayout, type HouseMember, type HouseState, type OwnedItem } from '../house';
import type { Placement, Vec3 } from '../placement';
import { newRent, RENT_HISTORY_LIMIT, type RentRecord, type RentState } from '../rent';
import { newLife, sanitizeLife, type LifeState } from '../life';
import type { Outfit } from '../shop';

/**
 * v1: Phase 1 (house.layout of {uid, defId, pos, q}, empty inventory)
 * v2: Phase 2 (owned items, placements with floors/parents, members, rent, wardrobe)
 * v3: Phase 4 daily life (fridge + meals, pets, break activities + crafting, keystrokes).
 *     Older saves get a fresh life state (with a free first day), nothing else changes.
 */
export const SAVE_VERSION = 3;

export interface Settings {
  theme: ThemeSettings;
  sound: boolean;
  volume: number;
  notifications: boolean;
  lastPresetId: string;
  customFocusMin: number;
  customBreakMin: number;
  /** pay rent automatically when a bill arrives and coins are enough */
  autoPayRent: boolean;
  /** Phase 4: meals, hunger and pet food run on their own (off = relaxed mode, nothing is eaten or charged) */
  lifeSim: boolean;
  /** Phase 4: on-screen keyboard while focusing at the computer */
  showKeyboard: boolean;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  player: { id: string };
  character: Appearance;
  flags: { characterCreated: boolean };
  wardrobe: { owned: string[]; outfits: Outfit[] };
  wallet: Wallet;
  transactions: Transaction[];
  timer: TimerState;
  history: SessionRecord[];
  /** every furniture / decoration the player or the house owns (placed or stored) */
  items: OwnedItem[];
  house: HouseState;
  settings: Settings;
  /** Phase 4: food, pets, hobbies */
  life: LifeState;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: DEFAULT_THEME,
  sound: true,
  volume: 0.6,
  notifications: false,
  lastPresetId: '25-5',
  customFocusMin: 30,
  customBreakMin: 5,
  autoPayRent: true,
  lifeSim: true,
  showKeyboard: true,
};

const randomId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function ownerMember(playerId: string, name: string, now: number): Omit<HouseMember, 'role' | 'userId' | 'simulated' | 'appearance'> {
  return {
    characterId: `char-${playerId}`, name, presence: 'online', lastActiveAt: now, activity: 'idle', room: null,
    floor: 0, bedUid: null, pos: null,
  };
}

function freshHouse(playerId: string, name: string, now: number): { items: OwnedItem[]; house: HouseState } {
  const h = houseByLevel(1);
  const st = instantiate(h, h.starter, { ownerId: playerId, scope: 'personal', fixture: false, now, prefix: 'st' });
  const fx = instantiate(h, h.fixtures, { ownerId: playerId, scope: 'house', fixture: true, now, prefix: 'fx' });
  const layout = [...st.layout, ...fx.layout];
  return {
    items: [...st.items, ...fx.items],
    house: {
      id: `house-${playerId}`, level: 1, ownerId: playerId,
      members: assignBeds([{ ...ownerMember(playerId, name, now), userId: playerId, role: 'owner', simulated: false, appearance: null }], layout),
      layout, rent: newRent(h.rent, now),
    },
  };
}

export function newSave(now: number, playerId = randomId('player')): SaveData {
  const character = structuredClone(DEFAULT_APPEARANCE);
  const { items, house } = freshHouse(playerId, character.name, now);
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    player: { id: playerId },
    character,
    flags: { characterCreated: false },
    wardrobe: { owned: [...STARTER_CLOTHING], outfits: [] },
    wallet: { coins: ECONOMY.startingCoins, gems: ECONOMY.startingGems },
    transactions: [{
      id: 'tx-start', kind: 'starting_bonus', currency: 'coins', amount: ECONOMY.startingCoins,
      balanceAfter: ECONOMY.startingCoins, refId: 'start', note: 'เงินตั้งตัวย้ายเข้าห้องใหม่', at: now,
    }],
    timer: { ...IDLE_TIMER },
    history: [],
    items,
    house,
    settings: structuredClone(DEFAULT_SETTINGS),
    life: newLife(now),
  };
}

// ---------- sanitizers ----------
const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[\w:.-]{1,80}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, d: string, max = 80) => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v : d);
const num = (v: unknown, d: number, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
const id = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const oneOf = (v: unknown, list: StyleDef[], d: string) => (typeof v === 'string' && list.some(s => s.id === v) ? v : d);

export function sanitizeAppearance(v: unknown): Appearance {
  const d = DEFAULT_APPEARANCE;
  if (!isObj(v)) return structuredClone(d);
  const piece = (p: unknown, dp: { style: string; color: string }, list: StyleDef[]) =>
    isObj(p) ? { style: oneOf(p.style, list, dp.style), color: hex(p.color, dp.color) } : { ...dp };
  return {
    name: str(v.name, d.name, NAME_MAX).trim() || d.name,
    gender: v.gender === 'female' || v.gender === 'male' ? v.gender : 'neutral',
    body: v.body === 'slim' ? 'slim' : 'round',
    skin: hex(v.skin, d.skin),
    hairStyle: oneOf(v.hairStyle, HAIR_STYLES, d.hairStyle),
    hairColor: hex(v.hairColor, d.hairColor),
    eyeColor: hex(v.eyeColor, d.eyeColor),
    eyeStyle: oneOf(v.eyeStyle, EYE_STYLES, d.eyeStyle),
    browStyle: oneOf(v.browStyle, BROW_STYLES, d.browStyle),
    browColor: hex(v.browColor, d.browColor),
    mouthStyle: oneOf(v.mouthStyle, MOUTH_STYLES, d.mouthStyle),
    top: piece(v.top, d.top, TOP_STYLES),
    bottom: piece(v.bottom, d.bottom, BOTTOM_STYLES),
    shoes: piece(v.shoes, d.shoes, SHOE_STYLES),
    accessory: piece(v.accessory, d.accessory, ACCESSORY_STYLES),
  };
}

function sanitizeTheme(v: unknown): ThemeSettings {
  if (!isObj(v)) return structuredClone(DEFAULT_THEME);
  const presetId = THEMES.some(t => t.id === v.presetId) ? (v.presetId as string) : DEFAULT_THEME.presetId;
  const mode = v.mode === 'light' || v.mode === 'dark' ? v.mode : 'system';
  const pal = (p: unknown) => {
    const out: Record<string, string> = {};
    if (isObj(p)) for (const k of TOKENS) if (typeof p[k] === 'string' && HEX.test(p[k] as string)) out[k] = p[k] as string;
    return out;
  };
  const custom = isObj(v.custom) ? v.custom : {};
  return { presetId, mode, custom: { light: pal(custom.light), dark: pal(custom.dark) } };
}

function sanitizeHistory(v: unknown): SessionRecord[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).filter(s => typeof s.id === 'string').slice(0, HISTORY_LIMIT).map(s => ({
    id: s.id as string,
    task: str(s.task, '', 80),
    status: s.status === 'cancelled' ? 'cancelled' : 'completed',
    plannedMin: num(s.plannedMin, 0, 0, 1000),
    focusedMs: num(s.focusedMs, 0, 0, 1e9),
    startedAt: num(s.startedAt, 0),
    endedAt: num(s.endedAt, 0),
    coins: Math.round(num(s.coins, 0, 0, 1e6)),
    ...(typeof s.keys === 'number' ? { keys: Math.round(num(s.keys, 0, 0, 1e7)) } : {}),
    ...(typeof s.factor === 'number' ? { factor: num(s.factor, 1, 0.1, 3) } : {}),
  }));
}

const TX_KINDS = new Set(['focus_reward', 'starting_bonus', 'achievement', 'purchase', 'sale', 'rent', 'adjustment']);
function sanitizeTransactions(v: unknown): Transaction[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).filter(t => typeof t.id === 'string' && typeof t.refId === 'string').slice(0, TX_LOG_LIMIT)
    .map(t => ({
      id: t.id as string, kind: (TX_KINDS.has(t.kind as string) ? t.kind : 'adjustment') as Transaction['kind'],
      currency: t.currency === 'gems' ? 'gems' : 'coins', amount: Math.round(num(t.amount, 0)),
      balanceAfter: Math.round(num(t.balanceAfter, 0)), refId: t.refId as string, note: str(t.note, '', 120), at: num(t.at, 0),
    }));
}

function sanitizeItems(v: unknown, playerId: string): OwnedItem[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: OwnedItem[] = [];
  for (const it of v) {
    if (!isObj(it) || !id(it.uid) || seen.has(it.uid) || typeof it.itemId !== 'string' || !FURNITURE[it.itemId]) continue;
    seen.add(it.uid);
    out.push({
      uid: it.uid, itemId: it.itemId,
      ownerId: id(it.ownerId) ? it.ownerId : playerId,
      scope: it.scope === 'house' ? 'house' : 'personal',
      fixtureOf: typeof it.fixtureOf === 'string' ? it.fixtureOf.slice(0, 10) : null,
      acquiredAt: num(it.acquiredAt, 0, 0),
      pricePaid: Math.round(num(it.pricePaid, 0, 0, 1e6)),
      color: typeof it.color === 'string' && HEX.test(it.color) ? it.color : null,
    });
  }
  return out;
}

function sanitizePlacements(v: unknown, items: OwnedItem[]): Placement[] {
  if (!Array.isArray(v)) return [];
  const byUid = new Map(items.map(i => [i.uid, i]));
  const seen = new Set<string>();
  const out: Placement[] = [];
  for (const p of v) {
    if (!isObj(p) || typeof p.uid !== 'string' || seen.has(p.uid)) continue;
    const it = byUid.get(p.uid);
    if (!it) continue;
    const pos = Array.isArray(p.pos) ? p.pos : [];
    seen.add(p.uid);
    out.push({
      uid: p.uid, itemId: it.itemId, floor: Math.round(num(p.floor, 0, 0, 3)),
      pos: [num(pos[0], 0, -50, 50), num(pos[1], 0, 0, 20), num(pos[2], 0, -50, 50)],
      q: ((Math.round(num(p.q, 0)) % 4) + 4) % 4,
      parent: typeof p.parent === 'string' ? p.parent : null,
    });
  }
  return out;
}

function sanitizeRent(v: unknown, amount: number, now: number): RentState {
  if (!isObj(v)) return newRent(amount, now);
  const recs: RentRecord[] = Array.isArray(v.records)
    ? v.records.filter(isObj).filter(r => typeof r.id === 'string').slice(0, RENT_HISTORY_LIMIT).map(r => ({
      id: r.id as string,
      dueAt: num(r.dueAt, now),
      amount: Math.round(num(r.amount, 0, 0, 1e6)),
      createdAt: num(r.createdAt, now),
      status: r.status === 'paid' ? 'paid' : 'unpaid',
      paidAt: typeof r.paidAt === 'number' ? r.paidAt : null,
      shares: Array.isArray(r.shares) ? r.shares.filter(isObj).filter(s => typeof s.userId === 'string').map(s => ({
        userId: s.userId as string, amount: Math.round(num(s.amount, 0, 0, 1e6)), paidAt: typeof s.paidAt === 'number' ? s.paidAt : null,
      })) : [],
    }))
    : [];
  return {
    amount: Math.round(num(v.amount, amount, 0, 1e6)),
    periodDays: Math.round(num(v.periodDays, ECONOMY.rent.periodDays, 1, 60)),
    // a due date absurdly far in the future (edited save) is pulled back to one cycle from now
    nextDueAt: Math.min(num(v.nextDueAt, now + ECONOMY.rent.periodDays * ECONOMY.rent.dayMs), now + 60 * ECONOMY.rent.dayMs),
    records: recs,
  };
}

function sanitizeMembers(v: unknown, playerId: string, name: string, now: number): HouseMember[] {
  const list = Array.isArray(v) ? v.filter(isObj) : [];
  const out: HouseMember[] = [];
  const seen = new Set<string>();
  for (const m of list) {
    if (!id(m.userId) || seen.has(m.userId)) continue;
    seen.add(m.userId);
    const isOwner = m.userId === playerId;
    const pos = Array.isArray(m.pos) && m.pos.length === 3 && m.pos.every(n => typeof n === 'number' && Number.isFinite(n)) ? (m.pos as Vec3) : null;
    out.push({
      userId: m.userId, characterId: id(m.characterId) ? m.characterId : `char-${m.userId}`,
      name: isOwner ? name : str(m.name, 'เพื่อนร่วมบ้าน', NAME_MAX),
      role: isOwner ? 'owner' : 'member',
      presence: isOwner ? 'online' : m.presence === 'online' ? 'online' : 'offline',
      lastActiveAt: num(m.lastActiveAt, now),
      activity: str(m.activity, 'idle', 20),
      room: typeof m.room === 'string' ? m.room.slice(0, 20) : null,
      floor: Math.round(num(m.floor, 0, 0, 3)),
      bedUid: typeof m.bedUid === 'string' ? m.bedUid : null,
      pos,
      appearance: isOwner || !isObj(m.appearance) ? null : sanitizeAppearance(m.appearance),
      simulated: !isOwner && m.simulated !== false,
    });
  }
  if (!out.some(m => m.userId === playerId)) {
    out.unshift({ ...ownerMember(playerId, name, now), userId: playerId, role: 'owner', simulated: false, appearance: null });
  }
  return out;
}

function sanitizeOutfits(v: unknown): Outfit[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).filter(o => id(o.id)).slice(0, OUTFIT_SLOTS_MAX).map(o => {
    const a = sanitizeAppearance({ ...DEFAULT_APPEARANCE, ...o });
    return { id: o.id as string, name: str(o.name, 'ชุดของฉัน', 20), hairStyle: a.hairStyle, top: a.top, bottom: a.bottom, shoes: a.shoes, accessory: a.accessory };
  });
}

function sanitizeSettings(raw: unknown): Settings {
  const s = isObj(raw) ? raw : {};
  return {
    theme: sanitizeTheme(s.theme),
    sound: s.sound !== false,
    volume: num(s.volume, DEFAULT_SETTINGS.volume, 0, 1),
    notifications: s.notifications === true,
    lastPresetId: str(s.lastPresetId, DEFAULT_SETTINGS.lastPresetId, 20),
    customFocusMin: Math.round(num(s.customFocusMin, DEFAULT_SETTINGS.customFocusMin, 1, 180)),
    customBreakMin: Math.round(num(s.customBreakMin, DEFAULT_SETTINGS.customBreakMin, 1, 60)),
    autoPayRent: s.autoPayRent !== false,
    lifeSim: s.lifeSim !== false,
    showKeyboard: s.showKeyboard !== false,
  };
}

/**
 * Phase 1 (v1) -> v2. The old layout was the free starter furniture: it becomes the
 * player's own items at the same positions. The new L1 bathroom fixtures are added
 * where they fit; anything that no longer fits goes to the inventory (never deleted).
 */
function fromV1(raw: Record<string, unknown>, now: number): Record<string, unknown> {
  const playerId = randomId('player');
  const houseRaw = isObj(raw.house) ? raw.house : {};
  const level = Math.round(num(houseRaw.level, 1, 1, 3));
  const house = houseByLevel(level);
  const items: OwnedItem[] = [];
  const wanted: Placement[] = [];
  const seen = new Set<string>();
  const add = (uid: string, defId: string) => {
    items.push({ uid, itemId: defId, ownerId: playerId, scope: 'personal', fixtureOf: null, acquiredAt: num(raw.createdAt, now), pricePaid: 0, color: null });
    seen.add(uid);
  };
  for (const it of Array.isArray(houseRaw.layout) ? houseRaw.layout : []) {
    if (!isObj(it) || !id(it.uid) || seen.has(it.uid) || typeof it.defId !== 'string' || !FURNITURE[it.defId]) continue;
    add(it.uid, it.defId);
    const p = Array.isArray(it.pos) ? it.pos : [];
    wanted.push({
      uid: it.uid, itemId: it.defId, floor: 0, q: ((Math.round(num(it.q, 0)) % 4) + 4) % 4, parent: null,
      pos: [num(p[0], 0, -20, 20), num(p[1], 0, 0, 10), num(p[2], 0, -20, 20)],
    });
  }
  for (const it of Array.isArray(raw.inventory) ? raw.inventory : []) {
    if (isObj(it) && id(it.uid) && !seen.has(it.uid) && typeof it.defId === 'string' && FURNITURE[it.defId]) add(it.uid, it.defId);
  }
  const checked = validateLayout(house, wanted);
  const fx = instantiate(house, house.fixtures, { ownerId: playerId, scope: 'house', fixture: true, now, prefix: 'fx' });
  const merged = placeAll(house, checked.layout, fx.layout);
  const ch = isObj(raw.character) ? raw.character : {};
  return {
    ...raw,
    player: { id: playerId },
    flags: { characterCreated: true },
    items: [...items, ...fx.items],
    house: { id: `house-${playerId}`, level, ownerId: playerId, members: [], layout: merged.layout, rent: newRent(house.rent, now) },
    wardrobe: { owned: [...STARTER_CLOTHING], outfits: [] },
    character: { ...ch, gender: 'neutral' },
    // nothing is lost: report what had to go into the inventory
    migrationNote: checked.stored.length + merged.stored.length,
  };
}

/** Bring any older/odd save into the current shape. Unknown/invalid fields fall back to defaults, never crash. */
export function migrate(input: unknown, now: number): SaveData {
  if (!isObj(input)) throw new Error('ไฟล์เซฟไม่ถูกต้อง');
  const version = num(input.version, 0);
  if (version > SAVE_VERSION) throw new Error('ไฟล์เซฟมาจากเกมเวอร์ชันใหม่กว่า');
  const raw = version < 2 ? fromV1(input, now) : input;

  const playerId = isObj(raw.player) && id(raw.player.id) ? raw.player.id : randomId('player');
  const character = sanitizeAppearance(raw.character);
  const items = sanitizeItems(raw.items, playerId);
  const houseRaw = isObj(raw.house) ? raw.house : {};
  const level = Math.round(num(houseRaw.level, 1, 1, 3));
  const tpl = houseByLevel(level);
  // positions are re-checked against the house rules; invalid ones go to the inventory
  const layout = validateLayout(tpl, sanitizePlacements(houseRaw.layout, items)).layout;
  const members = assignBeds(sanitizeMembers(houseRaw.members, playerId, character.name, now), layout);
  const wr = isObj(raw.wardrobe) ? raw.wardrobe : {};
  const owned = new Set<string>(STARTER_CLOTHING);
  if (Array.isArray(wr.owned)) for (const c of wr.owned) if (typeof c === 'string' && clothingDef(c)) owned.add(c);

  return {
    version: SAVE_VERSION,
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    player: { id: playerId },
    character,
    flags: { characterCreated: isObj(raw.flags) ? raw.flags.characterCreated === true : true },
    wardrobe: { owned: [...owned], outfits: sanitizeOutfits(wr.outfits) },
    wallet: sanitizeWallet(raw.wallet, { coins: ECONOMY.startingCoins, gems: ECONOMY.startingGems }),
    transactions: sanitizeTransactions(raw.transactions),
    timer: sanitizeTimer(raw.timer),
    history: sanitizeHistory(raw.history),
    items,
    house: {
      id: id(houseRaw.id) ? houseRaw.id : `house-${playerId}`,
      level,
      ownerId: playerId,
      members,
      layout,
      rent: sanitizeRent(houseRaw.rent, tpl.rent, now),
    },
    settings: sanitizeSettings(raw.settings),
    life: sanitizeLife(raw.life, now),
  };
}

/** How many items a v1 -> v2 migration had to move into the inventory (for a toast). */
export function migrationStoredCount(input: unknown, now: number): number {
  if (!isObj(input) || num(input.version, 0) >= 2) return 0;
  return num(fromV1(input, now).migrationNote, 0);
}
