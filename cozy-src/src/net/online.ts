/**
 * Online session (Phase 3): account, server snapshot, heartbeat/status, realtime channels and the
 * NetBridge that routes game actions to the server.
 *
 * Data flow:
 *  - database = source of truth. Every change is a database function call (auth-checked);
 *    the client re-reads `house_snapshot()` when a change event arrives (debounced), never
 *    trusts its own copy of coins / furniture / rent.
 *  - character motion + emotes = Realtime Broadcast on the private channel `house:<id>`
 *    (members only, enforced by RLS on realtime.messages). Nothing per-frame touches the DB.
 *  - online / focus status = heartbeat every 15 s into user_status; "online" means a heartbeat
 *    newer than presence_timeout_sec (server config). Leaving the page reports offline at once.
 */
import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { MULTIPLAYER } from '../config/multiplayer';
import type { Appearance } from '../config/character';
import { newSave, type SaveData } from '../core/save/schema';
import {
  accountRepository, applyServerSave, guestRepository, setNetBridge, switchSave, useGame, type NetBridge,
} from '../state/store';
import { hasNet, loadNetConfig, rpc, sb, type NetConfig } from './client';
import { isFresh, layoutChanges, mapTransactions, projectSnapshot } from './map';
import { Receiver, Sender, type Frame } from './stream';
import type {
  Card, ChatMsg, Friend, FriendRequest, Invitation, JoinRequest, Perms, ServerTx, Snapshot, StatusRow,
} from './types';

export type NetMode = 'disabled' | 'starting' | 'guest' | 'needs-profile' | 'online';
export type ConnState = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface OnlineState {
  mode: NetMode;
  user: { id: string; email: string } | null;
  snap: Snapshot | null;
  friends: Friend[];
  requests: FriendRequest[];
  invites: Invitation[];
  joinReqs: JoinRequest[];
  blocked: string[];
  muted: string[];
  /** public profile cards of everyone referenced by requests / invites / chat */
  cards: Record<string, Card>;
  chat: ChatMsg[];
  unread: number;
  conn: ConnState;
  /** false: another tab / device took over this character */
  active: boolean;
  /** opened from a password-reset email */
  recovery: boolean;
  /** invite code from a ?invite= link, waiting to be redeemed */
  pendingCode: string | null;
  /** last status row per user (housemates + friends), from heartbeats */
  statuses: Record<string, StatusRow>;
  /** the local player was offline before this visit: wake up in bed */
  wakeInBed: boolean;
  /** last chat message per user for the speech bubble */
  said: Record<string, { body: string; at: number }>;
}

const initial: OnlineState = {
  mode: 'starting', user: null, snap: null, friends: [], requests: [], invites: [], joinReqs: [], blocked: [], muted: [],
  cards: {}, chat: [], unread: 0, conn: 'connecting', active: true, recovery: false, pendingCode: null, statuses: {},
  wakeInBed: false, said: {},
};

export const useOnline = create<OnlineState>(() => ({ ...initial }));
const get = () => useOnline.getState();
const set = (p: Partial<OnlineState> | ((s: OnlineState) => Partial<OnlineState>)) => useOnline.setState(p);
const toast = (t: string, tone: 'info' | 'good' | 'warn' = 'info') => useGame.getState().toast(t, tone);
const warn = (e: unknown) => toast((e as Error).message, 'warn');

let cfg: NetConfig | null = null;
let session: Session | null = null;
/** one id per browser tab; the server lets one tab at a time control the character */
const tabSession = (() => {
  try {
    const k = 'cozy-life:tab';
    const v = sessionStorage.getItem(k) ?? crypto.randomUUID();
    sessionStorage.setItem(k, v);
    return v;
  } catch { return crypto.randomUUID(); }
})();

// ------------------------------------------------------------------ helpers for the UI
export const serverNow = () => Date.now() + skew;
let skew = 0;
export function myPerms(): Perms {
  const s = get().snap;
  const m = s?.members.find(x => x.user_id === s.me);
  return m?.perms ?? { edit: false, sell: false, fund: false, invite: false };
}
export const isOwner = () => { const s = get().snap; return !!s && s.house.owner_id === s.me; };
export function nameOf(id: string | null | undefined): string {
  if (!id) return 'ไม่ทราบ';
  const s = get().snap;
  return s?.members.find(m => m.user_id === id)?.display_name ?? get().cards[id]?.display_name ?? get().friends.find(f => f.user_id === id)?.display_name ?? 'ผู้เล่น';
}
const leftAt: Record<string, number> = {};
export function memberOnline(id: string): boolean {
  const s = get().snap;
  if (s && id === s.me) return true;
  const st = get().statuses[id];
  if (!st) return false;
  const seen = st.last_seen ? Date.parse(st.last_seen) : 0;
  if (leftAt[id] && leftAt[id] - skew > seen + 2000) return false; // closed the page (presence left) after the last heartbeat
  return isFresh(st.last_seen, serverNow(), MULTIPLAYER.server.presence_timeout_sec);
}
/** Online / Offline / In Shared Home / Focusing / On Break */
export function statusOf(id: string): { key: 'offline' | 'online' | 'home' | 'focus' | 'break'; label: string; dot: string } {
  if (!memberOnline(id)) return { key: 'offline', label: 'ออฟไลน์', dot: '⚪' };
  const st = get().statuses[id];
  if (st?.focus_state === 'focus') return { key: 'focus', label: 'กำลังโฟกัส', dot: '🔴' };
  if (st?.focus_state === 'break') return { key: 'break', label: 'พักอยู่', dot: '🟡' };
  const s = get().snap;
  if (s && st?.house_id === s.house.id && s.members.length > 1) return { key: 'home', label: 'อยู่ในบ้านร่วม', dot: '🏠' };
  return { key: 'online', label: 'ออนไลน์', dot: '🟢' };
}

// ------------------------------------------------------------------ snapshot
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let refreshing: Promise<void> | null = null;
let again = false;
function scheduleRefresh(ms = 250) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { refreshTimer = null; void refreshNow(); }, ms);
}
/** Re-read the house from the server (coalesces concurrent calls). */
export async function refreshNow(apply = true): Promise<void> {
  if (refreshing) { again = true; return refreshing; }
  refreshing = (async () => {
    try {
      const [snap, txs] = await Promise.all([rpc<Snapshot>('house_snapshot'), rpc<ServerTx[]>('my_transactions', { p_limit: 60 })]);
      if (!snap?.house) return;
      skew = Date.parse(snap.server_now) - Date.now();
      const statuses = { ...get().statuses };
      for (const m of snap.members) {
        const prev = statuses[m.user_id];
        // a realtime row can be newer than the snapshot; keep the newest
        if (!prev || (Date.parse(m.last_seen ?? '0') >= Date.parse(prev.last_seen ?? '0'))) {
          statuses[m.user_id] = { user_id: m.user_id, last_seen: m.last_seen, focus_state: m.focus_state, activity: m.activity, house_id: snap.house.id };
        }
      }
      const houseChanged = get().snap?.house.id !== snap.house.id;
      set({ snap, statuses });
      lastTx = txs;
      if (apply) applyToGame(txs);
      if (houseChanged) { subscribeHouse(snap.house.id); void loadChat(); }
    } catch (e) {
      if (get().mode === 'online') set({ conn: 'offline' });
      console.warn('refresh failed', e);
    } finally {
      refreshing = null;
      if (again) { again = false; scheduleRefresh(50); }
    }
  })();
  return refreshing;
}

let lastTx: ServerTx[] = [];
function applyToGame(txs?: ServerTx[]) {
  const snap = get().snap;
  if (!snap) return;
  if (txs) lastTx = txs;
  applyServerSave(s => ({ ...projectSnapshot(snap, s, { online: m => memberOnline(m.user_id) }), transactions: mapTransactions(lastTx) }));
}

/** presence of members changes with time (timeouts), not only with events */
function reevaluate() {
  const g = useGame.getState().save;
  const changed = g.house.members.some(m => (memberOnline(m.userId) ? 'online' : 'offline') !== m.presence);
  if (changed) applyToGame();
}

// ------------------------------------------------------------------ social
export async function refreshSocial() {
  const me = get().user?.id;
  if (!me) return;
  try {
    const c = sb();
    const [friends, reqs, invs, jrs, blocks, mutes] = await Promise.all([
      rpc<Friend[]>('list_friends'),
      c.from('friend_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
      c.from('invitations').select('*').in('status', ['pending']).order('created_at', { ascending: false }).limit(50),
      c.from('join_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
      c.from('blocks').select('blocked'),
      c.from('mutes').select('muted'),
    ]);
    const requests = (reqs.data ?? []) as FriendRequest[];
    const invites = (invs.data ?? []) as Invitation[];
    const joinReqs = (jrs.data ?? []) as JoinRequest[];
    const blocked = (blocks.data ?? []).map((b: { blocked: string }) => b.blocked);
    const statuses = { ...get().statuses };
    for (const f of friends) statuses[f.user_id] = { ...(statuses[f.user_id] ?? { activity: null, house_id: null }), user_id: f.user_id, last_seen: f.last_seen, focus_state: f.focus_state };
    set({ friends, requests, invites, joinReqs, blocked, muted: (mutes.data ?? []).map((m: { muted: string }) => m.muted), statuses });
    await loadCards([...requests.flatMap(r => [r.from_user, r.to_user]), ...invites.flatMap(i => [i.inviter_id, i.invitee_id ?? '']), ...joinReqs.map(j => j.user_id), ...blocked]);
  } catch (e) {
    console.warn('social refresh failed', e);
  }
}
async function loadCards(ids: string[]) {
  const need = [...new Set(ids)].filter(id => id && !get().cards[id]);
  if (!need.length) return;
  const { data } = await sb().from('profiles').select('user_id, username, display_name, appearance').in('user_id', need);
  if (data) set(s => ({ cards: { ...s.cards, ...Object.fromEntries((data as Card[]).map(c => [c.user_id, c])) } }));
}
let socialTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleSocial = () => { if (socialTimer) clearTimeout(socialTimer); socialTimer = setTimeout(() => void refreshSocial(), 300); };

// ------------------------------------------------------------------ chat
async function loadChat() {
  const h = get().snap?.house.id;
  if (!h) return;
  const { data } = await sb().from('chat_messages').select('*').eq('house_id', h).order('id', { ascending: false }).limit(50);
  set({ chat: ((data ?? []) as ChatMsg[]).reverse() });
}
function onChat(m: ChatMsg) {
  if (get().chat.some(c => c.id === m.id) || get().blocked.includes(m.user_id)) return;
  const open = useGame.getState().panel === 'chat';
  set(s => ({
    chat: [...s.chat.slice(-99), m],
    unread: open || m.user_id === s.user?.id ? s.unread : s.unread + 1,
    said: s.muted.includes(m.user_id) ? s.said : { ...s.said, [m.user_id]: { body: m.body, at: Date.now() } },
  }));
}
export async function sendChat(body: string): Promise<boolean> {
  try { await rpc('send_chat', { p_body: body }); return true; } catch (e) { warn(e); return false; }
}

// ------------------------------------------------------------------ realtime
let houseCh: RealtimeChannel | null = null;
let houseChId = '';
let meCh: RealtimeChannel | null = null;
let houseDown = false;
export const receiver = new Receiver(MULTIPLAYER.interpDelayMs);
const sender = new Sender({ hz: MULTIPLAYER.sendHz, idleSec: MULTIPLAYER.idleSendSec });

function subscribeHouse(houseId: string) {
  if (houseChId === houseId && houseCh) return;
  if (houseCh) void sb().removeChannel(houseCh);
  houseChId = houseId;
  const me = get().user!.id;
  const c = sb();
  void c.realtime.setAuth(session?.access_token ?? null);
  const ch = c.channel(`house:${houseId}`, { config: { private: true, broadcast: { self: false }, presence: { key: me } } });
  const f = `house_id=eq.${houseId}`;
  for (const table of ['owned_items', 'placements', 'house_members', 'rent_bills', 'house_transactions']) {
    ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: f }, () => scheduleRefresh());
  }
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'houses', filter: `id=eq.${houseId}` }, () => scheduleRefresh());
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'rent_shares' }, () => scheduleRefresh());
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'invitations', filter: f }, scheduleSocial);
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests', filter: f }, scheduleSocial);
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: f }, p => onChat(p.new as ChatMsg));
  ch.on('broadcast', { event: 'st' }, ({ payload }) => onState(payload));
  ch.on('presence', { event: 'leave' }, ({ key }) => { if (key !== me) { leftAt[key] = Date.now(); reevaluate(); } });
  ch.on('presence', { event: 'join' }, ({ key }) => { delete leftAt[key]; });
  houseCh = ch;
  ch.subscribe(async status => {
    if (ch !== houseCh) return;
    if (status === 'SUBSCRIBED') {
      set({ conn: 'live' });
      sender.force();
      await ch.track({ at: Date.now() });
      // back after a drop: anything we missed is in the snapshot (events are not replayed)
      if (houseDown) { houseDown = false; scheduleRefresh(0); void loadChat(); scheduleSocial(); }
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      houseDown = true;
      set({ conn: 'reconnecting' });
    }
  });
}

function subscribeMe(userId: string) {
  if (meCh) void sb().removeChannel(meCh);
  const ch = sb().channel(`me:${userId}`);
  for (const [table, col] of [['friend_requests', 'to_user'], ['friend_requests', 'from_user'], ['friendships', 'user_a'], ['friendships', 'user_b'],
    ['invitations', 'invitee_id'], ['invitations', 'inviter_id'], ['join_requests', 'user_id']] as const) {
    ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${col}=eq.${userId}` }, scheduleSocial);
  }
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'wallets', filter: `user_id=eq.${userId}` }, () => scheduleRefresh());
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'house_members', filter: `user_id=eq.${userId}` }, () => scheduleRefresh());
  // statuses of friends + housemates (RLS decides who we may see)
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'user_status' }, p => onStatus(p.new as StatusRow));
  meCh = ch;
  ch.subscribe((status, err) => {
    if (status === 'SUBSCRIBED') scheduleSocial();
    else if (status === 'CHANNEL_ERROR') console.warn('me channel', err?.message);
  });
}

function onStatus(row: StatusRow) {
  if (!row?.user_id) return;
  set(s => ({
    statuses: { ...s.statuses, [row.user_id]: row },
    friends: s.friends.map(f => (f.user_id === row.user_id ? { ...f, last_seen: row.last_seen, focus_state: row.focus_state ?? 'idle' } : f)),
  }));
  if (row.last_seen && Date.parse(row.last_seen) > (leftAt[row.user_id] ?? 0) - skew) delete leftAt[row.user_id];
  reevaluate();
}

// motion stream ------------------------------------------------------
interface Wire { u: string; t: number; x: number; y: number; z: number; r: number; l: number; f: number; a: string; p: string | null }
const r3 = (v: number) => Math.round(v * 1000) / 1000;
let myActivity = 'idle';
export function publishSelf(f: Omit<Frame, 't'>) {
  myActivity = f.anim;
  if (!houseCh || get().conn !== 'live' || !get().active || get().mode !== 'online') return;
  const now = Date.now();
  const fr = sender.next({ ...f, t: now }, now);
  if (!fr) return;
  const w: Wire = { u: get().user!.id, t: now, x: r3(fr.x), y: r3(fr.y), z: r3(fr.z), r: r3(fr.yaw), l: r3(fr.lie), f: fr.floor, a: fr.anim, p: fr.prop };
  void houseCh.send({ type: 'broadcast', event: 'st', payload: w });
}
/** an emote should go out now, not at the next tick */
export const flushSelf = () => sender.force();
function onState(w: Wire) {
  const s = get().snap;
  if (!w || typeof w.u !== 'string' || !s || w.u === s.me) return;
  // only members, and only while the server says they are online (an offline member sleeps)
  if (!s.members.some(m => m.user_id === w.u) || !memberOnline(w.u)) return;
  if (![w.t, w.x, w.y, w.z, w.r, w.l, w.f].every(Number.isFinite)) return;
  receiver.push(w.u, { t: w.t, x: w.x, y: w.y, z: w.z, yaw: w.r, lie: Math.min(1, Math.max(0, w.l)), floor: w.f | 0, anim: w.a as Frame['anim'], prop: (w.p as Frame['prop']) ?? null }, Date.now());
}

// ------------------------------------------------------------------ heartbeat
let hbTimer: ReturnType<typeof setInterval> | null = null;
let liveTimer: ReturnType<typeof setInterval> | null = null;
export async function beat(claim = false) {
  if (get().mode !== 'online' && !claim) return;
  try {
    const phase = useGame.getState().save.timer.phase;
    const r = await rpc<{ active: boolean; now: string }>('heartbeat', { p_session: tabSession, p_claim: claim, p_focus: phase, p_activity: myActivity });
    skew = Date.parse(r.now) - Date.now();
    if (get().active !== r.active) set({ active: r.active });
    if (get().conn === 'offline') { set({ conn: houseCh ? 'live' : 'connecting' }); scheduleRefresh(0); }
  } catch {
    set({ conn: 'offline' });
  }
}
/** take the character back from another tab / device */
export async function playHere() { await beat(true); scheduleRefresh(0); }

function offlineBeacon() {
  if (!cfg || !session || get().mode !== 'online') return;
  try {
    void fetch(`${cfg.url}/rest/v1/rpc/go_offline`, {
      method: 'POST', keepalive: true,
      headers: { apikey: cfg.anonKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_session: tabSession }),
    });
  } catch { /* best effort; the timeout covers it */ }
}

function startLoops() {
  stopLoops();
  hbTimer = setInterval(() => void beat(), MULTIPLAYER.heartbeatSec * 1000);
  liveTimer = setInterval(reevaluate, 3000);
}
function stopLoops() {
  if (hbTimer) clearInterval(hbTimer);
  if (liveTimer) clearInterval(liveTimer);
  hbTimer = liveTimer = null;
}

// ------------------------------------------------------------------ bridge (game actions -> server)
let editBase: number | null = null;
useGame.subscribe((s, prev) => {
  if (s.edit && !prev.edit) editBase = get().snap?.house.layout_version ?? null;
  if (!s.edit) editBase = null;
  if (s.panel === 'chat' && prev.panel !== 'chat') set({ unread: 0 });
});

async function act<T>(fn: () => Promise<T>, after = true): Promise<T | null> {
  try {
    const r = await fn();
    if (after) await refreshNow();
    return r;
  } catch (e) {
    warn(e);
    if (after) scheduleRefresh(0);
    return null;
  }
}

function unpaidShare() {
  const s = get().snap;
  const bill = s?.bills.find(b => b.status === 'unpaid');
  const share = bill?.shares.find(x => x.user_id === s!.me);
  return bill && share && !share.paid_at ? { bill, share } : null;
}

const bridge: NetBridge = {
  buyItem: (itemId, intent, o) => act(() => rpc<string>('purchase_item', { p_item: itemId, p_intent: intent, p_scope: o.scope, p_pay_from: o.payFrom })),
  async sellItem(uid) {
    const coins = await act(() => rpc<number>('sell_item', { p_uid: uid }));
    if (coins != null) toast(`ขายแล้ว ได้คืน ${coins} เหรียญ`, 'good');
  },
  async setItemScope(uid, scope) { await act(() => rpc('set_item_scope', { p_uid: uid, p_scope: scope })); },
  canEdit(uid) {
    const s = get().snap;
    const it = s?.items.find(i => i.uid === uid);
    if (!s || !it) return null;
    if (it.scope === 'personal' && it.owner_id !== s.me) return `ของส่วนตัวของ ${nameOf(it.owner_id)} · ย้ายหรือแก้ไขไม่ได้`;
    if ((it.scope === 'house' || it.fixture_of) && !myPerms().edit) return 'ของส่วนกลาง · เจ้าของบ้านยังไม่ให้สิทธิ์จัดของส่วนกลาง';
    return null;
  },
  async saveLayout(saved, draft, colors) {
    const s = get().snap;
    if (!s) return 'error';
    const changes = layoutChanges(saved, draft, colors, Object.fromEntries(s.items.map(i => [i.uid, i.color])));
    if (!changes.length) return 'ok';
    try {
      await rpc('save_layout', { p_expected_version: useGame.getState().edit ? (editBase ?? s.house.layout_version) : s.house.layout_version, p_changes: changes });
      await refreshNow();
      return 'ok';
    } catch (e) {
      if (/layout_conflict/.test((e as Error).message)) {
        toast('มีคนในบ้านจัดห้องไปก่อนหน้านี้ โหลดห้องล่าสุดแล้ว ลองจัดอีกครั้งนะ', 'warn');
        await refreshNow();
        return 'conflict';
      }
      warn(e);
      return 'error';
    }
  },
  async payRent() {
    const u = unpaidShare();
    if (!u) { toast('ไม่มีค่าเช่าค้างจ่าย', 'info'); return; }
    const paid = await act(() => rpc<number>('pay_rent', { p_bill: u.bill.id, p_for_user: null, p_from: 'personal' }));
    if (paid) toast(`จ่ายค่าเช่า ${paid} เหรียญแล้ว ขอบคุณนะ`, 'good');
  },
  async moveHouse(level, layout) {
    const s = get().snap;
    if (!s) return;
    const known = new Set(s.items.filter(i => !i.fixture_of).map(i => i.uid));
    const proposal = layout.filter(p => known.has(p.uid)).map(p => ({ uid: p.uid, placed: true, floor: p.floor, pos: p.pos, q: p.q, parent: p.parent && known.has(p.parent) ? p.parent : null }));
    const r = await act(() => rpc<{ stored: number; cost: number }>('move_house', { p_level: level, p_pay_from: 'personal', p_layout: proposal }));
    if (r) toast(`ย้ายบ้านแล้ว!${r.stored ? ` (${r.stored} ชิ้นอยู่ในคลัง)` : ''}`, 'good');
  },
  async removeMember(userId) { await act(() => rpc('remove_member', { p_user: userId })); },
  async setBed(bedUid) { await act(() => rpc('set_bed', { p_bed: bedUid })); },
  async buyClothing(id) { return (await act(async () => { await rpc('buy_clothing', { p_item: id }); return true; })) ?? false; },
  async saveProfile(a: Appearance) { return (await act(async () => { await rpc('update_profile', { p_display_name: a.name, p_appearance: a }); return true; })) ?? false; },
  async setAutoPay(on) { await act(() => rpc('set_auto_pay', { p_on: on })); },
  focusStarted(id, task, planned) { void act(() => rpc('start_focus', { p_session: id, p_task: task, p_planned: planned }), false); },
  focusCancelled(id) { void act(() => rpc('cancel_focus', { p_session: id }), false); },
  async focusCompleted(id) { return act(() => rpc<number>('complete_focus', { p_session: id })); },
};

// ------------------------------------------------------------------ account
async function enter(s: Session) {
  session = s;
  const user = { id: s.user.id, email: s.user.email ?? '' };
  set({ user });
  const { data, error } = await sb().from('profiles').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) { set({ mode: 'guest' }); toast('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตอนนี้เล่นแบบออฟไลน์ไปก่อน', 'warn'); return; }
  if (!data) { set({ mode: 'needs-profile' }); useGame.getState().setPanel('account'); return; }
  await goOnline();
}

async function goOnline() {
  const user = get().user!;
  const guest = useGame.getState().save;
  // read the house first (without touching the guest save), then switch saves in one step
  await refreshNow(false);
  const snap = get().snap;
  if (!snap) { set({ mode: 'guest' }); toast('โหลดบ้านจากเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง', 'warn'); return; }
  const me = snap.members.find(m => m.user_id === user.id);
  // was offline (asleep in bed for the others): this visit starts by waking up there
  set({ wakeInBed: !!me && !me.online, mode: 'online', conn: 'connecting' });
  setNetBridge(bridge);
  await switchSave(accountRepository(user.id),
    now => ({ ...newSave(now, user.id), settings: guest.settings }),
    d => ({ ...projectSnapshot(snap, { ...d, player: { id: user.id } }, { online: m => memberOnline(m.user_id) }), transactions: mapTransactions(lastTx) }));
  subscribeHouse(snap.house.id);
  void loadChat();
  await beat(true);
  subscribeMe(user.id);
  startLoops();
  void refreshSocial();
  if (get().pendingCode) useGame.getState().setPanel('friends');
}

async function leave() {
  stopLoops();
  offlineBeacon();
  if (houseCh) void sb().removeChannel(houseCh);
  if (meCh) void sb().removeChannel(meCh);
  houseCh = meCh = null;
  houseChId = '';
  setNetBridge(null);
  session = null;
  if (get().mode === 'online') await switchSave(guestRepository(), now => newSave(now));
  set({ ...initial, mode: 'guest', conn: 'offline', pendingCode: get().pendingCode });
}

export async function signUp(email: string, password: string): Promise<string | null> {
  const { data, error } = await sb().auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('?')[0] } });
  if (error) return thaiAuth(error.message);
  if (!data.session) return 'สมัครแล้ว! เปิดอีเมลเพื่อยืนยัน แล้วกลับมาเข้าสู่ระบบ';
  return null;
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithPassword({ email, password });
  return error ? thaiAuth(error.message) : null;
}
export async function signOut() {
  await leave();
  await sb().auth.signOut();
}
export async function forgotPassword(email: string): Promise<string | null> {
  const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: location.href.split('?')[0] });
  return error ? thaiAuth(error.message) : null;
}
export async function setNewPassword(password: string): Promise<string | null> {
  const { error } = await sb().auth.updateUser({ password });
  if (error) return thaiAuth(error.message);
  set({ recovery: false });
  return null;
}
function thaiAuth(m: string): string {
  if (/invalid login credentials/i.test(m)) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  if (/already registered|already been registered/i.test(m)) return 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบ';
  if (/password should be at least|weak/i.test(m)) return 'รหัสผ่านสั้นไป (อย่างน้อย 6 ตัว)';
  if (/email.*invalid|invalid.*email/i.test(m)) return 'อีเมลไม่ถูกต้อง';
  if (/rate limit|too many/i.test(m)) return 'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่';
  if (/email not confirmed/i.test(m)) return 'ยังไม่ได้ยืนยันอีเมล เปิดลิงก์ในอีเมลก่อนนะ';
  return m;
}

/** First sign-in: pick a username. Optionally bring this device's guest progress along (once). */
export async function createProfile(username: string, bringGuest: boolean): Promise<string | null> {
  const guest = useGame.getState().save;
  try {
    await rpc('create_profile', { p_username: username, p_display_name: guest.character.name, p_appearance: guest.character });
    if (bringGuest) await importPayload(guest);
  } catch (e) {
    return (e as Error).message;
  }
  await goOnline();
  return null;
}
async function importPayload(g: SaveData) {
  const r = await rpc<{ coins: number; items: number; stored: number }>('import_local_save', {
    p_payload: { character: g.character, owned: g.wardrobe.owned, wallet: { coins: g.wallet.coins }, items: g.items.filter(i => !i.fixtureOf), layout: g.house.layout },
  });
  toast(`ย้ายข้อมูลเครื่องนี้เข้าบัญชีแล้ว: ${r.items} ชิ้น${r.coins ? ` · ${r.coins} เหรียญ` : ''}`, 'good');
}
/** Later sign-in on a device that still has a guest save (one time per account). */
export async function importGuestNow() {
  const res = await guestRepository().load().catch(() => ({ data: null }));
  if (!res.data) { toast('ไม่พบข้อมูลเกมในเครื่องนี้', 'info'); return; }
  try { await importPayload(res.data); await refreshNow(); } catch (e) { warn(e); }
}

export const usernameAvailable = async (u: string) => rpc<boolean>('username_available', { p_username: u }).catch(() => true);

// ------------------------------------------------------------------ friends / invites / house (UI calls)
export const api = {
  search: (q: string) => rpc<(Card & { is_friend: boolean; pending: string | null })[]>('search_users', { p_query: q }),
  sendRequest: (username: string) => run(() => rpc('send_friend_request', { p_username: username }), 'ส่งคำขอเป็นเพื่อนแล้ว'),
  respondRequest: (id: string, accept: boolean) => run(() => rpc('respond_friend_request', { p_id: id, p_accept: accept }), accept ? 'เป็นเพื่อนกันแล้ว 🎉' : 'ปฏิเสธแล้ว'),
  cancelRequest: (id: string) => run(() => rpc('cancel_friend_request', { p_id: id }), 'ยกเลิกคำขอแล้ว'),
  removeFriend: (id: string) => run(() => rpc('remove_friend', { p_user: id }), 'ลบเพื่อนแล้ว'),
  block: (id: string, on: boolean) => run(() => rpc('block_user', { p_user: id, p_block: on }), on ? 'บล็อกแล้ว' : 'เลิกบล็อกแล้ว'),
  mute: (id: string, on: boolean) => run(() => rpc('mute_user', { p_user: id, p_mute: on }), on ? 'ปิดเสียงแชทคนนี้แล้ว' : 'เปิดเสียงแชทแล้ว'),
  inviteFriend: (id: string) => run(() => rpc('invite_friend', { p_user: id }), 'ส่งคำเชิญเข้าบ้านแล้ว'),
  createCode: (hours: number) => run(() => rpc<{ id: string; code: string; expires_at: string }>('create_invite_code', { p_hours: hours })),
  cancelInvite: (id: string) => run(() => rpc('cancel_invitation', { p_id: id }), 'ยกเลิกคำเชิญแล้ว'),
  respondInvite: (id: string, accept: boolean) => run(async () => {
    const r = await rpc<string>('respond_invitation', { p_id: id, p_accept: accept });
    toast(r === 'joined' ? 'ย้ายเข้าบ้านแล้ว! 🏠' : r === 'waiting_owner' ? 'ส่งคำขอแล้ว รอเจ้าของบ้านอนุมัติ' : 'ปฏิเสธคำเชิญแล้ว', 'good');
    return r;
  }),
  redeem: (code: string) => run(async () => {
    const r = await rpc<string>('redeem_invite_code', { p_code: code.trim().toUpperCase() });
    set({ pendingCode: null });
    toast(r === 'joined' ? 'ย้ายเข้าบ้านแล้ว! 🏠' : 'ส่งคำขอแล้ว รอเจ้าของบ้านอนุมัติ', 'good');
    return r;
  }),
  cancelJoin: (id: string) => run(() => rpc('cancel_join_request', { p_id: id }), 'ยกเลิกคำขอแล้ว'),
  reviewJoin: (id: string, ok: boolean) => run(() => rpc('review_join_request', { p_id: id, p_approve: ok }), ok ? 'รับเข้าบ้านแล้ว' : 'ปฏิเสธแล้ว'),
  leaveHouse: () => run(() => rpc('leave_house'), 'ย้ายออกแล้ว กลับบ้านของตัวเอง'),
  removeMember: (id: string) => run(() => rpc('remove_member', { p_user: id }), 'ให้ย้ายออกแล้ว'),
  setPerms: (id: string, p: Partial<Perms>) => run(() => rpc('set_member_permissions', { p_user: id, p_perms: p })),
  setApproval: (on: boolean) => run(() => rpc('set_house_settings', { p_require_approval: on })),
  setSplit: (mode: 'equal' | 'percent' | 'fixed', split: Record<string, number>) => run(() => rpc('set_rent_split', { p_mode: mode, p_split: split }), 'ตั้งการแบ่งค่าเช่าแล้ว (มีผลบิลถัดไป)'),
  payRent: (billId: string, forUser: string | null, from: 'personal' | 'fund') => run(() => rpc<number>('pay_rent', { p_bill: billId, p_for_user: forUser, p_from: from }), 'จ่ายค่าเช่าแล้ว'),
  deposit: (amount: number, intent: string) => run(() => rpc('deposit_fund', { p_amount: amount, p_intent: intent }), `ใส่กองกลาง ${amount} เหรียญแล้ว`),
};
async function run<T>(fn: () => Promise<T>, ok?: string): Promise<T | null> {
  try {
    const r = await fn();
    if (ok) toast(ok, 'good');
    scheduleRefresh(0);
    scheduleSocial();
    return r;
  } catch (e) {
    warn(e);
    return null;
  }
}

// ------------------------------------------------------------------ boot
let booted = false;
export async function bootNet() {
  if (booted) return;
  booted = true;
  const code = new URLSearchParams(location.search).get('invite');
  if (code && /^[A-Za-z0-9]{6,12}$/.test(code)) set({ pendingCode: code.toUpperCase() });
  cfg = await loadNetConfig();
  if (!cfg || !hasNet()) { set({ mode: 'disabled', conn: 'offline' }); return; }
  set({ mode: 'guest', conn: 'offline' });
  let handled = '';
  sb().auth.onAuthStateChange((event, s) => {
    if (event === 'PASSWORD_RECOVERY') { set({ recovery: true }); useGame.getState().setPanel('account'); }
    if (event === 'TOKEN_REFRESHED' && s) { session = s; void sb().realtime.setAuth(s.access_token); return; }
    const id = s?.user.id ?? '';
    if (id === handled) { if (s) session = s; return; }
    handled = id;
    // defer: never call supabase from inside this callback (it holds the auth lock)
    setTimeout(() => { if (s) void enter(s); else void leave(); }, 0);
  });
  window.addEventListener('pagehide', offlineBeacon);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && get().mode === 'online') { void beat(); scheduleRefresh(0); }
  });
  window.addEventListener('online', () => { if (get().mode === 'online') { void beat(); scheduleRefresh(0); scheduleSocial(); } });
  if (code && get().mode !== 'online') useGame.getState().setPanel('account');
}
