/** Everything a layer's `at` can call. */
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform float uT, uClock, uScale, uFocal, uFocus, uBlur, uLight, uSize, uShutter, uPieces, uSwirl, uPush;
uniform vec2 uRes, uFlip;
uniform vec3 uEye, uEye0, uShift;
uniform vec4 uPull, uTouch;
uniform mat3 uView, uView0;
const float TAU = 6.2831853;
// what a box layer can set per box: half its size in px
vec2 gHalf = vec2(5.0);
// what a dust layer can set per grain: its size, on top of uSize
float gSize = 1.0;
float gDim = 1.0;

/** A fixed random number for grain \`id\`; \`k\` picks which one. */
float rnd(int id, int k) {
  uint v = uint(id) * 747796405u + uint(k) * 2891336453u + 277803737u;
  v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  v = (v >> 22u) ^ v;
  return float(v >> 8u) / 16777216.0;
}
vec3 rnd3(int id, int k) { return vec3(rnd(id, k), rnd(id, k + 1), rnd(id, k + 2)); }
/** Bell-shaped, about -1..1. */
vec3 bell(int id, int k) { return (rnd3(id, k) + rnd3(id, k + 3) + rnd3(id, k + 6)) / 1.5 - 1.0; }
vec3 onSphere(float a, float b) { float z = 1.0 - 2.0 * a, r = sqrt(max(0.0, 1.0 - z * z)); return vec3(r * cos(b * TAU), r * sin(b * TAU), z); }
/** A smooth, slowly turning current. */
vec3 flow(vec3 p, float t) {
  vec3 a = vec3(sin(p.y * 1.7 + t) + cos(p.z * 2.3 - t * 0.7), sin(p.z * 1.9 + t * 0.8) + cos(p.x * 2.1 + t * 0.6), sin(p.x * 1.6 - t * 0.9) + cos(p.y * 2.6 + t * 0.5));
  vec3 q = p * 2.3 + a * 0.8;
  return 0.5 * a + 0.3 * vec3(sin(q.y - t), sin(q.z + t * 1.1), sin(q.x + t * 0.9));
}
mat3 turn(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
}
vec3 bend(vec3 p) {
  if (uPull.w > 0.0) {
    vec3 d = p - uPull.xyz;
    float r = length(d.xy) + 0.02, g = clamp(uPull.w * (1.0 + 0.35 / (r + 0.35)), 0.0, 1.0);
    float a = uSwirl * g * g / (r + 0.35);
    d.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xy;
    p = uPull.xyz + d * (1.0 - g) * (1.0 - g * 0.5);
  }
  if (uPush != 0.0) {
    vec3 d = p - uTouch.xyz;
    float r = length(d.xy) + 1e-4, f = exp(-r * r / (uTouch.w * uTouch.w));
    p.xy += (d.xy / r * 0.7 + vec2(-d.y, d.x) / r) * f * uPush;
  }
  if (uFlip.x > 0.0) { // the wet floor: rippled, and lost with depth
    float d = max(0.0, p.y - uFlip.y);
    p.x += (sin(d * 60.0 + uClock * 2.3) + sin(d * 37.0 - uClock * 1.7 + p.x * 20.0)) * 0.02 * min(d, 0.35);
    p.y = uFlip.y - d * 0.92; gDim = exp(-d * 2.6);
  }
  return p;
}
`;

// Turns the ends of a streak into a quad around it. \`cap\`: how far it runs past the ends, in widths.
const QUAD = `
out vec4 vAt; // along px, across px, length px, half width px
flat out float vLight;
void streak(vec3 a, vec3 b, float light, float size, float cap, bool share) {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = vec4(0.0); vLight = 0.0;
  vec3 ca = share ? uView0 * (a - uEye0) : uView * (a - uEye), cb = uView * (b - uEye);
  if (light <= 0.0004 || ca.z > -0.15 || cb.z > -0.15) return;
  vec2 pa = ca.xy / -ca.z * uFocal, pb = cb.xy / -cb.z * uFocal;
  float near = uFocus / -cb.z, soft = abs(1.0 - near) * uBlur * uScale * (near > 1.0 ? 2.0 : 1.0);
  float want = 0.62 * uSize * size * uScale * mix(1.0, near, 0.7), base = max(want, 0.5), wide = sqrt(base * base + soft * soft);
  light *= pow(base / wide, share ? 1.7 : 1.0) * min(1.0, want / base);
  vec2 d = pb - pa; float len = length(d);
  if (len > 0.6 * uRes.y) return;
  vec2 x = len > 1e-3 ? d / len : vec2(1.0, 0.0), y = vec2(-x.y, x.x);
  if (share) light /= pow(1.0 + len / (wide * 3.0), 0.62);
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1);
  float reach = wide * 2.4, along = mix(-reach * cap, len + reach * cap, corner.x);
  vec2 p = pa + x * along + y * corner.y * reach;
  vAt = vec4(along, corner.y * reach, len, wide); vLight = light;
  gl_Position = vec4(p / uRes * 2.0, 0.0, 1.0);
}
`;
const STREAK_FRAG = `#version 300 es
precision highp float;
in vec4 vAt; flat in float vLight; out vec4 o;
void main() {
  float over = max(max(-vAt.x, vAt.x - vAt.z), 0.0), r2 = (over * over + vAt.y * vAt.y) / (vAt.w * vAt.w);
  o = vec4(vLight * exp(-r2));
}`;

export const DUST = [`${QUAD}
void main() {
  float l0, l1;
  vec3 a = at(gl_InstanceID, uT - uShutter, l0), b = at(gl_InstanceID, uT, l1);
  a = bend(a + uShift); b = bend(b);
  streak(a, b, l1 * uLight * gDim, gSize, 1.0, true);
}`, STREAK_FRAG] as const;

export const LINE = [`${QUAD}
void main() {
  int n = int(uPieces), strand = gl_InstanceID / n; float k = float(gl_InstanceID % n), l0, l1;
  vec3 a = at(strand, k / uPieces, uT, l0), b = at(strand, (k + 1.0) / uPieces, uT, l1);
  a = bend(a); b = bend(b);
  streak(a, b, min(l0, l1) * uLight * gDim, gSize, 0.0, false);
}`, STREAK_FRAG] as const;

export const BOX = [`
out vec2 vP; flat out vec2 vHalf; flat out float vLight;
void main() {
  float light; vec3 p = uView * (bend(at(gl_InstanceID, uT, light)) - uEye);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vLight = light * uLight;
  if (vLight <= 0.001 || p.z > -0.15) return;
  vHalf = max(gHalf * uScale, vec2(2.0));
  vP = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * (vHalf + 2.0);
  gl_Position = vec4((floor(p.xy / -p.z * uFocal) + 0.5 + vP) / uRes * 2.0, 0.0, 1.0);
}`, `#version 300 es
precision highp float;
in vec2 vP; flat in vec2 vHalf; flat in float vLight; out vec4 o;
void main() { vec2 d = abs(vP) - vHalf; o = vec4(vLight * clamp(1.2 - abs(max(d.x, d.y)), 0.0, 1.0)); }`] as const;

export const POST_VERT = `#version 300 es
out vec2 uv;
void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
export const DOWN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
void main() {
  vec4 d = uTexel.xyxy * vec4(-1.0, -1.0, 1.0, 1.0);
  o = (texture(uTex, uv) * 4.0 + texture(uTex, uv + d.xy) + texture(uTex, uv + d.zy) + texture(uTex, uv + d.xw) + texture(uTex, uv + d.zw)) / 8.0;
}`;
export const UP = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uGain;
void main() {
  vec2 d = uTexel; vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uTex, uv + vec2(x, y) * d) * float((2 - abs(x)) * (2 - abs(y)));
  o = s / 16.0 * uGain;
}`;
export const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uTex, uGlowTex; uniform vec2 uTexelGlow; uniform vec3 uInk; uniform vec4 uPaper;
uniform float uExposure, uGlow, uGamma, uNoise, uSeed;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  float glow = texture(uGlowTex, uv).r;
  float x = (texture(uTex, uv).r + glow * uGlow) * uExposure;
  float v = pow(1.0 - exp(-x), uGamma);
  v += (hash(gl_FragCoord.xy + uSeed) - 0.5) * uNoise * (0.4 + v);
  v = clamp(v, 0.0, 1.0);
  o = vec4(mix(uPaper.rgb, uInk, v), mix(v, 1.0, uPaper.a)); // no paper: premultiplied light
}`;
