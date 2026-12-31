/** Ready-made layers. Each takes times in seconds and places in world units (see README.md) and returns a `Layer`. */
import { BODY } from './body';
import type { Layer, Vec3 } from './engine';

type Span = { from?: number; to?: number };
type Dynamic<T> = T | ((t: number) => T);
const read = <T>(v: Dynamic<T>, t: number) => (typeof v === 'function' ? (v as (t: number) => T)(t) : v);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Seeded, so a scene is the same every time. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/** For layers whose place may move. */
const moving = (v: Dynamic<Vec3>) => (typeof v === 'function' ? v : undefined);
const alive = (t: number, { from = -Infinity, to = Infinity }: Span) => t >= from && t < to;

/** Loose dust in a soft ball, carried by `wind`. Fast wind makes it rain. */
export function haze(o: Span & { count: number; at: Dynamic<Vec3>; radius: Vec3; wind?: Vec3; light: Dynamic<number>; size?: number; shutter?: number; floor?: number; flat?: boolean; mirror?: Layer['mirror'] }): Layer {
  return {
    kind: 'dust', count: o.count, mirror: o.mirror,
    glsl: `
uniform vec3 uAt, uRadius, uWind; uniform float uFloor, uFlat;
vec3 at(int id, float t, out float light) {
  vec3 h = rnd3(id, 1) * 2.0 - 1.0, w = uWind * (0.55 + 0.9 * rnd(id, 4));
  vec3 q = fract((h + (w * (uClock + t - uT) - uAt) / uRadius) * 0.5 + 0.5) * 2.0 - 1.0; // still in the world while the ball moves over it
  if (uFlat > 0.5) q.y = h.y * 0.02;
  float r2 = uFlat > 0.5 ? dot(q.xz, q.xz) : dot(q, q);
  light = exp(-r2 * 3.2) * pow(rnd(id, 5), 4.0) * 2.7 * (0.55 + 0.45 * sin(uClock * (3.0 + 9.0 * rnd(id, 6)) + float(id)));
  gSize = 0.65 + 0.5 * rnd(id, 7);
  vec3 p = uAt + q * uRadius + flow(q * 2.0 + h, uClock * 0.5) * 0.02;
  if (p.y < uFloor) light = 0.0;
  return p;
}`,
    at: (t) => (alive(t, o) ? { uAt: read(o.at, t), uRadius: o.radius, uWind: o.wind ?? [0, 0, 0], uLight: read(o.light, t), uSize: o.size ?? 1, uShutter: o.shutter ?? 1 / 30, uFloor: o.floor ?? -1e3, uFlat: o.flat ? 1 : 0 } : null),
  };
}

let body: Float32Array | null = null;
function bodyPoints() {
  if (body) return body;
  const raw = Uint8Array.from(atob(BODY), (c) => c.charCodeAt(0)), u = new Uint16Array(raw.buffer);
  body = Float32Array.from(u, (v, i) => (i % 4 === 3 ? v : v / 65535 - (i % 4 === 1 ? 0 : 0.5)));
  return body;
}

/** A standing person. `form` 0..1 gathers them out of the air; `blow` (seconds since the hit) tears them away sideways. */
export function figure(o: Span & { feet: Vec3; height: number; light: Dynamic<number>; form?: Dynamic<number>; blow?: Dynamic<number>; yaw?: Dynamic<number>; mirror?: Layer['mirror'] }): Layer {
  return {
    kind: 'dust', count: 48000, mirror: o.mirror, data: { uBody: { width: 128, height: 125, values: bodyPoints() } },
    glsl: `
uniform sampler2D uBody; uniform vec3 uFeet; uniform float uTall, uForm, uBlow, uYaw;
vec3 at(int id, float t, out float light) {
  int i = id % 16000; vec4 b = texelFetch(uBody, ivec2(i % 128, i / 128), 0);
  float now = uClock + t - uT, tick = floor(now * 7.0 + rnd(id, 1) * 7.0);
  vec3 p = b.xyz * vec3(1.22, 1.0, 1.1) + bell(id, 20) * 0.026;
  p.xz = mat2(cos(uYaw), sin(uYaw), -sin(uYaw), cos(uYaw)) * p.xz;
  p += flow(p * 9.0 + rnd(id, 9), now * 0.9) * 0.026;
  // blotches of light that crawl over the body
  float patchy = 0.5 + 0.5 * sin(p.x * 31.0 + 2.0 * sin(p.y * 23.0 + now)) * sin(p.y * 27.0 - now * 0.8 + 2.0 * sin(p.x * 19.0));
  light = (b.w < 0.5 ? 0.55 : b.w < 1.5 ? 0.8 : 1.2) * (0.2 + 1.3 * patchy) * (0.3 + 1.4 * pow(rnd(id * 31 + int(tick), 2), 2.0));
  light *= (1.0 - 0.6 * smoothstep(0.55, 0.0, p.y)) * (1.0 - 0.35 * smoothstep(0.84, 0.9, p.y));
  float f = smoothstep(0.0, 1.0, clamp(uForm * 1.7 - 0.7 * rnd(id, 3), 0.0, 1.0));
  vec3 cloud = bell(id, 11) * vec3(0.75, 0.55, 0.5) + vec3(0.0, 0.45, 0.0);
  p = mix(cloud, p, f); light *= mix(0.25, 1.0, f * f);
  p = uFeet + p * uTall;
  float a = max(0.0, uBlow - 0.05 * rnd(id, 5) + (t - uT));
  float go = a * a * 48.0 * rnd(id, 6); p.x -= go; p.y = mix(p.y, uFeet.y + uTall * 0.5 + (rnd(id, 14) + rnd(id, 15) - 1.0) * 0.14 * sqrt(max(0.0, 1.0 - go / 0.82)), smoothstep(0.0, 0.1, go));
  light *= exp(-uBlow * 5.0 * rnd(id, 10));
  return p;
}`,
    at: (t) => (alive(t, o) ? { uFeet: o.feet, uTall: o.height, uLight: read(o.light, t), uForm: read(o.form ?? 1, t), uBlow: read(o.blow ?? 0, t), uYaw: read(o.yaw ?? 0, t), uSize: 0.95, uShutter: 1 / 60 } : null),
  };
}

/** Dust shed by something moving along `path(t)`: a thin neck behind the head, a knot, then a wide ribbon. */
export function comet(o: Span & { from: number; to: number; path: (t: number) => Vec3; count: number; life: number; width: [neck: number, tail: number]; light: Dynamic<number>; until?: number; knot?: number; spray?: number; mirror?: Layer['mirror'] }): Layer {
  const until = o.until ?? o.to, n = 256, values = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) values.set([...o.path(o.from + ((until - o.from) * i) / (n - 1)), 0], i * 4);
  return {
    kind: 'dust', count: o.count, mirror: o.mirror, data: { uPath: { width: n, height: 1, values } },
    glsl: `
uniform sampler2D uPath; uniform vec2 uSpan, uWidth; uniform float uLife, uKnot, uSpray;
vec3 onPath(float t) {
  float x = clamp((t - uSpan.x) / (uSpan.y - uSpan.x), 0.0, 1.0) * 255.0, i = min(floor(x), 254.0);
  return mix(texelFetch(uPath, ivec2(int(i), 0), 0).xyz, texelFetch(uPath, ivec2(int(i) + 1, 0), 0).xyz, x - i);
}
vec3 at(int id, float t, out float light) {
  // reborn every life; the birth is fixed while the shutter is open
  float lap = floor((uT - uSpan.x) / uLife - rnd(id, 1)), born = uSpan.x + (lap + rnd(id, 1)) * uLife, age = t - born;
  int s = id + int(lap + 2.0) * 7919;
  light = 0.0;
  if (born < uSpan.x || born > uSpan.y || age < 0.0) return vec3(0.0, 0.0, 99.0);
  float k = age / uLife, open = smoothstep(uKnot * 0.55, uKnot * 1.5, age), w = mix(uWidth.x, uWidth.y, open) * (1.0 + 0.8 * k);
  vec3 p = onPath(born), dir = normalize(onPath(born + 0.015) - onPath(born - 0.015) + 1e-5);
  vec3 side = normalize(cross(dir, vec3(0.13, 0.2, 1.0))), up = cross(side, dir);
  // two filaments at the neck, a hollow-ish tube further back
  float a = rnd(s, 2) * TAU, r = sqrt(rnd(s, 3)) * 0.75 + abs(bell(s, 4).x) * (rnd(s, 16) < 0.16 ? 1.5 : 0.35);
  vec2 neck = vec2(rnd(s, 7) < 0.5 ? -1.0 : 1.0, 0.0) * (0.6 + 0.3 * rnd(s, 8)) * smoothstep(0.0, uKnot * 0.5, age) * (1.0 - 0.6 * smoothstep(uKnot * 0.6, uKnot, age));
  vec2 d = mix(neck * 0.7 + bell(s, 17).xy * (0.35 + 0.5 * smoothstep(0.0, uKnot, age)), vec2(cos(a), sin(a)) * r, open) * w;
  p += side * d.x + up * d.y + flow(p * 5.0, uT * 0.8) * 0.025 * k + dir * (rnd(s, 9) - 0.2) * uSpray * age * exp(-age * 5.0);
  light = (1.0 - k) * (1.0 - k) * (0.45 + 1.7 * exp(-pow((age - uKnot) / (uKnot * 0.3), 2.0))) * (0.1 + 4.2 * pow(rnd(s, 10), 5.0)) * (0.6 + 0.6 * sin(born * 40.0 + a * 2.0) * sin(born * 23.0)) * mix(0.45, 1.0, smoothstep(uKnot * 0.5, uKnot * 0.9, age));
  return p;
}`,
    at: (t) => (alive(t, o) ? { uSpan: [o.from, until], uLife: o.life, uWidth: o.width, uKnot: o.knot ?? 0.12, uSpray: o.spray ?? 0, uShutter: 1 / 80, uLight: read(o.light, t) } : null),
  };
}

export type Strand = { points: Vec3[]; born: number; dur: number };
const ACROSS = 96;
function strandData(strands: Strand[]) {
  const paths = new Float32Array(strands.length * ACROSS * 4), meta = new Float32Array(strands.length * 4);
  strands.forEach(({ points, born, dur }, k) => {
    const fine: Vec3[] = [], steps = 40, last = points.length - 1, p = (i: number) => points[clamp(i, 0, last)];
    for (let i = 0; i < last; i++) for (let j = 0; j < steps; j++) {
      const u = j / steps, a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
      fine.push([0, 1, 2].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * u * u + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * u * u * u)) as Vec3);
    }
    fine.push(points[last]);
    const at = [0];
    for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(...fine[i].map((v, x) => v - fine[i - 1][x])));
    const length = at[at.length - 1];
    for (let i = 0, j = 0; i < ACROSS; i++) {
      const want = (length * i) / (ACROSS - 1);
      while (j < at.length - 2 && at[j + 1] < want) j++;
      const u = clamp((want - at[j]) / (at[j + 1] - at[j] || 1));
      paths.set([...fine[j].map((v, x) => v + (fine[j + 1][x] - v) * u), length], (k * ACROSS + i) * 4);
    }
    meta.set([born, dur, length, k], k * 4);
  });
  return { uPaths: { width: ACROSS, height: strands.length, values: paths }, uMeta: { width: strands.length, height: 1, values: meta } };
}

/**
 * Bright points that race along paths and leave a line behind; the line opens into a helix and cools down.
 * `radius` 0 keeps the lines straight. `heads` adds the little squares.
 */
export function threads(o: Span & {
  strands: Strand[]; light?: Dynamic<number>;
  /** Helix size, and how many turns per unit of length. */
  radius?: number; turns?: number;
  /** Lines per strand. */
  ply?: number;
  hot?: number; dim?: number;
  /** Seconds the bright part lasts behind the head, and seconds for the rest to fade. */
  heat?: number; fade?: number;
  /** Starts from nothing instead of a hard end. */
  fadeIn?: boolean;
  /** How far old line wanders. */
  drift?: number; size?: number; heads?: boolean; origin?: Dynamic<Vec3>; delay?: Dynamic<number>;
}): Layer[] {
  const ply = o.ply ?? 2, data = strandData(o.strands);
  const glsl = (head: boolean) => `
uniform sampler2D uPaths, uMeta; uniform vec3 uOrigin; uniform float uPly, uRadius, uTurns, uHot, uDim, uHeat, uFade, uDrift, uDelay, uHeadSize, uRoot;
vec4 onPath(int k, float s) {
  float x = clamp(s, 0.0, 1.0) * ${ACROSS - 1}.0, i = min(floor(x), ${ACROSS - 2}.0);
  return mix(texelFetch(uPaths, ivec2(int(i), k), 0), texelFetch(uPaths, ivec2(int(i) + 1, k), 0), x - i);
}
vec3 strand(int id, float u, float t, out float light) {
  int n = int(uPly), k = id / n; float one = float(id % n);
  vec4 m = texelFetch(uMeta, ivec2(k, 0), 0);
  float x = (t - uDelay - m.x) / m.y; light = 0.0;
  if (x <= 0.0) return vec3(0.0, 0.0, 99.0);
  float head = 1.0 - pow(1.0 - min(x, 1.0), 2.2), s = u * head;
  float age = max(0.0, (x - 1.0 + pow(1.0 - min(s, 0.9999), 1.0 / 2.2)) * m.y);
  vec4 p = onPath(k, s); vec3 dir = normalize(onPath(k, s + 0.012).xyz - onPath(k, s - 0.012).xyz + 1e-5);
  vec3 side = normalize(cross(dir, vec3(0.11, 0.17, 1.0))), up = cross(side, dir);
  float own = rnd(k, 3), open = smoothstep(0.03, 0.3, age) * smoothstep(0.0, 0.05, s), a = one / uPly * TAU + s * m.z * uTurns * (0.75 + 0.5 * rnd(k, 6)) * TAU + float(k) * 2.4 + t * 0.7;
  vec3 q = p.xyz + (side * cos(a) + up * sin(a)) * uRadius * open * (0.25 + 1.3 * own * own) * (0.8 + 0.4 * sin(s * 9.0 + float(k)))
    + flow(p.xyz * 2.2 + rnd(k, 4) * 0.8, t * 0.6) * uDrift * min(age, 2.0) + flow(p.xyz * 9.0 + float(k), t) * uDrift * 0.09 * min(age * 3.0, 1.0);
  float tip = smoothstep(uHeat * 1.6, 0.0, age);
  light = uHot * tip * tip + uDim * exp(-age / uFade) * (0.3 + 1.2 * rnd(k, 5));
  light *= mix(1.0, smoothstep(0.0, 0.12, s), uRoot); gSize = 0.72 + tip * 0.6;
  return uOrigin + q;
}
${head ? 'vec3 at(int id, float t, out float light) { vec3 p = strand(id * int(uPly), 1.0, t, light); vec4 m = texelFetch(uMeta, ivec2(id, 0), 0); light = light > 0.0 ? exp(-max(0.0, t - uDelay - m.x - m.y) * 3.0) : 0.0; gHalf = vec2(uHeadSize); return p; }' : 'vec3 at(int id, float u, float t, out float light) { return strand(id, u, t, light); }'}`;
  const at = (light: number) => (t: number) => {
    const delay = read(o.delay ?? 0, t);
    if (!alive(t - delay, o)) return null;
    return { uOrigin: read(o.origin ?? [0, 0, 0], t), uDelay: delay, uPly: ply, uRadius: o.radius ?? 0.018, uTurns: o.turns ?? 7, uHot: o.hot ?? 1.5, uDim: o.dim ?? 0.3, uHeat: o.heat ?? 0.12, uFade: o.fade ?? 2, uDrift: o.drift ?? 0.05, uHeadSize: 4.5, uRoot: o.fadeIn ? 1 : 0, uSize: o.size ?? 1, uLight: read(o.light ?? 1, t) * light };
  };
  const lines: Layer = { kind: 'line', count: o.strands.length * ply, pieces: 200, glsl: glsl(false), data, at: at(1) };
  return o.heads === false ? [lines] : [lines, { kind: 'box', count: o.strands.length, glsl: glsl(true), data, at: at(0.9) }];
}

/** Little hollow squares (or frames, with `half` in px) around points. */
export function frames(o: Span & { points: (t: number) => { at: Vec3; half?: [number, number]; light?: number }[]; max: number }): Layer {
  return {
    kind: 'box', count: o.max, glsl: `
uniform vec4 uBoxes[${o.max}], uHalves[${o.max}];
vec3 at(int id, float t, out float light) { light = uHalves[id].z; gHalf = uHalves[id].xy; return uBoxes[id].xyz; }`,
    at: (t) => {
      if (!alive(t, o)) return null;
      const out: Record<string, readonly number[]> = {};
      const points = o.points(t);
      for (let i = 0; i < o.max; i++) { const p = points[i]; out[`uBoxes[${i}]`] = p ? [...p.at, 1] : [0, 0, 0, 0]; out[`uHalves[${i}]`] = p ? [...(p.half ?? [11, 11]), p.light ?? 0.9, 0] : [1, 1, 0, 0]; }
      return out;
    },
  };
}

/** A bubble of fine rings that swells open and turns. `wobble` crumples it, `petals` folds it like a flower. */
export function shell(o: Span & { born: number; at: Dynamic<Vec3>; radius: Dynamic<number>; count: number; light: Dynamic<number>; rings?: number; axis?: Vec3; wobble?: Dynamic<number>; petals?: number; fill?: number; spin?: number; size?: number }): Layer {
  return {
    kind: 'dust', count: o.count, origin: moving(o.at),
    glsl: `
uniform vec3 uAt, uAxis; uniform float uRadius, uRings, uWobble, uPetals, uFill, uSpin;
vec3 at(int id, float t, out float light) {
  bool inner = rnd(id, 1) < uFill; float ring = floor(rnd(id, 2) * uRings), c = 1.0 - 2.0 * (ring + 0.5) / uRings;
  c += (rnd(int(ring), 12) - 0.5) * 0.06; c = clamp(c, -0.999, 0.999);
  float a = rnd(id, 3) * TAU + t * uSpin * (0.6 + rnd(int(ring), 8)) , r = sqrt(max(0.0, 1.0 - c * c));
  vec3 p = vec3(r * cos(a), r * sin(a), c);
  p *= 1.0 + bell(id, 13).x * 0.006;
  light = (0.35 + rnd(id, 4) * 0.6) * (0.15 + 2.2 * pow(rnd(int(ring), 11), 2.5)) * smoothstep(1.0, 0.9, abs(c));
  if (inner) {
    p = onSphere(rnd(id, 5), rnd(id, 6)) * pow(rnd(id, 7), 0.5);
    float s = t * uSpin * 1.4 / (0.35 + length(p.xy)); p.xy = mat2(cos(s), sin(s), -sin(s), cos(s)) * p.xy;
    light = 0.35 + 1.2 * pow(rnd(id, 4), 4.0);
  }
  p *= 1.0 + uPetals * 0.16 * (abs(sin(atan(p.y, p.x) * 2.5 + p.z * 3.0 + 0.6 * sin(p.x * 4.0))) - 0.5);
  p = turn(uAxis) * p;
  p += flow(p * 1.5 + 3.0, t * 0.9) * uWobble;
  return uAt + p * uRadius;
}`,
    at: (t) => (t >= o.born && alive(t, o) ? { uAt: read(o.at, t), uRadius: read(o.radius, t), uRings: o.rings ?? 60, uAxis: o.axis ?? [0.35, 0.25, 0], uWobble: read(o.wobble ?? 0.05, t), uPetals: o.petals ?? 0, uFill: o.fill ?? 0.25, uSpin: o.spin ?? 0.8, uSize: o.size ?? 0.85, uLight: read(o.light, t), uShutter: 1 / 40 } : null),
  };
}

/** Rays thrown out from a point, slowed by the air and then pulled down. */
export function burst(o: Span & { born: Dynamic<number>; at: Dynamic<Vec3>; light: Dynamic<number>; rays?: number; count?: number; speed?: number; drag?: number; gravity?: number; tail?: number; lasts?: number }): Layer {
  return {
    kind: 'dust', count: o.count ?? 30000,
    glsl: `
uniform vec3 uAt; uniform float uBorn, uRays, uSpeed, uDrag, uGravity, uTail, uLasts;
vec3 at(int id, float t, out float light) {
  int ray = int(rnd(id, 1) * uRays); float lag = pow(rnd(id, 2), 1.4), age0 = t - uBorn;
  float age = age0 * (1.0 - lag * mix(0.95, uTail, smoothstep(0.3, 1.25, age0)) * (0.6 + 0.4 * rnd(ray, 3)));
  vec3 dir = onSphere(rnd(ray, 4), rnd(ray, 5)); dir.z *= 0.75;
  float v = uSpeed * (0.62 + 0.5 * pow(rnd(ray, 6), 0.6)), far = v * (1.0 - exp(-uDrag * age)) / uDrag;
  vec3 p = uAt + dir * far + bell(id, 7) * (0.004 + 0.01 * lag * age0) + flow(dir * 3.0, t) * 0.02 * age;
  p.y -= 0.5 * uGravity * age * age;
  light = (0.34 + 1.6 * pow(1.0 - lag, 9.0)) * (0.35 + rnd(ray, 9)) * smoothstep(uLasts, uLasts * 0.25, age0) * (0.4 + 0.9 * rnd(id, 10));
  light *= 0.6 + 0.4 * sin(float(ray) * 3.0 + uT * 31.0);
  return p;
}`,
    at: (t) => {
      const born = read(o.born, t), lasts = o.lasts ?? 2;
      return t >= born && t < born + lasts && alive(t, o) ? { uAt: read(o.at, born), uBorn: born, uRays: o.rays ?? 260, uSpeed: o.speed ?? 3.7, uDrag: o.drag ?? 2, uGravity: o.gravity ?? 1, uTail: o.tail ?? 0.2, uLasts: lasts, uSize: 0.92, uShutter: 1 / 45, uLight: read(o.light, t) } : null;
    },
  };
}

/** A see-through seed: an outer net, a ring of petals, a coil and a bright core. `melt` 0..1 draws it into the core. */
export function orb(o: Span & { at: Dynamic<Vec3>; core?: Dynamic<Vec3>; radius: Dynamic<number>; light: Dynamic<number>; count?: number; petals?: number; melt?: Dynamic<number>; tilt?: Dynamic<Vec3>; squash?: Dynamic<Vec3> }): Layer {
  return {
    kind: 'dust', count: o.count ?? 140000, origin: moving(o.at),
    glsl: `
uniform vec3 uAt, uCore, uTilt, uSquash; uniform float uRadius, uPetals, uMelt;
// a fine net over a thin skin: some grains sit on the lines, the rest fill between
vec2 net(int id, float n, float m) { vec2 g = vec2(rnd(id, 2), rnd(id, 3)); float k = rnd(id, 4); if (k < 0.43) g.x = floor(g.x * n) / n; else if (k < 0.86) g.y = (floor(g.y * m) + 0.5) / m; return g; }
vec3 ball(vec2 g) { float c = 1.0 - 2.0 * g.y, r = sqrt(max(0.0, 1.0 - c * c)), a = g.x * TAU; return vec3(r * cos(a), r * sin(a), c); }
vec3 at(int id, float t, out float light) {
  float part = rnd(id, 1); vec3 p; light = 0.6;
  if (part < 0.27) { // outer skin, twisted both ways so its net crosses in diamonds
    vec2 g = net(id, 48.0, 30.0); g.x += (g.y - 0.5) * 0.7 * (id % 2 == 0 ? 1.0 : -1.0); p = ball(g);
    p *= 1.0 + 0.05 * sin(atan(p.y, p.x) * 3.0 + t * 1.3) + (id % 3 == 0 ? 0.05 : 0.0); light = 0.4;
  } else if (part < 0.46) { // a second skin hanging loose on one side
    vec2 g = net(id, 60.0, 26.0); p = ball(g) * vec3(1.02, 1.08, 0.12); p = turn(vec3(0.35 * sin(t * 1.1), 0.4 * cos(t), t * 0.9)) * p;
    p += vec3(0.5 * cos(t * 0.9 - 9.0), 0.24 * sin(t * 1.3), 0.0); light = 0.42;
  } else if (part < 0.76) { // petals: cups pressed against the skin
    float k = floor(rnd(id, 5) * uPetals), a = (k + 0.5 + 0.25 * sin(k * 7.0)) / uPetals * TAU + t * 0.35; vec2 g = net(id, 34.0, 20.0);
    p = ball(g); p.z *= 0.6; p.x += 0.55 * (1.0 - p.y * p.y) - 0.3; p *= vec3(0.33, 0.29, 0.34) * (0.7 + 0.65 * rnd(int(k), 15));
    p = turn(vec3(sin(t * 0.8 + k) * 0.8, cos(t * 0.6 + k * 2.0) * 0.8, 0.9 * sin(k * 5.0 + t * 0.7))) * p;
    p.x += 0.66; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; light = 0.6;
  } else if (part < 0.95) { // coil
    vec2 g = net(id, 80.0, 16.0); float a = g.x * TAU, b = g.y * TAU + a * 2.0, r = 0.34 + 0.17 * cos(b) * (1.0 + 0.5 * sin(a * 2.0 + t));
    p = vec3(cos(a) * r, sin(a) * r, 0.16 * sin(b)); p = turn(vec3(0.6 * sin(t), 0.6 * cos(t * 0.8), t)) * p; light = 0.55;
  } else { p = onSphere(rnd(id, 6), rnd(id, 7)) * pow(rnd(id, 8), 0.4); light = 0.5; }
  p += flow(p * 2.4, t * 0.8) * 0.04 + bell(id, 12) * 0.0035;
  vec3 q = uAt + turn(uTilt) * (p * uSquash) * uRadius;
  light *= 0.45 + 1.1 * rnd(id, 9);
  if (uMelt > 0.0) { // rises like a flame, then is drawn down into the core
    float m = clamp(uMelt * 2.2 - 1.2 * rnd(id, 10), 0.0, 1.0), h0 = pow(rnd(id, 11), 1.5), h = h0 * (1.0 - uMelt * 0.72);
    vec3 fire = uCore + vec3(bell(id, 13).x * 0.17 * sin(pow(h0, 0.7) * 3.05) * (1.0 - uMelt * 0.88), 0.02 + h * 0.62, bell(id, 14).x * 0.06);
    q = mix(q, fire, m * m * (3.0 - 2.0 * m)); light *= mix(1.0, 0.9, m);
  }
  return q;
}`,
    at: (t) => {
      if (!alive(t, o)) return null;
      const at = read(o.at, t);
      return { uAt: at, uCore: read(o.core ?? at, t), uRadius: read(o.radius, t), uTilt: read(o.tilt ?? [0, 0, 0], t), uSquash: read(o.squash ?? [1, 1, 1], t), uPetals: o.petals ?? 11, uMelt: read(o.melt ?? 0, t), uLight: read(o.light, t), uSize: 0.66, uShutter: 1 / 110 };
    },
  };
}

/** Soft beams fanning out of a point. `beams` lists their angle, half width and brightness at a moment. */
export function rays(o: Span & { at: Dynamic<Vec3>; reach: number; beams: (t: number) => [angle: number, spread: number, light: number][]; light: number }): Layer {
  return {
    kind: 'dust', count: 9000, origin: moving(o.at),
    glsl: `
uniform vec3 uAt; uniform float uReach; uniform vec3 uBeams[4];
vec3 at(int id, float t, out float light) {
  vec3 b = uBeams[id % 4]; float r = fract(rnd(id, 1) + t * (0.8 + rnd(id, 4))), a = b.x + (rnd(id, 2) + rnd(id, 3) - 1.0) * b.y;
  light = b.z * pow(1.0 - r, 1.6) * smoothstep(0.0, 0.3, r) * rnd(id, 6); gSize = 3.5;
  return uAt + vec3(cos(a), sin(a), bell(id, 5).x * 0.2) * r * uReach;
}`,
    at: (t) => {
      if (!alive(t, o)) return null;
      const out: Record<string, number | readonly number[]> = { uAt: read(o.at, t), uReach: o.reach, uLight: o.light, uShutter: 1 / 20 }, b = o.beams(t);
      for (let i = 0; i < 4; i++) out[`uBeams[${i}]`] = b[i] ?? [0, 0, 0];
      return out;
    },
  };
}

/** A whirl of dust with a hollow eye. Pair it with `field.pull` to swallow everything. */
export function vortex(o: Span & { from: number; to: number; at: Vec3; radius: number; count?: number; light: Dynamic<number>; turns?: number }): Layer {
  return {
    kind: 'dust', count: o.count ?? 26000,
    glsl: `
uniform vec3 uAt; uniform float uRadius, uTurns; uniform vec2 uSpan;
vec3 at(int id, float t, out float light) {
  float k = clamp((t - uSpan.x) / (uSpan.y - uSpan.x), 0.0, 1.0), r0 = 0.12 + pow(rnd(id, 1), 0.7), in_ = 1.0 - pow(k, 5.0);
  float r = r0 * in_, a = rnd(id, 2) * TAU - uTurns * TAU * k * k / (0.35 + r0);
  vec3 p = vec3(cos(a) * r, sin(a) * r * 0.8, bell(id, 3).x * 0.3 * in_); p.xy += bell(id, 5).xy * 0.05 * in_;
  p += flow(p * 4.0, uSpan.x) * 0.05 * in_; light = (0.12 + 2.4 * pow(rnd(id, 4), 6.0)) * smoothstep(1.3, 0.3, r0);
  return uAt + turn(vec3(0.35, 0.25, 0.0)) * p * uRadius;
}`,
    at: (t) => (alive(t, o) ? { uAt: o.at, uRadius: o.radius, uTurns: o.turns ?? 0.35, uSpan: [o.from, o.to], uLight: read(o.light, t), uShutter: 1 / 80 } : null),
  };
}

/** Something hits the floor: a flat, ragged disc races out, then lifts into mist. */
export function splash(o: Span & { born: number; at: Vec3; radius: number; light: Dynamic<number>; count?: number; mirror?: Layer['mirror'] }): Layer {
  return {
    kind: 'dust', count: o.count ?? 42000, mirror: o.mirror,
    glsl: `
uniform vec3 uAt; uniform float uBorn, uRadius;
vec3 at(int id, float t, out float light) {
  float age = max(0.0, t - uBorn), a = rnd(id, 1) * TAU, k = 1.0 - exp(-age * 7.5);
  float ragged = 0.72 + 0.2 * sin(a * 5.0 + 1.0) * sin(a * 3.0) + 0.16 * sin(a * 17.0 + age * 2.0) + 0.1 * rnd(int(a * 40.0), 6);
  float vein = rnd(id, 7) < 0.6 ? 1.0 : 0.0; a = mix(a, (floor(a * 9.0) + 0.5) / 9.0 + (rnd(int(a * 9.0), 8) - 0.5) * 0.1 + bell(id, 10).x * 0.02, vein);
  float r = pow(rnd(id, 2), 0.85) * ragged * (k + 0.14 * age), late = smoothstep(0.35, 1.3, age);
  vec3 p = vec3(cos(a) * r, 0.0, sin(a) * r * 1.0) * uRadius;
  p.y = (0.006 + 0.014 * rnd(id, 3) + pow(rnd(id, 4), 3.0) * 0.08) + late * bell(id, 9).x * 0.035 + 0.02 * late * sin(p.x * 6.0 + age);
  p += flow(p * 3.0, t * 0.5) * vec3(0.05, 0.012, 0.05) * age;
  light = (0.06 + 2.2 * pow(rnd(id, 5), 5.0)) * (0.35 + 1.3 * pow(rnd(int(a * 9.0), 11), 2.0)) * exp(-age * 1.15) * mix(1.0, 0.75, late) * smoothstep(1.05, 0.5, r / (k + 0.01)); gSize = 1.0 + 4.0 * late;
  light /= 1.0 + 9.0 * late;
  return uAt + p;
}`,
    at: (t) => (t >= o.born && alive(t, o) ? { uAt: o.at, uBorn: o.born, uRadius: o.radius, uLight: read(o.light, t), uShutter: 1 / 40 } : null),
  };
}

/** One soft bright point. */
export function core(o: Span & { at: Dynamic<Vec3>; radius: Dynamic<number>; light: Dynamic<number>; mirror?: Layer['mirror'] }): Layer {
  return {
    kind: 'dust', count: 600, mirror: o.mirror, origin: moving(o.at), glsl: `
uniform vec3 uAt; uniform float uRadius;
vec3 at(int id, float t, out float light) { light = 0.6; gSize = 1.0 + uRadius * 120.0; return uAt + bell(id, 1) * uRadius * (0.35 + 1.1 * rnd(id, 12)); }`,
    at: (t) => (alive(t, o) ? { uAt: read(o.at, t), uRadius: read(o.radius, t), uLight: read(o.light, t) } : null),
  };
}

const slots = (name: string, max: number, values: (readonly number[] | undefined)[], empty: readonly number[]) => {
  const out: Record<string, readonly number[]> = {};
  for (let i = 0; i < max; i++) out[`${name}[${i}]`] = values[i] ?? empty;
  return out;
};

export type Bloom = { at: Vec3; born: number; size: number; life: number; light?: number };
/** How far open a bloom is after `age` seconds, 0..1: what you see is what it touches. */
export const opened = (age: number, life: number) => (age < 0 || age > life ? 0 : (1 - Math.exp(-age * 6)) * (1 - ease(life - 0.4, life, age)));
/** Many small bubbles, each popping open on its own clock: rings, dust and a few rays. For anything that goes off in numbers. */
export function blooms(o: { max: number; list: (t: number) => Bloom[]; count?: number }): Layer {
  // the grains are shared by whatever is open, but one bloom alone doesn't get them all
  const count = o.count ?? 130000, FEW = 7;
  return {
    kind: 'dust', count,
    glsl: `
uniform vec4 uBloom[${o.max}], uTone[${o.max}]; uniform float uOpen;
vec3 at(int id, float t, out float light) {
  int k = id % int(uOpen); vec4 b = uBloom[k]; float age = max(0.0, t - b.w), life = uTone[k].y, part = rnd(id, 1); light = 0.0;
  if (uTone[k].z <= 0.0 || uT < b.w || uT > b.w + life + 0.5) return vec3(0.0, 0.0, 99.0);
  float open = (1.0 - exp(-age * 6.0)) * (1.0 - smoothstep(life - 0.4, life, age)), fade = 1.0 - smoothstep(life - 0.5, life, age);
  vec3 p;
  if (part < 0.6) {
    float ring = floor(rnd(id, 2) * 34.0), c = clamp(1.0 - 2.0 * (ring + 0.5) / 34.0 + (rnd(int(ring), 12) - 0.5) * 0.06, -0.99, 0.99), r = sqrt(1.0 - c * c);
    float a = rnd(id, 3) * TAU + t * (0.5 + rnd(int(ring), 8));
    p = turn(vec3(0.35, 0.25, 0.0) + float(k)) * vec3(r * cos(a), r * sin(a), c); p += flow(p * 1.5 + float(k), t * 0.9) * 0.07;
    p *= open; light = 0.9 * fade * (0.2 + 1.8 * pow(rnd(int(ring), 11), 2.5));
  } else if (part < 0.78) {
    p = onSphere(rnd(id, 5), rnd(id, 6)) * pow(rnd(id, 7), 0.5) * open; float s = t / (0.35 + length(p.xy)); p.xy = mat2(cos(s), sin(s), -sin(s), cos(s)) * p.xy;
    light = fade * 2.0 * pow(rnd(id, 4), 4.0);
  } else {
    int ray = int(rnd(id, 2) * 46.0) + k * 64; float lag = pow(rnd(id, 3), 1.4), g = age * (1.0 - lag * 0.6);
    p = onSphere(rnd(ray, 4), rnd(ray, 5)) * (0.7 + 0.7 * rnd(ray, 6)) * (1.0 - exp(-g * 4.0)) * 1.25; p.y -= 0.8 * g * g;
    light = (0.3 + 2.0 * pow(1.0 - lag, 7.0)) * exp(-age * 2.6);
  }
  light += 1.6 * exp(-age * 9.0) * step(uTone[k].x, 1.0);
  light *= uTone[k].z * uOpen * ${(3600 / count).toFixed(6)};
  return b.xyz + p * uTone[k].x;
}`,
    at: (t) => {
      const list = o.list(t).filter((b) => t - b.born < b.life + 0.5);
      if (!list.length) return null;
      return { uOpen: Math.max(FEW, list.length), ...slots('uBloom', o.max, list.map((b) => [...b.at, b.born]), [0, 0, 0, 0]), ...slots('uTone', o.max, list.map((b) => [b.size, b.life, b.light ?? 1, 0]), [0, 0, 0, 0]), uSize: 0.85, uShutter: 1 / 60 };
    },
  };
}

export type Link = { from: Vec3; to: Vec3; born: number };
/** Threads that leap from one place to another and stay as a loose helix; `wild` more shoot past it and trail off. */
export function links(o: { max: number; list: (t: number) => Link[]; ply?: number; wild?: number; light?: Dynamic<number>; dur?: number }): Layer {
  const sure = o.ply ?? 5, ply = sure + (o.wild ?? 6);
  return {
    kind: 'line', count: o.max * ply, pieces: 70,
    glsl: `
uniform vec4 uFrom[${o.max}], uTo[${o.max}]; uniform float uDur;
vec3 at(int id, float u, float t, out float light) {
  int k = id / ${ply}; vec4 f = uFrom[k]; bool wild = id % ${ply} >= ${sure}; vec3 to = uTo[k].xyz;
  if (wild) { float a = rnd(id, 7) * TAU, r = 0.2 + 0.75 * rnd(id, 8) * rnd(id, 9); vec3 away = normalize(to - f.xyz + 1e-4); to += (away * 0.5 + vec3(cos(a), sin(a), 0.6 * sin(a * 3.0))) * r; }
  vec3 d = to - f.xyz; float x = (t - f.w) / (uDur * (wild ? 2.6 : 1.0)); light = 0.0;
  if (uTo[k].w <= 0.0 || x <= 0.0) return vec3(0.0, 0.0, 99.0);
  float head = 1.0 - pow(1.0 - min(x, 1.0), 2.0), s = u * head, len = length(d) + 1e-4, age = max(0.0, t - f.w - uDur * (wild ? 2.6 : 1.0) * (1.0 - sqrt(max(0.0, 1.0 - s))));
  vec3 dir = d / len, side = normalize(cross(dir, vec3(0.11, 0.17, 1.0))), up = cross(side, dir);
  float a = s * len * 38.0 + float(id) * 2.4 + t * 0.8, swell = wild ? sin(min(s, 0.75) * 2.1) : sin(s * 3.14159), own = rnd(id, 1);
  vec3 p = f.xyz + d * s + side * swell * len * (rnd(id, 2) - 0.5) * 0.45 + up * swell * len * (rnd(id, 3) - 0.5) * 0.5;
  p += (side * cos(a) + up * sin(a)) * (0.004 + 0.02 * own) * smoothstep(0.0, 0.3, age) * min(1.0, swell * 3.0) + flow(p * 2.5, t * 0.6) * 0.03 * min(age, 1.5) * swell;
  float tip = smoothstep(0.22, 0.0, age);
  light = 1.3 * tip * tip + (0.2 + 0.4 * own) * exp(-age / (wild ? 3.0 : 6.0)); if (wild) light *= smoothstep(1.02, 0.8, u) + tip; gSize = 0.72 + tip * 0.6;
  return p;
}`,
    at: (t) => {
      const list = o.list(t);
      if (!list.length) return null;
      return { ...slots('uFrom', o.max, list.map((l) => [...l.from, l.born]), [0, 0, 0, 0]), ...slots('uTo', o.max, list.map((l) => [...l.to, 1]), [0, 0, 0, 0]), uDur: o.dur ?? 0.3, uLight: read(o.light ?? 1, t) };
    },
  };
}

/** Samples a moving point keeps for its wake, and how far apart they are in seconds. */
export const WAKE = 48, WAKE_STEP = 1 / 50;
/** The comet for something steered live. `trail(t)` gives its last WAKE places, newest first, and when the newest was. */
export function wake(o: { trail: (t: number) => { places: Vec3[]; newest: number }; count?: number; width?: number; light?: Dynamic<number> }): Layer {
  return {
    kind: 'dust', count: o.count ?? 16000,
    glsl: `
uniform vec3 uTrail[${WAKE}]; uniform float uNewest, uWidth;
vec3 onTrail(float t) { float x = clamp((uNewest - t) / ${WAKE_STEP}, 0.0, ${WAKE - 1}.0), i = min(floor(x), ${WAKE - 2}.0); return mix(uTrail[int(i)], uTrail[int(i) + 1], x - i); }
vec3 at(int id, float t, out float light) {
  float life = 0.35 + 0.5 * rnd(id, 1), lap = floor(uT / life + rnd(id, 2)), born = (lap - rnd(id, 2)) * life, age = max(0.0, t - born), k = age / life;
  int s = id + int(mod(lap, 512.0)) * 7919;
  vec3 p = onTrail(born) + bell(s, 3) * uWidth * (0.12 + 1.1 * k) + flow(onTrail(born) * 5.0 + rnd(s, 9), t) * 0.05 * k;
  float speed = length(onTrail(born) - onTrail(born - 0.04)) / 0.04;
  light = (1.0 - k) * (1.0 - k) * (0.1 + 2.6 * pow(rnd(s, 10), 5.0)) * (0.12 + min(speed, 1.6));
  return p;
}`,
    at: (t) => {
      const { places, newest } = o.trail(t);
      return { ...slots('uTrail', WAKE, places, places[places.length - 1] ?? [0, 0, 0]), uNewest: newest, uWidth: o.width ?? 0.05, uLight: read(o.light ?? 1, t), uShutter: 1 / 60 };
    },
  };
}

/** Dust that keeps spiralling into a point, for something charging up. */
export function inflow(o: { at: (t: number) => Vec3; radius: Dynamic<number>; light: Dynamic<number>; count?: number }): Layer {
  return {
    kind: 'dust', count: o.count ?? 7000,
    glsl: `
uniform vec3 uAt; uniform float uRadius;
vec3 at(int id, float t, out float light) {
  float life = 0.45 + 0.5 * rnd(id, 1), k = fract(uT / life + rnd(id, 2)) + (t - uT) / life, r = (0.25 + 0.85 * rnd(id, 3)) * (1.0 - k * k), a = rnd(id, 4) * TAU + 2.2 * k * k / (0.3 + r);
  light = (0.1 + 2.4 * pow(rnd(id, 5), 5.0)) * smoothstep(0.0, 0.35, k);
  return uAt + vec3(cos(a) * r, sin(a) * r, bell(id, 6).x * 0.4 * r) * uRadius;
}`,
    at: (t) => { const light = read(o.light, t); return light > 0 ? { uAt: o.at(t), uRadius: read(o.radius, t), uLight: light, uShutter: 1 / 60 } : null; },
  };
}

export type Mote = { at: Vec3; velocity: Vec3; light: number };
/** A pinch of dust streaming off each of many moving things. */
export function motes(o: { max: number; list: (t: number) => Mote[]; each?: number; tail?: number }): Layer {
  return {
    kind: 'dust', count: o.max * (o.each ?? 90),
    glsl: `
uniform vec4 uMote[${o.max}]; uniform vec3 uGo[${o.max}]; uniform float uTail;
vec3 at(int id, float t, out float light) {
  int k = id % ${o.max}; float life = 0.3 + 0.7 * rnd(id, 1), g = fract(uT / life + rnd(id, 2)) + (t - uT) / life, age = g * life; int s = id + int(mod(floor(uT / life + rnd(id, 2)), 512.0)) * 7919;
  light = uMote[k].w * (1.0 - g) * (0.15 + 3.0 * pow(rnd(s, 3), 4.0));
  return uMote[k].xyz - uGo[k] * age * uTail + bell(s, 4) * 0.05 * (0.15 + g) + flow(uMote[k].xyz * 3.0 + rnd(s, 8), t) * 0.05 * g;
}`,
    at: (t) => { const list = o.list(t); return { ...slots('uMote', o.max, list.map((m) => [...m.at, m.light]), [0, 0, 99, 0]), ...slots('uGo', o.max, list.map((m) => m.velocity), [0, 0, 0]), uTail: o.tail ?? 1.6, uShutter: 1 / 60, uSize: 0.9 }; },
  };
}

/** Living threads held between pairs of points: they sag, sway and hum, and shine as the ends come together. */
export function strings(o: { max: number; pairs: () => [Vec3, Vec3][]; light: Dynamic<number>; ply?: number }): Layer {
  const ply = o.ply ?? 7;
  return {
    kind: 'line', count: o.max * ply, pieces: 80,
    glsl: `
uniform vec3 uA[${o.max}], uB[${o.max}];
vec3 at(int id, float u, float t, out float light) {
  int k = id / ${ply}; vec3 a = uA[k], b = uB[k], d = b - a; float len = length(d) + 1e-4, held = sin(u * 3.14159), own = rnd(id, 1);
  vec3 dir = d / len, side = normalize(cross(dir, vec3(0.11, 0.17, 1.0))), up = cross(side, dir);
  float turns = u * (5.0 + 3.0 * own) * TAU * min(1.0, len) + float(id) * 2.4 + t * (1.0 + own), tight = 1.0 / (0.6 + len);
  vec3 p = a + d * u + (side * cos(turns) + up * sin(turns)) * (0.008 + 0.03 * own) * held + flow(a * 0.5 + vec3(u * 2.0, own * 3.0, t * 0.3), t * 0.9) * 0.07 * held * min(len, 1.0);
  p.y -= held * 0.05 * len * (0.4 + own);
  float run = fract(u - t * (0.35 + 0.4 * own) - own * 7.0); // sparks travelling along
  light = (0.16 + 0.22 * own) * tight * 1.4 + 1.3 * exp(-run * 26.0) * tight; gSize = 0.7;
  return len > 0.001 ? p : vec3(0.0, 0.0, 99.0);
}`,
    at: (t) => {
      const pairs = o.pairs(), light = read(o.light, t);
      if (!pairs.length || light <= 0) return null;
      return { ...slots('uA', o.max, pairs.map((p) => p[0]), [0, 0, 99]), ...slots('uB', o.max, pairs.map((p) => p[1]), [0, 0, 99]), uLight: light };
    },
  };
}
