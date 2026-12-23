// Pretend photos. Every picture is tried in these before anyone prints it.
import { bell, lightAt, type Pixels } from './listen.ts';
import type { Gray } from './outlines.ts';
import { viewOf } from './shapes.ts';

/** `size` in the photo, how it leans, how blurred, how dark, and how washed out the print is. */
type Shot = { size: number; tilt: number; soft: number; dark: number; fade: number };
/** Far away. A dim room at an angle. A cheap, faded print, out of focus. */
export const shots: Shot[] = [
  { size: 170, tilt: 0.03, soft: 0.9, dark: 0.15, fade: 0 },
  { size: 280, tilt: 0.1, soft: 1, dark: 0.55, fade: 0 },
  { size: 290, tilt: 0.05, soft: 1.9, dark: 0.2, fade: 0.24 },
];

const SIDE = 400; // Every pretend photo is this wide and this tall.
const [PAPER, TABLE] = [255, 95];

/** The picture's light at the size it has in the photo. */
function shrink({ data, width }: Pixels, size: number): Float32Array {
  const small = new Float32Array(size * size);
  const step = width / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let [sum, count] = [0, 0];
      for (let v = Math.floor(y * step); v < (y + 1) * step && v < width; v++)
        for (let u = Math.floor(x * step); u < (x + 1) * step && u < width; u++) {
          sum += lightAt(data, (v * width + u) * 4);
          count++;
        }
      small[y * size + x] = sum / count;
    }
  return small;
}

/** From a place in the photo to a place on the picture, where 0 to 1 is inside it. */
function backFrom(size: number, tilt: number) {
  const lean = tilt * size;
  const at = (SIDE - size) / 2;
  const [a, b, c, d, e, f, g, h] = viewOf([
    [at + lean, at + lean * 0.5],
    [at + size, at + lean],
    [at + size - lean * 0.4, at + size],
    [at + lean * 0.6, at + size - lean * 0.3],
  ]);
  const back = [
    e - f * h,
    c * h - b,
    b * f - c * e,
    f * g - d,
    a - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
  return (x: number, y: number) => {
    const w = back[6] * x + back[7] * y + back[8];
    return [(back[0] * x + back[1] * y + back[2]) / w, (back[3] * x + back[4] * y + back[5]) / w];
  };
}

/** Out of focus, one way: across the rows when `step` is 1, down the columns when it is `SIDE`. */
function soften(from: Float32Array, weights: number[], step: 1 | typeof SIDE): Float32Array {
  const reach = weights.length >> 1;
  const other = step === 1 ? SIDE : 1;
  const to = new Float32Array(from.length);
  for (let line = 0; line < SIDE; line++)
    for (let i = 0; i < SIDE; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++)
        sum += weights[k + reach] * from[line * other + Math.max(0, Math.min(SIDE - 1, i + k)) * step];
      to[line * other + i * step] = sum;
    }
  return to;
}

/** A pretend photo of the picture, from a pretend phone. */
export function snap(framed: Pixels, { size, tilt, soft, dark, fade }: Shot): Gray {
  const small = shrink(framed, size);
  const back = backFrom(size, tilt);
  const photo = new Float32Array(SIDE * SIDE);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const [u, v] = back(x, y).map((share) => share * size - 0.5);
      const out = Math.max(-u, -v, u - size + 1, v - size + 1) / size;
      let light = out > 0.08 ? TABLE : PAPER;
      if (out <= 0) {
        const [ix, iy] = [Math.min(size - 2, Math.floor(u)), Math.min(size - 2, Math.floor(v))];
        const [fx, fy, i] = [u - ix, v - iy, iy * size + ix];
        const top = small[i] * (1 - fx) + small[i + 1] * fx;
        const low = small[i + size] * (1 - fx) + small[i + size + 1] * fx;
        light = top * (1 - fy) + low * fy;
      }
      photo[y * SIDE + x] = (light * (1 - fade) + 118 * fade) * (1 - dark) * (1.05 - (0.3 * x) / SIDE);
    }
  const weights = bell(soft);
  const light = soften(soften(photo, weights, 1), weights, SIDE);
  // The grain is the same every time, so the answer is too.
  let seed = 9;
  const grain = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  for (let i = 0; i < light.length; i++) light[i] += (grain() + grain() + grain()) * 8;
  return { light, width: SIDE, height: SIDE };
}
