// ÆON v5 — The single source of every tunable number (LAW 15).
// Changing a number here is the ONLY way to change game balance.

export const TICK_HZ = 20;
export const TICK_MS = 1000 / TICK_HZ; // 50ms

export const ARENA_WIDTH = 4000;
export const ARENA_HEIGHT = 4000;

export const MATCH_DURATION_MS = 6 * 60 * 1000; // 6 minutes
export const ROOM_MAX_PLAYERS = 50;
export const ROOM_MIN_PLAYERS_TO_START = 1; // bots fill the rest

export const INITIAL_MOTES = 200;
export const MOTES_PER_MINUTE = 60;
export const MOTE_DESPAWN_MS = 90_000;
export const MOTE_VALUE_MIN = 1;
export const MOTE_VALUE_MAX = 10;

// Tier thresholds (aether → tier):
export const TIER_THRESHOLDS = [0, 200, 600, 1200, 2100, 3500] as const;

// Tier-indexed properties:
export const SHARD_RADIUS_BY_TIER = [0, 12, 18, 26, 36, 48, 62] as const;
export const SHARD_SPEED_BY_TIER = [0, 220, 195, 170, 145, 120, 100] as const;
export const PULSE_CHARGE_MS_BY_TIER = [0, 3000, 3300, 3600, 3900, 4200, 4500] as const;
export const PULSE_MAX_RADIUS_BY_TIER = [0, 120, 180, 260, 360, 480, 620] as const;
export const PULSE_GROWTH_PX_PER_TICK_BY_TIER = [0, 12, 16, 22, 30, 40, 52] as const;
export const PULSE_LETHAL_TIER_BY_EMITTER_TIER = [0, 1, 2, 3, 4, 5, 6] as const;

export const RECONCILE_MAX_JUMP_PX = 24;
export const SNAPSHOT_HISTORY_TICKS = 60;
export const LAG_COMP_WINDOW_MS = 200;
export const LAG_COMP_WINDOW_HIGH_LATENCY_MS = 400;
export const HIGH_LATENCY_THRESHOLD_MS = 250;

export const SPAWN_PROTECTION_MS = 2000;
export const EMOTE_RATE_LIMIT_PER_30S = 5;

export const ECHO_ON_KILL = 1;
export const ECHO_ON_SURVIVE_MATCH = 5;
export const ECHO_TOP_3_BONUS = [3, 2, 1] as const; // 1st, 2nd, 3rd

// Cosmetic catalog mirror (id → tier index):
// 1-10 = FREE, 11-20 = EARNED, 21-30 = PREMIUM
export const COSMETIC_COUNT = 30;

export const PROTOCOL_VERSION = 0x05;

// ÆON v5 — additions below the foundational block. All remaining tunables
// referenced by the spec's prose live here so no magic number exists in code
// (decision logged in docs/decisions-log.md, D-003).

// Movement (semi-implicit Euler; terminal speed per tier above):
export const SHARD_ACCEL_PX_S2 = 900; // acceleration toward cursor
export const SHARD_FRICTION_PER_S = 3.2; // exponential velocity damping
export const ONBOARDING_ACCEL_MULTIPLIER = 1.1; // first 200ms feels 110% responsive
export const ONBOARDING_ACCEL_WINDOW_MS = 200;

// Waves:
export const WAVE_THICKNESS_PX = 6; // ring hit-test annulus half-width

// Debris & Echo:
export const DEBRIS_DESPAWN_MS = 30_000;
export const DEBRIS_MIN_PIECES = 1;
export const DEBRIS_MAX_PIECES = 12;
export const DEBRIS_SCATTER_SPEED_PX_S = 140;
export const DEBRIS_SCATTER_DECAY_MS = 1000;
export const ECHO_DESPAWN_MS = 30_000;

// Protocol size caps (enforced at decode — LAW 8, LAW 11):
export const MAX_INBOUND_MSG_BYTES = 1024;
export const MAX_OUTBOUND_MSG_BYTES = 2048;
export const CLIENT_INPUT_MSG_BYTES = 15;

// Area-of-interest culling (keeps every outbound message under the 2 KB cap;
// farthest low-priority entities are trimmed first — decision D-004):
export const AOI_RADIUS_PX = 1200;
export const AOI_MAX_SHARDS = 20;
export const AOI_MAX_WAVES = 12;
export const AOI_MAX_MOTES = 48;
export const AOI_MAX_DEBRIS = 20;
export const AOI_MAX_ECHOES = 10;

// Netcode:
export const INPUT_RATE_HZ = 60;
export const SNAPSHOT_FALLBACK_HZ = 10; // clients above 400ms RTT
export const SNAPSHOT_FULL_RESEND_MS = 100; // unacked delta → full snapshot
export const OUT_OF_ORDER_WINDOW_MS = 100;
export const RECONNECT_GRACE_MS = 10_000;
export const RECONNECT_MAX_MS = 60_000;

// Rate limiting (token buckets — STRIDE D):
export const CONN_BUCKET_CAPACITY = 10; // connection attempts per IP
export const CONN_BUCKET_REFILL_PER_S = 2;
export const MSG_BUCKET_CAPACITY = 120; // messages per connection
export const MSG_BUCKET_REFILL_PER_S = 80;
export const CRASH_INGEST_PER_MIN = 10;
export const CRASH_INGEST_MAX_BYTES = 4096;
export const CRASH_BREAKER_ERRORS = 100;
export const CRASH_BREAKER_WINDOW_MS = 60_000;
export const CRASH_BREAKER_OPEN_MS = 60_000;

// Bots:
export const BOT_FILL_THRESHOLD = 8; // fill with bots below this many humans

// Quests (daily, reset 00:00 UTC):
export const QUEST_SURVIVE_T4_MATCHES = 5;
export const QUEST_SURVIVE_T4_REWARD = 50;
export const QUEST_PULSE_HITS_T3 = 10;
export const QUEST_PULSE_HITS_REWARD = 50;
export const QUEST_WIN_REWARD = 100;
export const QUEST_DAILY_ECHO_CAP = 200;

// Match flow:
export const COUNTDOWN_SECONDS = 3;
export const MATCH_END_LINGER_MS = 8000; // recap window before room archive

// Economy ceiling used by the live currency gauge (I18):
export const ECHO_MAX_PER_MATCH_TOTAL = 305;

// Retention (docs/privacy.md):
export const LOG_RETENTION_DAYS = 30;
export const MATCH_RETENTION_DAYS_DEFAULT = 7;
export const MATCH_RETENTION_DAYS_TOP100 = 90;
export const DELETE_ME_DEADLINE_HOURS = 24;

// Client render:
export const CLIENT_INTERP_DELAY_MS = 100; // 2 ticks of buffer
export const PARTICLE_BUDGET = 200;
export const SHAKE_MAX_PX = 4;
export const SHAKE_MAX_MS = 180;
export const HIT_STOP_MS = 30;
export const DEATH_CINEMATIC_MS = 380;
export const VICTORY_CINEMATIC_MAX_MS = 4000;
export const CAMERA_LEAD_MS = 80;
export const CHROMATIC_ABERRATION_MS = 80;
export const CLIP_BUFFER_SECONDS = 6;
export const AUTO_DEGRADE_FRAME_MS = 20;
export const AUTO_DEGRADE_SUSTAIN_MS = 5000;

// Friend codes:
export const FRIEND_CODE_LENGTH = 6;

// Emotes:
export const EMOTE_COUNT = 12;
