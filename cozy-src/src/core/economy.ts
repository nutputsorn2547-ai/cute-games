/**
 * Wallet + transaction log. Pure functions; every change goes through
 * `applyTransaction`, which refuses duplicates (same refId + kind) so a reward
 * can never be paid twice, and refuses to go below zero.
 * In Phase 3 the same rules run server-side (Supabase RPC); this module stays
 * the offline/local implementation and the client-side preview.
 */
export type Currency = 'coins' | 'gems';
export type TxKind = 'focus_reward' | 'starting_bonus' | 'achievement' | 'purchase' | 'sale' | 'rent' | 'adjustment';

export interface Wallet {
  coins: number;
  gems: number;
}

export interface Transaction {
  id: string;
  kind: TxKind;
  currency: Currency;
  /** positive = earn, negative = spend */
  amount: number;
  balanceAfter: number;
  /** idempotency key, e.g. the focus session id */
  refId: string;
  note: string;
  at: number;
}

export class EconomyError extends Error {}

export const TX_LOG_LIMIT = 300;

export function hasTransaction(log: Transaction[], kind: TxKind, refId: string): boolean {
  return log.some(t => t.kind === kind && t.refId === refId);
}

export function applyTransaction(
  wallet: Wallet,
  log: Transaction[],
  tx: { kind: TxKind; currency: Currency; amount: number; refId: string; note: string; id: string; at: number },
): { wallet: Wallet; log: Transaction[]; applied: boolean } {
  if (!Number.isInteger(tx.amount)) throw new EconomyError('จำนวนเงินต้องเป็นจำนวนเต็ม');
  if (hasTransaction(log, tx.kind, tx.refId)) return { wallet, log, applied: false };
  const next = wallet[tx.currency] + tx.amount;
  if (next < 0) throw new EconomyError(tx.currency === 'coins' ? 'เหรียญไม่พอ' : 'เพชรไม่พอ');
  const w = { ...wallet, [tx.currency]: next };
  const entry: Transaction = { ...tx, balanceAfter: next };
  const nextLog = [entry, ...log].slice(0, TX_LOG_LIMIT);
  return { wallet: w, log: nextLog, applied: true };
}

/** Recompute nothing, just sanity-check stored numbers. */
export function sanitizeWallet(raw: unknown, fallback: Wallet): Wallet {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Partial<Wallet>;
  const ok = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
  return { coins: ok(r.coins) ? (r.coins as number) : fallback.coins, gems: ok(r.gems) ? (r.gems as number) : fallback.gems };
}
