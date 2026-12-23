// A code hidden inside a picture. Nothing is stamped on top: the picture gets a little
// lighter and darker in thousands of small places, too faint to notice, and the reader
// knows where to look. A phone's own camera app can't see it. Veetag's scanner can.
//
// The picture is split into 64 by 64 squares. Each part of the message is spread over
// many squares all over the picture, so a thumb, a scratch or a shadow can't remove it.
//
// Changing anything marked KEEP would make every picture already printed unreadable.

const GRID = 64; // KEEP
const CELLS = GRID * GRID;
export const CODE_BYTES = 8; // KEEP
const CHECK = 24; // KEEP. Bits that tell a real code from noise.
const MEMORY = 6; // KEEP. The rest of this block is a standard error-correcting code.
const STATES = 1 << MEMORY;
const TAPS = [0o133, 0o171, 0o165]; // KEEP
const STEPS = CODE_BYTES * 8 + CHECK + MEMORY;
const PARTS = STEPS * TAPS.length;

/** How much of the picture's edge has no code in it, as a share of the rest. */
const RIM = 0.02; // KEEP
/** How round the corners are, as a share of the whole thing. The reader works from the sides, so this can change. */
const ROUND = 0.1;

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type Point = [x: number, y: number];

const odd = (n: number) => { let bits = 0; for (; n; n &= n - 1) bits++; return bits & 1; };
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
const partOf = new Uint16Array(CELLS);
const wayOf = new Int8Array(CELLS);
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
  order.forEach((cell, i) => { partOf[cell] = i % PARTS; });
  for (let i = 0; i < CELLS; i++) wayOf[i] = roll() < 0.5 ? -1 : 1;
}

function toParts(code: Uint8Array): Int8Array {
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
function fromParts(seen: Float32Array): { code?: Uint8Array; fit: number } {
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
        const s = score[base | low] + says[at] * seen[i * 3] + says[at + 1] * seen[i * 3 + 1] + says[at + 2] * seen[i * 3 + 2];
        if (s > best) { best = s; from[i * STATES + to] = low; }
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

const bell = (width: number) => {
  const reach = Math.ceil(width * 3);
  const all = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * width * width)));
  const sum = all.reduce((a, b) => a + b);
  return all.map((v) => v / sum);
};
const near = bell(1.6);
const wide = bell(2.5);
const turn = (i: number) => (i < 0 ? -i : i >= GRID ? 2 * GRID - 2 - i : i);
const middle = new Float32Array(CELLS);
function blur(from: Float32Array, weights: number[], to: Float32Array) {
  const reach = weights.length >> 1;
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += weights[k + reach] * from[y * GRID + turn(x + k)];
      middle[y * GRID + x] = sum;
    }
  for (let x = 0; x < GRID; x++)
    for (let y = 0; y < GRID; y++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += weights[k + reach] * middle[turn(y + k) * GRID + x];
      to[y * GRID + x] = sum;
    }
}

const smooth = new Float32Array(CELLS);
const fine = new Float32Array(CELLS);
const power = new Float32Array(CELLS);
const worth = new Float32Array(CELLS); // How much a change to each square would still be heard.
/**
 * What the reader listens to: how each square differs from the ones round it, measured
 * against how busy that corner of the picture is. Light, shade and colour drop out.
 */
function listen(light: Float32Array): Float32Array {
  blur(light, near, smooth);
  for (let i = 0; i < CELLS; i++) { fine[i] = light[i] - smooth[i]; power[i] = fine[i] * fine[i]; }
  blur(power, wide, smooth);
  const seen = new Float32Array(PARTS);
  for (let i = 0; i < CELLS; i++) {
    const gain = 1 / (Math.sqrt(smooth[i]) + 2.2);
    const heard = fine[i] * gain;
    worth[i] = Math.abs(heard) < 2.2 ? gain : gain / 8;
    seen[partOf[i]] += Math.max(-2.2, Math.min(2.2, heard)) * wayOf[i];
  }
  return seen;
}

const lightAt = (data: Uint8ClampedArray, i: number) => data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;

const PUSH = 2;
const FINE = 4; // Points checked along each side of a square.
const ACROSS = GRID * FINE;
/** Where a point between squares takes its share from: a soft step, so no edges show. */
const share = Array.from({ length: ACROSS }, (_, i) => blend((i + 0.5) / FINE - 0.5));
function blend(at: number): [first: number, second: number, mix: number] {
  const whole = Math.floor(at);
  const t = at - whole;
  return [Math.max(0, whole), Math.min(GRID - 1, whole + 1), t * t * (3 - 2 * t)];
}

/**
 * Finds the smallest changes that carry the code. It knows the picture, so where the
 * picture already leans the right way it changes nothing. `loud` is how clearly the
 * reader must hear every part, and `most` the biggest change. `picture` must be square.
 */
function hide(picture: Pixels, code: Uint8Array, loud: number, most: number): Float32Array {
  const parts = toParts(code);
  const { width, data } = picture;
  const light = new Float32Array(ACROSS * ACROSS);
  for (let y = 0; y < ACROSS; y++)
    for (let x = 0; x < ACROSS; x++) {
      const [x0, x1] = [Math.floor((x * width) / ACROSS), Math.max(Math.floor((x * width) / ACROSS) + 1, Math.floor(((x + 1) * width) / ACROSS))];
      const [y0, y1] = [Math.floor((y * width) / ACROSS), Math.max(Math.floor((y * width) / ACROSS) + 1, Math.floor(((y + 1) * width) / ACROSS))];
      let sum = 0;
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) sum += lightAt(data, (v * width + u) * 4);
      light[y * ACROSS + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  // Busy places can take bigger changes before anyone sees them.
  const cells = new Float32Array(CELLS);
  for (let i = 0; i < light.length; i++) cells[Math.floor(i / ACROSS / FINE) * GRID + Math.floor((i % ACROSS) / FINE)] += light[i] / (FINE * FINE);
  const soft = new Float32Array(CELLS);
  blur(cells, near, soft);
  const room = cells.map((v, i) => (v - soft[i]) ** 2);
  blur(room, near, room);
  for (let i = 0; i < CELLS; i++) room[i] = 0.55 + Math.min(1.2, Math.sqrt(room[i]) / 14);

  const shades = new Float32Array(CELLS);
  for (let round = 0; round < 60; round++) {
    cells.fill(0);
    for (let y = 0; y < ACROSS; y++) {
      const [r0, r1, r] = share[y];
      for (let x = 0; x < ACROSS; x++) {
        const [c0, c1, c] = share[x];
        const top = shades[r0 * GRID + c0] * (1 - c) + shades[r0 * GRID + c1] * c;
        const low = shades[r1 * GRID + c0] * (1 - c) + shades[r1 * GRID + c1] * c;
        const v = light[y * ACROSS + x] + top * (1 - r) + low * r;
        cells[(y >> 2) * GRID + (x >> 2)] += (v < 0 ? 0 : v > 255 ? 255 : v) / (FINE * FINE);
      }
    }
    const heard = listen(cells);
    let worst = 0;
    const lack = heard.map((v, i) => { const short = Math.max(0, loud - v * parts[i]); worst = Math.max(worst, short); return short * parts[i]; });
    if (worst < 0.3) break;
    for (let i = 0; i < CELLS; i++) {
      const limit = most * room[i];
      shades[i] = Math.max(-limit, Math.min(limit, shades[i] + lack[partOf[i]] * wayOf[i] * room[i] * room[i] * worth[i] * PUSH));
    }
  }
  return shades;
}

/** Puts the changes into a square picture of any size. */
function apply(picture: Pixels, shades: Float32Array) {
  const { width, data } = picture;
  const at = Array.from({ length: width }, (_, i) => blend(((i + 0.5) / width) * GRID - 0.5));
  for (let y = 0; y < width; y++) {
    const [r0, r1, r] = at[y];
    for (let x = 0; x < width; x++) {
      const [c0, c1, c] = at[x];
      const top = shades[r0 * GRID + c0] * (1 - c) + shades[r0 * GRID + c1] * c;
      const low = shades[r1 * GRID + c0] * (1 - c) + shades[r1 * GRID + c1] * c;
      const v = top * (1 - r) + low * r;
      const i = (y * width + x) * 4;
      data[i] += v; data[i + 1] += v; data[i + 2] += v;
    }
  }
}

// Reading it back from a camera.

/** The view that turns the unit square into this four-sided shape. */
function viewOf([a, b, c, d]: Point[]): number[] {
  const [sx, sy] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
  const [dx1, dx2, dy1, dy2] = [b[0] - c[0], d[0] - c[0], b[1] - c[1], d[1] - c[1]];
  const under = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / under;
  const h = (dx1 * sy - sx * dy1) / under;
  return [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h];
}

const LOOKS = 3; // Points read along each side of a square.
function sample(gray: Float32Array, width: number, height: number, corners: Point[]): Float32Array {
  const [a, b, c, d, e, f, g, h] = viewOf(corners);
  const cells = new Float32Array(CELLS);
  const n = GRID * LOOKS;
  // The corners are the outside of the rim, so step in past it.
  const inside = (i: number) => (RIM + (i + 0.5) / n) / (1 + 2 * RIM);
  for (let y = 0; y < n; y++) {
    const v = inside(y);
    const row = Math.floor(y / LOOKS) * GRID;
    for (let x = 0; x < n; x++) {
      const u = inside(x);
      const w = 1 / (g * u + h * v + 1);
      const px = Math.max(0, Math.min(width - 1.001, (a * u + b * v + c) * w));
      const py = Math.max(0, Math.min(height - 1.001, (d * u + e * v + f) * w));
      const [ix, iy] = [px | 0, py | 0];
      const [fx, fy] = [px - ix, py - iy];
      const i = iy * width + ix;
      cells[row + Math.floor(x / LOOKS)] +=
        (gray[i] * (1 - fx) + gray[i + 1] * fx) * (1 - fy) + (gray[i + width] * (1 - fx) + gray[i + width + 1] * fx) * fy;
    }
  }
  for (let i = 0; i < CELLS; i++) cells[i] /= LOOKS * LOOKS;
  return cells;
}

type Line = [x: number, y: number, dx: number, dy: number];
/** Where each of four lines crosses the one before it. */
function meet(lines: Line[]): Point[] | undefined {
  const corners: Point[] = [];
  for (let i = 0; i < 4; i++) {
    const [x1, y1, dx1, dy1] = lines[i];
    const [x0, y0, dx0, dy0] = lines[(i + 3) % 4];
    const under = dx0 * dy1 - dy0 * dx1;
    if (Math.abs(under) < 0.25) return undefined;
    const t = ((x1 - x0) * dy1 - (y1 - y0) * dx1) / under;
    corners.push([x0 + dx0 * t, y0 + dy0 * t]);
  }
  return corners;
}

/**
 * The four long straight runs of an outline, carried on until they meet. The corners
 * themselves are round, or under a thumb, so they are never trusted.
 */
function* fourSides(hull: Point[], rim: Point[]): Generator<Point[]> {
  const n = hull.length;
  const edges = hull.map(([x, y], i) => { const [u, v] = hull[(i + 1) % n]; return { length: Math.hypot(u - x, v - y), way: Math.atan2(v - y, u - x) }; });
  const apart = (p: number, q: number) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
  const runs = edges.map(({ way }, i) => {
    let [length, end] = [0, i];
    while (end < i + n && apart(edges[end % n].way, way) < 0.12) length += edges[end++ % n].length;
    const [from, to] = [hull[i], hull[end % n]];
    return { length, line: [...from, Math.cos(Math.atan2(to[1] - from[1], to[0] - from[0])), Math.sin(Math.atan2(to[1] - from[1], to[0] - from[0]))] as Line };
  }).sort((p, q) => q.length - p.length);
  const wayOfRun = ([, , dx, dy]: Line) => Math.atan2(dy, dx);
  const sides: Line[] = [];
  for (const { line } of runs) if (sides.length < 4 && sides.every((side) => apart(wayOfRun(side), wayOfRun(line)) > 0.6)) sides.push(line);
  const round = (lines: Line[]) => meet([...lines].sort((p, q) => wayOfRun(p) - wayOfRun(q)));
  const first = sides.length === 4 && round(sides);
  if (first) yield first;
  // A thumb over one side hides it. Keep the other three, and find the line that most of
  // what's left of the outline agrees on.
  if (sides.length < 3) return;
  const three = sides.slice(0, 3);
  const size = Math.sqrt(areaOf(hull));
  const left = rim.filter(([x, y]) => three.every(([a, b, dx, dy]) => Math.abs((y - b) * dx - (x - a) * dy) > size * 0.04));
  let best: { line: Line; votes: number } | undefined;
  for (let i = 0; i < 240 && left.length > 20; i++) {
    const [p, q] = [left[(i * 7919) % left.length], left[(i * 104729 + 31 * i * i) % left.length]];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < size * 0.3) continue;
    let [dx, dy] = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
    if (cross(p, q, [hull.reduce((sum, h) => sum + h[0], 0) / n, hull.reduce((sum, h) => sum + h[1], 0) / n]) < 0) [dx, dy] = [-dx, -dy]; // The same way round as the rest.
    if (three.some((side) => apart(wayOfRun(side), Math.atan2(dy, dx)) < 0.6)) continue;
    const votes = left.reduce((sum, [x, y]) => sum + (Math.abs((y - p[1]) * dx - (x - p[0]) * dy) < 1.2 ? 1 : 0), 0);
    if (!best || votes > best.votes) best = { line: [p[0], p[1], dx, dy], votes };
  }
  const second = best && round([...three, best.line]);
  if (second) yield second;
}

/** Straight lines through the points along each side, met at the corners. */
function straighten(rim: Point[], rough: Point[]): Point[] | undefined {
  const lines = rough.map((from, i) => {
    const to = rough[(i + 1) % 4];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    let near = rim.filter(([x, y]) => {
      const along = (x - from[0]) * dx + (y - from[1]) * dy;
      return along > length * 0.1 && along < length * 0.9 && Math.abs((y - from[1]) * dx - (x - from[0]) * dy) < length * 0.03;
    });
    let line: Line = [from[0], from[1], dx, dy];
    for (let pass = 0; pass < 3 && near.length > 7; pass++) {
      const [mx, my] = [near.reduce((s, p) => s + p[0], 0) / near.length, near.reduce((s, p) => s + p[1], 0) / near.length];
      let [xx, xy, yy] = [0, 0, 0];
      for (const [x, y] of near) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2; }
      const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
      line = [mx, my, Math.cos(angle), Math.sin(angle)];
      const off = near.map(([x, y]) => Math.abs((y - my) * line[2] - (x - mx) * line[3]));
      const usual = [...off].sort((p, q) => p - q)[off.length >> 1];
      near = near.filter((_, j) => off[j] <= Math.max(0.7, usual * 2.2));
    }
    return line;
  });
  return meet(lines);
}

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const areaOf = (shape: Point[]) => Math.abs(shape.reduce((sum, [x, y], i) => { const [u, v] = shape[(i + 1) % shape.length]; return sum + x * v - u * y; }, 0)) / 2;

/** Every outline in view that could be the edge of a picture on white. */
function* outlines(gray: Float32Array, width: number, height: number): Generator<Point[]> {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
    }
  }
  const short = Math.min(width, height);
  const mark = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const seen: Point[][] = [];
  // The brightest thing near each place, which beside a picture is its white paper.
  const step = 4;
  const [across, down] = [Math.ceil(width / step), Math.ceil(height / step)];
  const small = new Float32Array(across * down);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++) {
      const [l, e, t, b] = [x * step, Math.min(width, (x + 1) * step), y * step, Math.min(height, (y + 1) * step)];
      small[y * across + x] = (sums[b * (width + 1) + e] - sums[t * (width + 1) + e] - sums[b * (width + 1) + l] + sums[t * (width + 1) + l]) / ((e - l) * (b - t));
    }
  const brightest = (reach: number) => {
    const row = new Float32Array(small.length);
    const all = new Float32Array(small.length);
    for (let y = 0; y < down; y++)
      for (let x = 0; x < across; x++) for (let k = Math.max(0, x - reach); k <= Math.min(across - 1, x + reach); k++) row[y * across + x] = Math.max(row[y * across + x], small[y * across + k]);
    for (let y = 0; y < down; y++)
      for (let x = 0; x < across; x++) for (let k = Math.max(0, y - reach); k <= Math.min(down - 1, y + reach); k++) all[y * across + x] = Math.max(all[y * across + x], row[k * across + x]);
    return all;
  };
  const paper = brightest(Math.max(3, Math.round((short * 0.06) / step)));
  // Darker than the paper by this much, then darker than whatever is around it.
  for (const [than, reach, gap] of [[0.9, 0, 0], [0.8, 0, 0], [0.95, 0, 0], [0, 0.05, 7], [0, 0.11, 9], [0, 0.2, 12]]) {
    const r = Math.max(4, Math.round(short * reach));
    for (let y = 0; y < height; y++) {
      const [t, b] = [Math.max(0, y - r), Math.min(height, y + r + 1)];
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (than) { mark[i] = gray[i] < paper[((y / step) | 0) * across + ((x / step) | 0)] * than ? 1 : 0; continue; }
        const [l, e] = [Math.max(0, x - r), Math.min(width, x + r + 1)];
        const sum = sums[b * (width + 1) + e] - sums[t * (width + 1) + e] - sums[b * (width + 1) + l] + sums[t * (width + 1) + l];
        mark[i] = gray[i] < sum / ((b - t) * (e - l)) - gap ? 1 : 0;
      }
    }
    for (let start = 0; start < mark.length; start++) {
      if (mark[start] !== 1) continue;
      let [head, tail] = [0, 1];
      queue[0] = start;
      mark[start] = 2;
      let [left, right, top, bottom] = [width, 0, height, 0];
      while (head < tail) {
        const i = queue[head++];
        const [x, y] = [i % width, (i / width) | 0];
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x > 0 && mark[i - 1] === 1) { mark[i - 1] = 2; queue[tail++] = i - 1; }
        if (x < width - 1 && mark[i + 1] === 1) { mark[i + 1] = 2; queue[tail++] = i + 1; }
        if (y > 0 && mark[i - width] === 1) { mark[i - width] = 2; queue[tail++] = i - width; }
        if (y < height - 1 && mark[i + width] === 1) { mark[i + width] = 2; queue[tail++] = i + width; }
      }
      if (right - left < short * 0.2 || bottom - top < short * 0.2 || tail < short * 0.5) continue;
      if (right - left > width - 3 && bottom - top > height - 3) continue;
      // The outside of the shape: its first and last point in every row and column.
      const [rowMin, rowMax] = [new Int32Array(height).fill(width), new Int32Array(height).fill(-1)];
      const [colMin, colMax] = [new Int32Array(width).fill(height), new Int32Array(width).fill(-1)];
      for (let k = 0; k < tail; k++) {
        const [x, y] = [queue[k] % width, (queue[k] / width) | 0];
        if (x < rowMin[y]) rowMin[y] = x;
        if (x > rowMax[y]) rowMax[y] = x;
        if (y < colMin[x]) colMin[x] = y;
        if (y > colMax[x]) colMax[x] = y;
      }
      const rim: Point[] = [];
      for (let y = top; y <= bottom; y++) if (rowMax[y] >= 0) rim.push([rowMin[y] - 0.5, y], [rowMax[y] + 0.5, y]);
      for (let x = left; x <= right; x++) if (colMax[x] >= 0) rim.push([x, colMin[x] - 0.5], [x, colMax[x] + 0.5]);
      const sorted = [...rim].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const half = (points: Point[]) => {
        const kept: Point[] = [];
        for (const point of points) {
          while (kept.length > 1 && cross(kept[kept.length - 2], kept[kept.length - 1], point) <= 0) kept.pop();
          kept.push(point);
        }
        return kept.slice(0, -1);
      };
      const hull = [...half(sorted), ...half(sorted.reverse())];
      // Something sticking out, like a thumb, makes the outline bigger than the picture.
      for (const guess of fourSides(hull, rim)) {
        const corners = straighten(rim, guess);
        const share = corners ? areaOf(corners) / areaOf(hull) : 0;
        if (!corners || share < 0.7 || share > 1.13) continue;
        const sides = corners.map(([x, y], i) => Math.hypot(x - corners[(i + 1) % 4][0], y - corners[(i + 1) % 4][1]));
        if (Math.max(...sides) > Math.min(...sides) * 2) continue;
        if (seen.some((old) => corners.every(([x, y]) => old.some(([u, v]) => Math.hypot(x - u, y - v) < 1.2)))) continue;
        seen.push(corners);
        yield corners;
      }
    }
  }
}

/** Looks for a picture with a code in it. The code, or undefined if there isn't one in view. */
export function read({ data, width, height }: Pixels): Uint8Array | undefined {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = lightAt(data, i * 4);
  return readGray(gray, width, height);
}

function readGray(gray: Float32Array, width: number, height: number): Uint8Array | undefined {
  // First every outline as it is, each way up.
  const close: { corners: Point[]; fit: number }[] = [];
  for (const outline of outlines(gray, width, height)) {
    for (let up = 0; up < 4; up++) {
      const corners = outline.map((_, i) => outline[(i + up) % 4]);
      const { code, fit } = fromParts(listen(sample(gray, width, height, corners)));
      if (code) return code;
      close.push({ corners, fit });
    }
    if (close.length > 40) break;
  }
  // Then the two that came closest, nudging their corners towards where they are heard best.
  for (let { corners, fit } of close.sort((a, b) => b.fit - a.fit).slice(0, 2))
    for (let step = Math.sqrt(areaOf(corners)) * 0.012, round = 0; round < 3; round++, step /= 2)
      for (let i = 0; i < 4; i++)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const moved = corners.map((corner, j): Point => (i === j ? [corner[0] + dx * step, corner[1] + dy * step] : corner));
          const now = fromParts(listen(sample(gray, width, height, moved)));
          if (now.code) return now.code;
          if (now.fit > fit) { corners = moved; fit = now.fit; }
        }
  return undefined;
}

// Making one, and trying it out before anyone prints it.

type Shot = { size: number; tilt: number; soft: number; dark: number; fade: number };
/** Far away. A dim room at an angle. A cheap, faded print, out of focus. */
const shots: Shot[] = [
  { size: 170, tilt: 0.03, soft: 0.9, dark: 0.15, fade: 0 },
  { size: 280, tilt: 0.1, soft: 1, dark: 0.55, fade: 0 },
  { size: 290, tilt: 0.05, soft: 1.9, dark: 0.2, fade: 0.24 },
];

/**
 * Rounds the picture's corners, on white, with a little more of itself round the outside
 * where no code is. `edge` darkens that rim, for a picture so pale it would melt into
 * the paper and never be found.
 */
function frame(picture: Pixels, edge: number): Pixels {
  const rim = Math.round(picture.width * RIM);
  const width = picture.width + 2 * rim;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const bend = width * ROUND;
  const inside = (at: number) => { const i = at - rim; return i < 0 ? -i : i >= picture.width ? 2 * picture.width - 2 - i : i; };
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const [dx, dy] = [x, y].map((at) => Math.abs(at + 0.5 - width / 2) - width / 2 + bend);
      const deep = bend - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0); // How far in from the outside.
      const shown = Math.max(0, Math.min(1, deep + 0.5));
      const light = 1 - edge * Math.max(0, Math.min(1, (rim - deep) / rim + 0.5));
      const from = (inside(y) * picture.width + inside(x)) * 4;
      for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = 255 * (1 - shown) + picture.data[from + c] * light * shown;
    }
  return { data, width, height: width };
}

/** A pretend photo of the sticker, from a pretend phone. */
function snap(framed: Pixels, { size, tilt, soft, dark, fade }: Shot): Float32Array {
  const W = 400;
  const whole = size;
  const small = new Float32Array(whole * whole);
  const step = framed.width / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let [sum, count] = [0, 0];
      for (let v = Math.floor(y * step); v < (y + 1) * step && v < framed.width; v++)
        for (let u = Math.floor(x * step); u < (x + 1) * step && u < framed.width; u++) { sum += lightAt(framed.data, (v * framed.width + u) * 4); count++; }
      small[y * whole + x] = sum / count;
    }
  const lean = tilt * size;
  const at = (W - whole) / 2;
  const [a, b, c, d, e, f, g, h] = viewOf([[at + lean, at + lean * 0.5], [at + whole, at + lean], [at + whole - lean * 0.4, at + whole], [at + lean * 0.6, at + whole - lean * 0.3]]);
  // The way back: from a place in the photo to a place on the sticker.
  const back = [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  const photo = new Float32Array(W * W);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const w = back[6] * x + back[7] * y + back[8];
      const u = ((back[0] * x + back[1] * y + back[2]) / w) * whole - 0.5;
      const v = ((back[3] * x + back[4] * y + back[5]) / w) * whole - 0.5;
      const out = Math.max(-u, -v, u - whole + 1, v - whole + 1) / whole;
      let light = out > 0.08 ? 95 : 255; // White paper, then whatever it is stuck to.
      if (out <= 0) {
        const [ix, iy] = [Math.min(whole - 2, Math.floor(u)), Math.min(whole - 2, Math.floor(v))];
        const [fx, fy, i] = [u - ix, v - iy, iy * whole + ix];
        light = (small[i] * (1 - fx) + small[i + 1] * fx) * (1 - fy) + (small[i + whole] * (1 - fx) + small[i + whole + 1] * fx) * fy;
      }
      photo[y * W + x] = (light * (1 - fade) + 118 * fade) * (1 - dark) * (1.05 - (0.3 * x) / W);
    }
  // Out of focus, then grain. The grain is the same every time, so the answer is too.
  const weights = bell(soft);
  const reach = weights.length >> 1;
  const half = new Float32Array(W * W);
  const hold = (i: number) => Math.max(0, Math.min(W - 1, i));
  let seed = 9;
  const grain = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let k = -reach; k <= reach; k++) sum += weights[k + reach] * photo[y * W + hold(x + k)]; half[y * W + x] = sum; }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let k = -reach; k <= reach; k++) sum += weights[k + reach] * half[hold(y + k) * W + x]; photo[y * W + x] = sum + (grain() + grain() + grain()) * 8; }
  return photo;
}

/** From gentle to strong. `calm` takes the edge off pure black and white, which have no room to change. */
const strengths = [
  { loud: 5, most: 9, calm: 0 },
  { loud: 6, most: 14, calm: 0 },
  { loud: 7, most: 20, calm: 0 },
  { loud: 8, most: 28, calm: 0.12 },
  { loud: 10, most: 40, calm: 0.25 },
];

/**
 * Puts a code in a square picture, as gently as still reads from three bad photos, and
 * gives it back with round corners.
 * Undefined when even the strongest try doesn't.
 */
export function disguise(picture: Pixels, code: Uint8Array): Pixels | undefined {
  for (const { loud, most, calm } of strengths) {
    const made = { ...picture, data: picture.data.map((v, i) => (i % 4 === 3 ? 255 : v * (1 - calm) + 128 * calm)) };
    apply(made, hide(made, code, loud, most));
    for (const edge of [0, 0.2, 0.4]) {
      const framed = frame(made, edge);
      if (shots.every((shot) => readGray(snap(framed, shot), 400, 400)?.join() === code.join())) return framed;
    }
  }
  return undefined;
}
