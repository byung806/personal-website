'use client';

import { useEffect, useRef } from 'react';
import { whenIdle, whenNear } from '@/lib/idle';

/**
 * A living night sky, after tinycamp.site's night mode (techniques studied from its source):
 * - Milky way, drawn once: a haze of dust stars plus ~200 star clusters strung along a diagonal,
 *   each a few rings of tiny stars tinted from cyan at the edges of the band to pink-violet at its heart.
 * - Glitter: a layer of stars redrawn ten times a second with a random brightness and pastel hue.
 * - Shooting stars: every few seconds, and wherever you click.
 * - A trail of small lilac diamonds behind the cursor.
 * Pauses when off screen; with reduced motion it stays still.
 */

const BG = 'radial-gradient(#0b1628, #0c0921)';
const SHOOTING_COLORS = ['#D1B678', '#5461AD', '#ED9BAF', '#4E97B7'];
const TRAIL_COLOR = 'rgba(162,127,189,0.6)';

type Glitter = { x: number; y: number; size: number };
type Shooter = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type Spark = { x: number; y: number; size: number; vx: number; vy: number };

const SHOOTER_LIFE = 60;

/** A star: tiny ones as squares (much faster than circles, and they look the same), bigger ones round. */
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  if (r > 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  } else ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Random in [min, max), pulled toward `bias` by up to `influence`. */
function biased(min: number, max: number, bias: number, influence: number) {
  const v = min + Math.random() * (max - min);
  const k = Math.random() * influence;
  return v * (1 - k) + bias * k;
}

function drawMilkyWay(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bandH = h * 0.7;
  const slope = 0.6 * (h / 900); // keeps the band's angle similar on short and tall skies
  const bandY = (x: number) => bandH / 2 + (w / 2 - x) * slope;
  const pickX = () => Math.floor(biased(w / 5, (4 * w) / 5, (1.7 * w) / 3, 0.3));

  // Dust: very fine stars hugging the band (normal-ish spread), plus a thin sprinkle everywhere
  const spread = () => (Math.random() + Math.random() + Math.random() - 1.5) * bandH * 0.45;
  for (let i = 0; i < (w / 1.5) * 10; i++) {
    const x = Math.random() * w;
    const band = i % 4 !== 0;
    ctx.fillStyle = `hsla(0,100%,100%,${(band ? 0.4 : 0.25) + Math.random() * 0.5})`;
    dot(ctx, x, band ? bandY(x) + spread() : Math.random() * h, Math.random() * 0.35);
  }

  // The clusters' faint glows go on a small layer, scaled up smoothly at the end: stacked on the full canvas,
  // each gradient's dither lands on the same pixel grid and ~140 of them add up to a visible lattice.
  const GLOW_SCALE = 6;
  const GLOW_GAIN = 4; // drawn stronger on the layer, then laid on at 1/GAIN, so faint glows survive 8-bit color
  const glowLayer = document.createElement('canvas');
  glowLayer.width = Math.ceil(w / GLOW_SCALE);
  glowLayer.height = Math.ceil(h / GLOW_SCALE);
  const gctx = glowLayer.getContext('2d')!;
  gctx.scale(1 / GLOW_SCALE, 1 / GLOW_SCALE);

  // Clusters along the band
  const RINGS = 10;
  const PER_RING = 12;
  for (let c = 0; c < (w * 1.4) / 10; c++) {
    const x = pickX();
    const y = Math.floor(Math.pow(Math.random(), 1.5) * bandH * 0.6 * (Math.random() - 0.5) + bandY(x) + (Math.random() - 0.5) * 100);
    const toCenter = Math.max(0, (1 - Math.abs(x - w / 2) / (w / 2)) * (1 - Math.abs(y - bandH / 2) / (bandH / 2)));
    const size = 100 + Math.random() * 100;
    const hue = 180 + Math.floor((Math.random() * 0.5 + toCenter * 0.5) * 140);
    const light = 50 + Math.random() * 10;

    for (let ring = 1; ring < RINGS; ring++) {
      const radius = (size * ring) / RINGS;
      for (let i = 1; i < PER_RING; i++) {
        const px = x + 2 * radius * (Math.random() - 0.5);
        const py = y + 2 * Math.sqrt(Math.max(0, radius * radius - (x - px) ** 2)) * (Math.random() - 0.5);
        let r = 0.4 + Math.random() * 0.4;
        let a = 0.3 + Math.random() * 0.15;
        if (i === PER_RING - 1) { r += 1.5; a = Math.max(0.02, a - 0.4); } // a few soft, larger motes
        ctx.fillStyle = `hsla(${hue},100%,${light + 15 + 15 * toCenter + Math.random() * 10}%,${a})`;
        dot(ctx, px, py, r);
      }
    }
    const glow = gctx.createRadialGradient(x, y, 0, x, y, size);
    glow.addColorStop(0, `hsla(${hue},100%,${light}%,${0.002 * GLOW_GAIN})`);
    glow.addColorStop(0.25, `hsla(${hue},100%,${light + 30}%,${(0.012 + 0.012 * toCenter) * GLOW_GAIN})`);
    glow.addColorStop(0.4, `hsla(${hue},100%,${light + 15}%,${0.006 * GLOW_GAIN})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = glow;
    gctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  ctx.save();
  ctx.globalAlpha = 1 / GLOW_GAIN;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(glowLayer, 0, 0, glowLayer.width * GLOW_SCALE, glowLayer.height * GLOW_SCALE);
  ctx.restore();
}

/** Smooth value noise in [0, 1], summed over a few octaves. */
const NOISE_SEED = Array.from({ length: 512 }, () => Math.random());
function noise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const h = (i: number, j: number) => NOISE_SEED[(((i * 73) ^ (j * 151)) & 511 + 512) % 512];
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u;
  const bottom = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u;
  return top + (bottom - top) * v;
}
function fbm(x: number, y: number) {
  let sum = 0;
  let amp = 0.5;
  for (let o = 0; o < 4; o++) {
    sum += noise(x, y) * amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / 0.9375;
}

/**
 * Paints a per-pixel layer over the band at a quarter of the resolution and scales it up smooth. It
 * walks along and across the band, so the band can curve. `color(s, n, k)` gets the position along
 * the band (0 to 1), across it (in band widths, 0 at the center line) and nearness to the core, and
 * returns [r, g, b, alpha].
 */
function paintBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: (s: number, n: number, k: number) => number[],
  at: (s: number, n: number) => number[],
  near: (s: number) => number,
  width: (s: number) => number,
  L: number,
) {
  const S = 4;
  const W = Math.ceil(w / S);
  const H = Math.ceil(h / S);
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const lctx = layer.getContext('2d')!;
  const img = lctx.createImageData(W, H);
  for (let s = 0; s <= 1; s += S / 2 / L) {
    const wd = width(s);
    for (let n = -2.5; n <= 2.5; n += S / 2 / wd) {
      const [x, y] = at(s, n * wd);
      const px = Math.round(x / S);
      const py = Math.round(y / S);
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const [r, g, b, a] = color(s, n, near(s));
      const i = (py * W + px) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = Math.max(0, Math.min(255, a * 255));
    }
  }
  lctx.putImageData(img, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(layer, 0, 0, W * S, H * S);
}

/**
 * A purple milky way for the launchpad, in the same colors as the banner's: it swoops low over the
 * hills, where its dusty core is, then thins into a trail of stars climbing up through the dusk, as
 * if it runs on up to the galaxy at the top of the page. Crisp field stars everywhere. Returned as
 * steps to run in order.
 */
function archSteps(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // A quadratic curve: in from the left, down low over the hills, and up off the top right
  // On tall, narrow screens the curve runs wider than the sky, so it doesn't fold into a V
  const span = Math.max(w, h * 0.8);
  const X = (f: number) => w * 0.33 + (f - 0.33) * span; // the core stays a third of the way in
  const lift = w < 640 ? 0.1 * h : 0; // phones have more ground, so the band sits higher
  const P0 = [X(-0.05), 0.3 * h - lift];
  const P1 = [X(0.52), 0.85 * h - lift];
  const P2 = [X(0.95), -0.05 * h - lift];
  const at = (s: number, n: number) => {
    const t = 1 - s;
    const x = t * t * P0[0] + 2 * t * s * P1[0] + s * s * P2[0];
    const y = t * t * P0[1] + 2 * t * s * P1[1] + s * s * P2[1];
    const tx = 2 * t * (P1[0] - P0[0]) + 2 * s * (P2[0] - P1[0]);
    const ty = 2 * t * (P1[1] - P0[1]) + 2 * s * (P2[1] - P1[1]);
    const len = Math.hypot(tx, ty);
    return [x - (ty / len) * n, y + (tx / len) * n];
  };
  let L = 0;
  for (let i = 0; i < 50; i++) {
    const [x0, y0] = at(i / 50, 0);
    const [x1, y1] = at((i + 1) / 50, 0);
    L += Math.hypot(x1 - x0, y1 - y0);
  }
  const CORE = 0.4;
  const near = (s: number) => Math.max(0, 1 - Math.abs(s - CORE) / 0.35);
  const taper = (s: number) => (s < 0.6 ? 1 : 1 - ((s - 0.6) / 0.4) * 0.65); // the trail narrows as it climbs
  const width = (s: number) => L * (0.035 + 0.045 * near(s)) * taper(s) * (0.8 + 0.4 * noise(s * 6, 2.5));
  const spread = () => Math.random() + Math.random() + Math.random() - 1.5;
  const coreBiased = () => (Math.random() < 0.45 ? CORE + spread() * 0.2 : Math.random());

  // In separate steps, so each can run in its own idle moment
  return [
    () => {
      // Field stars, a few of them bright
      for (let i = 0; i < (w * h) / 600; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.6})`;
        dot(ctx, Math.random() * w, Math.random() * h, Math.random() < 0.04 ? 0.9 + Math.random() * 0.6 : Math.random() * 0.55);
      }
    },
    () => {
      // The band's glow, lumpy like star clouds: violet along its length, pinker at the core
      paintBand(ctx, w, h, (s, n, k) => {
        const lump = 0.35 + 0.9 * fbm(s * 9, n * 1.5 + 7);
        const a = Math.exp(-n * n * 1.6) * (0.08 + 0.22 * k) * lump;
        return k > 0.4 ? [196, 150, 230, a] : [140, 130, 225, a];
      }, at, near, width, L);
    },
    () => {
      // Dust of tiny stars packed into the band
      for (let i = 0; i < L * 18; i++) {
        const s = coreBiased();
        const [x, y] = at(s, spread() * width(s) * 0.75);
        ctx.fillStyle = `hsla(${250 + Math.random() * 50},90%,90%,${0.3 + Math.random() * 0.55})`;
        dot(ctx, x, y, Math.random() * 0.45);
      }
    },
    () => {
      // Star clumps tinted like the banner's: cyan at the edges of the band to pink-violet at its heart
      for (let c = 0; c < L / 3; c++) {
        const s = coreBiased();
        const k = near(s);
        const [x, y] = at(s, spread() * width(s) * 0.5);
        const size = (10 + Math.random() * 30 + k * 25) * taper(s);
        const hue = 190 + Math.floor((Math.random() * 0.5 + k * 0.5) * 130);
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.pow(Math.random(), 0.7) * size;
          ctx.fillStyle = `hsla(${hue},100%,${75 + Math.random() * 15}%,${0.35 + Math.random() * 0.4})`;
          dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.3 + Math.random() * 0.45);
        }
      }
    },
    () => {
      // Dust lanes: ridged noise stretched along the band makes dark threads that branch and fade,
      // strongest just off the band's center through the core
      paintBand(ctx, w, h, (s, n, k) => {
        const ridge = Math.pow(1 - Math.abs(2 * fbm(s * 14 + 3, n * 2.2) - 1), 5);
        const a = Math.exp(-(n + 0.15) * (n + 0.15) * 2.2) * ridge * (0.3 + 0.5 * k);
        return [12, 9, 33, a];
      }, at, near, width, L);
    },
  ];
}

/**
 * A thin trail of stars peeling off the banner's milky way and curving down out of the bottom right,
 * where the launchpad's milky way climbs out of its dusk: the same river of stars, top and bottom.
 */
function drawTrail(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const slope = 0.6 * (h / 900); // matches drawMilkyWay's band
  const P0 = [w * 0.58, h * 0.35 + (w / 2 - w * 0.58) * slope];
  const P1 = [w * 0.9, h * 0.45];
  const P2 = [w * 0.86, h * 1.02];
  const at = (s: number) => {
    const t = 1 - s;
    return [t * t * P0[0] + 2 * t * s * P1[0] + s * s * P2[0], t * t * P0[1] + 2 * t * s * P1[1] + s * s * P2[1]];
  };
  const spread = () => Math.random() + Math.random() + Math.random() - 1.5;
  const width = (s: number) => h * (0.05 - 0.03 * s); // narrows as it falls away from the band

  for (let i = 0; i < w * 4; i++) {
    const s = Math.random();
    const [x, y] = at(s);
    ctx.fillStyle = `hsla(${250 + Math.random() * 50},90%,90%,${(0.3 + Math.random() * 0.5) * (1 - s * 0.4)})`;
    dot(ctx, x + spread() * width(s), y + spread() * width(s) * 0.6, Math.random() * 0.4);
  }
  for (let c = 0; c < w / 25; c++) {
    const s = Math.random();
    const [x0, y0] = at(s);
    const x = x0 + spread() * width(s) * 0.6;
    const y = y0 + spread() * width(s) * 0.4;
    const size = (8 + Math.random() * 20) * (1 - s * 0.5);
    const hue = 190 + Math.floor(Math.random() * 130);
    for (let i = 0; i < 25; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.pow(Math.random(), 0.7) * size;
      ctx.fillStyle = `hsla(${hue},100%,${75 + Math.random() * 15}%,${0.3 + Math.random() * 0.35})`;
      dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.3 + Math.random() * 0.4);
    }
  }
}

/**
 * One sky for a whole tall page (the /play rockets page): the banner's milky way and its trail across the first
 * screen, the launchpad's arch across the last `ground` pixels, and in between just a quiet sprinkle of dust stars
 * (the twinkling glitter covers the whole canvas on its own). Returned as steps to run in order.
 */
function pageSteps(ctx: CanvasRenderingContext2D, w: number, h: number, ground: number) {
  const top = Math.min(h, window.innerHeight), bottom = Math.min(h, ground);
  const below = (step: () => void) => () => { ctx.save(); ctx.translate(0, h - bottom); step(); ctx.restore(); };
  return [
    () => { drawMilkyWay(ctx, w, top); drawTrail(ctx, w, top); },
    () => {
      for (let i = 0; i < (w * h) / 900; i++) {
        ctx.fillStyle = `hsla(${220 + Math.random() * 80},80%,90%,${0.15 + Math.random() * 0.45})`;
        dot(ctx, Math.random() * w, top * 0.6 + Math.random() * (h - top * 0.6 - bottom * 0.5), Math.random() * 0.4);
      }
    },
    ...archSteps(ctx, w, bottom).map(below),
  ];
}

/**
 * Just a glimpse of sky: a faint haze of dust stars and a violet stream of stars slanting down
 * through it on the right, where the banner's trail leaves and the launchpad's arrives.
 */
function drawGlimpse(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const spread = () => Math.random() + Math.random() + Math.random() - 1.5;
  for (let i = 0; i < w * 1.5; i++) {
    ctx.fillStyle = `hsla(${250 + Math.random() * 50},80%,90%,${0.15 + Math.random() * 0.4})`;
    dot(ctx, Math.random() * w, Math.random() * h, Math.random() * 0.35);
  }
  // Slanting down to the right with a gentle bend, from the banner's trail toward the launchpad's
  const at = (s: number) => [w * (0.8 + 0.08 * s) - Math.sin(s * Math.PI) * Math.min(40, w * 0.05), -10 + s * (h + 20)];
  const width = Math.min(48, w * 0.06);

  // The band's violet glow, brighter toward its center line
  for (let s = 0; s <= 1; s += 0.01) {
    const [x, y] = at(s);
    const r = width * (1.6 + Math.random() * 0.8);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `hsla(${270 + Math.random() * 25},75%,68%,${0.05 + Math.random() * 0.05})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < h * 30; i++) {
    const [x, y] = at(Math.random());
    ctx.fillStyle = `hsla(${250 + Math.random() * 50},90%,90%,${0.4 + Math.random() * 0.5})`;
    dot(ctx, x + spread() * width, y + spread() * 8, Math.random() * 0.5);
  }
  for (let c = 0; c < h / 5; c++) {
    const [x0, y0] = at(Math.random());
    const x = x0 + spread() * width * 0.6;
    const size = 8 + Math.random() * 16;
    const hue = 190 + Math.floor(Math.random() * 130);
    for (let i = 0; i < 25; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.pow(Math.random(), 0.7) * size;
      ctx.fillStyle = `hsla(${hue},100%,${75 + Math.random() * 15}%,${0.35 + Math.random() * 0.4})`;
      dot(ctx, x + Math.cos(a) * d, y0 + Math.sin(a) * d, 0.3 + Math.random() * 0.45);
    }
  }
}

export default function NightSky({ className = '', galaxy = 'diagonal', trail = false, ground = 0 }: { className?: string; galaxy?: 'diagonal' | 'arch' | 'glimpse' | 'page'; trail?: boolean; ground?: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const milkyRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const glitterRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const milky = milkyRef.current;
    const live = liveRef.current;
    const glitterLayer = glitterRef.current;
    if (!wrap || !milky || !live || !glitterLayer) return;
    const mctx = milky.getContext('2d');
    const lctx = live.getContext('2d');
    if (!mctx || !lctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let glitter: Glitter[] = [];
    let shooters: Shooter[] = [];
    let sparks: Spark[] = [];

    // The milky way is the heavy part: painted once the sky is near the screen, in an idle moment,
    // then faded in
    let near = false;
    let cancelIdle = () => {};
    const paintGalaxy = () => {
      if (!near) return;
      cancelIdle();
      const steps =
        galaxy === 'page'
          ? pageSteps(mctx, w, h, ground || window.innerHeight)
          : galaxy === 'arch'
          ? archSteps(mctx, w, h)
          : [() => (galaxy === 'glimpse' ? drawGlimpse : drawMilkyWay)(mctx, w, h), ...(trail ? [() => drawTrail(mctx, w, h)] : [])];
      steps.push(() => {
        milky.dataset.painted = '';
      });
      // One step per idle moment, each queued after the one before
      const next = (k: number): (() => void) => whenIdle(() => {
        steps[k]();
        if (k + 1 < steps.length) cancelIdle = next(k + 1);
      });
      cancelIdle = next(0);
    };
    const cancelNear = whenNear(wrap, () => {
      near = true;
      paintGalaxy();
    });

    const sizeTo = () => {
      const nw = wrap.clientWidth;
      const nh = wrap.clientHeight;
      if (!nw || !nh || (nw === w && nh === h)) return;
      w = nw;
      h = nh;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // The milky way is sharp; the live layer (twinkling glitter, shooting stars, sparks) is redrawn all the time and
      // is all tiny soft specks, so it's kept at 1x: a quarter of the pixels to push on a retina screen.
      for (const [c, ctx, scale] of [[milky, mctx, dpr], [live, lctx, 1]] as const) {
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
      }
      glitterLayer.width = live.width;
      glitterLayer.height = live.height;
      paintGalaxy();
      glitter = Array.from({ length: Math.round((500 * w * h) / (1440 * 900)) }, () => {
        const size = 0.6 + Math.random() * 0.6;
        return { x: Math.random() * w, y: Math.random() * h, size };
      });
      drawLive(true);
    };

    let lastGlitter = 0;
    const gctx = glitterLayer.getContext('2d')!;

    // Glitter has its own canvas, redrawn ten times a second; shooting stars and sparks are on the live canvas, drawn
    // only while there are any. Neither copies the other, so a shooting star never means redrawing the glitter.
    const drawLive = (refreshGlitter: boolean, fx = true) => {
      if (refreshGlitter) {
        gctx.setTransform(1, 0, 0, 1, 0, 0);
        gctx.clearRect(0, 0, glitterLayer.width, glitterLayer.height);
        gctx.setTransform(glitterLayer.width / w, 0, 0, glitterLayer.height / h, 0, 0);
        for (const s of glitter) {
          gctx.beginPath();
          gctx.arc(s.x, s.y, Math.max(0.2, s.size + (Math.random() - 0.8) * 0.5), 0, Math.PI * 2);
          gctx.fillStyle = `hsla(${Math.floor(Math.random() * 160)},100%,85%,${Math.random() * 0.6})`;
          gctx.fill();
        }
      }
      if (!fx) return;
      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, live.width, live.height);
      lctx.restore();

      lctx.lineWidth = 1.2;
      lctx.lineCap = 'round';
      shooters = shooters.filter((s) => s.life > 0);
      for (const s of shooters) {
        s.life--;
        s.x += s.vx;
        s.y += s.vy;
        const half = SHOOTER_LIFE / 2;
        const age = Math.pow(1 - Math.abs(s.life - half) / half, 2);
        const ex = s.x - s.vx * 8 * age;
        const ey = s.y - s.vy * 8 * age;
        const g = lctx.createLinearGradient(s.x, s.y, ex, ey);
        g.addColorStop(0, '#fff');
        g.addColorStop(Math.min(age, 0.7), s.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.strokeStyle = g;
        lctx.beginPath();
        lctx.moveTo(s.x, s.y);
        lctx.lineTo(ex, ey);
        lctx.stroke();
      }

      sparks = sparks.filter((p) => p.size > 0.05);
      lctx.fillStyle = TRAIL_COLOR;
      for (const p of sparks) {
        p.x += p.vx;
        p.y += p.vy;
        p.size -= 0.04;
        lctx.beginPath();
        lctx.moveTo(p.x, p.y);
        lctx.lineTo(p.x - p.size / 2, p.y + p.size / 2);
        lctx.lineTo(p.x, p.y + p.size);
        lctx.lineTo(p.x + p.size / 2, p.y + p.size / 2);
        lctx.closePath();
        lctx.fill();
      }
    };

    const shoot = (x = Math.random() * w, y = galaxy === 'page' ? Math.random() * h : Math.random() * Math.min(150, h * 0.3)) => {
      shooters.push({
        x,
        y,
        vx: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 11) * 0.5,
        vy: (2 + Math.random() * 6) * 0.5,
        life: SHOOTER_LIFE,
        color: SHOOTING_COLORS[Math.floor(Math.random() * SHOOTING_COLORS.length)],
      });
    };

    const observer = new ResizeObserver(sizeTo);
    observer.observe(wrap);
    sizeTo();

    if (reduce) {
      return () => {
        observer.disconnect();
        cancelNear();
        cancelIdle();
      };
    }

    // Only animate while visible
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(wrap);

    let raf = 0;
    let wasMoving = false;
    let nextShot = performance.now() + 1200;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || !w) return;
      if (now > nextShot) {
        shoot();
        nextShot = now + 1200 + Math.random() * 2300;
      }
      const refresh = now - lastGlitter > 100;
      if (refresh) lastGlitter = now;
      // Redrawn only when something on it changed: the glitter ten times a second, and every frame only while a
      // shooting star or sparks are moving (plus once after, to clear them away).
      const moving = shooters.length > 0 || sparks.length > 0;
      if (refresh || moving || wasMoving) drawLive(refresh, moving || wasMoving);
      wasMoving = moving;
    };
    raf = requestAnimationFrame(tick);

    const onMove = (e: PointerEvent) => {
      const r = wrap.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > w || y > h) return;
      for (let i = 0; i < 5; i++) {
        sparks.push({ x, y, size: 0.8 + Math.random() * 2, vx: (Math.random() * 0.75 - 0.25) * 2, vy: (Math.random() * 0.75 - 0.25) * 2 });
      }
    };
    const onClick = (e: MouseEvent) => {
      const r = wrap.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > w || y > h) return;
      shoot(x, y);
    };
    // Listen on the window so elements layered over the sky don't block the trail
    window.addEventListener('pointermove', onMove);
    wrap.parentElement?.addEventListener('click', onClick);

    return () => {
      observer.disconnect();
      cancelNear();
      cancelIdle();
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      wrap.parentElement?.removeEventListener('click', onClick);
    };
  }, [galaxy, trail, ground]);

  return (
    <div ref={wrapRef} aria-hidden className={className} style={{ background: BG }}>
      <canvas ref={milkyRef} className="absolute inset-0 w-full h-full opacity-0 transition-opacity duration-1000 data-[painted]:opacity-100" />
      <canvas ref={glitterRef} className="absolute inset-0 w-full h-full" />
      <canvas ref={liveRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
