// Liquid glass that costs nothing to scroll.
//
// The backdrop and every glass panel on it are drawn once, by the graphics chip,
// into one picture that moves with the page. Panels really bend the light behind
// them: near an edge, each point shows the backdrop from further away, the way a
// thick piece of glass does. It is only drawn again when the layout changes.

const MAX = 12;

const vertex = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const fragment = `
precision highp float;
uniform vec2 size; uniform float dpr; uniform float deep; uniform vec2 origin; uniform float page; uniform float tall; uniform float layer; // 0 backdrop, 1 glass, 2 both
uniform vec4 box[${MAX}]; uniform vec2 look[${MAX}]; // radius, milk
const vec3 NIGHT = vec3(.055,.145,.40), BLUE = vec3(.13,.33,.86), SKY = vec3(.60,.77,1.), PALE = vec3(.93,.955,.99);
const vec3 ORANGE = vec3(1.,.42,.12), GLOW = vec3(1.,.72,.50);

// On a computer the light runs down the page: night behind the headline on the
// left, day behind the cards on the right.
vec3 wide(vec2 p) {
  float y = p.y / tall;
  float x = deep > .5 ? page * (.86 - .16 * y) : page * (.535 - .15 * y);
  float d = (p.x - x) / 620. + .07 * sin(y * 5.2 + .4) + .02 * sin(y * 11. + 1.);
  vec3 top = mix(NIGHT, BLUE, smoothstep(-.95, -.02, d + .10 * sin(y * 4. - 1.)));
  vec3 below = mix(SKY, PALE, smoothstep(.02, .42, d));
  below = mix(below, SKY, .5 * smoothstep(.42, .0, abs(d - 1.05 - .12 * sin(y * 3. + 1.))) * smoothstep(.3, 1., y));
  vec3 c = mix(top, below, smoothstep(-.035, .055, d));
  float along = smoothstep(1.05, .25, y + .10 * sin(y * 9.));
  float light = exp(-pow((d + .005) / .040, 2.)) * along;
  float halo = exp(-pow((d - .055) / .105, 2.)) * along;
  c = mix(c, GLOW, halo * smoothstep(.25, .9, along) * .62);
  return mix(c, mix(vec3(.93, .36, .66), ORANGE, smoothstep(.25, .8, light)), light * .97);
}

vec3 backdrop(vec2 p) {
  p += origin;
  if (page >= 900.) return wide(p);
  vec2 q = vec2(p.x / page, p.y / min(page, 480.)); // Tablets keep a phone's proportions.
  float bend = .15 * sin(q.x * 3.4 + .5) + .05 * sin(q.x * 7. + 1.7);
  float line = deep > .5 ? tall / min(page, 480.) * .70 : .60;
  float d = q.y - line - bend;
  vec3 top = mix(NIGHT, BLUE, smoothstep(-line * 1.05, -.02, d + .10 * sin(q.x * 4. - 1.)));
  vec3 below = mix(SKY, PALE, smoothstep(.02, .42, d));
  below = mix(below, SKY, .55 * smoothstep(.35, .0, abs(q.y - 1.95 - .12 * sin(q.x * 3. + 2.))));
  vec3 c = mix(top, below, smoothstep(-.035, .055, d));
  float along = smoothstep(-.1, .75, q.x + .12 * sin(q.y * 5.));
  float light = exp(-pow((d + .005) / .040, 2.)) * along;
  float halo = exp(-pow((d - .055) / .105, 2.)) * along;
  c = mix(c, GLOW, halo * smoothstep(.25, .9, along) * .62);
  // Fade through pink: orange straight into blue turns brown.
  c = mix(c, mix(vec3(.93, .36, .66), ORANGE, smoothstep(.25, .8, light)), light * .97);
  return c;
}
float edge(vec2 p, vec4 b, float r) {
  vec2 h = b.zw * .5, q = abs(p - b.xy - h) - h + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  vec3 c = layer == 1. ? vec3(0.) : backdrop(p);
  float a = layer == 1. ? 0. : 1.;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 b = box[i]; if (b.z < 1.) break;
    float r = look[i].x, d = edge(p, b, r);
    if (d > 1.) continue;
    vec2 e = vec2(.5, 0.);
    vec2 n = vec2(edge(p + e.xy, b, r) - edge(p - e.xy, b, r), edge(p + e.yx, b, r) - edge(p - e.yx, b, r));
    n /= max(length(n), 1e-3); // Dead centre has no direction.
    float thick = min(min(b.z, b.w) * .5, 26.);
    float lens = pow(clamp(1. + d / thick, 0., 1.), 2.2);
    vec2 pull = -n * lens * thick * 3.1;
    vec3 g = vec3(backdrop(p + pull * .93).r, backdrop(p + pull).g, backdrop(p + pull * 1.07).b);
    g = mix(g, vec3(1.), look[i].y * (1. - lens * .75));
    float shine = pow(abs(dot(n, normalize(vec2(-.55, -.83)))), 2.);
    float rim = smoothstep(-1.7, -.7, d) * smoothstep(.4, -.3, d);
    // On pale blue the edge needs to be bright. On dark blue the same edge is a hard white line.
    float day = smoothstep(.30, .85, dot(g, vec3(.30, .59, .11)));
    g = mix(g, vec3(1.), rim * (.30 + .70 * shine) * mix(.36, 1., day));
    g += lens * lens * .10 * shine;
    g = clamp(g, 0., 1.);
    float cover = smoothstep(.5, -.5, d);
    c = mix(c, g, cover);
    a = mix(a, 1., cover);
  }
  gl_FragColor = vec4(c, a);
}`;

// One drawing surface for the whole app. Starting a new one for every page costs
// a phone long enough to see, right when the page should be moving.
let glass: { gl: WebGLRenderingContext; program: WebGLProgram } | undefined;
function surface() {
  if (glass && !glass.gl.isContextLost()) return glass;
  const gl = document.createElement('canvas').getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true });
  const program = gl && prepare(gl);
  return (glass = gl && program ? { gl, program } : undefined);
}

function prepare(gl: WebGLRenderingContext): WebGLProgram | undefined {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(shader)); return undefined; }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'a');
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return program;
}

/** Draws one layer: the backdrop behind every page, or the glass panels on one page. */
function draw(canvas: HTMLCanvasElement, width: number, height: number, tall: number, layer: 0 | 1 | 2, panels: { box: number[]; look: number[] }[], page: number, origin: { left: number; top: number } = { left: 0, top: 0 }) {
  const tools = surface();
  const ctx = canvas.getContext('2d');
  if (!tools || !ctx) return void canvas.remove(); // The plain gradient behind it stays.
  const { gl, program } = tools;
  const dpr = Math.min(devicePixelRatio || 1, 2, 4096 / Math.max(width, height));
  const w = (canvas.width = Math.round(width * dpr));
  const h = (canvas.height = Math.round(height * dpr));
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
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform2f(at('size'), width, height);
  gl.uniform1f(at('dpr'), dpr);
  gl.uniform1f(at('page'), page);
  gl.uniform2f(at('origin'), origin.left, origin.top);
  gl.uniform1f(at('tall'), tall);
  gl.uniform1f(at('layer'), layer);
  gl.uniform1f(at('deep'), layer === 2 ? 1 : 0);
  gl.uniform4fv(at('box'), box);
  gl.uniform2fv(at('look'), look);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(gl.canvas, 0, gl.canvas.height - h, w, h, 0, 0, w, h);
}

export const paintBackdrop = (canvas: HTMLCanvasElement, width: number, height: number) =>
  draw(canvas, width, height, innerHeight, 0, [], width);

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

export function paint(canvas: HTMLCanvasElement, screen: HTMLElement, glass: HTMLElement[], deep: boolean, origin?: { left: number; top: number }) {
  const panels = glass.map((panel) => {
    const r = placeOf(panel, screen);
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius);
    return {
      box: [r.left, r.top, r.width, r.height],
      look: [Math.min(radius, r.height / 2, r.width / 2), Number(panel.dataset.glass || 0)],
    };
  });
  // Its content decides the height. The canvas steps aside first, or it could never shrink.
  canvas.style.height = '0';
  const height = origin ? screen.scrollHeight : screen.offsetHeight;
  draw(canvas, screen.clientWidth, height, deep ? height : innerHeight, deep ? 2 : 1, panels, document.documentElement.clientWidth, origin);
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
