// Hides a code inside a picture. Nothing is stamped on top: the picture gets a little
// lighter and darker in thousands of small places, too faint to notice, and the reader
// knows where to look. A phone's own camera app can't see it. Veetag's scanner can.
import { CELLS, GRID, partOf, toParts, wayOf } from './code.ts';
import { blur, lightAt, listen, near, type Pixels, RIM, worth } from './listen.ts';
import { readGray } from './read.ts';
import { shots, snap } from './snap.ts';

const PUSH = 2; // How big a step each round takes.
const FINE = 4; // Points checked along each side of a square.
const ACROSS = GRID * FINE;
/** Where a point between squares takes its share from: a soft step, so no edges show. */
const share = Array.from({ length: ACROSS }, (_, i) => blend((i + 0.5) / FINE - 0.5));
type Share = [first: number, second: number, mix: number];
function blend(at: number): Share {
  const whole = Math.floor(at);
  const t = at - whole;
  return [Math.max(0, whole), Math.min(GRID - 1, whole + 1), t * t * (3 - 2 * t)];
}

/** What a square point between four neighbours gets from their shades. */
const mixed = (shades: Float32Array, [r0, r1, r]: Share, [c0, c1, c]: Share) => {
  const top = shades[r0 * GRID + c0] * (1 - c) + shades[r0 * GRID + c1] * c;
  const low = shades[r1 * GRID + c0] * (1 - c) + shades[r1 * GRID + c1] * c;
  return top * (1 - r) + low * r;
};
const cellOf = (x: number, y: number) => Math.floor(y / FINE) * GRID + Math.floor(x / FINE);

/** A square picture's light, brought down to the points that get checked. */
function shrink({ width, data }: Pixels): Float32Array {
  const light = new Float32Array(ACROSS * ACROSS);
  const spans = Array.from({ length: ACROSS }, (_, i) => {
    const from = Math.floor((i * width) / ACROSS);
    return [from, Math.max(from + 1, Math.floor(((i + 1) * width) / ACROSS))];
  });
  for (const [y, [y0, y1]] of spans.entries())
    for (const [x, [x0, x1]] of spans.entries()) {
      let sum = 0;
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) sum += lightAt(data, (v * width + u) * 4);
      light[y * ACROSS + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  return light;
}

/** Busy places can take bigger changes before anyone sees them. */
function roomIn(light: Float32Array): Float32Array {
  const cells = new Float32Array(CELLS);
  light.forEach((v, i) => {
    cells[cellOf(i % ACROSS, Math.floor(i / ACROSS))] += v / (FINE * FINE);
  });
  const soft = new Float32Array(CELLS);
  blur(cells, near, soft);
  const room = cells.map((v, i) => (v - soft[i]) ** 2);
  blur(room, near, room);
  return room.map((v) => 0.55 + Math.min(1.2, Math.sqrt(v) / 14));
}

/**
 * Finds the smallest changes that carry the code. It knows the picture, so where the
 * picture already leans the right way it changes nothing. `loud` is how clearly the
 * reader must hear every part, and `most` the biggest change. `picture` must be square.
 */
function hide(picture: Pixels, code: Uint8Array, loud: number, most: number): Float32Array {
  const parts = toParts(code);
  const light = shrink(picture);
  const room = roomIn(light);
  const cells = new Float32Array(CELLS);
  const shades = new Float32Array(CELLS);
  for (let round = 0; round < 60; round++) {
    cells.fill(0);
    for (let y = 0; y < ACROSS; y++)
      for (let x = 0; x < ACROSS; x++) {
        const v = light[y * ACROSS + x] + mixed(shades, share[y], share[x]);
        cells[cellOf(x, y)] += Math.max(0, Math.min(255, v)) / (FINE * FINE);
      }
    const lack = listen(cells).map((v, i) => Math.max(0, loud - v * parts[i]));
    if (Math.max(...lack) < 0.3) break;
    for (let i = 0; i < CELLS; i++) {
      const limit = most * room[i];
      const part = partOf[i];
      const push = lack[part] * parts[part] * wayOf[i] * room[i] * room[i] * worth[i] * PUSH;
      shades[i] = Math.max(-limit, Math.min(limit, shades[i] + push));
    }
  }
  return shades;
}

/** Puts the changes into a square picture of any size. */
function apply({ width, data }: Pixels, shades: Float32Array) {
  const at = Array.from({ length: width }, (_, i) => blend(((i + 0.5) / width) * GRID - 0.5));
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const v = mixed(shades, at[y], at[x]);
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] += v;
    }
}

const TINT = [1.5, 0.95, 0.2]; // How much of a shade red, green and blue each lose.
/**
 * The picture with a little more of itself round the outside, where no code is. `shade`
 * tints all of it a soft blue, for a picture so pale it would melt into the paper and
 * never be found. Whatever shows it rounds its corners. The reader doesn't need them.
 */
function frame(picture: Pixels, shade: number): Pixels {
  const rim = Math.round(picture.width * RIM);
  const width = picture.width + 2 * rim;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const inside = (at: number) => {
    const i = at - rim;
    return i < 0 ? -i : i >= picture.width ? 2 * picture.width - 2 - i : i;
  };
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const from = (inside(y) * picture.width + inside(x)) * 4;
      for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = picture.data[from + c] * (1 - shade * TINT[c]);
    }
  return { data, width, height: width };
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
 * Puts a code in a square picture, as gently as still reads from three bad photos.
 * Undefined when even the strongest try doesn't.
 */
export function disguise(picture: Pixels, code: Uint8Array): Pixels | undefined {
  const shades = pale(picture) ? [0.1, 0.15] : [0, 0.05, 0.1];
  for (const { loud, most, calm } of strengths) {
    const data = picture.data.map((v, i) => (i % 4 === 3 ? 255 : v * (1 - calm) + 128 * calm));
    const made = { ...picture, data };
    apply(made, hide(made, code, loud, most));
    for (const shade of shades) {
      const framed = frame(made, shade);
      if (shots.every((shot) => readGray(snap(framed, shot))?.join() === code.join())) return framed;
    }
  }
  return undefined;
}

/** Whether most of the edge is nearly white, so there would be nothing to see against the paper. */
function pale({ data, width }: Pixels): boolean {
  let count = 0;
  for (let i = 0; i < width; i++)
    for (const at of [i, (width - 1) * width + i, i * width, i * width + width - 1])
      if (lightAt(data, at * 4) > 225) count++;
  return count > width;
}
