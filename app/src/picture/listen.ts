// What the reader hears in a picture. Hiding a code and finding it again both use this,
// so the hider always knows exactly what the reader will make of its work.
import { CELLS, GRID, PARTS, partOf, wayOf } from './code.ts';

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** How much of the picture's edge has no code in it, as a share of the rest. */
export const RIM = 0.02; // KEEP: printed pictures were made with it.

export const lightAt = (data: Uint8ClampedArray, i: number) =>
  data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;

/** How much each neighbour counts when something is softened by this many squares. */
export const bell = (width: number) => {
  const reach = Math.ceil(width * 3);
  const all = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * width * width)));
  const sum = all.reduce((a, b) => a + b);
  return all.map((v) => v / sum);
};
export const near = bell(1.6);
const wide = bell(2.5);
const turn = (i: number) => (i < 0 ? -i : i >= GRID ? 2 * GRID - 2 - i : i);
const middle = new Float32Array(CELLS);
export function blur(from: Float32Array, weights: number[], to: Float32Array) {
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

const LOUDEST = 2.2; // One square can't shout over the rest.
const smooth = new Float32Array(CELLS);
const fine = new Float32Array(CELLS);
const power = new Float32Array(CELLS);
export const worth = new Float32Array(CELLS); // How much a change to each square would still be heard.
/**
 * What the reader listens to: how each square differs from the ones round it, measured
 * against how busy that corner of the picture is. Light, shade and colour drop out.
 */
export function listen(light: Float32Array): Float32Array {
  blur(light, near, smooth);
  for (let i = 0; i < CELLS; i++) {
    fine[i] = light[i] - smooth[i];
    power[i] = fine[i] * fine[i];
  }
  blur(power, wide, smooth);
  const seen = new Float32Array(PARTS);
  for (let i = 0; i < CELLS; i++) {
    const gain = 1 / (Math.sqrt(smooth[i]) + LOUDEST);
    const heard = fine[i] * gain;
    worth[i] = Math.abs(heard) < LOUDEST ? gain : gain / 8;
    seen[partOf[i]] += Math.max(-LOUDEST, Math.min(LOUDEST, heard)) * wayOf[i];
  }
  return seen;
}
