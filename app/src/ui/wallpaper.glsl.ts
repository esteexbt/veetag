// Folds of coloured liquid with light on them, and a pane of glass for the code.

export const folds = `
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
