// ÆON v5 — Prometheus metrics (LAW 9). The telemetry catalog: tick
// histogram, players, ws errors, cheat rejections, currency in/out,
// invariant violations, clips, crashes, region + RTT-tier breakdowns.

import { Registry, Histogram, Counter, Gauge, collectDefaultMetrics } from 'prom-client';

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const tickDuration = new Histogram({
  name: 'aeon_tick_duration_seconds',
  help: 'Server tick duration',
  buckets: [0.0005, 0.001, 0.002, 0.004, 0.008, 0.016, 0.05],
  registers: [registry],
});

export const tickPanics = new Counter({
  name: 'aeon_tick_panic_total',
  help: 'Tick bodies that threw and were contained at the room boundary',
  registers: [registry],
});

export const activePlayers = new Gauge({
  name: 'aeon_players',
  help: 'Connected human players',
  registers: [registry],
});

export const activeRooms = new Gauge({
  name: 'aeon_rooms',
  help: 'Live rooms',
  registers: [registry],
});

export const playersByRegion = new Gauge({
  name: 'aeon_players_by_region',
  help: 'Connected players by detected region',
  labelNames: ['region'],
  registers: [registry],
});

export const wsErrors = new Counter({
  name: 'aeon_ws_errors_total',
  help: 'WebSocket errors',
  registers: [registry],
});

export const anticheatRejections = new Counter({
  name: 'aeon_anticheat_rejections_total',
  help: 'Inputs rejected by the validator',
  labelNames: ['violated'],
  registers: [registry],
});

export const anticheatActionsByRegion = new Counter({
  name: 'aeon_anticheat_actions_by_region',
  help: 'Anti-cheat actions by region (fairness re-audit signal)',
  labelNames: ['region'],
  registers: [registry],
});

export const currencyIn = new Counter({
  name: 'aeon_currency_in_total',
  help: 'ECHO issued',
  labelNames: ['reason'],
  registers: [registry],
});

export const currencyOut = new Counter({
  name: 'aeon_currency_out_total',
  help: 'ECHO burned via cosmetic purchases',
  registers: [registry],
});

export const invariantViolations = new Counter({
  name: 'aeon_invariant_violations_total',
  help: 'Sampled invariant violations (any nonzero rate alerts)',
  labelNames: ['id'],
  registers: [registry],
});

export const clipsDetected = new Counter({
  name: 'aeon_clips_detected_total',
  help: 'Clip-worthy moments detected',
  labelNames: ['kind'],
  registers: [registry],
});

export const crashesReported = new Counter({
  name: 'aeon_crashes_reported_total',
  help: 'Client crash reports ingested',
  labelNames: ['kind'],
  registers: [registry],
});

export const clientRtt = new Histogram({
  name: 'aeon_client_rtt_seconds',
  help: 'Client RTT from ping/pong',
  labelNames: ['region'],
  buckets: [0.02, 0.05, 0.08, 0.15, 0.25, 0.4, 1],
  registers: [registry],
});

export const matchOutcomeByRttTier = new Counter({
  name: 'aeon_match_outcome_by_rtt_tier',
  help: 'Match wins by RTT tier (verifies no tier statistically loses)',
  labelNames: ['tier', 'outcome'],
  registers: [registry],
});

export const matchmakerFillSeconds = new Histogram({
  name: 'aeon_matchmaker_fill_seconds_by_region',
  help: 'Time from join request to room entry',
  labelNames: ['region'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

export const onboardingEvents = new Counter({
  name: 'aeon_onboarding_events_total',
  help: 'Onboarding funnel events (first mote, first pulse, return)',
  labelNames: ['event'],
  registers: [registry],
});

export const snapshotBytes = new Histogram({
  name: 'aeon_snapshot_bytes',
  help: 'Encoded snapshot sizes (budget: p50≤250, p99≤800)',
  buckets: [100, 250, 400, 800, 1200, 2048],
  registers: [registry],
});
