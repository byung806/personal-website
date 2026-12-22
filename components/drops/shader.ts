/** Draws every droplet in one pass. `N` droplets, each a wobbling circle; neighbours pull together like water. */
export const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
}`;

export const fragment = (n: number) => `#version 300 es
precision highp float;
precision highp sampler2DArray;
const int N = ${n};
uniform vec2 size;
uniform vec3 tint;
uniform vec4 drops[N];   // x, y, radius, wateriness (0 once it has swollen into a page)
uniform vec4 motion[N];  // velocity, picture aspect
uniform vec4 wobble[N];  // cos/sin of the two wobble phases
uniform sampler2DArray pictures;
// The droplet that is turning into (or back from) its project's framed painting
uniform int card;        // -1: none
uniform vec4 box;        // half width, half height, corner radius, angle
uniform vec4 look;       // height the whole painting is drawn at, border, 1 = painting without the picture in it, how framed
uniform vec2 under;     // how far its shadow falls, and how soft
uniform float blank;     // 1: the page behind is white
uniform float winter;    // 1: it's snowing
uniform sampler2D clean; // its painting, 1.6 wide
out vec4 color;

float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }

vec2 turned(vec2 q) { float c = cos(box.w), s = sin(box.w); return vec2(c * q.x + s * q.y, c * q.y - s * q.x); }

float drop(int i, vec2 p) {
  vec2 q = p - drops[i].xy;
  if (i == card) { // a rounded box, which starts out as a circle
    q = turned(q);
    vec2 a = abs(q) - box.xy + box.z;
    vec2 u = q / max(length(q), 0.001);
    float s2 = 2.0 * u.x * u.y, c2 = u.x * u.x - u.y * u.y;
    float s3 = s2 * u.x + c2 * u.y, c3 = c2 * u.x - s2 * u.y;
    float w = 0.048 * (s2 * wobble[i].x + c2 * wobble[i].y) + 0.03 * (s3 * wobble[i].z + c3 * wobble[i].w);
    return length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - box.z - w * drops[i].w * min(box.x, box.y);
  }
  float speed = length(motion[i].xy);
  if (speed > 0.001) { // stretch along the direction of travel
    vec2 u = motion[i].xy / speed;
    float k = min(speed, 0.28);
    q += u * dot(q, u) * (1.0 / (1.0 + k) - 1.0);
    q += (q - u * dot(q, u)) * k * 0.6;
  }
  float l = max(length(q), 0.001);
  vec2 u = q / l;
  float s2 = 2.0 * u.x * u.y, c2 = u.x * u.x - u.y * u.y;
  float s3 = s2 * u.x + c2 * u.y, c3 = c2 * u.x - s2 * u.y;
  float w = 1.0 + drops[i].w * (0.048 * (s2 * wobble[i].x + c2 * wobble[i].y) + 0.03 * (s3 * wobble[i].z + c3 * wobble[i].w));
  return l - drops[i].z * w;
}

uniform float scale; // device pixels per CSS pixel

float water(vec2 p) {
  float r = 1e5, k = 20.0 * scale;
  for (int i = 0; i < N; i++) {
    float d = drop(i, p);
    float h = clamp(0.5 + 0.5 * (r - d) / k, 0.0, 1.0);
    r = mix(r, d, h) - k * h * (1.0 - h);
  }
  return r;
}

// The framed painting's shadow, the way CSS blurs a box, so it's the same one as .hero-frame's in globals.css
vec2 erf(vec2 x) { vec2 s = sign(x), a = abs(x); x = 1.0 + (0.278393 + (0.230389 + 0.078108 * a * a) * a) * a; x *= x; return s - s / (x * x); }
float boxShadow(vec2 p, float drop, float blur, float spread) {
  vec2 q = turned(p - drops[card].xy) - vec2(0.0, drop * scale), h = box.xy + spread * scale;
  float k = 1.41421 / (blur * scale);
  vec2 v = 0.5 * (erf((q + h) * k) - erf((q - h) * k));
  return v.x * v.y;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float d = water(p);

  // The surface the drops sit on, their shadow, and the light they focus into it
  vec3 paper = mix(vec3(0.965, 0.968, 0.975), vec3(0.83, 0.88, 0.935), winter);
  vec3 bg = mix(paper, mix(vec3(0.9), tint, 0.42), smoothstep(0.0, 1.35, length(p / size - vec2(0.2, 0.05))));
  bg += (grain(p) - 0.5) * 0.012;
  bg = mix(bg, vec3(1), blank);
  float framed = look.w;
  float shade = smoothstep(34.0, -30.0, water(p - vec2(16.0, 26.0) * scale) / scale);
  bg *= 1.0 - shade * 0.34 * (1.0 - framed);
  if (framed > 0.0) bg *= 1.0 - framed * (1.0 - (1.0 - 0.13 * boxShadow(p, under.x, under.y, -6.0)) * (1.0 - 0.07 * boxShadow(p, 6.0, 22.0, 0.0)));
  if (shade > 0.01) bg += tint * 0.38 * (1.0 - blank) * smoothstep(-6.0, -46.0, water(p - vec2(20.0, 34.0) * scale) / scale) * smoothstep(-2.0, 14.0, d / scale);

  vec3 c = bg;
  if (d < 1.5) {
    int a = 0, b = 0;
    float da = 1e5, db = 1e5;
    for (int i = 0; i < N; i++) {
      float e = drop(i, p);
      if (e < da) { db = da; b = a; da = e; a = i; } else if (e < db) { db = e; b = i; }
    }
    const float e = 1.5;
    vec2 n = vec2(water(p + vec2(e, 0)) - water(p - vec2(e, 0)), water(p + vec2(0, e)) - water(p - vec2(0, e)));
    n /= max(length(n), 0.001);
    float depth = clamp(-d / (min(a == card ? min(box.x, box.y) : drops[a].z, 230.0 * scale) * 0.62), 0.0, 1.0);
    float slope = pow(1.0 - depth, 2.6);

    // The picture, magnified in the middle and squeezed at the rim, with a little colour fringing
    vec2 q = (p - drops[a].xy) / (drops[a].z * 2.0);
    vec2 uv = 0.5 + (q * (0.74 + 0.3 * dot(q, q)) + n * slope * 0.05) * motion[a].zw;
    vec2 q2 = (p - drops[b].xy) / (drops[b].z * 2.0);
    vec2 uv2 = 0.5 + (q2 * 0.8 + n * slope * 0.05) * motion[b].zw;
    float fringe = 0.006 * slope;
    vec3 near = vec3(texture(pictures, vec3(uv + n * fringe, a)).r, texture(pictures, vec3(uv, a)).g, texture(pictures, vec3(uv - n * fringe, a)).b);
    if (a == card) {
      vec2 o = turned(p - drops[a].xy);
      float m = min(box.x, box.y);
      vec2 at = (o * (1.0 + 0.405 * drops[a].w * dot(o, o) / (4.0 * m * m)) + turned(n) * slope * 0.05 * drops[a].w * look.x) / look.x;
      near = mix(texture(pictures, vec3(0.5 + at, a)).rgb, texture(clean, 0.5 + at * vec2(0.625, 1.0)).rgb, look.z);
    }
    c = mix(near, texture(pictures, vec3(uv2, b)).rgb, smoothstep(26.0, 0.0, (db - da) / scale) * 0.5);

    // Rim shading, light pooling on the far side, and the two highlights
    float wet = drops[a].w;
    vec2 light = normalize(vec2(-0.55, -0.83));
    float facing = dot(n, light);
    c *= 1.0 - 0.42 * wet * slope * smoothstep(-0.3, 1.0, facing);
    c += wet * 0.55 * slope * slope * smoothstep(0.1, 1.0, -facing) * (c * 0.8 + 0.35);
    c = mix(c, c * 0.5, smoothstep(-7.0, -1.0, d / scale) * 0.55 * wet);
    vec2 h = (p - drops[a].xy) / drops[a].z - light * 0.66;
    vec2 side = vec2(-light.y, light.x);
    float hx = dot(h, side), hy = dot(h, light) + hx * hx * 0.75;
    c += wet * 0.82 * smoothstep(0.075, 0.03, abs(hy)) * smoothstep(0.36, 0.2, abs(hx));
    c += wet * 0.8 * smoothstep(0.055, 0.025, length((p - drops[a].xy) / drops[a].z - light * 0.6 - side * 0.48));
    if (a == card && look.y > 0.0) c = mix(vec3(1), c, smoothstep(look.y - 1.0, look.y + 1.0, -d));
    c = mix(c, bg, smoothstep(-0.8, 0.9, d));
  }
  color = vec4(c, 1);
}`;
