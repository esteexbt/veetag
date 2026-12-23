// What the glass looks like, point by point. Panels are measured on the page and passed in as `box`.

/** The most panels one page can have. */
export const MAX = 12;

export const glass = `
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
