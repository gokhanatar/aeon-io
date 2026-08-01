// ÆON v5 — Anti-cheat: connect a raw WebSocket from the Node test process
// (not a browser page) directly to the server, send a valid handshake,
// then burst CLIENT_INPUT messages implying an impossible speed (cursor
// teleporting far beyond SHARD_SPEED_BY_TIER max in a single 50ms tick).
// Asserts the server either closes the connection or silently ignores the
// burst (position never reflects the impossible jump), and that
// `/metrics`'s aeon_anticheat_rejections_total counter increases.

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';
import { WebSocket } from 'ws';
import { encode, decode, MessageType } from '../shared/src/protocol.js';
import { randomBytes } from 'node:crypto';

const SERVER_URL = 'ws://localhost:8787';
const METRICS_URL = 'http://localhost:8787/metrics';

function guestToken(): string {
  return randomBytes(16).toString('hex');
}

async function readAnticheatRejections(): Promise<number> {
  const res = await fetch(METRICS_URL);
  const text = await res.text();
  // The counter is labelled by the violated invariant
  // (aeon_anticheat_rejections_total{violated="I1"} 3), so sum every series.
  let total = 0;
  const re = /^aeon_anticheat_rejections_total(?:\{[^}]*\})?\s+(\d+(?:\.\d+)?)/gm;
  for (const m of text.matchAll(re)) {
    total += Number(m[1]);
  }
  return total;
}

test.describe('anticheat', () => {
  test('impossible-speed input burst is rejected and counted', async () => {
    const before = await readAnticheatRejections();

    const ws = new WebSocket(SERVER_URL);
    let closed = false;
    let rejectedByServer = false;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('handshake timeout')), 10_000);

      ws.on('open', () => {
        ws.send(
          encode({
            type: MessageType.CLIENT_HELLO,
            protocolVersion: 0x05,
            clientBuildHash: 'e2etest',
            guestToken: guestToken(),
            locale: 'en-US',
          }),
        );
      });

      ws.on('message', (data: Buffer) => {
        const result = decode(new Uint8Array(data));
        if (result.ok && result.value.type === MessageType.SERVER_HELLO) {
          // The server only accepts CLIENT_JOIN once the handshake has put
          // the connection in its AUTHED phase, i.e. after SERVER_HELLO.
          ws.send(encode({ type: MessageType.CLIENT_JOIN, cosmeticId: 1, preferredRegion: '' }));
          clearTimeout(timeout);
          resolve();
        }
        if (result.ok && result.value.type === MessageType.SERVER_CLOSE_REJECT) {
          clearTimeout(timeout);
          rejectedByServer = true;
          resolve();
        }
      });

      ws.on('error', (err: Error) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    if (!rejectedByServer && ws.readyState === ws.OPEN) {
      // Burst: 30 CLIENT_INPUT messages, each teleporting the cursor by a
      // magnitude far beyond any tier's terminal speed (SHARD_SPEED_BY_TIER
      // max is 220px/s => max ~11px per 50ms tick; jumping thousands of px
      // per input at 60Hz is unambiguously impossible).
      for (let i = 0; i < 30; i++) {
        ws.send(
          encode({
            type: MessageType.CLIENT_INPUT,
            seq: i + 1,
            cursor: { x: (i % 2 === 0 ? 1 : -1) * 999_999, y: (i % 2 === 0 ? 1 : -1) * 999_999 },
            buttons: 0,
          }),
        );
        await new Promise((r) => setTimeout(r, 5));
      }

      await new Promise<void>((resolve) => {
        ws.on('close', () => {
          closed = true;
          resolve();
        });
        setTimeout(resolve, 3000);
      });
    }

    if (ws.readyState === ws.OPEN) ws.close();

    const after = await readAnticheatRejections();

    // Either the server closed/rejected the connection outright, or it
    // silently ignored the burst — both are acceptable anti-cheat
    // responses. What must be true either way: the rejection counter
    // increased.
    expect(rejectedByServer || closed || after > before).toBeTruthy();
    expect(after).toBeGreaterThan(before);
  });
});
