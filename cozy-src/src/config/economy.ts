/**
 * Economy balance. Every price / reward in the game is read from here
 * (furniture prices live in the catalog in ./furniture.ts) so balancing
 * never means hunting through UI code.
 */
export const ECONOMY = {
  startingCoins: 200,
  startingGems: 0,
  focusReward: {
    /** coins per full focus minute */
    perMinute: 3,
    /** sessions at least this long get the bonus below */
    longSessionMinutes: 50,
    longSessionBonusRate: 0.2,
    /** shorter custom sessions earn nothing (prevents 1-minute farming) */
    minMinutes: 5,
  },
  /**
   * Rent. The amount per house lives in config/houses.ts. Missing rent NEVER removes
   * furniture or progress: an unpaid bill only shows "overdue" and blocks moving house.
   * A player who was away for weeks gets at most ONE bill (bills don't stack up).
   */
  rent: {
    /** one rent cycle, in in-game days */
    periodDays: 7,
    /** length of one in-game day (1 real day) */
    dayMs: 24 * 60 * 60 * 1000,
    /** the bill appears this many in-game days before it is due so it can be paid early */
    noticeDays: 1,
  },
} as const;

/** Coins for a completed focus session of `minutes` length. 25 -> 75, 50 -> 180. */
export function focusRewardCoins(minutes: number): number {
  const r = ECONOMY.focusReward;
  if (!Number.isFinite(minutes) || minutes < r.minMinutes) return 0;
  const base = Math.floor(minutes) * r.perMinute;
  const bonus = minutes >= r.longSessionMinutes ? Math.round(base * r.longSessionBonusRate) : 0;
  return base + bonus;
}
