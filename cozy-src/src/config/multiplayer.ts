/**
 * Multiplayer tuning. `server` values are copied into the database (game_config) by
 * `npm run gen:config`, so the server enforces exactly what the client shows.
 */
export const MULTIPLAYER = {
  server: {
    /** a member counts as online while their last heartbeat is newer than this */
    presence_timeout_sec: 45,
    /** chat: at most `max` messages per `window_sec` per player */
    chat_rate: { max: 5, window_sec: 15 },
    chat_max_len: 200,
    /** the same text again within this many seconds is spam */
    chat_repeat_sec: 30,
    /** invite codes/links expire after this many hours (owner can choose 1..max) */
    invite_hours: { default: 24, max: 168 },
    /** direct invites to a friend expire after this many hours */
    direct_invite_hours: 72,
    /** a player lives in one house at a time */
    single_house: true,
    /** first sign-in may bring the guest save along once; coins are capped (the guest save is not verifiable) */
    import_coin_cap: 2000,
    import_item_cap: 60,
    /** friend requests a player may have pending at once (anti-spam) */
    max_pending_requests: 30,
  },
  /** words masked with *** in chat (server-side; extend freely) */
  chatFilter: ['fuck', 'shit', 'bitch', 'asshole', 'dick', 'เหี้ย', 'ควย', 'ไอ้สัส', 'เย็ด', 'ไอ้สัตว์', 'ส้นตีน'],
  /** how often the client sends its own heartbeat (must be well below presence_timeout_sec) */
  heartbeatSec: 15,
  /** character state broadcasts per second while moving (positions never go through the database) */
  sendHz: 6,
  /** idle keep-alive broadcast interval */
  idleSendSec: 2,
  /** remote characters are drawn this far in the past to interpolate between snapshots */
  interpDelayMs: 220,
  /** emotes per window (client-side throttle; they are only cosmetic) */
  emoteCooldownMs: 1500,
} as const;
