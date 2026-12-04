'use client';

import { Outfit } from 'next/font/google';
import { useEffect, useRef, type ReactNode } from 'react';
import type { MotionValue } from 'framer-motion';
import { fieldFromAlpha, type Field } from '@/components/fun/glass-field';

/**
 * Glass text: characters made of clear glass tubes, floating in front of out-of-focus party lights, each one its own
 * springy piece. When a character changes, the old one pops out and the new one bounces in; they swell a little
 * toward the pointer, boing when touched, and jump in a wave on `cheer`.
 *
 * Three WebGL passes a frame. The room (wine-red haze and crisp grainy bokeh, painted with canvas 2D; a quarter-res
 * canvas holds the halos of the lights that are flashing). Then each character as a quad: its tube shape (a normal map
 * from a distance transform of the glyph, built once per glyph in a worker) bends and tints the lights, with highlights,
 * glitter and a milky sheen. Last, the four-point glints, added on top.
 */

export const outfit = Outfit({ subsets: ['latin'], weight: ['500', '600'] });

export const TUNE = [
  { key: 'frost', label: 'Frost', min: 0, max: 1, value: 0.5 },
  { key: 'bend', label: 'Refraction', min: 0, max: 2.5, value: 1 },
  { key: 'sparkle', label: 'Sparkle', min: 0, max: 2, value: 1 },
  { key: 'twinkle', label: 'Twinkle', min: 0, max: 4, value: 1 },
] as const;
export type Tune = Record<typeof TUNE[number]['key'], number>;
export const DEFAULT_TUNE = Object.fromEntries(TUNE.map((t) => [t.key, t.value])) as Tune;

type Props = {
  text: string;
  /** false while hidden (the shelf's circle is still growing): nothing is drawn */
  live?: boolean;
  /** the small version on the /play shelf: the light follows px / py instead of the pointer */
  tile?: boolean;
  hover?: boolean;
  px?: MotionValue<number>;
  py?: MotionValue<number>;
  tune?: Tune;
  /** bump it for a celebration: a jumping wave and every light flashing */
  cheer?: number;
  /** where the text sits, 0..1 down the box */
  center?: number;
  children?: ReactNode;
};

// the lights: warm ambers and reds, a few greens and teals, dusty blues
const PALETTE = ['#e8902f', '#f2b33c', '#f0a040', '#d0402f', '#b8282a', '#2f8a66', '#3a9c7a', '#45b5c0', '#5d7e9c', '#8fa3b8', '#c86a2c', '#9a3030'].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
// Each light stays where it is; now and then it fades to a new brightness, and every 1.5 s a handful flash.
type Disc = { x: number; y: number; r: number; rgb: number[]; a: number; b: number; target: number; next: number; g: number; flash: boolean };
function spawn(): Disc {
  const k = Math.random(), b = 0.45 + Math.random() * 0.55;
  return {
    x: Math.random(), y: Math.random(), r: 0.013 + k * k * 0.045, rgb: PALETTE[Math.floor(Math.random() * PALETTE.length)],
    a: 0.75 + Math.random() * 0.25, b, target: b, next: Math.random() * 6, g: 0, flash: false,
  };
}

// a damped spring, underdamped so things overshoot and settle: the bounce
type Spring = { v: number; vel: number; to: number };
const spring = (v: number, to = v): Spring => ({ v, vel: 0, to });
function stepSpring(s: Spring, dt: number, k: number, c: number) { s.vel += (k * (s.to - s.v) - c * s.vel) * dt; s.v += s.vel * dt; }

type Glyph = { tex: WebGLTexture; w: number; h: number; tube: number; glints: number[] };
type Sprite = { ch: string; slot: number; x: Spring; y: Spring; sx: Spring; sy: Spring; alpha: Spring; leaving: boolean; seed: number; near: boolean; jumpAt: number };

const FULL_VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
// roll the brightest parts off softly instead of clipping them flat
vec3 rolloff(vec3 c) { return mix(c, 1. - .25 * exp(-(c - .75) / .25), step(.75, c)); }
`;
const ROOM_FRAG = COMMON + `
uniform sampler2D uLights, uHalo;
uniform vec2 uRes;
uniform float uTime;
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / uRes;
  vec3 room = texture2D(uLights, uv).rgb;
  // grain in the lights, like the doodle's dithered GIF: strongest on the bright discs, re-rolled 10 times a second
  room *= 1. + (hash(floor(p / 1.5) + floor(uTime * 10.) * 7.3) - .5) * (.2 + .8 * dot(room, vec3(.3, .5, .2)));
  room += texture2D(uHalo, uv).rgb * .8;
  room += (hash(p + fract(uTime * 3.7) * 300.) - .5) * .06;  // film grain
  gl_FragColor = vec4(rolloff(room), 1.);
}`;
const GLYPH_VERT = `
attribute vec2 p;
uniform vec2 uRes, uCenter, uHalf;
varying vec2 vLocal;
void main() {
  vLocal = p * .5 + .5;
  gl_Position = vec4((uCenter + p * uHalf) / uRes * 2. - 1., 0., 1.);
}`;
const GLYPH_FRAG = COMMON + `
uniform sampler2D uLights, uHalo, uField;
uniform vec4 uTune;     // frost, refraction, (unused), sparkle
uniform vec2 uRes, uLight, uCell;
uniform float uTube, uTime, uAlpha, uSeed;
varying vec2 vLocal;
void main() {
  vec4 f = texture2D(uField, vLocal);
  float cover = f.b * uAlpha;
  if (cover < .004) discard;
  vec2 p = gl_FragCoord.xy, uv = p / uRes, q = vLocal * uCell + uSeed;   // q: this glyph's own pixels, so its frost moves with it
  vec2 nxy = f.rg * 2. - 1.;   // the tube's surface
  float nz = sqrt(max(0., 1. - dot(nxy, nxy))), edge = length(nxy);
  vec2 rough = vec2(vnoise(q / (uTube * .6)), vnoise(q / (uTube * .6) + 31.)) - .5;
  vec3 n = normalize(vec3(nxy + rough * .035 * uTune.x, max(nz, .04)));
  float fres = pow(edge, 2.6);

  // through the tube: the lights bent across the whole stroke (a cylinder lens), softened by the frost
  vec2 bend = nxy * uTube * 2.6 * uTune.y / uRes, spread = uTube * (.15 + .9 * uTune.x) / uRes;
  vec3 through = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996, rr = sqrt((float(i) + .5) / 8.);
    through += texture2D(uLights, uv - bend + vec2(cos(a), sin(a)) * rr * spread).rgb;
  }
  through /= 8.;
  through += texture2D(uHalo, uv - bend).rgb * .35;   // a flashing light behind the glass glows through it

  // no colour of its own: it takes the colour of the lights around it, lit from above, a little blue
  vec3 env = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996 + 1., rr = sqrt((float(i) + .5) / 8.);
    env += texture2D(uLights, uv + vec2(cos(a), sin(a)) * rr * uTube * 3.5 / uRes).rgb;
  }
  env = env / 8. + texture2D(uHalo, uv).rgb * .25;
  float shade = .55 + .45 * n.y;
  vec3 tint = (vec3(.42) + env * 1.2) * (.55 + .55 * shade) * vec3(.78, .95, 1.2);
  vec3 glass = through * (.9 - .5 * fres) + tint * (.17 + .22 * uTune.x + .95 * fres);
  glass += vec3(-.03, .015, .07) * (.6 + fres);
  glass += texture2D(uLights, uv + nxy * uTube * 4. / uRes).rgb * fres * .8;   // edges mirror the lights beside them

  // highlights along each tube (the room's light high on the left, a softer one low right) and the pointer's lamp
  float streak = max(dot(n, normalize(vec3(-.35, .6, .72) + vec3(0., 0., 1.))), 0.);
  float streak2 = max(dot(n, normalize(vec3(.5, -.45, .74) + vec3(0., 0., 1.))), 0.);
  float nh = max(dot(n, normalize(normalize(vec3(uLight - p, uTube * 9.)) + vec3(0., 0., 1.))), 0.);
  glass += vec3(.92, .97, 1.) * (pow(streak, 24.) * .9 + pow(streak, 5.) * .08 + pow(streak2, 28.) * .45 + pow(nh, 70.) * .6 + pow(nh, 8.) * .06);
  glass += vec3(.9, .95, 1.) * (.02 + .22 * pow(edge, 2.));   // a milky sheen toward both sides of the stroke

  // white flecks caught in the glass, a few twinkling
  float cell = max(2.5, uTube * .28);
  vec2 id = floor(q / cell);
  float r = hash(id);
  if (r > .6) {
    vec2 ctr = (id + .5 + (vec2(hash(id + 7.1), hash(id + 3.3)) - .5) * .7) * cell;
    glass += smoothstep(max(1.1, cell * .17), 0., length(q - ctr)) * (.55 + .45 * sin(uTime * (1. + r * 4.) + r * 40.)) * uTune.w;
  }
  // every few seconds a soft band of light slides along the glass
  float band = exp(-pow((uv.x * .8 + uv.y * .4 - fract(uTime / 7.) * 2. + .5) * 7., 2.));
  glass += vec3(1., .98, .95) * band * (.05 + fres * .3);

  glass += texture2D(uHalo, uv).rgb * (.95 + fres * .6);   // the halos lie over the glass too
  glass += (hash(p + fract(uTime * 3.7) * 300.) - .5) * .06;
  gl_FragColor = vec4(rolloff(glass), cover);
}`;
const GLINT_FRAG = COMMON + `
uniform vec4 uGlint[4];  // x, y (canvas px), size, strength
void main() {
  vec3 col = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec4 g = uGlint[i];
    vec2 d = abs(gl_FragCoord.xy - g.xy) / g.z;
    float star = exp(-d.x * 14.) * max(0., 1. - d.y) + exp(-d.y * 14.) * max(0., 1. - d.x) + exp(-dot(d, d) * 40.) * 1.5;
    col += vec3(1., .97, .9) * star * g.w;
  }
  gl_FragColor = vec4(col, 1.);
}`;

const isDigit = (ch: string) => ch >= '0' && ch <= '9';

export default function GlassText({ text, live = true, tile = false, hover = false, px, py, tune = DEFAULT_TUNE, cheer = 0, center = 0.5, children }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const state = useRef({ text, live, hover, tune, cheer, center });
  Object.assign(state.current, { text, live, hover, tune, cheer, center });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    // a canvas of its own per mount: a context lost on unmount is never handed back to the next one
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.className = 'absolute inset-0 h-full w-full';
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) return;
    wrap.prepend(canvas);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const family = outfit.style.fontFamily;

    const program = (vert: string, frag: string) => {
      const prog = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
      }
      gl.bindAttribLocation(prog, 0, 'p');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(prog));
      const cache = new Map<string, WebGLUniformLocation | null>();
      const u = (name: string) => { if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name)); return cache.get(name)!; };
      return { prog, u };
    };
    const room = program(FULL_VERT, ROOM_FRAG), glyph = program(GLYPH_VERT, GLYPH_FRAG), glint = program(FULL_VERT, GLINT_FRAG);
    const buffer = (data: number[]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
    const tri = buffer([-1, -1, 3, -1, -1, 3]), quad = buffer([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    const use = (b: WebGLBuffer | null) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
    const texture = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0); const lightsTex = texture();
    gl.activeTexture(gl.TEXTURE2); const haloTex = texture();
    for (const pr of [room, glyph]) { gl.useProgram(pr.prog); gl.uniform1i(pr.u('uLights'), 0); gl.uniform1i(pr.u('uHalo'), 2); }
    gl.useProgram(glyph.prog); gl.uniform1i(glyph.u('uField'), 1);

    const lights = document.createElement('canvas'), lctx = lights.getContext('2d')!;
    // the glow layer: soft halos of the lights that are flashing, drawn small (it is all blur) and laid over everything
    const halo = document.createElement('canvas'), hctx = halo.getContext('2d')!;
    const discs = Array.from({ length: tile ? 30 : 100 }, spawn);
    let W = 1, H = 1, dpr = 1, fontReady = false, flashBeat = 0, flashAll = 0;
    const light = { x: 0.3, y: 0.75, tx: 0.3, ty: 0.75 };
    const pointer = { x: -1e4, y: -1e4 };

    // ---- layout and glyphs: every character gets a slot (digits share one width, so a clock never jitters)
    let F = 100, digitAdv = 60, ascent = 70, pad = 12, gen = 0;
    const glyphs = new Map<string, Glyph | 'pending'>();
    const measure = document.createElement('canvas').getContext('2d')!;
    const adv = (ch: string) => {
      if (isDigit(ch)) return digitAdv;
      measure.font = `600 ${F}px ${family}`;
      return measure.measureText(ch).width * (ch === ':' ? 0.8 : 1);
    };
    const cellW = (ch: string) => adv(ch) + pad * 2, cellH = () => ascent + pad * 2;
    const layout = (str: string) => {
      measure.font = `600 100px ${family}`;
      const dig = Math.max(...'0123456789'.split('').map((d) => measure.measureText(d).width)) * 0.9;
      const asc = measure.measureText('0').actualBoundingBoxAscent;
      let total = 0;
      str.split('').forEach((ch) => { total += isDigit(ch) ? dig : measure.measureText(ch).width * (ch === ':' ? 0.8 : 1); });
      const next = Math.max(8, Math.min((W * (tile ? 0.86 : 0.84) * 100) / Math.max(1, total), (H * (tile ? 0.56 : 0.4) * 100) / asc));
      if (Math.abs(next - F) > 0.5) {   // a new size: the glyphs are rebuilt (meanwhile the old ones stretch to fit)
        F = next; digitAdv = (dig * F) / 100; ascent = (asc * F) / 100; pad = F * 0.12; gen++;
        glyphs.forEach((g) => { if (g !== 'pending') gl.deleteTexture(g.tex); });
        glyphs.clear();
      }
      const gap = 0, xs: number[] = [];
      let x = W / 2 - (total * F) / 100 / 2;
      str.split('').forEach((ch) => { const a = adv(ch); xs.push(x + a / 2); x += a + gap; });
      return xs;
    };

    let worker: Worker | null = null;
    try { worker = new Worker(new URL('./glass-field.worker.ts', import.meta.url)); } catch { worker = null; }
    let asked = 0;
    const jobs = new Map<number, { ch: string; gen: number; scale: number }>();
    const accept = (ch: string, f: Field, scale: number) => {
      gl.activeTexture(gl.TEXTURE1);
      const tex = texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, f.w, f.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.data);
      glyphs.set(ch, { tex, w: f.w / scale, h: f.h / scale, tube: f.tube / scale, glints: f.glints });
    };
    if (worker) worker.onmessage = (e: MessageEvent<Field & { id: number }>) => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (job && job.gen === gen) accept(job.ch, e.data, job.scale);
    };
    const request = (ch: string) => {
      if (glyphs.has(ch) || !fontReady) return;
      glyphs.set(ch, 'pending');
      // each glyph is built once, at about screen resolution (capped so a giant clock stays quick to build)
      const scale = Math.min(tile ? dpr : 1.5, 420 / cellH());
      const w = Math.max(1, Math.ceil(cellW(ch) * scale)), h = Math.max(1, Math.ceil(cellH() * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.font = `600 ${F * scale}px ${family}`;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(ch, w / 2, (pad + ascent) * scale);
      const px = ctx.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
      for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
      if (!worker) { accept(ch, fieldFromAlpha(alpha, w, h), scale); return; }
      jobs.set(++asked, { ch, gen, scale });
      worker.postMessage({ id: asked, alpha, w, h }, [alpha.buffer]);
    };

    // ---- the characters on stage
    let sprites: Sprite[] = [];
    let shown = '';
    const cy = () => H * state.current.center;
    const enter = (ch: string, slot: number, x: number): Sprite => {
      return {
        ch, slot, x: spring(x, x), y: spring(cy() + F * 0.5, cy()), sx: spring(0.15, 1), sy: spring(0.15, 1),
        alpha: spring(0, 1), leaving: false, seed: Math.random() * 500, near: false, jumpAt: 0,
      };
    };
    const kick = (s: Sprite, amount: number) => {
      s.sx.vel -= 2 * amount; s.sy.vel += 3 * amount; s.y.vel -= F * 1.5 * amount;
    };
    const sync = () => {
      const str = state.current.text;
      if (str === shown && sprites.length) return;
      const xs = layout(str);
      const live = sprites.filter((s) => !s.leaving);
      const next: Sprite[] = [];
      str.split('').forEach((ch, i) => {
        const old = live.find((s) => s.slot === i);
        if (old && old.ch === ch) { old.x.to = xs[i]; next.push(old); return; }
        if (old) {   // out it pops: up, small, spinning away
          old.leaving = true; old.sx.to = 0; old.sy.to = 0; old.alpha.to = 0;
          old.y.to = cy() - F * 0.45;
        }
        next.push(enter(ch, i, xs[i]));
      });
      for (const s of live) if (s.slot >= str.length && !s.leaving) { s.leaving = true; s.sx.to = 0; s.sy.to = 0; s.alpha.to = 0; }
      sprites = [...sprites.filter((s) => s.leaving), ...next];
      shown = str;
    };

    const resize = () => {
      const box = wrap.getBoundingClientRect();
      W = Math.max(1, box.width); H = Math.max(1, box.height);
      dpr = Math.min(window.devicePixelRatio || 1, tile ? 2 : 1.5);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      lights.width = Math.max(1, Math.round(W)); lights.height = Math.max(1, Math.round(H));
      halo.width = Math.max(1, Math.round(W / 4)); halo.height = Math.max(1, Math.round(H / 4));
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (fontReady) { const xs = layout(shown); sprites.forEach((s) => { if (!s.leaving && xs[s.slot] !== undefined) s.x.to = xs[s.slot]; }); }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    document.fonts.load(`600 100px ${family}`).catch(() => {}).finally(() => { fontReady = true; shown = ''; sync(); });

    const paintLights = (t: number) => {
      const w = lights.width, h = lights.height, s = Math.min(w, h), big = Math.max(w, h);
      lctx.globalCompositeOperation = 'source-over';
      lctx.fillStyle = '#0c0505';
      lctx.fillRect(0, 0, w, h);
      const glow = (x: number, y: number, r: number, c: string) => {
        const g = lctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g; lctx.fillRect(0, 0, w, h);
      };
      const sway = Math.sin(t * 0.13) * 0.05;
      glow(w * (0.12 + sway), h * 0.12, big * 0.55, 'rgba(120,24,20,0.8)');
      glow(w * (0.88 - sway), h * 0.25, big * 0.5, 'rgba(110,28,22,0.65)');
      glow(w * 0.78, h * (0.95 + sway), big * 0.5, 'rgba(120,64,26,0.6)');
      glow(w * 0.3, h * 0.92, big * 0.4, 'rgba(80,26,16,0.55)');
      lctx.globalCompositeOperation = 'screen';
      for (const d of discs) {   // crisp, flat discs (the grain is added in the shader)
        const [R, G, B] = d.rgb;
        lctx.fillStyle = `rgba(${R},${G},${B},${Math.min(1, d.a * d.b * (0.95 + d.g * 0.5))})`;
        lctx.beginPath(); lctx.arc(d.x * w, d.y * h, d.r * s, 0, Math.PI * 2); lctx.fill();
      }
      // halos, on opaque black: a transparent canvas is un-premultiplied on upload, blowing faint edges up to full colour
      const hw = halo.width, hh = halo.height, hs = Math.min(hw, hh);
      hctx.globalCompositeOperation = 'source-over';
      hctx.fillStyle = '#000';
      hctx.fillRect(0, 0, hw, hh);
      hctx.globalCompositeOperation = 'lighter';
      for (const d of discs) {
        if (d.g < 0.01) continue;
        const x = d.x * hw, y = d.y * hh, r = d.r * hs * 4.2, [R, G, B] = d.rgb;
        const g = hctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${R},${G},${B},${0.8 * d.g})`);
        g.addColorStop(0.3, `rgba(${R},${G},${B},${0.38 * d.g})`);
        g.addColorStop(1, `rgba(${R},${G},${B},0)`);
        hctx.fillStyle = g;
        hctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    };

    const glints = [0, 1, 2, 3].map((i) => ({ s: null as Sprite | null, lx: 0, ly: 0, age: 1 + i * 0.6, life: 1 }));
    let raf = 0, last = performance.now(), t = 0, speed = 1, seenCheer = state.current.cheer, cheerT = 99, wasHover = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));   // a frame's timestamp can predate setup
      last = now;
      if (!state.current.live || document.hidden || !fontReady) return;
      const st = state.current;
      if (st.text !== shown) sync();
      speed += ((st.hover ? 3 : 1) - speed) * Math.min(1, dt * 4);
      const step = reduce ? 0 : dt * speed;
      t += step;

      // ---- the lights: drifting brightness, and a fresh handful flashing every 1.5 s (everything, on a cheer)
      const twinkle = step * st.tune.twinkle;
      flashAll = Math.max(0, flashAll - dt);
      for (const d of discs) {
        d.next -= twinkle;
        if (d.next <= 0) { d.target = Math.random() < 0.15 ? 0.15 : 0.45 + Math.random() * 0.55; d.next = 2 + Math.random() * 7; }
        d.b += (d.target - d.b) * Math.min(1, step * 1.6);
        const on = d.flash || (flashAll > 0 && Math.sin(flashAll * 9 + d.x * 20) > -0.2);
        d.g += ((on ? 1 : 0) - d.g) * Math.min(1, dt * (on ? 28 : 18));   // snap on, snap off
      }
      const was = flashBeat;
      flashBeat += twinkle / 1.5;
      if (Math.floor(flashBeat) !== Math.floor(was) || was === 0) {
        for (const d of discs) d.flash = false;
        for (let i = 0; i < (tile ? 4 : 12); i++) discs[Math.floor(Math.random() * discs.length)].flash = true;
        if (was === 0) flashBeat += 0.001;
      }

      // ---- the characters: cheers, the pointer, springs
      if (st.cheer !== seenCheer) { seenCheer = st.cheer; cheerT = 0; flashAll = 2.4; }
      cheerT += dt;
      if (tile && px && py) { pointer.x = W / 2 + px.get() * W * 0.5; pointer.y = H / 2 + py.get() * H * 0.5; light.tx = 0.5 + px.get() * 0.45; light.ty = 0.35 + py.get() * 0.45; }
      else if (tile) { light.tx = 0.5 + Math.sin(t * 0.7) * 0.35; light.ty = 0.3; }
      light.x += (light.tx - light.x) * Math.min(1, dt * 5);
      light.y += (light.ty - light.y) * Math.min(1, dt * 5);
      if (tile && st.hover && !wasHover) sprites.forEach((s, i) => { s.jumpAt = cheerT + i * 0.07; });
      wasHover = st.hover;

      const base = cy();
      const live = sprites.filter((s) => !s.leaving);
      sprites.forEach((s) => {
        if (!s.leaving) {
          const i = live.indexOf(s);
          // a cheer: a jumping wave from left to right
          if (cheerT < 3 && cheerT >= i * 0.09 && cheerT - dt < i * 0.09) kick(s, 1.3);
          if (s.jumpAt > 0 && cheerT >= s.jumpAt) { kick(s, 0.8); s.jumpAt = 0; }
          const d = Math.hypot(pointer.x - s.x.v, pointer.y - s.y.v);
          const near = d < F * 0.45;
          if (near && !s.near) kick(s, 0.6);   // touched: boing
          s.near = near;
          const pull = Math.exp(-((d / F) ** 2));
          s.y.to = base - pull * F * 0.05;
          s.sx.to = s.sy.to = 1 + pull * 0.07;
        }
        const ready = glyphs.get(s.ch);
        if (!ready || ready === 'pending') return;   // waits, small, until its glass is built: then it bounces in
        for (let k = 0; k < 3; k++) {   // substeps keep the stiff springs stable
          const h = dt / 3;
          stepSpring(s.x, h, 170, 22); stepSpring(s.y, h, 260, 20);
          stepSpring(s.sx, h, 330, 19); stepSpring(s.sy, h, 300, 18); stepSpring(s.alpha, h, 200, 26);
        }
      });
      sprites = sprites.filter((s) => !s.leaving || (s.alpha.v > 0.02 && s.sx.v > 0.03));
      for (const s of sprites) request(s.ch);

      // ---- draw: the room, then each character, then the glints
      paintLights(t);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lightsTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lights);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, haloTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, halo);

      gl.disable(gl.BLEND);
      gl.useProgram(room.prog);
      gl.uniform2f(room.u('uRes'), canvas.width, canvas.height);
      gl.uniform1f(room.u('uTime'), t);
      use(tri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(glyph.prog);
      const U = glyph.u;
      gl.uniform2f(U('uRes'), canvas.width, canvas.height);
      gl.uniform1f(U('uTime'), t);
      gl.uniform2f(U('uLight'), light.x * canvas.width, (1 - light.y) * canvas.height);
      gl.uniform4f(U('uTune'), st.tune.frost, st.tune.bend, 0, st.tune.sparkle);
      use(quad);
      gl.activeTexture(gl.TEXTURE1);
      for (const s of sprites) {
        const g = glyphs.get(s.ch);
        if (!g || g === 'pending') continue;
        const sx = Math.max(0, s.sx.v), sy = Math.max(0, s.sy.v);
        gl.bindTexture(gl.TEXTURE_2D, g.tex);
        gl.uniform2f(U('uCenter'), s.x.v * dpr, (H - s.y.v) * dpr);
        gl.uniform2f(U('uHalf'), (cellW(s.ch) / 2) * sx * dpr, (cellH() / 2) * sy * dpr);
        gl.uniform2f(U('uCell'), cellW(s.ch) * sx * dpr, cellH() * sy * dpr);
        gl.uniform1f(U('uAlpha'), Math.max(0, Math.min(1, s.alpha.v)));
        gl.uniform1f(U('uSeed'), s.seed);
        gl.uniform1f(U('uTube'), g.tube * ((cellH() / g.h) * (sx + sy) / 2) * dpr);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // glints ride on the characters: a spot on a random one, moving with it
      const data: number[] = [];
      for (const gl0 of glints) {
        gl0.age += step;
        if (gl0.age >= gl0.life) {
          const s = live[Math.floor(Math.random() * live.length)], g = s && glyphs.get(s.ch);
          if (g && g !== 'pending' && g.glints.length) {
            const k = Math.floor(Math.random() * (g.glints.length / 2)) * 2;
            Object.assign(gl0, { s, lx: g.glints[k], ly: g.glints[k + 1], age: Math.random() < 0.5 ? -Math.random() * 3 : 0, life: 1 + Math.random() * 1.6 });
          }
        }
        const s = gl0.s, g = s && glyphs.get(s.ch);
        let k = gl0.age > 0 && gl0.age < gl0.life ? Math.sin(Math.PI * (gl0.age / gl0.life)) : 0;
        if (!s || s.leaving || !g || g === 'pending') k = 0;
        const ox = s ? (gl0.lx - 0.5) * cellW(s.ch) * s.sx.v : 0, oy = s ? (gl0.ly - 0.5) * cellH() * s.sy.v : 0;
        const gx = s ? (s.x.v + ox) * dpr : 0, gy = s ? (H - s.y.v + oy) * dpr : 0;
        data.push(gx, gy, (g && g !== 'pending' ? g.tube : 4) * (tile ? 1.3 : 2.2) * dpr, k * k * 0.9 * Math.min(1, st.tune.sparkle));
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(glint.prog);
      gl.uniform4fv(glint.u('uGlint'), data);
      use(tri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(frame);

    const move = (e: PointerEvent) => {
      const box = wrap.getBoundingClientRect();
      pointer.x = e.clientX - box.left; pointer.y = e.clientY - box.top;
      light.tx = pointer.x / box.width; light.ty = pointer.y / box.height;
    };
    const away = () => { pointer.x = pointer.y = -1e4; };
    // a tap right on a character makes it jump
    const tap = (e: PointerEvent) => {
      const box = wrap.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      for (const s of sprites) if (!s.leaving && Math.abs(x - s.x.v) < cellW(s.ch) / 2 && Math.abs(y - s.y.v) < cellH() / 2) kick(s, 1.2);
    };
    if (!tile) { wrap.addEventListener('pointermove', move); wrap.addEventListener('pointerleave', away); wrap.addEventListener('pointerdown', tap); }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      wrap.removeEventListener('pointermove', move);
      wrap.removeEventListener('pointerleave', away);
      wrap.removeEventListener('pointerdown', tap);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      worker?.terminate();
    };
  }, [tile, px, py]);

  return (
    <div ref={wrapRef} className={`relative h-full w-full overflow-hidden bg-[#0c0505] ${tile ? '' : 'min-h-[100svh] touch-none select-none'}`}>
      {children}
    </div>
  );
}
