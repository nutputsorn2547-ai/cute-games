/**
 * Rent (pure, tested).
 *  - one bill per cycle (ECONOMY.rent.periodDays in-game days), visible `noticeDays` early
 *  - bills never stack: while one is unpaid no new bill is made, and a player who was
 *    away for weeks gets one bill, with the next cycle counted from their return
 *  - paying is idempotent per bill + member (transaction refId), so double clicks or
 *    two tabs can never charge twice
 *  - unpaid rent only shows "overdue" (and blocks moving house): furniture is never taken
 *  - every bill is split into shares per member, ready for shared homes (Phase 3)
 */
import { ECONOMY } from '../config/economy';
import { applyTransaction, EconomyError, type Transaction, type Wallet } from './economy';

export interface RentShare { userId: string; amount: number; paidAt: number | null }
export interface RentRecord {
  id: string;
  dueAt: number;
  amount: number;
  createdAt: number;
  status: 'unpaid' | 'paid';
  paidAt: number | null;
  shares: RentShare[];
}
export interface RentState {
  /** amount per cycle at the time of the last bill (house level can change it) */
  amount: number;
  periodDays: number;
  nextDueAt: number;
  records: RentRecord[];
}

export const RENT_HISTORY_LIMIT = 52;
const cfg = ECONOMY.rent;
export const periodMs = (r: Pick<RentState, 'periodDays'>) => r.periodDays * cfg.dayMs;

export function newRent(amount: number, now: number): RentState {
  return { amount, periodDays: cfg.periodDays, nextDueAt: now + cfg.periodDays * cfg.dayMs, records: [] };
}

/** Split an amount between members; the first members absorb the rounding remainder. */
export function splitShares(amount: number, userIds: string[]): RentShare[] {
  const ids = userIds.length ? userIds : ['?'];
  const base = Math.floor(amount / ids.length);
  let rest = amount - base * ids.length;
  return ids.map(userId => ({ userId, amount: base + (rest-- > 0 ? 1 : 0), paidAt: null }));
}

export const unpaidBill = (r: RentState) => r.records.find(b => b.status === 'unpaid') ?? null;

/** Make the next bill if it is time. Returns the bill made (or null). */
export function accrueRent(r: RentState, memberIds: string[], amount: number, now: number): { rent: RentState; created: RentRecord | null } {
  if (unpaidBill(r)) return { rent: r, created: null };
  if (now < r.nextDueAt - cfg.noticeDays * cfg.dayMs) return { rent: r, created: null };
  const dueAt = r.nextDueAt;
  const bill: RentRecord = {
    id: `rent-${dueAt}`, dueAt, amount, createdAt: now, status: 'unpaid', paidAt: null,
    shares: splitShares(amount, memberIds),
  };
  if (r.records.some(b => b.id === bill.id)) {
    // already billed for this date (e.g. another tab): just move on
    return { rent: { ...r, nextDueAt: Math.max(dueAt + periodMs(r), now + periodMs(r)) }, created: null };
  }
  // away for longer than a cycle: the next cycle starts from now, older cycles are forgiven
  const nextDueAt = Math.max(dueAt + periodMs(r), now + periodMs(r) - cfg.noticeDays * cfg.dayMs);
  return {
    rent: { ...r, amount, nextDueAt, records: [bill, ...r.records].slice(0, RENT_HISTORY_LIMIT) },
    created: bill,
  };
}

export interface PayResult { rent: RentState; wallet: Wallet; transactions: Transaction[]; paid: number }

/** Pay `userId`'s share of a bill from `wallet`. Throws EconomyError when coins are short. */
export function payRentShare(r: RentState, wallet: Wallet, log: Transaction[], billId: string, userId: string, now: number, txId: string): PayResult {
  const bill = r.records.find(b => b.id === billId);
  if (!bill) throw new EconomyError('ไม่พบบิลค่าเช่านี้');
  const share = bill.shares.find(s => s.userId === userId);
  if (!share) throw new EconomyError('ไม่มีส่วนแบ่งค่าเช่าของคุณในบิลนี้');
  if (share.paidAt != null) return { rent: r, wallet, transactions: log, paid: 0 };
  const res = applyTransaction(wallet, log, {
    id: txId, kind: 'rent', currency: 'coins', amount: -share.amount, refId: `${billId}:${userId}`,
    note: `ค่าเช่า (ครบกำหนด ${new Date(bill.dueAt).toLocaleDateString('th-TH')})`, at: now,
  });
  return { rent: markShare(r, billId, userId, now), wallet: res.wallet, transactions: res.log, paid: share.amount };
}

/** Mark a share as paid (also used for roommates whose payment is handled on their side). */
export function markShare(r: RentState, billId: string, userId: string, now: number): RentState {
  return {
    ...r,
    records: r.records.map(b => {
      if (b.id !== billId) return b;
      const shares = b.shares.map(s => (s.userId === userId && s.paidAt == null ? { ...s, paidAt: now } : s));
      const done = shares.every(s => s.paidAt != null);
      return { ...b, shares, status: done ? 'paid' : 'unpaid', paidAt: done ? now : null };
    }),
  };
}

export type RentStatus = { state: 'ok'; nextDueAt: number } | { state: 'due' | 'overdue'; bill: RentRecord; myShare: RentShare | null };

export function rentStatus(r: RentState, userId: string, now: number): RentStatus {
  const bill = unpaidBill(r);
  if (!bill) return { state: 'ok', nextDueAt: r.nextDueAt };
  const myShare = bill.shares.find(s => s.userId === userId) ?? null;
  return { state: now > bill.dueAt ? 'overdue' : 'due', bill, myShare };
}

/** Members joined/left: unpaid bills are re-split among the current members (paid shares kept). */
export function resplitUnpaid(r: RentState, memberIds: string[]): RentState {
  return {
    ...r,
    records: r.records.map(b => {
      if (b.status !== 'unpaid') return b;
      const paid = b.shares.filter(s => s.paidAt != null);
      const remaining = b.amount - paid.reduce((a, s) => a + s.amount, 0);
      const ids = memberIds.filter(id => !paid.some(p => p.userId === id));
      return { ...b, shares: [...paid, ...splitShares(remaining, ids)] };
    }),
  };
}
