// ÆON v5 — fast-check netcode properties: snapshot round-trip through the
// wire for arbitrary worlds; sequence monotonicity (I13/I14); every
// encoded snapshot respects the outbound cap (I11).
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { World } from '../src/world.js';
import { buildFull, buildDelta, ClientSnapshotState } from '../src/netcode/snapshot.js';
import { freshReconciliationStats, nextSnapshotSeq } from '../src/netcode/reconciliation.js';
import { encode, decode, MessageType } from '../../shared/src/protocol.js';
import { PlayerId } from '../../shared/src/types.js';
import { MAX_OUTBOUND_MSG_BYTES, ARENA_WIDTH, ARENA_HEIGHT } from '../../shared/src/constants.js';

const arbWorldSpec = fc.record({
  seed: fc.bigInt({ min: 1n, max: 2n ** 62n }),
  shardCount: fc.integer({ min: 1, max: 50 }),
  moteCount: fc.integer({ min: 0, max: 250 }),
  moveCount: fc.integer({ min: 0, max: 30 }),
});

function buildWorld(spec: { seed: bigint; shardCount: number; moteCount: number }): World {
  const world = new World(spec.seed);
  for (let i = 1; i <= spec.shardCount; i++) {
    const s = world.spawnShard(PlayerId(i), 1 + (i % 30));
    s.pos = {
      x: world.rng.nextFloat() * ARENA_WIDTH,
      y: world.rng.nextFloat() * ARENA_HEIGHT,
    };
    s.aether = world.rng.nextIntRange(0, 5000);
  }
  for (let i = 0; i < spec.moteCount; i++) world.spawnMote();
  return world;
}

describe('netcode properties (property)', () => {
  it('full snapshots for arbitrary worlds always fit the 2KB cap and round-trip', () => {
    fc.assert(
      fc.property(arbWorldSpec, (spec) => {
        const world = buildWorld(spec);
        const { msg } = buildFull(world, PlayerId(1), 1, 0);
        const bytes = encode(msg);
        if (bytes.length > MAX_OUTBOUND_MSG_BYTES) return false;
        const decoded = decode(bytes);
        if (!decoded.ok) return false;
        return (
          decoded.value.type === MessageType.SERVER_SNAPSHOT_FULL &&
          decoded.value.shards.length === msg.shards.length &&
          decoded.value.motes.length === msg.motes.length
        );
      }),
      { numRuns: 300 },
    );
  });

  it('deltas for arbitrary world mutations always fit the cap and round-trip', () => {
    fc.assert(
      fc.property(arbWorldSpec, (spec) => {
        const world = buildWorld(spec);
        const state = new ClientSnapshotState(0);
        const stats = freshReconciliationStats();
        const seq1 = nextSnapshotSeq(stats);
        const { view } = buildFull(world, PlayerId(1), seq1, 0);
        state.remember(seq1, view);
        state.onAck(seq1, stats.sentSeq, 1);

        // Arbitrary mutation burst driven by the seeded RNG (deterministic).
        for (let i = 0; i < spec.moveCount; i++) {
          const shard = world.shardByPlayer(PlayerId(1 + (i % spec.shardCount)));
          if (shard) {
            shard.pos = {
              x: world.rng.nextFloat() * ARENA_WIDTH,
              y: world.rng.nextFloat() * ARENA_HEIGHT,
            };
            shard.aether = world.rng.nextIntRange(0, 5000);
          }
        }
        const baseline = state.baseline;
        if (!baseline) return false;
        const seq2 = nextSnapshotSeq(stats);
        const { msg } = buildDelta(world, PlayerId(1), seq2, state.ackedSeq, 2, baseline);
        const bytes = encode(msg);
        if (bytes.length > MAX_OUTBOUND_MSG_BYTES) return false;
        const decoded = decode(bytes);
        return decoded.ok && decoded.value.type === MessageType.SERVER_SNAPSHOT_DELTA;
      }),
      { numRuns: 300 },
    );
  });

  it('snapshot sequence numbers are strictly monotonic per room (I14)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), (n) => {
        const stats = freshReconciliationStats();
        let prev = 0;
        for (let i = 0; i < n; i++) {
          const seq = nextSnapshotSeq(stats);
          if (seq <= prev) return false;
          prev = seq;
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
