/**
 * Game store. `save` is the persisted SaveData; everything else is runtime UI
 * state. All game rules live in src/core (pure + tested); this file only wires
 * them together, plays feedback and schedules autosave.
 */
import { create } from 'zustand';
import type { Appearance } from '../config/character';
import { focusRewardCoins } from '../config/economy';
import { CUSTOM_LIMITS, PRESETS, TASK_NAME_MAX, HISTORY_LIMIT, type FocusActivity } from '../config/pomodoro';
import type { ThemeSettings } from '../config/themes';
import { applyTransaction } from '../core/economy';
import * as T from '../core/pomodoro';
import { migrate, newSave, type SaveData, type Settings } from '../core/save/schema';
import { LocalSaveRepository, SAVE_KEY, type SaveRepository } from '../core/save/repository';
import type { SessionRecord } from '../core/stats';
import { chime, notify, uid } from '../lib/feedback';

export type Panel = null | 'focus' | 'stats' | 'settings' | 'actions' | 'character';
export type CharacterCommand = 'sleep' | 'stretch' | 'drink' | 'read' | 'celebrate' | 'wander';

export interface Toast { id: string; text: string; tone: 'info' | 'good' | 'warn' }
export interface RewardInfo { sessionId: string; coins: number; minutes: number; task: string; whileAway: boolean }

interface State {
  loaded: boolean;
  save: SaveData;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  panel: Panel;
  toasts: Toast[];
  reward: RewardInfo | null;
  /** last character command from the actions menu (with a nonce so repeats retrigger) */
  command: { cmd: CharacterCommand; at: number } | null;
  /** bumps when a focus completes, the character celebrates */
  celebrateAt: number;
  now: number;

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
}

let repo: SaveRepository | null = null;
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

export const useGame = create<State>((set, get) => {
  /** Apply timer events: rewards (idempotent), history, feedback. */
  function handleEvents(events: T.TimerEvent[], whileAway: boolean) {
    for (const ev of events) {
      const { save } = get();
      if (ev.type === 'focus-completed') {
        if (save.history.some(h => h.id === ev.sessionId)) continue;
        const minutes = Math.round(ev.focusMs / 60000);
        const coins = focusRewardCoins(minutes);
        let wallet = save.wallet, transactions = save.transactions;
        try {
          if (coins > 0) {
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
        };
        set({
          save: { ...save, wallet, transactions, history: [rec, ...save.history].slice(0, HISTORY_LIMIT) },
          reward: { sessionId: ev.sessionId, coins, minutes, task: ev.task, whileAway },
          celebrateAt: Date.now(),
        });
        if (!whileAway) {
          if (save.settings.sound) chime('focus-done', save.settings.volume);
          notify('โฟกัสเสร็จแล้ว! 🎉', `ได้ ${coins} เหรียญ ได้เวลาพัก`);
        }
      } else if (ev.type === 'focus-cancelled') {
        if (save.history.some(h => h.id === ev.sessionId)) continue;
        const rec: SessionRecord = {
          id: ev.sessionId, task: ev.task, status: 'cancelled', plannedMin: Math.round(ev.focusMs / 60000),
          focusedMs: ev.workedMs, startedAt: ev.startedAt, endedAt: ev.endedAt, coins: 0,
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

  function guard(fn: () => void) {
    try {
      fn();
    } catch (e) {
      get().toast((e as Error).message, 'warn');
    }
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

    async init(r) {
      repo = r ?? new LocalSaveRepository(storage());
      const now = Date.now();
      let data: SaveData;
      try {
        const res = await repo.load();
        data = res.data ?? newSave(now);
        if (res.warning) get().toast(res.warning, 'warn');
      } catch (e) {
        data = newSave(now);
        get().toast(`โหลดข้อมูลไม่สำเร็จ เริ่มใหม่ชั่วคราว: ${(e as Error).message}`, 'warn');
      }
      set({ save: data, now, loaded: true });
      // finish whatever happened while the game was closed
      const r2 = T.tick(data.timer, now);
      if (r2.events.length) {
        setTimer(r2.state);
        handleEvents(r2.events, true);
      }
      startAutosave();
    },

    setPanel(p) { set({ panel: p }); },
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
          focusMs: focusMin * 60000, breakMs: breakMin * 60000, sessionId: uid('focus'),
        }, Date.now());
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
    setTheme(t) { set(s => ({ save: { ...s.save, settings: { ...s.save.settings, theme: { ...s.save.settings.theme, ...t } } } })); },
    setSettings(p) { set(s => ({ save: { ...s.save, settings: { ...s.save.settings, ...p } } })); },
    setAppearance(a) { set(s => ({ save: { ...s.save, character: { ...s.save.character, ...a } } })); },

    exportSave() { return JSON.stringify(get().save, null, 2); },
    async importSave(text) {
      const data = migrate(JSON.parse(text), Date.now());
      set({ save: data });
      await flush();
      get().toast('นำเข้าข้อมูลเรียบร้อย', 'good');
    },
    async resetSave() {
      if (repo) await repo.clear();
      set({ save: newSave(Date.now()), reward: null, command: null });
      await flush();
      get().toast('เริ่มเกมใหม่แล้ว', 'info');
    },
  };
});

async function flush() {
  if (!repo) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  useGame.setState({ saveStatus: 'saving' });
  try {
    await repo.save(useGame.getState().save);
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
    if (e.key !== SAVE_KEY || !e.newValue) return;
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
