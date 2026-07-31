// ÆON v5 — PCG-XSH-RR 64/32 (deterministic seeded RNG, LAW 2).
// Per-room seed; identical inputs → identical outputs server and client.

export class PCG32 {
  private state: bigint;
  private readonly inc: bigint;

  constructor(seed: bigint, stream: bigint = 0n) {
    this.state = 0n;
    this.inc = (stream << 1n) | 1n;
    this.step();
    this.state = (this.state + seed) & 0xffffffffffffffffn;
    this.step();
  }

  private step(): number {
    const oldState = this.state;
    this.state = (oldState * 6364136223846793005n + this.inc) & 0xffffffffffffffffn;
    const xorshifted = Number(((oldState >> 18n) ^ oldState) >> 27n) & 0xffffffff;
    const rot = Number(oldState >> 59n);
    return ((xorshifted >>> rot) | (xorshifted << (-rot & 31))) >>> 0;
  }

  /** Returns a uint32 in [0, 2^32). */
  nextUint32(): number {
    return this.step();
  }

  /** Returns a float in [0, 1). */
  nextFloat(): number {
    return this.step() / 0x100000000;
  }

  /** Returns an integer in [min, max] inclusive. */
  nextIntRange(min: number, max: number): number {
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }
}
