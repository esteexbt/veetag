// Finds the pictures in a camera frame, by the edge each one makes against its white paper.
import { areaOf, fourSides, hullOf, type Point, straighten } from './shapes.ts';

export type Gray = { light: Float32Array; width: number; height: number };

/** The average light in any box, in four look-ups, however big the box is. */
function averages({ light, width, height }: Gray) {
  const wide = width + 1;
  const sums = new Float64Array(wide * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += light[y * width + x];
      sums[(y + 1) * wide + x + 1] = sums[y * wide + x + 1] + row;
    }
  }
  return (left: number, top: number, right: number, bottom: number) =>
    (sums[bottom * wide + right] - sums[top * wide + right] - sums[bottom * wide + left] + sums[top * wide + left]) /
    ((right - left) * (bottom - top));
}
type Average = ReturnType<typeof averages>;

type Paper = ReturnType<typeof paperAround>;

const STEP = 4; // The paper is looked for in blocks this wide.

/** The brightest thing near each place, which beside a picture is its white paper. */
function paperAround({ width, height }: Gray, average: Average) {
  const [across, down] = [Math.ceil(width / STEP), Math.ceil(height / STEP)];
  const reach = Math.max(3, Math.round((Math.min(width, height) * 0.06) / STEP));
  const blocks = new Float32Array(across * down);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++)
      blocks[y * across + x] = average(
        x * STEP,
        y * STEP,
        Math.min(width, (x + 1) * STEP),
        Math.min(height, (y + 1) * STEP),
      );
  const rows = new Float32Array(blocks.length);
  const all = new Float32Array(blocks.length);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++)
      for (let k = Math.max(0, x - reach); k <= Math.min(across - 1, x + reach); k++)
        rows[y * across + x] = Math.max(rows[y * across + x], blocks[y * across + k]);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++)
      for (let k = Math.max(0, y - reach); k <= Math.min(down - 1, y + reach); k++)
        all[y * across + x] = Math.max(all[y * across + x], rows[k * across + x]);
  return (x: number, y: number) => all[((y / STEP) | 0) * across + ((x / STEP) | 0)];
}

/** Two ways to tell picture from paper: darker than the paper by a share, or darker than what is around it. */
type Rule = { than: number } | { reach: number; gap: number };
const rules: Rule[] = [
  { than: 0.9 },
  { than: 0.8 },
  { than: 0.95 },
  { reach: 0.05, gap: 7 },
  { reach: 0.11, gap: 9 },
  { reach: 0.2, gap: 12 },
];

const DARK = 1;
const DONE = 2;

function markDark(marks: Uint8Array, { light, width, height }: Gray, rule: Rule, average: Average, paper: Paper) {
  if ('than' in rule) {
    for (let i = 0; i < marks.length; i++)
      marks[i] = light[i] < paper(i % width, (i / width) | 0) * rule.than ? DARK : 0;
    return;
  }
  const r = Math.max(4, Math.round(Math.min(width, height) * rule.reach));
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.max(0, y - r), Math.min(height, y + r + 1)];
    for (let x = 0; x < width; x++) {
      const around = average(Math.max(0, x - r), top, Math.min(width, x + r + 1), bottom);
      marks[y * width + x] = light[y * width + x] < around - rule.gap ? DARK : 0;
    }
  }
}

/** One dark patch: how many of `queue` are in it, and the box around it. */
type Patch = { size: number; left: number; right: number; top: number; bottom: number };

/** Everything dark that touches `start`, corners too. It ends up in `queue`. */
function spread(marks: Uint8Array, queue: Int32Array, start: number, width: number, height: number): Patch {
  let [head, size] = [0, 1];
  let [left, right, top, bottom] = [width, 0, height, 0];
  queue[0] = start;
  marks[start] = DONE;
  while (head < size) {
    const i = queue[head++];
    const [x, y] = [i % width, (i / width) | 0];
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
    for (let v = Math.max(0, y - 1); v <= y + 1 && v < height; v++)
      for (let u = Math.max(0, x - 1); u <= x + 1 && u < width; u++)
        if (marks[v * width + u] === DARK) {
          marks[v * width + u] = DONE;
          queue[size++] = v * width + u;
        }
  }
  return { size, left, right, top, bottom };
}

/** The outside of a patch: its first and last point in every row and column. */
function rimOf(queue: Int32Array, { size, left, right, top, bottom }: Patch, width: number, height: number): Point[] {
  const [rowMin, rowMax] = [new Int32Array(height).fill(width), new Int32Array(height).fill(-1)];
  const [colMin, colMax] = [new Int32Array(width).fill(height), new Int32Array(width).fill(-1)];
  for (let k = 0; k < size; k++) {
    const [x, y] = [queue[k] % width, (queue[k] / width) | 0];
    if (x < rowMin[y]) rowMin[y] = x;
    if (x > rowMax[y]) rowMax[y] = x;
    if (y < colMin[x]) colMin[x] = y;
    if (y > colMax[x]) colMax[x] = y;
  }
  const rim: Point[] = [];
  for (let y = top; y <= bottom; y++) if (rowMax[y] >= 0) rim.push([rowMin[y] - 0.5, y], [rowMax[y] + 0.5, y]);
  for (let x = left; x <= right; x++) if (colMax[x] >= 0) rim.push([x, colMin[x] - 0.5], [x, colMax[x] + 0.5]);
  return rim;
}

/** Whether these corners could be a square picture, seen from some angle, that fills its outline. */
function plausible(corners: Point[], hull: Point[]): boolean {
  // Something sticking out, like a thumb, makes the outline bigger than the picture.
  const share = areaOf(corners) / areaOf(hull);
  if (share < 0.7 || share > 1.13) return false;
  const sides = corners.map(([x, y], i) => Math.hypot(x - corners[(i + 1) % 4][0], y - corners[(i + 1) % 4][1]));
  return Math.max(...sides) <= Math.min(...sides) * 2;
}
const sameCorners = (a: Point[], b: Point[]) => a.every(([x, y]) => b.some(([u, v]) => Math.hypot(x - u, y - v) < 1.2));

/** Every outline in view that could be the edge of a picture on white, as four corners. */
export function* outlines(gray: Gray): Generator<Point[]> {
  const { width, height } = gray;
  const short = Math.min(width, height);
  const average = averages(gray);
  const paper = paperAround(gray, average);
  const marks = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const seen: Point[][] = [];
  for (const rule of rules) {
    markDark(marks, gray, rule, average, paper);
    for (let start = 0; start < marks.length; start++) {
      if (marks[start] !== DARK) continue;
      const patch = spread(marks, queue, start, width, height);
      const [across, down] = [patch.right - patch.left, patch.bottom - patch.top];
      if (across < short * 0.2 || down < short * 0.2 || patch.size < short * 0.5) continue; // Too small.
      if (across > width - 3 && down > height - 3) continue; // All of it.
      const rim = rimOf(queue, patch, width, height);
      const hull = hullOf(rim);
      for (const rough of fourSides(hull, rim)) {
        const corners = straighten(rim, rough);
        if (!corners || !plausible(corners, hull) || seen.some((old) => sameCorners(corners, old))) continue;
        seen.push(corners);
        yield corners;
      }
    }
  }
}
