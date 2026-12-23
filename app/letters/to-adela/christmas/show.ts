/**
 * The light show after the present is open. Night closes in, the chocolate heart in the print lights up, and its lights
 * fly out and draw pictures in time with the music. Then they become a tree, and the clips jump on as ornaments.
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
type Dot = Pt & { c: number; s: number };
type Light = Pt & { vx: number; vy: number; c: number; s: number; next: Dot; aim: Dot; at: number; wait: number; flash: number; seed: number; out: boolean };
type Slot = { x: number; y: number; w: number; h: number; row: number; tilt: number };
type Pose = { x: number; y: number; s: number; r: number; q: number };

const LEAD = 3.7; // from the first shadow to the first downbeat
const TREE = 8 * BAR; // the tree starts here
const CROWN = TREE + BAR; // the print lands on top of it
const TOP = 16 * BAR; // everything is on, and it all lights up
const END = SONG_BARS * BAR;
const PLAYING = 5;

const COLORS = [[255, 214, 150], [255, 72, 88], [70, 226, 140], [255, 184, 52], [98, 178, 255], [255, 138, 186], [255, 255, 255]];
const WARM = 0, RED = 1, GREEN = 2, GOLD = 3, BLUE = 4, PINK = 5, WHITE = 6;

/** The chocolates in the photo, as fractions of its width from its top left corner. */
const CHOCOLATES = [
  [655, 350], [540, 310], [438, 245], [310, 268], [212, 340], [235, 445], [290, 540], [340, 628], [433, 708], [537, 772],
  [658, 815], [738, 718], [812, 645], [905, 565], [968, 470], [990, 355], [968, 262], [862, 222], [765, 288],
].map(([x, y]) => ({ x: (300 + x / 6) / 810, y: (720 + y / 6) / 810 }));

const ROWS = {
  tall: ['pp', 'll', 'ppp', 'lpl', 'pppp'],
  wide: ['pp', 'plp', 'lppl', 'pplpp'],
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

/** Lights spread evenly over a drawing. */
function sprinkle(draw: (g: CanvasRenderingContext2D) => void, w: number, h: number, want: number, color: (x: number, y: number, px: Uint8ClampedArray) => number | null, room = (_c: number) => 1): Dot[] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  draw(g);
  const data = g.getImageData(0, 0, w, h).data;
  const rnd = seeded(41);
  const spots: Dot[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const px = data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4) as Uint8ClampedArray;
      const k = px[3] > 130 ? color(x, y, px) : null;
      if (k !== null) spots.push({ x: x - w / 2, y: y - h / 2, c: k, s: 1 });
    }
  }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  let best: Dot[] = [];
  for (let gap = 14; gap > 2; gap *= 0.9) {
    const kept: Dot[] = [];
    for (const p of spots) {
      if (kept.every((o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > (gap * room(p.c)) ** 2)) kept.push(p);
      if (kept.length > want) break;
    }
    if (kept.length > want) break;
    best = kept;
  }
  return best;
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
  let dino: HTMLCanvasElement | null = null;
  let dinoImage: HTMLImageElement | null = null;
  let lights: Light[] = [];
  let shapes: { at: number; dots: Dot[]; cx: number; cy: number }[] = [];
  let shape = -1;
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
    lands: CROWN + (2 + Math.floor((cards.length - 1 - i) * (17 / Math.max(cards.length - 1, 1)))) * BEAT,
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

  function hat(g: CanvasRenderingContext2D, size: number) {
    g.save();
    g.translate(size * 0.115, size * 0.062);
    g.rotate(-0.12);
    const u = size * 0.05;
    g.fillStyle = '#d8323f';
    g.beginPath();
    g.moveTo(-1.5 * u, 0);
    g.quadraticCurveTo(-0.6 * u, -2.6 * u, 1.9 * u, -2.7 * u);
    g.quadraticCurveTo(1.2 * u, -1.5 * u, 1.6 * u, 0);
    g.fill();
    g.fillStyle = '#fffefe';
    g.beginPath();
    g.roundRect(-1.9 * u, -0.45 * u, 3.9 * u, 0.95 * u, 0.5 * u);
    g.arc(2.1 * u, -2.6 * u, 0.62 * u, 0, 7);
    g.fill();
    g.restore();
  }

  /** The dinosaur off the wrapping paper. */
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
      for (let i = 0; i < 16; i++) to.drawImage(from.canvas, Math.cos(i * 0.3927) * r, Math.sin(i * 0.3927) * r);
    };
    // Just his outline, without the green
    const line = layer();
    line.imageSmoothingQuality = 'high';
    line.drawImage(dinoImage, 20, 100, 680, 440);
    let px = line.getImageData(0, 0, w, h);
    for (let i = 0; i < px.data.length; i += 4) {
      px.data[i + 3] *= 1 - clamp((px.data[i + 1] - 30) / 160);
      px.data.set([98, 52, 38], i);
    }
    line.putImageData(px, 0, 0);
    // The outline is dotted, so thicken it until the gaps close. What the outside can't reach is him
    const wall = layer();
    for (const r of [3, 6, 9]) stamp(wall, line, r);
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
    const inside = layer();
    px = inside.getImageData(0, 0, w, h);
    outside.forEach((out, i) => { if (!out && ink[i * 4 + 3] <= 60) px.data.set([255, 236, 226, 255], i * 4); });
    inside.putImageData(px, 0, 0);

    const c = parts.dino.querySelector('canvas')!;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    for (const r of [4, 8, 10]) stamp(g, inside, r);
    stamp(g, line, 3);
    g.save();
    g.translate(20, 100);
    hat(g, 680);
    g.restore();
    dino = c;
  }

  /** Where feet go: in front of the tree. */
  const snowline = () => Math.min(vh - 14, ground + 44);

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
    floor = { x: vw * 0.5 - Math.min(vw * 0.17, 110), y: snowline() - 6 - (home.h * small) / 2, s: small, r: -0.07, q: 0 };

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

  /** Works out where every light goes for each picture. */
  function pictures() {
    const n = vw < 700 ? 380 : 540;
    const cx = vw / 2, cy = ground * 0.43;
    const R = Math.min(vw * 0.43, ground * 0.36);
    const rnd = seeded(5);

    const flake: Dot[] = [];
    const inner = 26;
    for (let a = 0; a < 6; a++) {
      const at = (d: number, side: number, c: number) => {
        const an = (a / 6) * Math.PI * 2 - Math.PI / 2;
        flake.push({ x: Math.cos(an) * d - Math.sin(an) * side, y: Math.sin(an) * d + Math.cos(an) * side, c, s: 1 });
      };
      for (let i = 1; i <= 15; i++) at((i / 15) * R, 0, i % 5 === 0 ? BLUE : WHITE);
      for (const [d, len] of [[0.36, 4], [0.62, 6], [0.84, 3]]) {
        for (let i = 1; i <= len; i++) for (const side of [-1, 1]) at(d * R + i * R * 0.042, side * i * R * 0.058, i === len ? BLUE : WHITE);
      }
    }
    flake.push({ x: 0, y: 0, c: WHITE, s: 1.4 }, ...Array.from({ length: inner }, (_, i) => ({ x: Math.cos((i / inner) * 6.283) * R * 0.2, y: Math.sin((i / inner) * 6.283) * R * 0.2, c: BLUE, s: 0.9 })));

    const scaled = (dots: Dot[], k: number) => dots.map((d) => ({ ...d, x: d.x * k, y: d.y * k }));

    const him = dino
      ? sprinkle((g) => g.drawImage(dino!, 0, 0, 360, 290), 360, 290, n * 0.86, (_x, _y, p) => (p[0] > 180 && p[1] < 90 ? RED : p[0] < 140 ? GREEN : p[2] > 250 ? WHITE : null), (c) => (c === GREEN ? 1 : 1.9))
      : [];

    let textW = 0;
    let ends: number[] = [];
    const name = sprinkle((g) => {
      g.font = `700 210px ${parts.font}`;
      g.textBaseline = 'middle';
      textW = g.measureText('adela').width;
      ends = [1, 2, 3, 4].map((k) => g.measureText('adela'.slice(0, k)).width);
      g.fillText('adela', 240 - textW / 2, 130);
    }, 480, 260, n * 0.8, (x) => [PINK, GOLD, RED, GOLD, PINK][ends.findIndex((e) => x - 240 + textW / 2 <= e)] ?? PINK);

    const heart: Dot[] = [];
    for (const [k, count, c] of [[1, 92, RED], [0.8, 74, PINK], [0.58, 52, RED], [0.34, 30, PINK]] as const) {
      const ring = Array.from({ length: 400 }, (_, i) => {
        const a = (i / 400) * Math.PI * 2;
        return { x: (16 * Math.sin(a) ** 3 * R * k) / 17, y: (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * R * k) / 17 };
      });
      const step = ring.reduce((s, p, i) => s + Math.hypot(p.x - ring[(i + 1) % 400].x, p.y - ring[(i + 1) % 400].y), 0) / count;
      let run = 0;
      ring.forEach((p, i) => {
        const o = ring[(i + 1) % 400];
        run += Math.hypot(p.x - o.x, p.y - o.y);
        if (run >= step) { heart.push({ ...p, c, s: 1 }); run -= step; }
      });
    }

    const tree: Dot[] = [];
    const star = home.h * topper.s * 0.62;
    for (let i = 0; i < 40; i++) {
      const f = (i / 40) * 10, k = Math.floor(f), t = f - k;
      const tip = (j: number) => { const a = (j / 10) * Math.PI * 2 - Math.PI / 2, r = star * (j % 2 ? 0.62 : 1.12); return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };
      const a = tip(k), b = tip(k + 1);
      tree.push({ x: topper.x + mix(a.x, b.x, t), y: topper.y + mix(a.y, b.y, t), c: GOLD, s: 1.15 });
    }
    const hues = [RED, GOLD, GREEN, BLUE, PINK];
    const budget = n - tree.length - 46;
    const spans = edges.map((e, k) => ({ swag: e.half * 2, side: Math.hypot(branch(k, 1).x - branch(k, 0).x, branch(k, 1).y - branch(k, 0).y) }));
    const total = spans.reduce((a, b) => a + b.swag + b.side * 2, 0);
    edges.forEach((e, k) => {
      const count = Math.round((spans[k].swag / total) * budget);
      for (let i = 0; i < count; i++) tree.push({ ...sag(e, (i / (count - 1)) * 2 - 1), c: hues[i % 5], s: 0.95 });
      const sides = Math.round((spans[k].side / total) * budget);
      for (const side of [-1, 1]) {
        for (let i = 1; i < sides; i++) {
          const p = branch(k, i / sides);
          tree.push({ x: cx + side * p.x, y: p.y, c: GREEN, s: 0.95 });
        }
      }
    });

    shapes = [
      { at: 0, dots: flake, cx, cy },
      { at: 2 * BAR, dots: scaled(him, (R * 2.1) / 360), cx, cy },
      { at: 4 * BAR, dots: scaled(name, (R * 1.95) / Math.max(textW, 1)), cx, cy },
      { at: 6 * BAR, dots: heart, cx, cy: cy + R * 0.05 },
      { at: TREE, dots: tree, cx: 0, cy: 0 },
    ];
    // Whoever isn't in the picture is a star
    for (const s of shapes) {
      s.dots = s.dots.slice(0, n);
      while (s.dots.length < n) s.dots.push({ x: rnd() * vw - s.cx, y: rnd() * ground * 0.95 - s.cy, c: rnd() > 0.7 ? BLUE : WHITE, s: 0.34 + rnd() * 0.2 });
    }
    if (lights.length !== n) {
      lights = Array.from({ length: n }, (_, i) => ({
        x: 0, y: 0, vx: 0, vy: 0, c: WARM, s: 1, next: shapes[0].dots[i], aim: shapes[0].dots[i], at: 0, wait: (i / n) * 1.05, flash: 0, seed: Math.random(), out: false,
      }));
    }
    if (shape >= 0) assign(shape, true);
  }

  function assign(k: number, now = false) {
    shape = k;
    const { dots, cx, cy } = shapes[k];
    // A shuffled order, so the lights cross over on the way instead of marching
    const order = dots.map((_, i) => (i * 7 + k * 31) % dots.length);
    const fair = new Set(order).size === dots.length ? order : dots.map((_, i) => i);
    lights.forEach((l, i) => {
      l.next = dots[fair[i]];
      l.at = now ? 0 : T + 0.3 * Math.min(1, Math.hypot(l.next.x, l.next.y) / 400) + l.seed * 0.18;
      if (k === 4 && !now) l.at = T + clamp((ground - cy - l.next.y) / ground, 0, 1) * 0.9 + l.seed * 0.12;
      if (now) { l.aim = l.next; l.c = l.next.c; l.s = l.next.s; }
      if (now && calm) { l.x = cx + l.next.x; l.y = cy + l.next.y; l.vx = l.vy = 0; }
    });
  }

  // ── The night ──

  /** A cartoon iris: it closes on the print, holds a moment, then shuts. */
  function drawSky(t: number) {
    const far = Math.hypot(vw, vh) * 0.62;
    const hole = home.h * 0.62;
    let r = 0;
    if (t < 0.75) r = mix(far, hole, 1 - (1 - t / 0.75) ** 3);
    else if (t < 1.15) r = hole * (1 + 0.05 * Math.sin((t - 0.75) * 16) * Math.exp(-(t - 0.75) * 6));
    else r = hole * (1 - clamp((t - 1.15) / 0.3) ** 2);
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, vw, vh);
    sky.save();
    if (r > 0.5) {
      sky.beginPath();
      sky.rect(0, 0, vw, vh);
      sky.arc(home.x, home.y, r, 0, Math.PI * 2, true);
      sky.clip();
    }
    const night = sky.createLinearGradient(0, 0, 0, vh);
    night.addColorStop(0, '#0b0a1f');
    night.addColorStop(0.62, '#1c1638');
    night.addColorStop(1, '#3a2850');
    sky.fillStyle = night;
    sky.fillRect(0, 0, vw, vh);
    const glow = sky.createRadialGradient(vw / 2, ground, 0, vw / 2, ground, Math.max(vw * 0.6, 340));
    glow.addColorStop(0, 'rgba(255,170,150,0.2)');
    glow.addColorStop(1, 'rgba(255,170,150,0)');
    sky.fillStyle = glow;
    sky.fillRect(0, 0, vw, vh);
    const hill = (y: number, bend: number, a: string, b: string) => {
      const f = sky.createLinearGradient(0, y - bend, 0, vh);
      f.addColorStop(0, a);
      f.addColorStop(1, b);
      sky.fillStyle = f;
      sky.beginPath();
      sky.moveTo(0, y + bend * 0.5);
      sky.bezierCurveTo(vw * 0.28, y - bend, vw * 0.66, y - bend * 0.7, vw, y + bend * 0.3);
      sky.lineTo(vw, vh);
      sky.lineTo(0, vh);
      sky.fill();
    };
    hill(ground - 8, 16, '#a9a3d2', '#7d76b0');
    hill(ground + 6, 10, '#f4effb', '#c9c2e4');
    sky.restore();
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

  function dinoPose(t: number) {
    const size = Math.min(clamp(vw * 0.24, 86, 140), vh * 0.24);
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
    const j = T - jumped;
    if (j < 1.4) {
      const p = hop(j, 0.2, 0.95, { x: 0, y: 0, s: 1, r: 0, q: 0 }, { x: 0, y: 0, s: 1, r: 0, q: 0 }, vh * 0.17);
      y = p.y;
      q = p.q;
      r = j > 0.2 && j < 0.95 ? -ease((j - 0.2) / 0.75) * Math.PI * 2 : 0;
    }
    return { x, y: snowline() + y, q, r, size };
  }

  const pose = (p: Pose, w: number, h: number) =>
    `translate(${(p.x - w / 2).toFixed(2)}px,${(p.y - h / 2 + (h * p.s * -p.q) / 2).toFixed(2)}px) rotate(${p.r.toFixed(4)}rad) scale(${(p.s / (1 + p.q * 0.8)).toFixed(4)},${(p.s * (1 + p.q)).toFixed(4)})`;

  /** Where chocolate i is on screen, wherever the print is. */
  function chocolate(i: number): Pt {
    const c = CHOCOLATES[i % CHOCOLATES.length];
    const x = home.w * (0.05 + c.x * 0.9) - home.w / 2;
    const y = home.w * (0.05 + c.y * 0.9 - 0.0176) - home.h / 2;
    const cos = Math.cos(print.r), sin = Math.sin(print.r);
    return { x: print.x + (x * cos - y * sin) * print.s, y: print.y + (x * sin + y * cos) * print.s };
  }

  // ── Turns ──

  function activate(i: number, on: boolean) {
    const c = state[i];
    if (c.on === on || calm) return; // with less motion, clips wait to be tapped
    c.on = on;
    c.vq += on ? -2.6 : -1.2;
    shades[i].style.opacity = on ? '0' : '0.42';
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

  function flash(pitch: number) {
    const band = pitch % 6;
    lights.forEach((l, i) => { if (i % 6 === band) l.flash = 1; });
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
    if (shape < 4 && T >= shapes[shape + 1].at) assign(shape + 1);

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

    // Lights
    const { cx, cy } = shapes[Math.max(shape, 0)];
    const after = shape < 4 ? shapes[shape + 1].at - T : 9;
    const breathe = shape < 4 && shape >= 0 ? 1 + 0.045 * -bob(T, 1) - 0.1 * ease(clamp(1 - after / 0.22)) : 1;
    const spin = shape === 0 ? T * 0.22 : 0;
    const cos = Math.cos(spin) * breathe, sin = Math.sin(spin) * breathe;
    const k = shape === 4 ? 30 : 42, damp = shape === 4 ? 7.5 : 8.6;
    lights.forEach((l, i) => {
      if (!l.out) {
        const p = chocolate(i);
        l.x = p.x;
        l.y = p.y;
        if (T > l.wait) {
          l.out = true;
          l.vx = (l.seed - 0.5) * 900;
          l.vy = -420 - ((l.seed * 7.3) % 1) * 620;
          l.at = T + 0.12;
          l.flash = 1;
        }
        return;
      }
      if (l.aim !== l.next && T >= l.at) {
        // A sideways kick, so they arrive along curves
        const dx = l.next.x - l.aim.x, dy = l.next.y - l.aim.y;
        const s = (l.seed > 0.5 ? 1 : -1) * 2.1;
        l.vx += -dy * s;
        l.vy += dx * s;
        l.aim = l.next;
        l.c = l.next.c;
        l.s = l.next.s;
      }
      if (T < l.at && T < 1.6) {
        l.vy += 500 * dt;
      } else {
        const star = l.aim.s < 0.6;
        const tx = cx + (star ? l.aim.x : l.aim.x * cos - l.aim.y * sin), ty = cy + (star ? l.aim.y : l.aim.x * sin + l.aim.y * cos);
        l.vx += ((tx - l.x) * k - l.vx * damp) * dt;
        l.vy += ((ty - l.y) * k - l.vy * damp) * dt;
      }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.flash *= Math.exp(-dt * 4.2);
    });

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

  function drawLights() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    const shown = clamp((T + LEAD - 1.4) / 1.2);
    ctx.fillStyle = `rgba(255,255,255,${0.6 * shown})`;
    for (const f of snow) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 7);
      ctx.fill();
    }

    // The wire the tree's lights hang on
    const wire = shape === 4 ? clamp((T - TREE - 0.9) / 0.8) : 0;
    if (wire > 0) {
      ctx.strokeStyle = `rgba(60,150,105,${0.5 * wire})`;
      ctx.lineWidth = 1.3 * unit;
      ctx.beginPath();
      edges.forEach((e, k) => {
        ctx.moveTo(vw / 2 - e.half, e.y);
        ctx.quadraticCurveTo(vw / 2, e.y + 18 * unit, vw / 2 + e.half, e.y);
        for (const s of [-1, 1]) {
          for (let i = 0; i <= 8; i++) {
            const p = branch(k, i / 8);
            if (i) ctx.lineTo(vw / 2 + s * p.x, p.y);
            else ctx.moveTo(vw / 2 + s * p.x, p.y);
          }
        }
      });
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    const size = clamp(Math.min(vw, vh) / 390, 0.85, 1.45) * 15 * (shape === 4 ? clamp(unit * 1.15, 0.5, 1) : 1);
    if (T < 1.1) {
      // The chocolates come on one at a time
      CHOCOLATES.forEach((_, i) => {
        const on = clamp((T + 2.1 - i * 0.075) / 0.12);
        if (!on) return;
        const p = chocolate(i);
        const pop = 1 + 0.9 * Math.exp(-(T + 2.1 - i * 0.075) * 6) + 0.25 * clamp((T + 0.5) / 0.4);
        const s = size * 1.35 * pop * (print.s / 1.03) ** 0.5;
        ctx.globalAlpha = on * clamp((1.1 - T) / 0.4);
        ctx.drawImage(glows[i % 2 ? PINK : WARM], p.x - s, p.y - s, s * 2, s * 2);
      });
    }
    const chase = T * 3;
    lights.forEach((l, i) => {
      if (!l.out) return;
      const twinkle = calm ? 0.8 : 0.72 + 0.28 * Math.sin(chase + l.seed * 40);
      const s = size * l.s * (0.78 + l.flash * 0.75);
      const speed = Math.hypot(l.vx, l.vy);
      ctx.globalAlpha = Math.min(1, (l.s < 0.6 ? 0.6 : 0.9) * twinkle + l.flash * 0.5);
      if (speed > 170 && l.s > 0.6) {
        // Moving fast, it smears
        const [r, g, b] = COLORS[l.c];
        const len = Math.min(0.045, 34 / speed);
        ctx.strokeStyle = `rgba(${r},${g},${b},0.6)`;
        ctx.lineWidth = size * 0.17;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(l.x - l.vx * len, l.y - l.vy * len);
        ctx.stroke();
      }
      ctx.drawImage(glows[l.c], l.x - s, l.y - s, s * 2, s * 2);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (dino && (T > 0 || calm)) {
      const d = dinoPose(T);
      const w = d.size, h = (w * 290) / 360;
      ctx.fillStyle = 'rgba(60,40,90,0.2)';
      ctx.beginPath();
      ctx.ellipse(d.x, snowline() - 1, w * 0.33 * clamp(1 + (d.y - snowline()) / 160, 0.3, 1), 3.5, 0, 0, 7);
      ctx.fill();
      parts.dino.style.visibility = 'visible';
      parts.dino.style.width = `${w}px`;
      parts.dino.style.height = `${h}px`;
      parts.dino.style.transform = `translate(${d.x}px,${d.y - h * 0.5}px) rotate(${d.r}rad) translate(0,${h * 0.5}px) scale(${1 / (1 + d.q * 0.8)},${1 + d.q}) translate(${-w / 2}px,${-h * 0.88}px)`;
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
    if (before + LEAD < 1.6) drawSky(T + LEAD);
    drawLights();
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
      lights = [];
      shape = -1;
      lastBar = -1;
      turn = 0;
      focused = null;
      jumped = -9;
      printView = { x: 0, y: 0, s: 0, v: [0, 0, 0] };
      T = calm ? TOP + 2 : -LEAD;
      nextNote = calm ? MELODY.length : 0;
      state.forEach((c) => Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, q: 0, vq: 0, vw: 0, vh: 0, on: false, landed: false, jelly: 0, lit: 0, drawn: '' }));
      shades.forEach((s) => { s.style.opacity = calm ? '0' : '0.42'; });
      figure.style.transition = 'box-shadow 0.7s';
      layout();
      print = { x: home.x, y: home.y, s: 1.03, r: -0.035, q: 0 };
      if (calm) {
        lights.forEach((l) => { l.out = true; });
        assign(4, true);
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
      if (typeof was === 'number' && focused !== was && !state[was].on && !calm) shades[was].style.opacity = '0.42';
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
