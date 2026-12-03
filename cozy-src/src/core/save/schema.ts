import type { Appearance } from '../../config/character';
import { DEFAULT_APPEARANCE, NAME_MAX } from '../../config/character';
import { ECONOMY } from '../../config/economy';
import { houseByLevel, type PlacedFurniture } from '../../config/houses';
import { FURNITURE } from '../../config/furniture';
import { HISTORY_LIMIT } from '../../config/pomodoro';
import { DEFAULT_THEME, THEMES, TOKENS, type ThemeSettings } from '../../config/themes';
import { IDLE_TIMER, sanitizeTimer, type TimerState } from '../pomodoro';
import { sanitizeWallet, TX_LOG_LIMIT, type Transaction, type Wallet } from '../economy';
import type { SessionRecord } from '../stats';

export const SAVE_VERSION = 1;

export interface Settings {
  theme: ThemeSettings;
  sound: boolean;
  volume: number;
  notifications: boolean;
  lastPresetId: string;
  customFocusMin: number;
  customBreakMin: number;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  character: Appearance;
  wallet: Wallet;
  transactions: Transaction[];
  timer: TimerState;
  history: SessionRecord[];
  house: { level: number; layout: PlacedFurniture[] };
  /** owned but not placed furniture (Phase 2) */
  inventory: { uid: string; defId: string }[];
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: DEFAULT_THEME,
  sound: true,
  volume: 0.6,
  notifications: false,
  lastPresetId: '25-5',
  customFocusMin: 30,
  customBreakMin: 5,
};

export function newSave(now: number): SaveData {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    character: structuredClone(DEFAULT_APPEARANCE),
    wallet: { coins: ECONOMY.startingCoins, gems: ECONOMY.startingGems },
    transactions: [{
      id: 'tx-start', kind: 'starting_bonus', currency: 'coins', amount: ECONOMY.startingCoins,
      balanceAfter: ECONOMY.startingCoins, refId: 'start', note: 'เงินตั้งตัวย้ายเข้าห้องใหม่', at: now,
    }],
    timer: { ...IDLE_TIMER },
    history: [],
    house: { level: 1, layout: structuredClone(houseByLevel(1).defaultLayout) },
    inventory: [],
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, d: string, max = 80) => (typeof v === 'string' ? v.slice(0, max) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v : d);
const num = (v: unknown, d: number, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;

function sanitizeAppearance(v: unknown): Appearance {
  const d = DEFAULT_APPEARANCE;
  if (!isObj(v)) return structuredClone(d);
  const piece = (p: unknown, dp: { style: string; color: string }) =>
    isObj(p) ? { style: str(p.style, dp.style, 20), color: hex(p.color, dp.color) } : { ...dp };
  return {
    name: str(v.name, d.name, NAME_MAX).trim() || d.name,
    body: v.body === 'slim' ? 'slim' : 'round',
    skin: hex(v.skin, d.skin),
    hairStyle: str(v.hairStyle, d.hairStyle, 20),
    hairColor: hex(v.hairColor, d.hairColor),
    eyeColor: hex(v.eyeColor, d.eyeColor),
    browColor: hex(v.browColor, d.browColor),
    top: piece(v.top, d.top),
    bottom: piece(v.bottom, d.bottom),
    shoes: piece(v.shoes, d.shoes),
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

function sanitizeLayout(v: unknown, level: number): PlacedFurniture[] {
  if (!Array.isArray(v)) return structuredClone(houseByLevel(level).defaultLayout);
  const out: PlacedFurniture[] = [];
  const seen = new Set<string>();
  for (const it of v) {
    if (!isObj(it) || typeof it.uid !== 'string' || seen.has(it.uid)) continue;
    if (typeof it.defId !== 'string' || !FURNITURE[it.defId]) continue;
    const p = Array.isArray(it.pos) ? it.pos : [];
    out.push({
      uid: it.uid, defId: it.defId,
      pos: [num(p[0], 0, -20, 20), num(p[1], 0, 0, 10), num(p[2], 0, -20, 20)],
      q: Math.round(num(it.q, 0, 0, 3)),
    });
    seen.add(it.uid);
  }
  return out;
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
  }));
}

function sanitizeTransactions(v: unknown): Transaction[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).filter(t => typeof t.id === 'string' && typeof t.refId === 'string').slice(0, TX_LOG_LIMIT)
    .map(t => ({
      id: t.id as string, kind: (t.kind as Transaction['kind']) ?? 'adjustment',
      currency: t.currency === 'gems' ? 'gems' : 'coins', amount: Math.round(num(t.amount, 0)),
      balanceAfter: Math.round(num(t.balanceAfter, 0)), refId: t.refId as string, note: str(t.note, '', 120), at: num(t.at, 0),
    }));
}

/** Bring any older/odd save into the current shape. Unknown/invalid fields fall back to defaults, never crash. */
export function migrate(raw: unknown, now: number): SaveData {
  if (!isObj(raw)) throw new Error('ไฟล์เซฟไม่ถูกต้อง');
  const version = num(raw.version, 0);
  if (version > SAVE_VERSION) throw new Error('ไฟล์เซฟมาจากเกมเวอร์ชันใหม่กว่า');
  const base = newSave(now);
  const s = isObj(raw.settings) ? raw.settings : {};
  const houseRaw = isObj(raw.house) ? raw.house : {};
  const level = Math.round(num(houseRaw.level, 1, 1, 3));
  return {
    version: SAVE_VERSION,
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    character: sanitizeAppearance(raw.character),
    wallet: sanitizeWallet(raw.wallet, base.wallet),
    transactions: sanitizeTransactions(raw.transactions),
    timer: sanitizeTimer(raw.timer),
    history: sanitizeHistory(raw.history),
    house: { level, layout: sanitizeLayout(houseRaw.layout, level) },
    inventory: Array.isArray(raw.inventory)
      ? raw.inventory.filter(isObj).filter(i => typeof i.uid === 'string' && typeof i.defId === 'string' && FURNITURE[i.defId as string])
        .map(i => ({ uid: i.uid as string, defId: i.defId as string }))
      : [],
    settings: {
      theme: sanitizeTheme(s.theme),
      sound: s.sound !== false,
      volume: num(s.volume, DEFAULT_SETTINGS.volume, 0, 1),
      notifications: s.notifications === true,
      lastPresetId: str(s.lastPresetId, DEFAULT_SETTINGS.lastPresetId, 20),
      customFocusMin: Math.round(num(s.customFocusMin, DEFAULT_SETTINGS.customFocusMin, 1, 180)),
      customBreakMin: Math.round(num(s.customBreakMin, DEFAULT_SETTINGS.customBreakMin, 1, 60)),
    },
  };
}
