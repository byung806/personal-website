/**
 * The light show after the present is open. The night of the photo comes to life: the lights leave the little tree in the
 * print, wind up into a big one, and the clips jump on as ornaments.
 */
import { BAR, BEAT, createMusic, MELODY, SONG_BARS } from './music';
import { drawFrame, FRAME_PAD } from './frames';

export type Stage = 'off' | 'night' | 'gallery';
export type Focus = number | 'print' | null;
export type Show = {
  start(audio: AudioContext | null): void;
  stop(): void;
  focus(which: Focus): void;
  mute(on: boolean): void;
  jump(): void;
  poke(x: number, y: number): void;
  resize(): void;
  destroy(): void;
};

type Parts = {
  sky: HTMLCanvasElement;
  lights: HTMLCanvasElement;
  figure: HTMLElement;
  /** Holds a canvas that he is painted on. */
  dino: HTMLElement;
  cards: HTMLElement[];
  /** Portrait or landscape, one for each card. */
  shapes: ('p' | 'l')[];
  font: string;
  onStage(s: Stage): void;
  onFocus(f: Focus): void;
};

type Pt = { x: number; y: number };
/** A light on the tree: how high, how far out and at what angle it hangs, and when it sets off. `ox, oy` is how far it has been knocked. */
type Light = Pt & { hy: number; h: number; r: number; a: number; c: number; s: number; at: number; from: Pt; seed: number; flash: number; z: number; ox: number; oy: number; vx: number; vy: number; px: number; py: number; out: boolean };
type Slot = { x: number; y: number; w: number; h: number; row: number; tilt: number };
type Pose = { x: number; y: number; s: number; r: number; q: number };

const LEAD = 3.7; // from the first shadow to the first downbeat
const CROWN = 8 * BAR; // the tree is lit and the print lands on top of it
const TOP = 16 * BAR; // everything is on, and it all lights up
const END = SONG_BARS * BAR;
const PLAYING = 5;

const COLORS = [[255, 196, 112], [255, 226, 176], [255, 62, 58], [64, 214, 120]];
const WARM = 0, PALE = 1, RED = 2, GREEN = 3;
const FLIGHT = 2.6; // how long a light takes from the photo to its place

/** The lights on the tree in the photo, bottom to top, as fractions of its width from its top left corner. */
const PHOTO_TREE: Pt[] = Array.from({ length: 19 }, (_, i) => {
  const up = i / 18;
  return { x: (852 + 32 * up + Math.sin(i * 2.4) * 88 * (1 - up)) / 1200, y: (470 - 420 * up) / 1200 };
});

/** The red and green balls of light hanging in the trees that night: across, down, colour. */
const BALLS = [
  [0.09, 0.075, RED], [0.23, 0.15, GREEN], [0.06, 0.235, GREEN], [0.79, 0.12, RED], [0.93, 0.2, GREEN], [0.9, 0.33, RED], [0.3, 0.045, RED],
];
const MORE_BALLS = [[0.15, 0.36, RED], [0.27, 0.3, GREEN], [0.68, 0.055, GREEN], [0.73, 0.27, RED], [0.84, 0.47, GREEN], [0.05, 0.5, RED]];

const ROWS = {
  tall: ['p', 'll', 'ppp', 'lpl', 'pppp'],
  wide: ['p', 'plp', 'lppl', 'pplpp'],
};
const SIZE = { p: { w: 84, h: 112 }, l: { w: 122, h: 90 } };

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/**
 * A hop from a to b: it crouches first, stretches as it flies along an arc, and squashes when it lands. Returns the pose
 * at time t for a hop that leaves at t0 and lands at t1.
 */
function hop(t: number, t0: number, t1: number, a: Pose, b: Pose, height: number): Pose {
  const crouch = 0.24;
  if (t < t0 - crouch) return a;
  if (t < t0) {
    const k = Math.sin(((t - t0 + crouch) / crouch) * Math.PI * 0.62);
    return { ...a, q: a.q - 0.2 * k };
  }
  if (t < t1) {
    const u = (t - t0) / (t1 - t0);
    const rise = 4 * u * (1 - u);
    return {
      x: mix(a.x, b.x, u),
      y: mix(a.y, b.y, u) - height * rise,
      s: mix(a.s, b.s, ease(u)),
      r: mix(a.r, b.r, u) + Math.sin(u * Math.PI) * clamp((b.x - a.x) / 500, -0.35, 0.35),
      q: 0.24 * Math.abs(1 - 2 * u) - 0.05 * rise,
    };
  }
  const d = t - t1;
  return { ...b, q: b.q - 0.27 * Math.exp(-d * 5.5) * Math.cos(d * 19), r: b.r + 0.05 * Math.exp(-d * 4) * Math.sin(d * 15) };
}

export function createShow(parts: Parts): Show {
  const { figure, cards } = parts;
  const sky = parts.sky.getContext('2d')!;
  const ctx = parts.lights.getContext('2d')!;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = cards.map((c) => c.querySelector('video'));
  const shades = cards.map((c) => c.querySelector<HTMLElement>('[data-shade]')!);
  const views = cards.map((c) => c.querySelector<HTMLElement>('[data-view]')!);
  const borders = cards.map((c) => c.querySelector('canvas')!);

  let vw = 0, vh = 0, dpr = 1, unit = 1, ground = 0;
  let stage: Stage = 'off';
  let T = 0, last = 0, raf = 0, nextNote = 0, odd = false;
  let music: ReturnType<typeof createMusic> | null = null;
  let audio: AudioContext | null = null;
  let muted = false;
  let focused: Focus = null;
  let dead = false;

  let glows: HTMLCanvasElement[] = [];
  let balls: HTMLCanvasElement[] = [];
  let dino: HTMLCanvasElement[] = [];
  let dinoImage: HTMLImageElement | null = null;
  let lights: Light[] = [];
  let shown: HTMLCanvasElement | null = null;
  let grain: HTMLCanvasElement | null = null;
  let slots: Slot[] = [];
  let edges: { y: number; half: number }[] = [];
  let snow: (Pt & { v: number; r: number; p: number })[] = [];
  let home = { x: 0, y: 0, w: 0, h: 0 };
  let print: Pose = { x: 0, y: 0, s: 1, r: 0, q: 0 };
  let topper: Pose = print, floor: Pose = print;
  let printView = { x: 0, y: 0, s: 0, v: [0, 0, 0] };
  let jumped = -9;
  let turn = 0, lastBar = -1;

  const state = cards.map((_, i) => ({
    x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, w: 0, h: 0, vw: 0, vh: 0, q: 0, vq: 0, on: false, landed: false, jelly: 0, lit: 0,
    // They land on the beat, the bottom row first
    lands: CROWN + (2 + Math.floor((cards.length - 1 - i) * (19 / Math.max(cards.length - 1, 1)))) * BEAT,
    drawn: '',
  }));

  // ── Setup ──

  function paintGlows() {
    glows = COLORS.map(([r, g, b]) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const f = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, 'rgba(255,255,255,1)');
      f.addColorStop(0.1, 'rgba(255,255,255,0.95)');
      f.addColorStop(0.2, `rgba(${r},${g},${b},0.85)`);
      f.addColorStop(0.42, `rgba(${r},${g},${b},0.2)`);
      f.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = f;
      x.fillRect(0, 0, 64, 64);
      return c;
    });
  }

  /** A ball of string lights. */
  function paintBalls() {
    balls = [RED, GREEN].map((k) => {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const g = c.getContext('2d')!;
      const [r, gr, b] = COLORS[k];
      const halo = g.createRadialGradient(80, 80, 10, 80, 80, 80);
      halo.addColorStop(0, `rgba(${r},${gr},${b},0.42)`);
      halo.addColorStop(0.5, `rgba(${r},${gr},${b},0.16)`);
      halo.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = halo;
      g.fillRect(0, 0, 160, 160);
      for (let i = 0; i < 150; i++) {
        const up = Math.sin(i * 0.115 * Math.PI) * (0.35 + 0.65 * ((i * 0.618) % 1)), a = i * 1.37 + Math.sin(i * 5.1) * 0.5;
        const x = Math.cos(a) * Math.sqrt(1 - up * up), front = Math.sin(a) * Math.sqrt(1 - up * up);
        const near = 0.35 + 0.65 * clamp((front + 1) / 2);
        g.fillStyle = front > 0.55 ? `rgba(255,${gr > 150 ? 255 : 190},${gr > 150 ? 215 : 180},${near})` : `rgba(${r},${gr},${b},${near})`;
        g.beginPath();
        g.arc(80 + x * 44, 80 + up * 44, 0.9 + near * 1.7, 0, 7);
        g.fill();
      }
      return c;
    });
  }

  /**
   * Bryan's own drawing of a dinosaur, cut out of paper, dressed like the ones outside the natural history museum in New
   * York: light green, strung with lights, and wearing a wreath. Three tracings that never quite match keep the line alive.
   */
  function paintDino() {
    if (!dinoImage) return;
    const w = 720, h = 580;
    const layer = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c.getContext('2d', { willReadFrequently: true })!;
    };
    const stamp = (to: CanvasRenderingContext2D, from: CanvasRenderingContext2D, r: number) => {
      for (let i = 0; i < 20; i++) to.drawImage(from.canvas, Math.cos(i * 0.31416) * r, Math.sin(i * 0.31416) * r);
    };
    const art = layer();
    art.imageSmoothingQuality = 'high';
    // Stepped down, or the thin line breaks up
    const half = document.createElement('canvas');
    half.width = 1360;
    half.height = 880;
    half.getContext('2d')!.drawImage(dinoImage, 0, 0, 1360, 880);
    art.drawImage(half, 20, 90, 680, 440);
    const px = art.getImageData(0, 0, w, h);
    const line = layer(), crayon = layer();
    const a = line.getImageData(0, 0, w, h), b = crayon.getImageData(0, 0, w, h);
    for (let i = 0; i < px.data.length; i += 4) {
      const alpha = px.data[i + 3], green = clamp((px.data[i + 1] - 30) / 170);
      a.data.set([38, 44, 34, alpha * (1 - green)], i);
      b.data.set([146, 214, 112, alpha * clamp((px.data[i + 1] - px.data[i + 2]) / 180)], i);
    }
    line.putImageData(a, 0, 0);
    crayon.putImageData(b, 0, 0);

    // What the outside can't reach is him
    const wall = layer();
    for (const r of [2, 4, 6]) stamp(wall, line, r);
    const ink = wall.getImageData(0, 0, w, h).data;
    const outside = new Uint8Array(w * h);
    const todo = [0];
    while (todo.length) {
      const i = todo.pop()!;
      if (outside[i] || ink[i * 4 + 3] > 60) continue;
      outside[i] = 1;
      const x = i % w;
      if (x > 0) todo.push(i - 1);
      if (x < w - 1) todo.push(i + 1);
      if (i >= w) todo.push(i - w);
      if (i < w * (h - 1)) todo.push(i + w);
    }
    const shapeOf = (rgb: number[]) => {
      const l = layer();
      const d = l.getImageData(0, 0, w, h);
      outside.forEach((out, i) => { if (!out) d.data.set([...rgb, 255], i * 4); });
      l.putImageData(d, 0, 0);
      return l;
    };
    const all = layer();
    stamp(all, shapeOf([250, 248, 240]), 9);
    all.drawImage(shapeOf([236, 250, 220]).canvas, 0, 0);
    all.drawImage(crayon.canvas, 0, 0);
    stamp(all, line, 1.6);

    // The wreath, scribbled on round the bottom of his neck
    const rnd = seeded(23);
    all.lineCap = 'round';
    const cx = 222, cy = 318;
    for (let i = 0; i < 190; i++) {
      const t = rnd() * 6.283, d = 40 + (rnd() - 0.5) * 17, lean = t + 1 + rnd() * 1.1;
      const x = cx + Math.cos(t) * d, y = cy + Math.sin(t) * d;
      all.strokeStyle = ['#1f5a34', '#2c7443', '#184a2a'][i % 3];
      all.lineWidth = 3.4;
      all.beginPath();
      all.moveTo(x, y);
      all.lineTo(x + Math.cos(lean) * 13, y + Math.sin(lean) * 13);
      all.stroke();
    }
    all.strokeStyle = '#d3303a';
    all.lineWidth = 7;
    all.lineJoin = 'round';
    all.beginPath();
    for (const [x, y] of [[0, 0], [-27, -17], [-30, 9], [0, 0], [27, -15], [29, 11], [0, 0], [-13, 33], [0, 0], [15, 31]]) all.lineTo(cx + x, cy + 40 + y);
    all.stroke();

    const src = all.getImageData(0, 0, w, h);
    dino = [0, 1, 2].map((f) => {
      const g = layer();
      const to = g.getImageData(0, 0, w, h);
      const from = new Uint32Array(src.data.buffer), into = new Uint32Array(to.data.buffer);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const sx = Math.round(x + Math.sin(y * 0.045 + f * 2.1) * 1.8 + Math.sin(x * 0.03 + f * 4) * 1.1);
          const sy = Math.round(y + Math.sin(x * 0.04 + f * 2.7) * 1.8);
          if (sx >= 0 && sy >= 0 && sx < w && sy < h) into[y * w + x] = from[sy * w + sx];
        }
      }
      g.putImageData(to, 0, 0);
      // His string of lights
      const wire = [[128, 190], [196, 214], [180, 262], [262, 372], [318, 340], [352, 430], [420, 346], [448, 436], [516, 372], [540, 446], [600, 432]];
      wire.forEach(([x, y], i) => {
        const on = (i + f) % 3 !== 0;
        const glow = g.createRadialGradient(x, y, 0, x, y, on ? 24 : 12);
        glow.addColorStop(0, '#fffbe8');
        glow.addColorStop(0.28, on ? '#ffe39a' : '#f2cf86');
        glow.addColorStop(0.36, on ? 'rgba(255,205,100,0.5)' : 'rgba(255,205,100,0.2)');
        glow.addColorStop(1, 'rgba(255,205,100,0)');
        g.fillStyle = glow;
        g.fillRect(x - 26, y - 26, 52, 52);
      });
      // Shrunk to about the size he is shown, so his outline stays smooth
      const small = document.createElement('canvas');
      small.width = w / 2;
      small.height = h / 2;
      const d = small.getContext('2d')!;
      d.imageSmoothingQuality = 'high';
      d.drawImage(g.canvas, 0, 0, w / 2, h / 2);
      return small;
    });
    const c = parts.dino.querySelector('canvas')!;
    c.width = w / 2;
    c.height = h / 2;
  }

  /** Where feet go: in front of the tree. */
  const footing = () => Math.min(vh - 14, ground + 44);

  function layout() {
    vw = parts.lights.clientWidth;
    vh = parts.lights.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [parts.lights, parts.sky]) {
      c.width = vw * dpr;
      c.height = vh * dpr;
    }
    ground = vh - clamp(vh * 0.095, 58, 92);

    // Rows of ornaments, in whichever tree fits the screen bigger
    const gap = { x: 15, y: 25 };
    const topH = 104;
    const size = (rows: string[]) => ({
      w: Math.max(...rows.map((r) => Array.from(r).reduce((s, k) => s + SIZE[k as 'p' | 'l'].w + gap.x, -gap.x))) + 22,
      h: rows.reduce((s, r) => s + Math.max(...Array.from(r).map((k) => SIZE[k as 'p' | 'l'].h)) + gap.y, topH),
    });
    const fit = (rows: string[]) => {
      const z = size(rows);
      return Math.min((vw - 16) / z.w, (ground - 14) / z.h, 1.6);
    };
    const rows = fit(ROWS.tall) >= fit(ROWS.wide) ? ROWS.tall : ROWS.wide;
    unit = fit(rows);
    const pile = { p: parts.shapes.flatMap((s, i) => (s === 'p' ? [i] : [])), l: parts.shapes.flatMap((s, i) => (s === 'l' ? [i] : [])) };
    slots = [];
    edges = [];
    const rnd = seeded(9);
    let y = Math.max(8, (ground - size(rows).h * unit) * 0.55) + topH * unit;
    const top = y;
    rows.forEach((row, n) => {
      const kinds = Array.from(row) as ('p' | 'l')[];
      const rowW = kinds.reduce((s, k) => s + SIZE[k].w + gap.x, -gap.x) * unit;
      const rowH = Math.max(...kinds.map((k) => SIZE[k].h)) * unit;
      let x = vw / 2 - rowW / 2;
      for (const k of kinds) {
        const i = pile[k].shift();
        const w = SIZE[k].w * unit, h = SIZE[k].h * unit;
        if (i !== undefined) slots[i] = { x: x + w / 2, y: y + rowH / 2 + (rnd() - 0.5) * 7 * unit, w, h, row: n, tilt: (rnd() - 0.5) * 0.11 };
        x += w + gap.x * unit;
      }
      y += rowH + gap.y * unit;
      // The tips of this layer of branches
      edges.push({ y: y - (gap.y * unit) / 2, half: Math.min(rowW / 2 + 15 * unit, vw / 2 - 5) });
    });

    // offset* ignores the transforms the show puts on it
    home = { x: figure.offsetLeft + figure.offsetWidth / 2, y: figure.offsetTop + figure.offsetHeight / 2, w: figure.offsetWidth, h: figure.offsetHeight };
    topper = { x: vw / 2, y: top - topH * unit * 0.5, s: (topH * unit * 0.68) / home.h, r: -0.05, q: 0 };
    const small = clamp(vh * 0.15, 84, 140) / home.h;
    floor = { x: vw * 0.5 - Math.min(vw * 0.17, 110), y: footing() - 6 - (home.h * small) / 2, s: small, r: -0.07, q: 0 };

    state.forEach((c, i) => {
      if (!slots[i]) return;
      if (focused !== i) {
        c.w = slots[i].w;
        c.h = slots[i].h;
        fitCard(i);
      }
    });
    snow = Array.from({ length: vw < 700 ? 34 : 70 }, () => ({ x: Math.random() * vw, y: Math.random() * vh, v: 14 + Math.random() * 26, r: 0.7 + Math.random() * 1.5, p: Math.random() * 6 }));
    pictures();
  }

  /** One side of a layer of branches: from the trunk above it, sweeping out to the tip. */
  function branch(k: number, u: number) {
    const above = edges[k - 1];
    const from = above ? { x: above.half * 0.74, y: above.y } : { x: 6 * unit, y: topper.y + home.h * topper.s * 0.62 };
    return { x: mix(from.x, edges[k].half, u ** 1.35), y: mix(from.y, edges[k].y, u) };
  }

  const sag = (e: { y: number; half: number }, u: number) => ({ x: vw / 2 + u * e.half, y: e.y + (1 - u * u) * 9 * unit });

  function fitCard(i: number) {
    const c = state[i];
    cards[i].style.width = views[i].style.width = `${c.w}px`;
    cards[i].style.height = views[i].style.height = `${c.h}px`;
    views[i].style.borderRadius = `${10 * unit}px`;
    const b = borders[i];
    b.width = (c.w + FRAME_PAD * 2) * dpr;
    b.height = (c.h + FRAME_PAD * 2) * dpr;
    b.style.width = `${c.w + FRAME_PAD * 2}px`;
    b.style.height = `${c.h + FRAME_PAD * 2}px`;
    c.drawn = '';
  }

  /** Hangs the lights: strings wound round the tree, and more scattered between them. */
  function pictures() {
    const n = vw < 700 ? 760 : 1200;
    const rnd = seeded(5);
    const area = edges.map((e, k) => ((branch(k, 0).x + branch(k, 1).x) / 2) * (branch(k, 1).y - branch(k, 0).y));
    const total = area.reduce((a, b) => a + b, 0);
    const bottom = edges[edges.length - 1].y, top = branch(0, 0).y;
    lights = edges.flatMap((e, k) => {
      const beads = Math.round((e.half * 6.283) / (15 * unit));
      return Array.from({ length: Math.round((area[k] / total) * n) + beads }, (_, i) => {
        // Each layer of branches is edged with a coloured garland. The rest get thicker towards the tips
        const garland = i < beads;
        const p = garland ? { x: e.half, y: e.y } : branch(k, Math.sqrt(rnd()));
        const h = clamp((bottom - p.y) / (bottom - top));
        const wound = garland || rnd() < 0.6;
        const pick = rnd();
        const from = PHOTO_TREE[Math.floor(rnd() * PHOTO_TREE.length)];
        return {
          x: 0, y: 0, px: 0, py: 0, z: 0, ox: 0, oy: 0, vx: 0, vy: 0, flash: 0, out: calm, hy: p.y, h,
          r: p.x * (wound ? 1 : 0.55 + 0.45 * rnd()),
          a: garland ? (i / beads) * 6.283 : wound ? h * 40 + Math.floor(rnd() * 3) * 2.094 + (rnd() - 0.5) * 0.3 : rnd() * 6.283,
          c: garland ? [WARM, RED, WARM, GREEN][i % 4] : pick < 0.045 ? RED : pick < 0.085 ? GREEN : pick < 0.4 ? PALE : WARM,
          s: garland ? 1.25 : 0.62 + rnd() * 0.5, seed: rnd(), from: { x: from.x + (rnd() - 0.5) * 0.03, y: from.y + (rnd() - 0.5) * 0.03 },
          at: Math.max(0, h * (CROWN - FLIGHT - 0.5) + (garland ? (i / beads) * 2 - 0.9 : (rnd() - 0.35) * 0.9)),
        };
      });
    });
  }

  /** Moves every light along: out of the photo, round the tree in a narrowing spiral, and into its place. */
  function fly() {
    const turned = calm ? 0 : 0.32 * Math.min(T, TOP) + 0.07 * Math.max(0, T - TOP);
    for (const l of lights) {
      const t = calm ? 1 : clamp((T - l.at) / FLIGHT);
      l.px = l.x;
      l.py = l.y;
      if (t <= 0) continue;
      const near = 1 - (1 - t) ** 3;
      const angle = l.a + turned - (1 - near) * 5.2;
      const r = l.r + (1 - near) * Math.min(vw * 0.34, 260) * (0.7 + 0.6 * l.seed);
      l.z = Math.cos(angle);
      let x = vw / 2 + Math.sin(angle) * r;
      let y = mix(ground - 6, l.hy, ease(Math.min(1, t * 1.25))) + l.z * r * 0.1;
      if (t < 0.42) {
        const p = inPhoto(l.from), k = ease(t / 0.42);
        x = mix(p.x, x, k);
        y = mix(p.y, y, k);
      }
      l.x = x + l.ox;
      l.y = y + l.oy;
      if (!l.out) {
        l.out = true;
        l.px = l.x;
        l.py = l.y;
      }
    }
  }

  // ── The night ──

  /** Night falls round the photo: a black sky over wet ground, with the grain of a photo taken in the dark. */
  function drawSky(t: number) {
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, vw, vh);
    sky.globalAlpha = ease(clamp(t / 1.5));
    sky.fillStyle = '#08090b';
    sky.fillRect(0, 0, vw, vh);
    const wet = sky.createLinearGradient(0, ground - 30, 0, vh);
    wet.addColorStop(0, 'rgba(38,30,22,0)');
    wet.addColorStop(0.35, 'rgba(38,30,22,0.75)');
    wet.addColorStop(1, 'rgba(20,17,15,1)');
    sky.fillStyle = wet;
    sky.fillRect(0, ground - 30, vw, vh);
    grain ??= (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 512;
      const g = c.getContext('2d')!;
      const d = g.createImageData(512, 512);
      for (let i = 0; i < d.data.length; i += 4) d.data.set([255, 240, 220, Math.random() ** 4 * 15], i);
      g.putImageData(d, 0, 0);
      return c;
    })();
    sky.fillStyle = sky.createPattern(grain, 'repeat')!;
    sky.fillRect(0, 0, vw, vh);
    sky.globalAlpha = 1;
  }

  // ── Where the actors are ──

  function printPose(t: number): Pose {
    const start: Pose = { x: home.x, y: home.y, s: 1.03, r: -0.035, q: 0 };
    if (calm || t > CROWN + 1.5) return topper;
    if (t < 1) return hop(t, 0.25, 0.25 + 1.7 * BEAT, start, floor, vh * 0.1);
    const up = hop(t, CROWN - 0.8, CROWN, { ...floor, q: bob(t, 0.05) }, topper, vh * 0.13);
    return t < CROWN - 1.1 && t < 0.25 + 1.7 * BEAT + 0.9 ? hop(t, 0.25, 0.25 + 1.7 * BEAT, start, floor, vh * 0.1) : up;
  }

  /** A little squash on every beat, bigger on the first of the bar. */
  function bob(t: number, size: number) {
    if (calm || t < 0) return 0;
    const fade = clamp((END + 1 - t) / 2);
    const beat = Math.floor(t / BEAT);
    const d = t - beat * BEAT;
    return -size * fade * (beat % 3 ? 0.55 : 1) * Math.exp(-d * 7) * Math.cos(d * 17);
  }

  function dinoPose(now: number) {
    // Animated by hand, 12 drawings a second
    const t = Math.floor(now * 12) / 12;
    const size = Math.min(clamp(vw * 0.3, 100, 170), vh * 0.26);
    const stop = vw * 0.5 + Math.min(vw * 0.24, 150);
    const steps = 6, t0 = 2 * BEAT;
    const from = vw + size;
    const lift = size * 0.28;
    let x = stop, y = 0, q = 0, r = 0;
    const k = (t - t0) / BEAT;
    if (calm || k >= steps) {
      const beat = Math.floor(t / BEAT), d = t / BEAT - beat;
      if (!calm && t < END && beat % 3 === 0 && d < 1) {
        y = -lift * 0.8 * 4 * d * (1 - d);
        q = 0.14 * Math.abs(1 - 2 * d) - 0.03;
      } else q = bob(t, 0.12);
    } else {
      const n = Math.max(0, Math.floor(k)), d = clamp(k - n);
      x = mix(from, stop, (n + ease(d)) / steps);
      y = -lift * 4 * d * (1 - d);
      q = 0.2 * Math.abs(1 - 2 * d) - 0.06 - (d < 0.12 ? 0.2 * (1 - d / 0.12) : 0);
      r = -0.12 * Math.sin(d * Math.PI);
    }
    const j = t - jumped;
    if (j < 1.4) {
      const p = hop(j, 0.2, 0.95, { x: 0, y: 0, s: 1, r: 0, q: 0 }, { x: 0, y: 0, s: 1, r: 0, q: 0 }, vh * 0.17);
      y = p.y;
      q = p.q;
      r = j > 0.2 && j < 0.95 ? -ease((j - 0.2) / 0.75) * Math.PI * 2 : 0;
    }
    return { x, y: footing() + y, q, r, size };
  }

  const pose = (p: Pose, w: number, h: number) =>
    `translate(${(p.x - w / 2).toFixed(2)}px,${(p.y - h / 2 + (h * p.s * -p.q) / 2).toFixed(2)}px) rotate(${p.r.toFixed(4)}rad) scale(${(p.s / (1 + p.q * 0.8)).toFixed(4)},${(p.s * (1 + p.q)).toFixed(4)})`;

  /** Where a spot in the photo is on screen, wherever the print is. */
  function inPhoto(spot: Pt): Pt {
    const x = home.w * (0.05 + spot.x * 0.9) - home.w / 2;
    const y = home.w * (0.05 + spot.y * 0.9) - home.h / 2;
    const cos = Math.cos(print.r), sin = Math.sin(print.r);
    return { x: print.x + (x * cos - y * sin) * print.s, y: print.y + (x * sin + y * cos) * print.s };
  }

  // ── Turns ──

  function activate(i: number, on: boolean) {
    const c = state[i];
    if (c.on === on || calm) return; // with less motion, clips wait to be tapped
    c.on = on;
    c.vq += on ? -2.6 : -1.2;
    shades[i].style.opacity = on ? '0' : '0.32';
    const v = videos[i];
    if (v && focused !== i) on ? v.play().catch(() => {}) : v.pause();
  }

  /** Every bar one clip rests and another wakes up. */
  function rotate() {
    const n = cards.length;
    if (n <= PLAYING || focused !== null) return;
    const order = (k: number) => (k * 5) % n;
    const live = state.filter((c) => c.on).length;
    if (live >= PLAYING) {
      const oldest = Array.from({ length: n }, (_, k) => order(turn + k)).find((i) => state[i].on);
      if (oldest !== undefined) activate(oldest, false);
    }
    for (let k = 0; k < n; k++) {
      const i = order(turn + PLAYING + k);
      if (!state[i].on && state[i].landed) {
        activate(i, true);
        break;
      }
    }
    turn++;
  }

  /** A note lights the tree at its own height: low notes near the ground, high ones near the star. */
  function flash(pitch: number) {
    const at = clamp((pitch - 60) / 15);
    for (const l of lights) if (Math.abs(l.h - at) < 0.09) l.flash = 1;
  }

  function burst(x: number, y: number, reach: number, force: number) {
    for (const l of lights) {
      const dx = l.x - x, dy = l.y - y, d = Math.hypot(dx, dy) || 1;
      if (d > reach) continue;
      const k = force * (1 - d / reach) + force * 0.2;
      l.vx += (dx / d) * k;
      l.vy += (dy / d) * k;
      l.flash = 1;
    }
  }

  // ── Every frame ──

  function step(dt: number) {
    // Notes light the lights
    while (nextNote < MELODY.length && MELODY[nextNote].t <= T) flash(MELODY[nextNote++].midi);

    const from = T - dt;
    if (from < CROWN && T >= CROWN && !calm) burst(topper.x, topper.y, vh * 0.4, 300);
    if (from < TOP && T >= TOP && !calm) {
      burst(topper.x, topper.y, vh, 420);
      parts.onStage('gallery');
      stage = 'gallery';
    }
    if (from < END && T >= END && !calm) burst(vw / 2, vh * 0.45, vh * 0.8, 900);

    const bar = Math.floor(T / BAR);
    if (bar !== lastBar) {
      lastBar = bar;
      if (T >= TOP + BAR && (T < END || bar % 2 === 0)) rotate();
    }

    // Knocked lights swing back
    for (const l of lights) {
      l.flash *= Math.exp(-dt * 3.4);
      if (!l.vx && !l.ox) continue;
      l.vx += (-l.ox * 34 - l.vx * 5) * dt;
      l.vy += (-l.oy * 34 - l.vy * 5) * dt;
      l.ox += l.vx * dt;
      l.oy += l.vy * dt;
      if (Math.abs(l.ox) + Math.abs(l.oy) + Math.abs(l.vx) + Math.abs(l.vy) < 0.3) l.ox = l.oy = l.vx = l.vy = 0;
    }

    // Ornaments
    const wide = focused !== null;
    state.forEach((c, i) => {
      const slot = slots[i];
      if (!slot) return;
      if (!c.landed && T >= c.lands) {
        c.landed = true;
        c.vq = -6.5;
        c.jelly = 1;
        burst(slot.x, slot.y, slot.w * 1.5, 260);
        state.forEach((o, j) => {
          if (i === j || !o.landed) return;
          const dx = slots[j].x - slot.x, dy = slots[j].y - slot.y, d = Math.hypot(dx, dy);
          const f = Math.max(0, 1 - d / (190 * unit)) * 190;
          o.vx += (dx / d) * f;
          o.vy += (dy / d) * f;
          o.jelly = Math.max(o.jelly, f / 190);
        });
        if (state.filter((o) => o.on).length < PLAYING) activate(i, true);
      }
      if (!c.landed) return;
      let px = 0, py = 0;
      const swell = calm ? 1 : focused === null && c.on ? 1.17 : focused === null ? 0.94 : focused === i ? 1 : 0.9;
      if (!wide && !calm) {
        state.forEach((o, j) => {
          if (!o.on || j === i || !o.landed) return;
          const dx = slot.x - slots[j].x, dy = slot.y - slots[j].y, d = Math.hypot(dx, dy);
          const f = Math.max(0, 1 - d / (165 * unit)) * 11 * unit;
          px += (dx / d) * f;
          py += (dy / d) * f;
        });
      }
      let w = slot.w, h = slot.h;
      if (focused === i) {
        const v = videos[i], img = views[i].querySelector('img');
        const ratio = v?.videoWidth ? v.videoWidth / v.videoHeight : img?.naturalWidth ? img.naturalWidth / img.naturalHeight : slot.w / slot.h;
        h = Math.min(vh * 0.74, (vw * 0.86) / ratio, 720);
        w = h * ratio;
        px = vw / 2 - slot.x;
        py = vh * 0.47 - slot.y;
      }
      const stiff = calm ? 900 : focused === i ? 150 : 170, soft = calm ? 60 : focused === i ? 17 : 13;
      c.vx += ((px - c.x) * stiff - c.vx * soft) * dt;
      c.vy += ((py - c.y) * stiff - c.vy * soft) * dt;
      c.vs += ((swell - c.s) * 190 - c.vs * 13) * dt;
      c.vq += (-c.q * 330 - c.vq * 11) * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.s += c.vs * dt;
      c.q = clamp(c.q + c.vq * dt, -0.32, 0.32);
      if (Math.abs(w - c.w) > 0.4 || Math.abs(c.vw) > 3) {
        c.vw += ((w - c.w) * stiff - c.vw * soft * 1.25) * dt;
        c.vh += ((h - c.h) * stiff - c.vh * soft * 1.25) * dt;
        c.w = Math.max(20, c.w + c.vw * dt);
        c.h = Math.max(20, c.h + c.vh * dt);
        c.jelly = Math.max(c.jelly, 0.4);
      } else if (c.w !== w) { c.w = w; c.h = h; c.vw = c.vh = 0; }
      c.jelly = calm ? 0 : c.jelly * Math.exp(-dt * 2.6);
      c.lit += ((c.on || focused === i ? 1 : 0) - c.lit) * Math.min(1, dt * 6);
    });

    if (!calm) for (const f of snow) {
      f.y += f.v * dt;
      f.x += Math.sin(T * 0.7 + f.p) * 9 * dt;
      if (f.y > vh + 4) { f.y = -4; f.x = Math.random() * vw; }
    }
  }

  function drawCards() {
    state.forEach((c, i) => {
      const slot = slots[i];
      const el = cards[i];
      const leaves = c.lands - 0.72;
      if (!slot || (!c.landed && T < leaves)) {
        if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
        return;
      }
      if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
      let p: Pose;
      if (!c.landed) {
        const side = i % 2 ? 1 : -1;
        const below: Pose = { x: slot.x + side * vw * 0.22, y: vh + slot.h, s: 1.3, r: side * 0.7, q: 0 };
        p = hop(T, leaves, c.lands, below, { x: slot.x, y: slot.y, s: 1, r: slot.tilt, q: 0 }, vh * 0.16);
      } else {
        const calmFocus = focused === i ? clamp(1 - Math.hypot(c.x - vw / 2 + slot.x, c.y - vh * 0.47 + slot.y) / 200) : 0;
        const sway = c.on && !calm ? Math.sin((T / BAR) * Math.PI + i) * 0.035 * clamp((END + 2 - T) / 2, 0.35, 1) : 0;
        p = { x: slot.x + c.x, y: slot.y + c.y, s: c.s, r: (slot.tilt + sway) * (1 - calmFocus) - c.vx * 0.0002, q: c.q + (c.on && focused === null ? bob(T + (i % 3) * 0.03, 0.085) : 0) };
      }
      const size = `${c.w.toFixed(0)}x${c.h.toFixed(0)}`;
      if (views[i].dataset.size !== size) {
        views[i].dataset.size = size;
        fitCard(i);
      }
      el.style.transform = pose(p, c.w, c.h);
      const z = focused === i ? '30' : c.w > slot.w * 1.15 ? '25' : c.on ? '12' : '11';
      if (el.style.zIndex !== z) el.style.zIndex = z;

      // Its border only needs drawing again while it moves
      const key = c.lit > 0.02 || c.jelly > 0.02 || !c.landed ? (calm ? `lit${c.lit.toFixed(1)}` : `${T}`) : 'rest';
      if (c.drawn === key || (odd && c.drawn && c.landed && c.jelly < 0.2)) return;
      c.drawn = key;
      const g = borders[i].getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, c.w + FRAME_PAD * 2, c.h + FRAME_PAD * 2);
      drawFrame(g, c.w, c.h, i, unit * (c.w > slot.w * 1.3 ? 1.35 : 1), c.landed ? c.jelly : 0.5, calm ? 0 : T, c.lit);
    });
  }

  function drawLights(dt: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    const falling = clamp((T + LEAD - 1.4) / 1.2);
    ctx.fillStyle = `rgba(255,255,255,${0.5 * falling})`;
    for (const f of snow) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 7);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'lighter';
    const base = clamp(Math.min(vw, vh) / 390, 0.85, 1.35) * 8.5 * clamp(unit * 1.15, 0.55, 1);

    // The tree in the photo comes on first
    if (T < 1.6) {
      PHOTO_TREE.forEach((spot, i) => {
        const age = T + 2.1 - i * 0.075;
        if (age <= 0) return;
        const p = inPhoto(spot);
        const s = (i === 18 ? 1.9 : 1) * 8.5 * (1 + 0.9 * Math.exp(-age * 5)) * print.s ** 0.6;
        ctx.globalAlpha = clamp(age / 0.1) * clamp((1.6 - T) / 0.6);
        ctx.drawImage(glows[i % 3 ? WARM : PALE], p.x - s, p.y - s, s * 2, s * 2);
      });
    }

    [...BALLS, ...(vw > 900 ? MORE_BALLS : [])].forEach(([x, y, c], i) => {
      const age = calm ? 9 : T - 3 * BAR - i * BEAT * 1.5;
      if (age <= 0) return;
      // They flicker on
      ctx.globalAlpha = age < 0.09 || (age > 0.16 && age < 0.22) ? 0.35 : 0.92;
      const s = clamp(Math.min(vw, vh) * 0.062, 25, 52) * (i % 3 ? 1 : 1.2);
      ctx.drawImage(balls[c - RED], x * vw + (calm ? 0 : Math.sin(T * 0.7 + i * 2) * 2.5) - s, y * vh - s, s * 2, s * 2);
    });

    // The star behind the print
    const lit = calm ? 1 : clamp((T - CROWN) / 0.25);
    if (lit) {
      const pop = calm ? 1 : 1 + 0.5 * Math.exp(-(T - CROWN) * 4) * Math.cos((T - CROWN) * 11);
      const inner = home.w * topper.s * 0.66, outer = home.h * topper.s * 0.78;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.1, len = (outer - inner) * (i % 2 ? 0.62 : 1) * pop;
        for (let d = 0; d < 4; d++) {
          const at = inner + (d / 3) * len, s = base * (1.15 - d * 0.17);
          ctx.globalAlpha = lit * (1 - d * 0.17) * (calm ? 1 : 0.85 + 0.15 * Math.sin(T * 3 + i * 2 + d));
          ctx.drawImage(glows[PALE], topper.x + Math.cos(a) * at - s, topper.y + Math.sin(a) * at - s, s * 2, s * 2);
        }
      }
    }

    ctx.lineCap = 'round';
    for (const l of lights) {
      if (!l.out) continue;
      const near = (l.z + 1) / 2;
      const twinkle = calm ? 0.85 : 0.78 + 0.22 * Math.sin(T * (1 + l.seed * 2) + l.seed * 40);
      const s = base * l.s * (0.72 + 0.4 * near + l.flash * 0.7);
      const dx = (l.x - l.px) / Math.max(dt, 0.004), dy = (l.y - l.py) / Math.max(dt, 0.004);
      const speed = Math.hypot(dx, dy);
      if (speed > 60) {
        // In flight it leaves a trail, like a sparkler in a long exposure
        const [r, g, b] = COLORS[l.c];
        ctx.globalAlpha = clamp((speed - 60) / 200) * (0.2 + 0.4 * near);
        ctx.strokeStyle = `rgb(${r},${g},${b})`;
        ctx.lineWidth = base * 0.13;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(l.x - dx * 0.075, l.y - dy * 0.075);
        ctx.stroke();
      }
      const age = calm ? 9 : T - l.at;
      ctx.globalAlpha = Math.min(1, (0.28 + 0.62 * near) * twinkle + l.flash * 0.45) * clamp(0.25 + age * 1.1);
      ctx.drawImage(glows[l.c], l.x - s, l.y - s, s * 2, s * 2);

      // And again in the wet ground, smeared downwards
      const deep = (ground - l.y) / 3.2;
      if (age > 1.4 && deep > -4 && deep < vh - ground) {
        ctx.globalAlpha *= 0.34 * (1 - deep / (vh - ground));
        ctx.drawImage(glows[l.c], l.x - s * 0.8 + Math.sin(l.seed * 90 + T * 1.3) * 1.5, ground + 5 + deep - s * 1.3, s * 1.6, s * 3.4);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (dino.length && (T > 0 || calm)) {
      const d = dinoPose(T);
      const w = d.size, h = (w * 580) / 720;
      const drawing = dino[calm ? 0 : Math.floor(T * 5) % 3];
      if (drawing !== shown) {
        shown = drawing;
        const g = parts.dino.querySelector('canvas')!.getContext('2d')!;
        g.clearRect(0, 0, 360, 290);
        g.drawImage(drawing, 0, 0);
      }
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.translate(d.x, footing() * 2 - d.y);
      ctx.scale(1, -0.8);
      ctx.drawImage(drawing, -w / 2, -h * 0.9, w, h);
      ctx.restore();
      parts.dino.style.visibility = 'visible';
      parts.dino.style.width = `${w}px`;
      parts.dino.style.height = `${h}px`;
      parts.dino.style.transform = `translate(${d.x}px,${d.y - h * 0.5}px) rotate(${d.r}rad) translate(0,${h * 0.5}px) scale(${1 / (1 + d.q * 0.8)},${1 + d.q}) translate(${-w / 2}px,${-h * 0.9}px)`;
    }
  }

  function placePrint(dt: number) {
    print = printPose(T);
    const v = printView;
    const goal = focused === 'print' ? [vw / 2 - topper.x, vh * 0.47 - topper.y, Math.min((vh * 0.74) / home.h, (vw * 0.84) / home.w, 1.35) - topper.s] : [0, 0, 0];
    (['x', 'y', 's'] as const).forEach((key, i) => {
      v.v[i] += ((goal[i] - v[key]) * (calm ? 900 : 150) - v.v[i] * (calm ? 60 : 17)) * dt;
      v[key] += v.v[i] * dt;
    });
    const seen = { ...print, x: print.x + v.x, y: print.y + v.y, s: print.s + v.s, r: focused === 'print' ? -0.02 : print.r, q: print.q + (T > CROWN + 1.5 ? bob(T, 0.06) : 0) };
    figure.style.transform = pose(seen, home.w, home.h).replace('translate(', `translate(${-(home.x - home.w / 2)}px,${-(home.y - home.h / 2)}px) translate(`);
    const z = focused === 'print' || v.s > 0.1 ? '30' : '';
    if (figure.style.zIndex !== z) figure.style.zIndex = z;
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    odd = !odd;
    const before = T;
    const n = Math.max(1, Math.ceil(dt / 0.009));
    const base = T;
    for (let i = 1; i <= n; i++) {
      T = base + (dt * i) / n;
      step(dt / n);
      placePrint(dt / n);
    }
    music?.tick(T);
    if (before + LEAD < 1.7) drawSky(T + LEAD);
    fly();
    drawLights(dt);
    drawCards();
  }

  const visibility = () => {
    if (stage === 'off') return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
      audio?.suspend();
    } else {
      audio?.resume();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', visibility);

  const image = new Image();
  image.src = '/letters/dino_smaller.png';
  const ready = image.decode().then(() => {
    dinoImage = image;
    paintDino();
  }, () => {});

  return {
    async start(ac) {
      if (stage !== 'off') return;
      stage = 'night';
      await ready;
      if (dead) return;
      paintGlows();
      paintBalls();
      lastBar = -1;
      turn = 0;
      focused = null;
      jumped = -9;
      printView = { x: 0, y: 0, s: 0, v: [0, 0, 0] };
      T = calm ? TOP + 2 : -LEAD;
      nextNote = calm ? MELODY.length : 0;
      state.forEach((c) => Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, q: 0, vq: 0, vw: 0, vh: 0, on: false, landed: false, jelly: 0, lit: 0, drawn: '' }));
      shades.forEach((s) => { s.style.opacity = calm ? '0' : '0.32'; });
      figure.style.transition = 'box-shadow 0.7s';
      layout();
      print = { x: home.x, y: home.y, s: 1.03, r: -0.035, q: 0 };
      if (calm) {
        drawSky(9);
        stage = 'gallery';
        parts.onStage('night');
        parts.onStage('gallery');
      } else {
        parts.onStage('night');
        if (ac) {
          audio = ac;
          music = createMusic(ac);
          if (muted) music.volume(0);
        }
      }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      if (stage === 'off') return;
      stage = 'off';
      cancelAnimationFrame(raf);
      music?.stop();
      music = null;
      videos.forEach((v) => { if (v) { v.pause(); v.muted = true; } });
      cards.forEach((c) => { c.style.visibility = 'hidden'; });
      parts.dino.style.visibility = 'hidden';
      sky.clearRect(0, 0, vw, vh);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, parts.lights.width, parts.lights.height);
      figure.style.transition = 'none';
      figure.style.transform = 'none';
      figure.style.zIndex = '';
      requestAnimationFrame(() => { figure.style.transition = ''; });
      parts.onStage('off');
    },
    focus(which) {
      if (stage !== 'gallery') return;
      const was = focused;
      if (typeof was === 'number') {
        const v = videos[was];
        if (v) {
          v.muted = true;
          if (!state[was].on) v.pause();
        }
        state[was].vq -= 3;
      }
      focused = which === was ? null : which;
      if (typeof focused === 'number') {
        const v = videos[focused];
        state[focused].vq += 4;
        state[focused].jelly = 1;
        shades[focused].style.opacity = '0';
        if (v) {
          v.currentTime = 0;
          v.muted = muted;
          v.play().catch(() => {});
        }
        music?.volume(muted ? 0 : v ? 0.18 : 0.7);
      } else music?.volume(muted ? 0 : 1);
      if (typeof was === 'number' && focused !== was && !state[was].on && !calm) shades[was].style.opacity = '0.32';
      parts.onFocus(focused);
    },
    mute(on) {
      muted = on;
      const v = typeof focused === 'number' ? videos[focused] : null;
      if (v) v.muted = on;
      music?.volume(on ? 0 : v ? 0.18 : 1);
    },
    jump() {
      if (T - jumped < 1 || calm) return;
      jumped = T;
      const d = dinoPose(T);
      setTimeout(() => { if (stage !== 'off') burst(d.x, d.y - vh * 0.2, vh * 0.5, 620); }, 520);
      [74, 79, 83].forEach((m, i) => setTimeout(() => { if (!muted) music?.chime(m); }, 200 + i * 110));
    },
    poke(x, y) {
      if (stage === 'off' || calm || T < 1.2) return;
      burst(x, y, 170, 620);
      if (!muted) music?.chime([74, 76, 79, 81, 83][Math.floor((x / vw) * 5)] ?? 79);
    },
    resize() {
      if (stage === 'off') return;
      layout();
      drawSky(9);
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      music?.stop();
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
