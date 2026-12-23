// Lock screen wallpapers: folds of coloured liquid with light on them, and the
// person's code set in glass. Drawn by the graphics chip at the phone's own size.
import { codeOf } from '../qr.ts';
import { type Painter, startShader } from './shader.ts';
import { folds } from './wallpaper.glsl.ts';

type Colours = [dark: string, main: string, light: string, glow: string];
export const looks: { name: string; colours: Colours }[] = [
  { name: 'Ocean', colours: ['#081a4d', '#1c4fd0', '#8dbdff', '#ff7a33'] },
  { name: 'Ember', colours: ['#2b0a10', '#d63f1a', '#ffae73', '#ffe6c7'] },
  { name: 'Orchid', colours: ['#180d3a', '#6b38dc', '#dc8cff', '#ffd3f0'] },
  { name: 'Lagoon', colours: ['#032b2c', '#0a8c82', '#8fe3cf', '#f3ffe0'] },
  { name: 'Dawn', colours: ['#35407f', '#e9808f', '#ffc9a3', '#fff1dc'] },
  { name: 'Night', colours: ['#050609', '#232733', '#7d879b', '#f1f4fa'] },
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export type Mix = { colours: number[][]; seed: number };
export const mixFor = (look: number, seed: number): Mix => ({ colours: looks[look].colours.map(rgb), seed });
export const between = (a: Mix, b: Mix, t: number): Mix => ({
  seed: a.seed + (b.seed - a.seed) * t,
  colours: a.colours.map((colour, i) => colour.map((v, j) => v + (b.colours[i][j] - v) * t)),
});

let painter: Painter | undefined;
function start() {
  if (!painter || painter.gl.isContextLost()) painter = startShader(folds, false);
  return painter;
}

export type Device = 'phone' | 'laptop';
/** Their own picture: the whole photo, and the square with the tag hidden in it. */
export type Own = { whole: HTMLImageElement; square: HTMLImageElement };
type Design = { mix: Mix; link: string; words: string; device: Device; own?: Own };
type Card = { x: number; y: number; w: number; h: number };

const INK = '#14223d';
const colour = (parts: number[], strength = 255) => `rgb(${parts.map((part) => part * strength).join()})`;

/**
 * Where the card with the code goes. Phones: under the clock, over the buttons. Laptops:
 * to the right, clear of the clock, the password box and the corner icons. `u` is one
 * unit of the design, which was drawn 1080 wide for phones and 1500 tall for laptops.
 */
function place({ width, height }: HTMLCanvasElement, w: number, h: number, u: number, device: Device): Card {
  if (device === 'laptop') return { x: width * 0.8 - w / 2, y: height * 0.5 - h / 2, w, h };
  return { x: (width - w) / 2, y: Math.min(height * 0.655 - h / 2, height - h - 330 * u), w, h };
}

function fillRound(ctx: CanvasRenderingContext2D, { x, y, w, h }: Card, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

type Line = { text: string; size: number; weight: number; most: number; x: number; y: number };
/** One centred line, made smaller until it fits. */
function write(ctx: CanvasRenderingContext2D, { text, size, weight, most, x, y }: Line) {
  ctx.textAlign = 'center';
  for (let type = size; ; type *= 0.95) {
    ctx.font = `${weight} ${type}px "Geist Variable", sans-serif`;
    if (ctx.measureText(text).width <= most) break;
  }
  ctx.fillText(text, x, y);
}

/** The code's squares, joined where they touch and rounded where they don't. */
function drawCode(ctx: CanvasRenderingContext2D, link: string, left: number, top: number, size: number) {
  const { size: n, isDark } = codeOf(link);
  const dot = size / n;
  const inEye = (row: number, col: number) =>
    (row < 7 && col < 7) || (row < 7 && col >= n - 7) || (row >= n - 7 && col < 7);
  const dark = (row: number, col: number) => !inEye(row, col) && isDark(row, col);
  const r = dot * 0.46;
  const lap = 0.6; // Squares that touch overlap a little, so no line shows between them.
  ctx.beginPath();
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      if (!dark(row, col)) continue;
      const [up, right, down, back] = [dark(row - 1, col), dark(row, col + 1), dark(row + 1, col), dark(row, col - 1)];
      const [w, h] = [dot + (right ? lap : 0), dot + (down ? lap : 0)];
      const corners = [up || back, up || right, down || right, down || back].map((joined) => (joined ? 0 : r));
      ctx.roundRect(left + col * dot, top + row * dot, w, h, corners);
    }
  ctx.fill();
  for (const [row, col] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ])
    drawEye(ctx, left + col * dot, top + row * dot, dot);
}

/** One of the three big squares a camera looks for. */
function drawEye(ctx: CanvasRenderingContext2D, x: number, y: number, dot: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, dot * 7, dot * 7, dot * 1.5);
  ctx.roundRect(x + dot, y + dot, dot * 5, dot * 5, dot * 0.8);
  ctx.fill('evenodd');
  fillRound(ctx, { x: x + dot * 2, y: y + dot * 2, w: dot * 3, h: dot * 3 }, dot * 0.7);
}

/** The photo fills the screen, and the square with the tag in it sits on a white card. */
function drawOwn(ctx: CanvasRenderingContext2D, { whole, square }: Own, words: string, device: Device, u: number) {
  const { width, height } = ctx.canvas;
  const fill = Math.max(width / whole.naturalWidth, height / whole.naturalHeight);
  const [w, h] = [whole.naturalWidth * fill, whole.naturalHeight * fill];
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(whole, (width - w) / 2, (height - h) * 0.3, w, h);
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.42); // So the clock can be read over any photo.
  sky.addColorStop(0, 'rgb(8 14 34 / 0.5)');
  sky.addColorStop(1, 'rgb(8 14 34 / 0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const [side, rim, round] = [492 * u, 34 * u, 60 * u];
  const card = place(ctx.canvas, side + 2 * rim, side + rim + (words ? 150 : 104) * u, u, device);
  ctx.fillStyle = '#fff';
  fillRound(ctx, card, round);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(card.x + rim, card.y + rim, side, side, round - rim); // Inside a round corner, take off the gap between them.
  ctx.clip();
  ctx.drawImage(square, card.x + rim, card.y + rim, side, side);
  ctx.restore();

  ctx.fillStyle = INK;
  const line = { most: side, x: card.x + card.w / 2 };
  if (words) write(ctx, { ...line, text: words, size: 42 * u, weight: 500, y: card.y + card.h - 86 * u });
  // A phone's own camera can't read a picture, so it has to say where to go.
  write(ctx, { ...line, text: `at ${location.host}`, size: 32 * u, weight: 400, y: card.y + card.h - 40 * u });
}

/** The liquid, with a pane of glass where the card goes. Plain colour if this device can't draw it. */
function drawFolds(ctx: CanvasRenderingContext2D, { colours, seed }: Mix, card: Card, u: number) {
  const { width, height } = ctx.canvas;
  const round = 84 * u;
  const tools = start();
  if (!tools) {
    ctx.fillStyle = colour(colours[1]);
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#eef3ff';
    fillRound(ctx, card, round);
    return;
  }
  const { gl, at } = tools;
  if (gl.canvas.width !== width || gl.canvas.height !== height) Object.assign(gl.canvas, { width, height });
  gl.viewport(0, 0, width, height);
  gl.uniform2f(at('size'), width, height);
  gl.uniform1f(at('unit'), u);
  gl.uniform1f(at('seed'), seed);
  colours.forEach((parts, i) => {
    gl.uniform3fv(at(`c${i}`), parts);
  });
  gl.uniform4f(at('box'), card.x, card.y, card.w, card.h);
  gl.uniform1f(at('round_'), round);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(gl.canvas, 0, 0);
}

/** Draws the whole wallpaper on a canvas of any size. */
export function drawWallpaper(canvas: HTMLCanvasElement, { mix, link, words, device, own }: Design) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const u = device === 'laptop' ? canvas.height / 1500 : canvas.width / 1080;
  if (own) return drawOwn(ctx, own, words, device, u);
  const card = place(canvas, 500 * u, (words ? 580 : 500) * u, u, device);
  drawFolds(ctx, mix, card, u);
  ctx.fillStyle = colour(mix.colours[0], 190); // The wallpaper's own darkest colour, so the code belongs to it.
  const code = 376 * u;
  drawCode(ctx, link, card.x + (card.w - code) / 2, card.y + 62 * u, code);
  const middle = card.x + card.w / 2;
  if (words)
    write(ctx, {
      text: words,
      size: 40 * u,
      weight: 500,
      most: card.w - 90 * u,
      x: middle,
      y: card.y + card.h - 62 * u,
    });
}

/** How big the picture should be. This screen's own size, when it is the right kind of screen. */
function sizeFor(device: Device): [number, number] {
  const touch = matchMedia('(pointer: coarse)').matches;
  const ratio = devicePixelRatio || 1;
  const [short, long] = [screen.width * ratio, screen.height * ratio].sort((a, b) => a - b).map(Math.round);
  if (device === 'laptop') return touch ? [2560, 1600] : [Math.min(long, 3840), Math.min(short, 2400)];
  return touch ? [Math.min(short, 1440), Math.min(long, 3200)] : [1290, 2796];
}

/** Makes the picture and saves it. */
export async function saveWallpaper(design: Design): Promise<'shared' | 'saved'> {
  const [width, height] = sizeFor(design.device);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  await document.fonts.load('500 44px "Geist Variable"');
  drawWallpaper(canvas, design);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), 'image/png'));
  const file = new File([blob], `veetag-${design.device}-wallpaper.png`, { type: 'image/png' });
  // An iPhone only puts a picture in Photos from its share sheet. Others save it straight away.
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
