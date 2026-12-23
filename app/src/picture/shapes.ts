// Points, lines and four-sided shapes.

export type Point = [x: number, y: number];
/** The view that turns the unit square into this four-sided shape. */
export function viewOf([a, b, c, d]: Point[]): number[] {
  const [sx, sy] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
  const [dx1, dx2, dy1, dy2] = [b[0] - c[0], d[0] - c[0], b[1] - c[1], d[1] - c[1]];
  const under = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / under;
  const h = (dx1 * sy - sx * dy1) / under;
  return [
    b[0] - a[0] + g * b[0],
    d[0] - a[0] + h * d[0],
    a[0],
    b[1] - a[1] + g * b[1],
    d[1] - a[1] + h * d[1],
    a[1],
    g,
    h,
  ];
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

/** Above zero when `b` is to the left of the line from `o` to `a`. */
const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

export const areaOf = (shape: Point[]) =>
  Math.abs(
    shape.reduce((sum, [x, y], i) => {
      const [u, v] = shape[(i + 1) % shape.length];
      return sum + x * v - u * y;
    }, 0),
  ) / 2;

/** How far a point is from a line. */
const away = ([x, y]: Point, [a, b, dx, dy]: Line) => Math.abs((y - b) * dx - (x - a) * dy);
const wayOf = ([, , dx, dy]: Line) => Math.atan2(dy, dx);
/** How different two directions are, whichever way round they are counted. */
const apart = (p: number, q: number) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The tightest shape with no dents that holds every point. */
export function hullOf(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: Point[]) => {
    const kept: Point[] = [];
    for (const point of from) {
      while (kept.length > 1 && cross(kept[kept.length - 2], kept[kept.length - 1], point) <= 0) kept.pop();
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The straight runs of an outline, longest first. Edges that nearly agree count as one run. */
function runsOf(hull: Point[]): Line[] {
  const n = hull.length;
  const edges = hull.map(([x, y], i) => {
    const [u, v] = hull[(i + 1) % n];
    return { length: Math.hypot(u - x, v - y), way: Math.atan2(v - y, u - x) };
  });
  const runs = edges.map(({ way }, i) => {
    let [length, end] = [0, i];
    while (end < i + n && apart(edges[end % n].way, way) < 0.12) length += edges[end++ % n].length;
    const [from, to] = [hull[i], hull[end % n]];
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    return { length, line: [...from, Math.cos(angle), Math.sin(angle)] as Line };
  });
  return runs.sort((p, q) => q.length - p.length).map(({ line }) => line);
}

/** The line that most of these points agree on, if it could be the side the other three are missing. */
function missingSide(points: Point[], three: Line[], hull: Point[]): Line | undefined {
  const size = Math.sqrt(areaOf(hull));
  const middle: Point = [mean(hull.map(([x]) => x)), mean(hull.map(([, y]) => y))];
  const left = points.filter((point) => three.every((side) => away(point, side) > size * 0.04));
  let best: { line: Line; votes: number } | undefined;
  for (let i = 0; i < 240 && left.length > 20; i++) {
    // Pairs from all over the list, the same ones every time.
    const [p, q] = [left[(i * 7919) % left.length], left[(i * 104729 + 31 * i * i) % left.length]];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < size * 0.3) continue;
    const turn = cross(p, q, middle) < 0 ? -1 : 1; // The same way round as the rest.
    const line: Line = [p[0], p[1], (turn * (q[0] - p[0])) / length, (turn * (q[1] - p[1])) / length];
    if (three.some((side) => apart(wayOf(side), wayOf(line)) < 0.6)) continue;
    const votes = left.filter((point) => away(point, line) < 1.2).length;
    if (!best || votes > best.votes) best = { line, votes };
  }
  return best?.line;
}

/**
 * The four sides of a picture, carried on until they meet. The corners themselves are
 * round, or under a thumb, so they are never trusted.
 */
export function* fourSides(hull: Point[], rim: Point[]): Generator<Point[]> {
  const sides: Line[] = [];
  for (const line of runsOf(hull))
    if (sides.length < 4 && sides.every((side) => apart(wayOf(side), wayOf(line)) > 0.6)) sides.push(line);
  const round = (lines: Line[]) => meet([...lines].sort((p, q) => wayOf(p) - wayOf(q)));
  const first = sides.length === 4 && round(sides);
  if (first) yield first;
  if (sides.length < 3) return;
  // A thumb over one side hides it. Keep the other three and look for it in what's left.
  const three = sides.slice(0, 3);
  const fourth = missingSide(rim, three, hull);
  const second = fourth && round([...three, fourth]);
  if (second) yield second;
}

/** The line that fits these points best. */
function fit(points: Point[]): Line {
  const [mx, my] = [mean(points.map(([x]) => x)), mean(points.map(([, y]) => y))];
  let [xx, xy, yy] = [0, 0, 0];
  for (const [x, y] of points) {
    xx += (x - mx) ** 2;
    xy += (x - mx) * (y - my);
    yy += (y - my) ** 2;
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  return [mx, my, Math.cos(angle), Math.sin(angle)];
}

/** Rough corners made exact, by fitting a line to the points along each side. */
export function straighten(rim: Point[], rough: Point[]): Point[] | undefined {
  const lines = rough.map((from, i) => {
    const to = rough[(i + 1) % 4];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    let line: Line = [from[0], from[1], dx, dy];
    let near = rim.filter((point) => {
      const along = (point[0] - from[0]) * dx + (point[1] - from[1]) * dy;
      return along > length * 0.1 && along < length * 0.9 && away(point, line) < length * 0.03;
    });
    // Fit, drop whatever sits far off the line, and fit again.
    for (let pass = 0; pass < 3 && near.length > 7; pass++) {
      line = fit(near);
      const off = near.map((point) => away(point, line));
      const usual = [...off].sort((p, q) => p - q)[off.length >> 1];
      near = near.filter((_, j) => off[j] <= Math.max(0.7, usual * 2.2));
    }
    return line;
  });
  return meet(lines);
}
