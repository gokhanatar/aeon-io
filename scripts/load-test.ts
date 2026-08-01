// ÆON v5 — Synthetic bot swarm load test. Opens N WebSocket connections
// ramping in over 5 seconds, each performing a real protocol handshake
// (CLIENT_HELLO → CLIENT_JOIN) then sending CLIENT_INPUT at 20Hz with a
// seeded random-walk cursor, matching the server's authoritative tick rate
// (shared/src/constants.ts TICK_HZ). Prints rolling 5s stats and a final
// summary. `ws` resolves via server/package.json per pnpm's strict
// node_modules layout (same technique as scripts/seed.ts).

import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { encode, MessageType } from '../shared/src/protocol.js';
import { PCG32 } from '../shared/src/rng.js';
import { ARENA_WIDTH, ARENA_HEIGHT } from '../shared/src/constants.js';
import type { Vec2 } from '../shared/src/types.js';

interface Args {
  conns: number;
  seconds: number;
  url: string;
}

function parseArgs(argv: readonly string[]): Args {
  let conns = 100;
  let seconds = 30;
  let url = 'ws://localhost:8787';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--conns' && argv[i + 1] !== undefined) {
      conns = Number(argv[i + 1]);
      i++;
    } else if (argv[i] === '--seconds' && argv[i + 1] !== undefined) {
      seconds = Number(argv[i + 1]);
      i++;
    } else if (argv[i] === '--url' && argv[i + 1] !== undefined) {
      url = argv[i + 1] as string;
      i++;
    }
  }
  return { conns, seconds, url };
}

async function loadWs(): Promise<typeof import('ws')> {
  const here = fileURLToPath(import.meta.url);
  const serverPkg = new URL('../server/package.json', `file://${here}`);
  const req = createRequire(serverPkg);
  const resolved = req.resolve('ws');
  const mod = (await import(resolved)) as { default: typeof import('ws') };
  return mod.default;
}

interface ConnStats {
  connected: boolean;
  errored: boolean;
  errorMessage: string | undefined;
  messagesReceived: number;
  bytesDown: number;
}

function guestToken(): string {
  return randomBytes(16).toString('hex');
}

function randomWalkCursor(rng: PCG32, prev: Vec2): Vec2 {
  const stepPx = 25;
  const x = prev.x + (rng.nextFloat() * 2 - 1) * stepPx;
  const y = prev.y + (rng.nextFloat() * 2 - 1) * stepPx;
  return {
    x: Math.min(Math.max(x, 0), ARENA_WIDTH),
    y: Math.min(Math.max(y, 0), ARENA_HEIGHT),
  };
}

async function main(): Promise<void> {
  const { conns, seconds, url } = parseArgs(process.argv.slice(2));
  process.stdout.write(`LOAD-TEST: ${conns} conns, ${seconds}s, target ${url}\n`);

  let WebSocket: typeof import('ws');
  try {
    WebSocket = await loadWs();
  } catch (e) {
    process.stderr.write(`LOAD-TEST: failed to load ws module: ${String(e)}\n`);
    process.exit(1);
    return;
  }

  const stats: ConnStats[] = Array.from({ length: conns }, () => ({
    connected: false,
    errored: false,
    errorMessage: undefined,
    messagesReceived: 0,
    bytesDown: 0,
  }));

  const rampMs = 5000;
  const rampStepMs = conns > 0 ? rampMs / conns : 0;
  const sockets: Array<InstanceType<typeof WebSocket> | undefined> = new Array(conns).fill(
    undefined,
  );
  const inputTimers: NodeJS.Timeout[] = [];

  let refusedCount = 0;

  let shuttingDown = false;

  function openConnection(index: number): void {
    const stat = stats[index] as ConnStats;
    let ws: InstanceType<typeof WebSocket>;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      stat.errored = true;
      stat.errorMessage = e instanceof Error ? e.message : String(e);
      return;
    }
    sockets[index] = ws;

    const rng = new PCG32(BigInt(index + 1) * 2654435761n);
    let cursor: Vec2 = { x: rng.nextFloat() * ARENA_WIDTH, y: rng.nextFloat() * ARENA_HEIGHT };
    let seq = 0;

    ws.on('open', () => {
      stat.connected = true;

      const hello = encode({
        type: MessageType.CLIENT_HELLO,
        protocolVersion: 0x05,
        clientBuildHash: 'loadtest',
        guestToken: guestToken(),
        locale: 'en-US',
      });
      ws.send(hello);

      const join = encode({
        type: MessageType.CLIENT_JOIN,
        cosmeticId: 1,
        preferredRegion: '',
      });
      ws.send(join);

      const timer = setInterval(() => {
        if (ws.readyState !== ws.OPEN) return;
        cursor = randomWalkCursor(rng, cursor);
        const input = encode({
          type: MessageType.CLIENT_INPUT,
          seq: seq++,
          cursor,
          buttons: rng.nextFloat() < 0.1 ? 1 : 0,
        });
        ws.send(input);
      }, 1000 / 20); // 20Hz, matches TICK_HZ
      inputTimers.push(timer);
    });

    ws.on('message', (data: Buffer) => {
      stat.messagesReceived++;
      stat.bytesDown += data.length;
    });

    ws.on('error', (err: Error) => {
      stat.errored = true;
      stat.errorMessage = err.message;
      if ('code' in err && (err as NodeJS.ErrnoException).code === 'ECONNREFUSED') {
        refusedCount++;
      }
    });

    ws.on('close', () => {
      stat.connected = false;
      // A 6-minute match ends by design; a soak run must keep offering load
      // afterwards rather than bleeding connections, so reopen unless the
      // run itself is finishing.
      if (!shuttingDown) {
        setTimeout(() => openConnection(index), 500);
      }
    });
  }

  for (let i = 0; i < conns; i++) {
    setTimeout(() => openConnection(i), Math.round(i * rampStepMs));
  }

  const startedAt = Date.now();
  let lastReportBytes = 0;
  let lastReportMsgs = 0;
  let lastReportAt = startedAt;

  const reportInterval = setInterval(() => {
    const now = Date.now();
    const totalBytes = stats.reduce((a, s) => a + s.bytesDown, 0);
    const totalMsgs = stats.reduce((a, s) => a + s.messagesReceived, 0);
    const windowS = (now - lastReportAt) / 1000;
    const deltaBytes = totalBytes - lastReportBytes;
    const deltaMsgs = totalMsgs - lastReportMsgs;
    const okConns = stats.filter((s) => s.connected).length;

    process.stdout.write(
      `  [+${((now - startedAt) / 1000).toFixed(0)}s] conns=${okConns}/${conns} ` +
        `msgs/s=${(deltaMsgs / windowS).toFixed(1)} KB/s=${(deltaBytes / 1024 / windowS).toFixed(1)}\n`,
    );

    lastReportBytes = totalBytes;
    lastReportMsgs = totalMsgs;
    lastReportAt = now;
  }, 5000);

  await new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000 + rampMs));

  clearInterval(reportInterval);
  for (const t of inputTimers) clearInterval(t);
  for (const s of sockets) {
    if (s !== undefined && s.readyState === s.OPEN) s.close();
  }

  const okConns = stats.filter((s) => s.connected || s.messagesReceived > 0).length;
  const errored = stats.filter((s) => s.errored).length;
  const totalBytes = stats.reduce((a, s) => a + s.bytesDown, 0);
  const totalMsgs = stats.reduce((a, s) => a + s.messagesReceived, 0);
  const durationS = seconds;
  const kbPerConn = okConns > 0 ? totalBytes / 1024 / okConns / durationS : 0;

  if (refusedCount >= conns) {
    process.stderr.write(
      'LOAD-TEST: server not running (ECONNREFUSED on all connections) — start the server first (pnpm --filter @aeon/server dev)\n',
    );
    process.exit(1);
    return;
  }

  shuttingDown = true;
  process.stdout.write('LOAD-TEST SUMMARY:\n');
  process.stdout.write(`  conns OK: ${okConns}/${conns}\n`);
  process.stdout.write(`  errors: ${errored}\n`);
  process.stdout.write(`  msgs/s (avg): ${(totalMsgs / durationS).toFixed(1)}\n`);
  process.stdout.write(`  KB/s down per conn (avg): ${kbPerConn.toFixed(2)}\n`);

  process.exit(errored === conns ? 1 : 0);
}

main().catch((e: unknown) => {
  process.stderr.write(`LOAD-TEST FAILED: ${e instanceof Error ? e.stack : String(e)}\n`);
  process.exit(1);
});
