// Lock screen wallpapers: folds of coloured liquid with light on them, and the
// person's code set in glass. Drawn by the graphics chip at the phone's own size.
import qrcode from 'qrcode-generator';

type Colours = [dark: string, main: string, light: string, glow: string];
export const looks: { name: string; colours: Colours }[] = [
  { name: 'Ocean', colours: ['#081a4d', '#1c4fd0', '#8dbdff', '#ff7a33'] },
  { name: 'Ember', colours: ['#2b0a10', '#d63f1a', '#ffae73', '#ffe6c7'] },
  { name: 'Orchid', colours: ['#180d3a', '#6b38dc', '#dc8cff', '#ffd3f0'] },
  { name: 'Lagoon', colours: ['#032b2c', '#0a8c82', '#8fe3cf', '#f3ffe0'] },
  { name: 'Dawn', colours: ['#35407f', '#e9808f', '#ffc9a3', '#fff1dc'] },
  { name: 'Night', colours: ['#050609', '#232733', '#7d879b', '#f1f4fa'] },
];

const fragment = `
precision highp float;
uniform vec2 size; uniform float seed; uniform vec3 c0, c1, c2, c3; uniform vec4 box; uniform float round_, unit;
float fold(vec2 p) {
  p *= 1.15;
  for (int i = 1; i < 5; i++) {
    float k = float(i);
    p += .62 / k * sin(k * 1.35 * p.yx + vec2(seed * 1.7 + k, seed * 1.1 - k * 1.3));
  }
  return sin(p.x * 1.1 + p.y * 1.6) * .5 + .5;
}
vec3 liquid(vec2 px) {
  vec2 p = px / min(size.x, size.y); float e = .006;
  float h = fold(p), x = fold(p + vec2(e, 0.)) - h, y = fold(p + vec2(0., e)) - h;
  vec3 n = normalize(vec3(-x, -y, e * .62));
  vec3 sun = normalize(vec3(-.5, -.75, .62));
  float lit = clamp(dot(n, sun), 0., 1.);
  float shine = pow(clamp(dot(reflect(-sun, n), vec3(0., 0., 1.)), 0., 1.), 22.);
  float edge = pow(1. - n.z, 2.);
  vec3 c = mix(c0, c1, smoothstep(.0, .5, h));
  c = mix(c, c2, smoothstep(.52, 1., h) * .9);
  c *= .60 + .62 * lit;
  // The warm light is added on top, the way light is. Mixed in, it would turn to mud.
  float warm = smoothstep(.55, 1., fold(p * .72 + 3.1)) * smoothstep(.12, .7, h);
  c = mix(c, c1 * .35 + c3 * .85, warm * warm * .92);
  c += c2 * edge * .22 + vec3(1.) * shine * .22;
  // A touch more colour than the sum gives.
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14);
  return c;
}
float side(vec2 p) { vec2 h = box.zw * .5, q = abs(p - box.xy - h) - h + round_; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_; }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec3 c = liquid(p);
  // A calm, darker sky behind the clock.
  c *= mix(.62, 1., smoothstep(.16, .44, p.y / size.y));
  float d = side(p), u = unit;
  if (d < 1.) {
    vec2 e = vec2(1., 0.);
    vec2 n = vec2(side(p + e.xy) - side(p - e.xy), side(p + e.yx) - side(p - e.yx));
    n /= max(length(n), 1e-3);
    float lens = pow(clamp(1. + d / (64. * u), 0., 1.), 2.);
    vec2 pull = -n * lens * 190. * u;
    vec3 g = vec3(liquid(p + pull * .94).r, liquid(p + pull).g, liquid(p + pull * 1.06).b);
    // Pale enough for a camera to read the code, clear enough for the colour to run through.
    float grey = dot(g, vec3(.3, .59, .11));
    vec3 pale = mix(mix(c2, c3, .35), vec3(1.), .52);
    g = mix(pale + (g - grey) * .55, pale, .30) * (.90 + .16 * smoothstep(.1, .8, grey));
    g = mix(g, liquid(p + pull), lens * .62);
    float lightSide = pow(abs(dot(n, normalize(vec2(-.55, -.83)))), 2.);
    g += smoothstep(-4.5 * u, -1.5 * u, d) * (.22 + .78 * lightSide) + lens * lens * .14 * lightSide;
    c = mix(c, min(g, 1.), smoothstep(.7, -.7, d));
  }
  gl_FragColor = vec4(c + (grain(p) - .5) / 90., 1.); // The grain keeps smooth colour from banding.
}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export type Mix = { colours: number[][]; seed: number };
export const mixFor = (look: number, seed: number): Mix => ({ colours: looks[look].colours.map(rgb), seed });
export const between = (a: Mix, b: Mix, t: number): Mix => ({
  seed: a.seed + (b.seed - a.seed) * t,
  colours: a.colours.map((colour, i) => colour.map((v, j) => v + (b.colours[i][j] - v) * t)),
});

let paint: { gl: WebGLRenderingContext; at: (name: string) => WebGLUniformLocation | null } | undefined;
function start() {
  if (paint && !paint.gl.isContextLost()) return paint;
  const gl = document.createElement('canvas').getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return undefined;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(shader)); return undefined; }
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return (paint = { gl, at: (name) => gl.getUniformLocation(program, name) });
}

export type Device = 'phone' | 'laptop';

/** The code's squares, joined where they touch and rounded where they don't. */
function drawCode(ctx: CanvasRenderingContext2D, link: string, left: number, top: number, size: number) {
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const dot = size / n;
  const eye = (row: number, col: number) => (row < 7 && col < 7) || (row < 7 && col >= n - 7) || (row >= n - 7 && col < 7);
  const dark = (row: number, col: number) => row >= 0 && col >= 0 && row < n && col < n && !eye(row, col) && qr.isDark(row, col);
  ctx.beginPath();
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      if (!dark(row, col)) continue;
      const [up, right, down, back] = [dark(row - 1, col), dark(row, col + 1), dark(row + 1, col), dark(row, col - 1)];
      const r = dot * 0.46;
      ctx.roundRect(left + col * dot, top + row * dot, dot + (right ? 0.6 : 0), dot + (down ? 0.6 : 0), [
        up || back ? 0 : r, up || right ? 0 : r, down || right ? 0 : r, down || back ? 0 : r,
      ]);
    }
  ctx.fill();
  for (const [row, col] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const [x, y] = [left + col * dot, top + row * dot];
    ctx.beginPath();
    ctx.roundRect(x, y, dot * 7, dot * 7, dot * 1.5);
    ctx.roundRect(x + dot, y + dot, dot * 5, dot * 5, dot * 0.8);
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.roundRect(x + dot * 2, y + dot * 2, dot * 3, dot * 3, dot * 0.7);
    ctx.fill();
  }
}

/** Their own picture: the photo fills the screen, and the one with the tag hidden in it sits on a white card. */
export type Own = { whole: HTMLImageElement; square: HTMLImageElement };
function drawOwn(ctx: CanvasRenderingContext2D, { whole, square }: Own, words: string, wide: boolean) {
  const { width: w, height: h } = ctx.canvas;
  const u = wide ? h / 1500 : w / 1080;
  const fill = Math.max(w / whole.naturalWidth, h / whole.naturalHeight);
  const [pw, ph] = [whole.naturalWidth * fill, whole.naturalHeight * fill];
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(whole, (w - pw) / 2, (h - ph) * 0.3, pw, ph);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42); // So the clock can be read over any photo.
  sky.addColorStop(0, 'rgb(8 14 34 / 0.5)');
  sky.addColorStop(1, 'rgb(8 14 34 / 0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const [side, rim, bend] = [492 * u, 34 * u, 60 * u];
  const card = { w: side + 2 * rim, h: side + rim + (words ? 150 : 104) * u };
  const x = wide ? w * 0.8 - card.w / 2 : (w - card.w) / 2;
  const y = wide ? h * 0.5 - card.h / 2 : Math.min(h * 0.655 - card.h / 2, h - card.h - 330 * u);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(x, y, card.w, card.h, bend);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + rim, y + rim, side, side, bend - rim); // Inside a round corner, take off the gap between them.
  ctx.clip();
  ctx.drawImage(square, x + rim, y + rim, side, side);
  ctx.restore();
  ctx.fillStyle = '#14223d';
  ctx.textAlign = 'center';
  const write = (text: string, size: number, weight: number, up: number) => {
    let type = size * u;
    do ctx.font = `${weight} ${type}px "Geist Variable", sans-serif`; while (ctx.measureText(text).width > side && (type *= 0.95));
    ctx.fillText(text, x + card.w / 2, y + card.h - up * u);
  };
  if (words) write(words, 42, 500, 86);
  write(`at ${location.host}`, 32, 400, 40); // A phone's own camera can't read a picture.
}

/** Draws the whole wallpaper on a canvas of any size. */
export function drawWallpaper(canvas: HTMLCanvasElement, mix: Mix, link: string, words: string, device: Device, own?: Own) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const wide = device === 'laptop';
  if (own) return drawOwn(ctx, own, words, wide);
  const u = wide ? h / 1500 : w / 1080;
  const card = { w: 500 * u, h: (words ? 580 : 500) * u };
  // Phones: under the clock, over the buttons. Laptops: to the right, clear of the
  // clock, the password box and the corner icons.
  const x = wide ? w * 0.8 - card.w / 2 : (w - card.w) / 2;
  const y = wide ? h * 0.5 - card.h / 2 : Math.min(h * 0.655 - card.h / 2, h - card.h - 330 * u);
  const tools = start();
  if (tools) {
    const { gl, at } = tools;
    const surface = gl.canvas as HTMLCanvasElement;
    if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(at('size'), w, h);
    gl.uniform1f(at('unit'), u);
    gl.uniform1f(at('seed'), mix.seed);
    mix.colours.forEach((colour, i) => gl.uniform3fv(at(`c${i}`), colour));
    gl.uniform4f(at('box'), x, y, card.w, card.h);
    gl.uniform1f(at('round_'), 84 * u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(surface, 0, 0);
  } else {
    ctx.fillStyle = `rgb(${mix.colours[1].map((v) => v * 255).join()})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef3ff';
    ctx.beginPath();
    ctx.roundRect(x, y, card.w, card.h, 84 * u);
    ctx.fill();
  }
  // The wallpaper's own darkest colour, so the code belongs to it.
  ctx.fillStyle = `rgb(${mix.colours[0].map((v) => v * 190).join()})`;
  const code = 376 * u;
  drawCode(ctx, link, x + (card.w - code) / 2, y + 62 * u, code);
  if (words) {
    let type = 40 * u;
    ctx.textAlign = 'center';
    do ctx.font = `500 ${type}px "Geist Variable", sans-serif`; while (ctx.measureText(words).width > card.w - 90 * u && (type *= 0.95));
    ctx.fillText(words, x + card.w / 2, y + card.h - 62 * u);
  }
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
export async function saveWallpaper(mix: Mix, link: string, words: string, device: Device, own?: Own): Promise<'shared' | 'saved'> {
  const [width, height] = sizeFor(device);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  await document.fonts.load('500 44px "Geist Variable"');
  drawWallpaper(canvas, mix, link, words, device, own);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), 'image/png'));
  const file = new File([blob], `veetag-${device}-wallpaper.png`, { type: 'image/png' });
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
