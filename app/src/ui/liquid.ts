// Liquid glass that costs nothing to scroll.
//
// The backdrop and every glass panel on it are drawn once, by the graphics chip,
// into one picture that moves with the page. Panels really bend the light behind
// them: near an edge, each point shows the backdrop from further away, the way a
// thick piece of glass does. It is only drawn again when the layout changes.
import { glass, MAX } from './glass.glsl.ts';
import { type Painter, startShader } from './shader.ts';

// One drawing surface for the whole app. Starting a new one for every page costs
// a phone long enough to see, right when the page should be moving.
let painter: Painter | undefined;
function surface() {
  if (!painter || painter.gl.isContextLost()) painter = startShader(glass, true);
  return painter;
}

type Panel = { box: number[]; look: number[] };
type Layer = {
  width: number;
  height: number;
  /** The backdrop behind every page, the glass on one page, or both for a page with its own backdrop. */
  kind: 'backdrop' | 'glass' | 'both';
  /** How much of the backdrop is one screen tall, and how wide the page is. */
  tall: number;
  page: number;
  panels?: Panel[];
  origin?: { left: number; top: number };
};
const kinds = { backdrop: 0, glass: 1, both: 2 };

function draw(canvas: HTMLCanvasElement, { width, height, kind, tall, page, panels = [], origin }: Layer) {
  const tools = surface();
  const ctx = canvas.getContext('2d');
  if (!tools || !ctx) return void canvas.remove(); // The plain gradient behind it stays.
  const { gl, at } = tools;
  const dpr = Math.min(devicePixelRatio || 1, 2, 4096 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  Object.assign(canvas, { width: w, height: h });
  canvas.style.height = `${height}px`;
  if (gl.canvas.width < w) gl.canvas.width = w;
  if (gl.canvas.height < h) gl.canvas.height = h;
  gl.viewport(0, 0, w, h);
  const box = new Float32Array(MAX * 4);
  const look = new Float32Array(MAX * 2);
  panels.slice(0, MAX).forEach((panel, i) => {
    box.set(panel.box, i * 4);
    look.set(panel.look, i * 2);
  });
  gl.uniform2f(at('size'), width, height);
  gl.uniform2f(at('origin'), origin?.left ?? 0, origin?.top ?? 0);
  gl.uniform1f(at('dpr'), dpr);
  gl.uniform1f(at('page'), page);
  gl.uniform1f(at('tall'), tall);
  gl.uniform1f(at('layer'), kinds[kind]);
  gl.uniform1f(at('deep'), kind === 'both' ? 1 : 0);
  gl.uniform4fv(at('box'), box);
  gl.uniform2fv(at('look'), look);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(gl.canvas, 0, gl.canvas.height - h, w, h, 0, 0, w, h);
}

export const paintBackdrop = (canvas: HTMLCanvasElement, width: number, height: number) =>
  draw(canvas, { width, height, kind: 'backdrop', tall: innerHeight, page: width });

/** Where a panel sits on its page, whatever is moving it at the moment. */
export function placeOf(panel: HTMLElement, screen: HTMLElement) {
  let left = 0;
  let top = 0;
  for (let at: HTMLElement | null = panel; at && at !== screen; at = at.offsetParent as HTMLElement | null) {
    left += at.offsetLeft;
    top += at.offsetTop;
  }
  return { left, top, width: panel.offsetWidth, height: panel.offsetHeight };
}

/** Draws the glass on a page. `origin` is where the page's own scrolling part starts, when it has one. */
export function paint(
  canvas: HTMLCanvasElement,
  screen: HTMLElement,
  glass: HTMLElement[],
  deep: boolean,
  origin?: { left: number; top: number },
) {
  const panels = glass.map((panel): Panel => {
    const { left, top, width, height } = placeOf(panel, screen);
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius);
    const milk = Number(panel.dataset.glass || 0);
    return { box: [left, top, width, height], look: [Math.min(radius, height / 2, width / 2), milk] };
  });
  // Its content decides the height. The canvas steps aside first, or it could never shrink.
  canvas.style.height = '0';
  const height = origin ? screen.scrollHeight : screen.offsetHeight;
  draw(canvas, {
    width: screen.clientWidth,
    height,
    kind: deep ? 'both' : 'glass',
    tall: deep ? height : innerHeight,
    page: document.documentElement.clientWidth,
    panels,
    origin,
  });
}

/** A picture that tells the browser how far to bend each point under the menu. */
export function lensMap(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  const r = height / 2;
  const thick = r * 0.85;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cx = Math.min(Math.max(x + 0.5, r), width - r);
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - r;
      const far = Math.hypot(dx, dy) || 1;
      const lens = Math.max(0, 1 - (r - far) / thick) ** 2.2;
      const i = (y * width + x) * 4;
      image.data[i] = 128 - (dx / far) * lens * 127;
      image.data[i + 1] = 128 - (dy / far) * lens * 127;
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
