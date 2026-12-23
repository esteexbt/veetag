// The message inside a picture: eight bytes, with enough repeated that it survives a
// scratch, a shadow or a thumb. This is a standard error-correcting code.
//
// Changing anything marked KEEP would make every picture already printed unreadable.

/** The picture is split into this many squares each way. */
export const GRID = 64; // KEEP
export const CELLS = GRID * GRID;
export const CODE_BYTES = 8; // KEEP
const CHECK = 24; // KEEP. Bits that tell a real code from noise.
const MEMORY = 6; // KEEP. How many bits before it each part depends on.
const STATES = 1 << MEMORY;
const TAPS = [0o133, 0o171, 0o165]; // KEEP
const STEPS = CODE_BYTES * 8 + CHECK + MEMORY;
/** How many parts the message is cut into. Each is spread over many squares. */
export const PARTS = STEPS * TAPS.length;

const odd = (n: number) => {
  let bits = 0;
  for (; n; n &= n - 1) bits++;
  return bits & 1;
};
/** What the encoder says for each state and bit: +1 or -1, three at a time. */
const says = Int8Array.from({ length: STATES * 2 * 3 }, (_, i) => {
  const [state, bit, tap] = [Math.floor(i / 6), Math.floor(i / 3) % 2, i % 3];
  return odd(((bit << MEMORY) | state) & TAPS[tap]) ? 1 : -1;
});

function checksum(bytes: Uint8Array): number {
  let sum = 0xb704ce; // CRC-24, the one OpenPGP uses.
  for (const byte of bytes) {
    sum ^= byte << 16;
    for (let i = 0; i < 8; i++) sum = sum & 0x800000 ? ((sum << 1) ^ 0x864cfb) & 0xffffff : sum << 1;
  }
  return sum;
}

// Which part of the message each square carries, and which way round. KEEP
export const partOf = new Uint16Array(CELLS);
export const wayOf = new Int8Array(CELLS);
{
  let seed = 0x5ee7a6;
  const roll = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Uint16Array.from({ length: CELLS }, (_, i) => i);
  for (let i = CELLS - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach((cell, i) => {
    partOf[cell] = i % PARTS;
  });
  for (let i = 0; i < CELLS; i++) wayOf[i] = roll() < 0.5 ? -1 : 1;
}

/** A code as the parts to hide: each one a push lighter or darker. */
export function toParts(code: Uint8Array): Int8Array {
  const sum = checksum(code);
  const bits = [...code].flatMap((byte) => Array.from({ length: 8 }, (_, i) => (byte >> (7 - i)) & 1));
  for (let i = CHECK - 1; i >= 0; i--) bits.push((sum >> i) & 1);
  for (let i = 0; i < MEMORY; i++) bits.push(0);
  const parts = new Int8Array(PARTS);
  let state = 0;
  bits.forEach((bit, i) => {
    for (let tap = 0; tap < 3; tap++) parts[i * 3 + tap] = says[state * 6 + bit * 3 + tap];
    state = ((bit << MEMORY) | state) >> 1;
  });
  return parts;
}

/** The likeliest message behind what the reader saw, and how well it fits. */
export function fromParts(seen: Float32Array): { code?: Uint8Array; fit: number } {
  let score = new Float32Array(STATES).fill(-1e9);
  score[0] = 0;
  const from = new Uint8Array(STEPS * STATES); // Which way each state was reached: old state's low bit.
  for (let i = 0; i < STEPS; i++) {
    const next = new Float32Array(STATES);
    for (let to = 0; to < STATES; to++) {
      const bit = to >> (MEMORY - 1);
      const base = (to << 1) & (STATES - 1);
      let best = -Infinity;
      for (let low = 0; low < 2; low++) {
        const at = (base | low) * 6 + bit * 3;
        const s =
          score[base | low] + says[at] * seen[i * 3] + says[at + 1] * seen[i * 3 + 1] + says[at + 2] * seen[i * 3 + 2];
        if (s > best) {
          best = s;
          from[i * STATES + to] = low;
        }
      }
      next[to] = best;
    }
    score = next;
  }
  const bits = new Uint8Array(STEPS);
  for (let i = STEPS - 1, state = 0; i >= 0; i--) {
    bits[i] = state >> (MEMORY - 1);
    state = ((state << 1) & (STATES - 1)) | from[i * STATES + state];
  }
  const code = new Uint8Array(CODE_BYTES);
  for (let i = 0; i < CODE_BYTES * 8; i++) code[i >> 3] |= bits[i] << (7 - (i & 7));
  let sum = 0;
  for (let i = 0; i < CHECK; i++) sum = (sum << 1) | bits[CODE_BYTES * 8 + i];
  return { code: sum === checksum(code) ? code : undefined, fit: score[0] };
}
