/**
 * Economy balance. Every price / reward in the game is read from here
 * (furniture prices live in the catalog in ./furniture.ts) so balancing
 * never means hunting through UI code.
 */
export const ECONOMY = {
  startingCoins: 50,
  startingGems: 0,
  focusReward: {
    /** coins per full focus minute */
    perMinute: 1,
    /** sessions at least this long get the bonus below */
    longSessionMinutes: 50,
    longSessionBonusRate: 0.1,
    /** shorter custom sessions earn nothing (prevents 1-minute farming) */
    minMinutes: 5,
  },
  /** Rent is introduced in Phase 2; values kept here so balance lives in one place. */
  rent: {
    periodDays: 7,
    /** Missing rent never removes furniture or progress (see design notes). */
    graceDays: 7,
  },
} as const;

/** Coins for a completed focus session of `minutes` length. 25 -> 25, 50 -> 55. */
export function focusRewardCoins(minutes: number): number {
  const r = ECONOMY.focusReward;
  if (!Number.isFinite(minutes) || minutes < r.minMinutes) return 0;
  const base = Math.floor(minutes) * r.perMinute;
  const bonus = minutes >= r.longSessionMinutes ? Math.round(base * r.longSessionBonusRate) : 0;
  return base + bonus;
}
