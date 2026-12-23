// Reads a hidden code back from a camera frame.
import { CELLS, fromParts, GRID } from './code.ts';
import { lightAt, listen, type Pixels, RIM } from './listen.ts';
import { type Gray, outlines } from './outlines.ts';
import { areaOf, type Point, viewOf } from './shapes.ts';

const LOOKS = 3; // Points read along each side of a square.
/** The light in every square of the picture between these corners. */
function sample({ light: gray, width, height }: Gray, corners: Point[]): Float32Array {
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
        (gray[i] * (1 - fx) + gray[i + 1] * fx) * (1 - fy) +
        (gray[i + width] * (1 - fx) + gray[i + width + 1] * fx) * fy;
    }
  }
  for (let i = 0; i < CELLS; i++) cells[i] /= LOOKS * LOOKS;
  return cells;
}

const ENOUGH = 40; // Tries after which a frame isn't worth more time. The next one is coming.
const nudges = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Looks for a picture with a code in it. The code, or undefined if there isn't one in view. */
export function read({ data, width, height }: Pixels): Uint8Array | undefined {
  const light = Float32Array.from({ length: width * height }, (_, i) => lightAt(data, i * 4));
  return readGray({ light, width, height });
}

export function readGray(gray: Gray): Uint8Array | undefined {
  const hear = (corners: Point[]) => fromParts(listen(sample(gray, corners)));
  // First every outline as it is, each way up.
  const close: { corners: Point[]; fit: number }[] = [];
  for (const outline of outlines(gray)) {
    for (let up = 0; up < 4; up++) {
      const corners = outline.map((_, i) => outline[(i + up) % 4]);
      const { code, fit } = hear(corners);
      if (code) return code;
      close.push({ corners, fit });
    }
    if (close.length > ENOUGH) break;
  }
  // Then the two that came closest, nudging their corners towards where they are heard best.
  for (let { corners, fit } of close.sort((a, b) => b.fit - a.fit).slice(0, 2)) {
    let step = Math.sqrt(areaOf(corners)) * 0.012;
    for (let round = 0; round < 3; round++, step /= 2)
      for (let i = 0; i < 4; i++)
        for (const [dx, dy] of nudges) {
          const moved = corners.map(([x, y], j): Point => (i === j ? [x + dx * step, y + dy * step] : [x, y]));
          const now = hear(moved);
          if (now.code) return now.code;
          if (now.fit > fit) [corners, fit] = [moved, now.fit];
        }
  }
  return undefined;
}
