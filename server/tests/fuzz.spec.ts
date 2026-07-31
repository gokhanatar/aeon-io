// ÆON v5 — In-suite short fuzz (LAYER 7 CI form): 5 seconds of random +
// malformed + mutated frames into the decoder. Zero crashes, zero hangs.
import { describe, it, expect } from 'vitest';
import { decode, encode, MessageType } from '../../shared/src/protocol.js';
import { PCG32 } from '../../shared/src/rng.js';
import { PROTOCOL_VERSION } from '../../shared/src/constants.js';

describe('protocol fuzz (5-second CI sample)', () => {
  it('survives random, header-valid, and mutated frames without crash or hang', () => {
    const rng = new PCG32(0xfeedn);
    const deadline = performance.now() + 5000;
    let iterations = 0;
    let hangs = 0;

    const validSamples = [
      encode({ type: MessageType.CLIENT_INPUT, seq: 1, cursor: { x: 1, y: 2 }, buttons: 1 }),
      encode({ type: MessageType.CLIENT_PING, clientTimestamp: 123456 }),
      encode({
        type: MessageType.SERVER_SNAPSHOT_DELTA,
        snapshotSeq: 10,
        baseSeqAck: 9,
        tickStartUTC: 1000,
        shards: [{ entityId: 1, pos: { x: 1, y: 2 } }],
        motes: [{ entityId: 2, value: 3 }],
        waves: [],
        debris: [],
        echoes: [],
      }),
    ];

    while (performance.now() < deadline) {
      iterations += 1;
      const mode = rng.nextIntRange(0, 2);
      let bytes: Uint8Array;
      if (mode === 0) {
        // Fully random frame.
        const len = rng.nextIntRange(0, 300);
        bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = rng.nextUint32() & 0xff;
      } else if (mode === 1) {
        // Valid header + random body.
        const len = rng.nextIntRange(2, 200);
        bytes = new Uint8Array(len);
        bytes[0] = PROTOCOL_VERSION;
        bytes[1] = 0x10 + rng.nextIntRange(0, 0x19);
        for (let i = 2; i < len; i++) bytes[i] = rng.nextUint32() & 0xff;
      } else {
        // Mutation of a valid message: bit flips, truncation, extension.
        const base = validSamples[rng.nextIntRange(0, validSamples.length - 1)] as Uint8Array;
        const op = rng.nextIntRange(0, 2);
        if (op === 0) {
          bytes = base.slice();
          const idx = rng.nextIntRange(0, bytes.length - 1);
          bytes[idx] = (bytes[idx] as number) ^ (1 << rng.nextIntRange(0, 7));
        } else if (op === 1) {
          bytes = base.slice(0, rng.nextIntRange(0, base.length));
        } else {
          const extra = rng.nextIntRange(1, 32);
          bytes = new Uint8Array(base.length + extra);
          bytes.set(base);
          for (let i = base.length; i < bytes.length; i++) bytes[i] = rng.nextUint32() & 0xff;
        }
      }

      const started = performance.now();
      const result = decode(bytes); // must never throw (LAW 14)
      const took = performance.now() - started;
      if (took > 100) hangs += 1;
      expect(typeof result.ok).toBe('boolean');
    }

    expect(iterations).toBeGreaterThan(1000);
    expect(hangs).toBe(0);
  }, 20_000);
});
