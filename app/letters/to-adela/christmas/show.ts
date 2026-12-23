/**
 * What happens once the paper is off: the dinosaur who was inside builds a Christmas tree out of the photos and videos. They
 * slide in one at a time to the music and he hops onto each, along the rows and up. Then the view pulls back to show the whole
 * tree with him on top, and the letter arrives.
 *
 * The tree is laid out at the size it is seen while it is built, in a `world` that the camera moves and shrinks.
 */
import { BAR, BEAT, createMusic, SONG_BARS } from './music';
import { drawFrame } from './frames';
import { drawBox, drawDino, drawGarland, drawOrnament, GARLAND_HEIGHT, ORNAMENT_COUNT } from './doodles';

export type Stage = 'off' | 'building' | 'gallery' | 'packing';
export type Focus = number | 'letter' | null;
export type Show = {
  /** Puts the dinosaur in the present, ready to be found. */
  hide(): void;
  start(audio: AudioContext | null): void;
  /** Takes the tree down and puts him back in his box, then calls `done`. */
  pack(done: () => void): void;
  stop(): void;
  focus(which: Focus): void;
  mute(on: boolean): void;
  jump(): void;
  resize(): void;
  destroy(): void;
};

type Parts = {
  screen: HTMLElement;
  world: HTMLElement;
  /** Empty; the garlands and ornaments go in here. */
  trimmings: HTMLElement;
  letter: HTMLElement;
  /** Holds a canvas that he is painted on. */
  dino: HTMLElement;
  /** The back and the front of his box, both canvases. */
  box: HTMLCanvasElement[];
  cards: HTMLElement[];
  /** Portrait or landscape, one for each card. */
  shapes: ('p' | 'l')[];
  onStage(s: Stage): void;
  onFocus(f: Focus): void;
};

type Pose = { x: number; y: number; s: number; r: number; q: number };
type Row = { top: number; bottom: number; half: number; begins: number; done: number };
type Slot = { x: number; y: number; w: number; h: number; tilt: number; row: number; from: number; lands: number };
type Trim = { el: HTMLCanvasElement; takes: HTMLCanvasElement[]; kind: 'garland' | 'ornament'; x: number; row: number; at: number; swing: number; speed: number; shown: number };

const LEAD = 2.9; // from the paper coming off to the first photo landing
const EACH = BEAT * 5; // long enough for each clip to play a little
const END = SONG_BARS * BAR;
const PLAYING = 4;

/** The tree, top to bottom, and how much each row is scaled so its sides slope evenly. */
const TREE: [string, number][] = [['p', 1.08], ['pp', 1], ['plp', 0.88], ['lpl', 1], ['pplp', 1.06]];
const SIZE = { p: { w: 84, h: 122 }, l: { w: 126, h: 122 } };
const GAP = 13, JOIN = 38, WING = 13, HANG = 40, DINO = 104;
const TREE_W = 444 + WING * 2;
const TREE_H = TREE.reduce((s, [, k]) => s + 122 * k + JOIN, 0) + HANG + DINO * 0.72;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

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
  const { letter, cards, world } = parts;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = cards.map((c) => c.querySelector('video'));
  const views = cards.map((c) => c.querySelector<HTMLElement>('[data-view]')!);
  const borders = cards.map((c) => c.querySelector('canvas')!);

  let vw = 0, vh = 0, dpr = 1;
  let unit = 1; // one unit of the sizes above, in the world
  let far = 1; // how much the camera shrinks the world to fit the whole tree
  let stage: Stage = 'off';
  let T = 0, last = 0, raf = 0, looked = -9, turn = 0;
  let music: ReturnType<typeof createMusic> | null = null;
  let audio: AudioContext | null = null;
  let muted = false, dead = false, arrived = false;
  let focused: Focus = null;

  let dino: HTMLCanvasElement[] = [];
  let drawn: HTMLCanvasElement | null = null;
  let size = 0; // how wide he is
  let found = { s: 1, x: 0, y: 0 }; // how big he is in the present, and where his feet are on screen
  let rows: Row[] = []; // bottom to top
  let order: number[] = []; // the cards, in the order they land
  let slots: Slot[] = [];
  let trims: Trim[] = [];
  let home = { x: 0, y: 0, w: 0, h: 0 };
  let cam = { x: 0, y: 0, z: 1, v: [0, 0, 0] };
  let jumped = -9;
  let boxes: HTMLCanvasElement[][] = [];
  let packed = { at: Infinity, done: () => {} }; // when the tree started to come down
  let mail = { x: 0, y: 0, s: 1, r: 0, v: [0, 0, 0, 0] };

  const state = cards.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, w: 0, h: 0, vw: 0, vh: 0, q: 0, vq: 0, on: false, landed: false, jelly: 0, drawn: '' }));

  /** When the last photo has landed, and when the letter comes. */
  const built = () => (order.length - 1) * EACH + 0.24;
  const POST = 5.6;
  const OUT = -2; // when he jumps out of the box
  const IN = 1.9; // how long after the tree starts to come down he lands in it

  // ── Setup ──

  function measure() {
    vw = parts.screen.clientWidth;
    vh = parts.screen.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // offset* ignores the transforms the show puts on it
    home = { x: letter.offsetLeft + letter.offsetWidth / 2, y: letter.offsetTop + letter.offsetHeight / 2, w: letter.offsetWidth, h: letter.offsetHeight };
    const fit = Math.min((vw - 12) / TREE_W, (vh - 96) / TREE_H);
    unit = Math.max(fit, Math.min(vw * 0.46, vh * 0.3, 240) / SIZE.p.w);
    far = fit / unit;
    size = DINO * unit;
    // Standing in the box, up to the belly in tissue paper
    found = { s: (home.w * 0.76) / size, x: home.x, y: home.y - home.h / 2 + home.w * 0.7 };
    const scale = (home.w * dpr) / 300;
    if (home.w && boxes[0]?.[0].width !== Math.ceil(300 * scale)) boxes = [drawBox('back', scale), drawBox('front', scale)];
  }

  function layout() {
    measure();
    const waiting = { p: parts.shapes.flatMap((s, i) => (s === 'p' ? [i] : [])), l: parts.shapes.flatMap((s, i) => (s === 'l' ? [i] : [])) };
    const filled = TREE.map(([kinds, k]) => ({ k, cards: Array.from(kinds).flatMap((s) => waiting[s as 'p' | 'l'].splice(0, 1)) })).filter((r) => r.cards.length);
    rows = [];
    slots = [];
    order = [];
    let bottom = -HANG * unit;
    filled.reverse().forEach((row, n) => {
      const u = unit * row.k;
      const wide = row.cards.reduce((s, i) => s + SIZE[parts.shapes[i]].w * u + GAP * unit, -GAP * unit);
      const high = SIZE.p.h * u;
      const begins = order.length * EACH;
      let x = -wide / 2;
      const placed = row.cards.map((i) => {
        const w = SIZE[parts.shapes[i]].w * u;
        slots[i] = { x: x + w / 2, y: bottom - high / 2, w, h: high, tilt: Math.sin(i * 4.7 + n) * 0.026, row: n, from: 0, lands: 0 };
        x += w + GAP * unit;
        return i;
      });
      // Along one row and back along the next, so he never has far to go
      if (n % 2) placed.reverse();
      placed.forEach((i, k) => {
        slots[i].from = (n % 2 ? -1 : 1) * (k ? 1 : -1);
        slots[i].lands = order.length * EACH;
        order.push(i);
      });
      rows.push({ top: bottom - high, bottom, half: wide / 2, begins, done: (order.length - 1) * EACH });
      bottom -= high + JOIN * unit;
    });
    state.forEach((c, i) => {
      if (focused === i || !slots[i]) return;
      c.w = slots[i].w;
      c.h = slots[i].h;
      fitCard(i);
    });
    trim();
  }

  /** Draws a garland for under each row and the ornaments on it. */
  function trim() {
    parts.trimmings.replaceChildren();
    trims = [];
    const fine = dpr * unit * 0.8; // crayon can be a little soft
    const add = (kind: Trim['kind'], takes: HTMLCanvasElement[], x: number, y: number, w: number, h: number, row: number, at: number) => {
      const el = document.createElement('canvas');
      el.width = takes[0].width;
      el.height = takes[0].height;
      el.style.cssText = `position:absolute;left:${(x - w / 2) * unit}px;top:${y * unit}px;width:${w * unit}px;height:${h * unit}px;z-index:${kind === 'garland' ? 13 : 14};transform-origin:50% 3px;visibility:hidden;${kind === 'ornament' ? 'cursor:pointer' : 'pointer-events:none'}`;
      const t: Trim = { el, takes, kind, x: x * unit, row, at, swing: 0, speed: 0, shown: -1 };
      if (kind === 'ornament') el.addEventListener('pointerdown', () => {
        t.speed += t.speed > 0 ? 9 : -9;
        if (!muted) music?.chime(74 + (trims.indexOf(t) * 5) % 13);
      });
      parts.trimmings.append(el);
      trims.push(t);
    };
    let hung = 0;
    rows.forEach((row, n) => {
      const low = row.bottom / unit, half = row.half / unit;
      const span = (half + WING) * 2;
      add('garland', drawGarland(n + 1, span * 1.5, fine / 1.5), 0, low - 7, span, GARLAND_HEIGHT / 1.5, n, row.done + 0.45);
      const w = 33;
      for (const x of [-half - 3, half + 3, ...(n < 2 ? [half * 0.36 * (n ? -1 : 1)] : [])]) {
        if (hung < ORNAMENT_COUNT + 1) add('ornament', drawOrnament(hung++, (w / 100) * fine * 1.25), x, low + (Math.abs(x) < half ? 14 : 5), w, w * 1.3, n, row.done + 0.75);
      }
    });
  }

  /** Makes a card's border fit it. A card that has been picked is as sharp as the screen, however far the camera is. */
  function fitCard(i: number) {
    const c = state[i], picked = c.w > slots[i].w * 1.08;
    const u = picked ? 1.25 / cam.z : unit;
    const res = picked ? dpr * cam.z : dpr;
    const pad = 20 * u;
    cards[i].style.width = views[i].style.width = `${c.w}px`;
    cards[i].style.height = views[i].style.height = `${c.h}px`;
    views[i].style.borderRadius = `${5 * u}px`;
    const b = borders[i];
    b.width = (c.w + pad * 2) * res;
    b.height = (c.h + pad * 2) * res;
    b.style.left = b.style.top = `${-pad}px`;
    b.style.width = `${c.w + pad * 2}px`;
    b.style.height = `${c.h + pad * 2}px`;
    c.drawn = '';
    return { u: u * 0.75, res, pad };
  }

  // ── The dinosaur ──

  /** A little squash on every beat, bigger on the first of the bar. */
  function bob(t: number, amount: number) {
    if (calm || t < 0) return 0;
    const beat = Math.floor(t / BEAT), d = t - beat * BEAT;
    return -amount * clamp((END - t) / 2) * (beat % 3 ? 0.5 : 1) * Math.exp(-d * 7) * Math.cos(d * 17);
  }

  /** Where he stands on the nth photo to land. */
  const perch = (n: number): Pose => {
    const s = slots[order[n]];
    return { x: s.x, y: s.y - s.h / 2 - 3 * unit, s: 1, r: 0, q: 0 };
  };

  /** Which way he faces on it: the way he is going. */
  const facing = (n: number) => (n === order.length - 1 ? 1 : slots[order[n]].row % 2 ? 1 : -1);

  /** Where he was found, which is also where the first photo will go. */
  const nest = (): Pose => ({ x: slots[order[0]]?.x ?? 0, y: rows[0]?.bottom ?? 0, s: found.s, r: 0, q: 0 });

  function dinoPose(now: number): Pose & { flip: number } {
    // Animated by hand, 15 drawings a second
    const t = calm ? now : Math.floor(now * 15) / 15;
    const top = order.length - 1;
    if (T >= packed.at) {
      const [x, y, k] = onScreen(found.x, found.y);
      return { ...hop(t - packed.at, IN - 0.8, IN, perch(top), { x, y, s: found.s * k, r: 0, q: 0 }, (vh * 0.06) * k), flip: 1 };
    }
    if (t < -0.75 || !order.length) {
      // A look round, then he's out!
      const p = hop(t, OUT, OUT + 0.7, nest(), nest(), vh * 0.17);
      return { ...p, r: p.r + (t < OUT - 0.25 ? Math.sin(t * 26) * 0.045 : 0), flip: t > -2.65 && t < -2.2 ? -1 : 1 };
    }
    let n = 0;
    while (n < top && t >= slots[order[n + 1]].lands - 0.7) n++;
    const lands = slots[order[n]].lands + 0.24, leaves = slots[order[n]].lands - 0.42;
    const from = n ? perch(n - 1) : nest(), to = perch(n);
    let p = hop(t, leaves, lands, from, to, Math.min((from.y - to.y > 40 * unit ? 46 : 58) * unit, vh * 0.12));
    if (t > lands + 0.5) p = { ...p, q: p.q + bob(t, 0.1) };
    const j = t - jumped;
    if (j < 1.4) {
      const f = hop(j, 0.2, 0.95, { x: 0, y: 0, s: 1, r: 0, q: 0 }, { x: 0, y: 0, s: 1, r: 0, q: 0 }, size * 0.42);
      p = { ...p, y: p.y + f.y, q: f.q, r: j > 0.2 && j < 0.95 ? -ease((j - 0.2) / 0.75) * Math.PI * 2 : 0 };
    }
    return { ...p, flip: n && t < (leaves + lands) / 2 ? facing(n - 1) : facing(n) };
  }

  function drawDinoAt(d: Pose & { flip: number }) {
    const w = size, h = (w * 580) / 720;
    const take = dino[calm ? 0 : Math.floor(Math.max(0, T + LEAD) * 5) % 3];
    if (take && take !== drawn) {
      drawn = take;
      const g = parts.dino.querySelector('canvas')!.getContext('2d')!;
      g.clearRect(0, 0, take.width, take.height);
      g.drawImage(take, 0, 0);
    }
    parts.dino.style.visibility = 'visible';
    parts.dino.style.width = `${w}px`;
    parts.dino.style.height = `${h}px`;
    parts.dino.style.transform = `translate(${d.x}px,${d.y - h * d.s * 0.5}px) rotate(${d.r}rad) translate(0,${h * d.s * 0.5}px) scale(${(d.flip * d.s) / (1 + d.q * 0.8)},${d.s * (1 + d.q)}) translate(${-w / 2}px,${-h * 0.895}px)`;
  }

  // ── His box ──

  /** A place on the screen, in the world, and how much bigger things there must be to look the same. */
  const onScreen = (x: number, y: number): [number, number, number] => [(x - vw / 2) / cam.z + cam.x, (y - vh / 2) / cam.z + cam.y, 1 / cam.z];

  /** `x` and `y` are the middle of its bottom edge. */
  function drawBoxAt(x: number, y: number, s: number, q: number, tilt = 0) {
    parts.box.forEach((el, i) => {
      const take = boxes[i]?.[calm ? 0 : Math.floor(Math.max(0, T + LEAD) * 5) % 3];
      if (!take) return;
      if (el.width !== take.width) { el.width = take.width; el.height = take.height; el.dataset.take = ''; }
      const name = `${take.width} ${boxes[i].indexOf(take)}`;
      if (el.dataset.take !== name) {
        el.dataset.take = name;
        const g = el.getContext('2d')!;
        g.clearRect(0, 0, el.width, el.height);
        g.drawImage(take, 0, 0);
      }
      el.style.visibility = 'visible';
      el.style.width = `${home.w}px`;
      el.style.height = `${home.h}px`;
      el.style.transform = `translate(${x}px,${y}px) rotate(${tilt}rad) scale(${s / (1 + q * 0.8)},${s * (1 + q)}) translate(${-home.w / 2}px,${-home.h}px)`;
    });
  }

  function moveBox() {
    const foot = home.y + home.h / 2;
    const p = T - packed.at;
    if (p > IN - 0.85) {
      // Up from below to catch him, with a bounce when it stops and another when he lands
      const u = p - (IN - 0.85), v = p - IN;
      const drop = (vh - foot + home.h * 1.1) * Math.exp(-u * 9) * Math.cos(u * 11);
      const [x, y, k] = onScreen(home.x, foot + drop);
      drawBoxAt(x, y, k, v > 0 ? -0.13 * Math.exp(-v * 6) * Math.cos(v * 20) : 0);
    } else if (T < OUT + 1) {
      // It gives as he pushes off, then drops away under him
      const d = Math.max(0, T - OUT - 0.1), push = clamp((T - OUT + 0.24) / 0.24);
      const [x, y] = onScreen(home.x, foot + 2300 * d * d);
      drawBoxAt(x, y, 1, d ? 0 : -0.05 * Math.sin(push * Math.PI * 0.6), d * 0.35);
    } else parts.box.forEach((el) => { el.style.visibility = 'hidden'; });
  }

  /** How far row n has fallen since the tree started to come down: the bottom goes first. */
  function fallen(row: number, late = 0) {
    const t = Math.max(0, T - packed.at - (row / Math.max(1, rows.length - 1)) * (IN - 0.8) - late);
    return { t, y: (1900 * t * t - 170 * t) / cam.z };
  }

  // ── The camera ──

  function view(): [number, number, number] {
    const all: [number, number, number] = [0, (vh * 0.5 - 88) / far, far];
    if (order.length && (calm || T > built() + 0.85)) return [0, -all[1], far];
    if (T < -0.9 || !order.length) return start();
    let n = 0;
    while (n < order.length - 1 && T >= slots[order[n + 1]].lands - 0.5) n++;
    const s = slots[order[n]], room = Math.max(0, rows[s.row].half + WING * unit - vw * 0.46);
    // The photo sits in the middle with him on top of it
    return [clamp(s.x, -room, room), s.y - vh * 0.06, 1];
  }

  /** The camera that leaves him exactly where the paper came off. */
  const start = (): [number, number, number] => [nest().x - (found.x - vw / 2), nest().y - (found.y - vh / 2), 1];

  function aim() {
    world.style.transform = `translate(${vw / 2 - cam.x * cam.z}px,${vh / 2 - cam.y * cam.z}px) scale(${cam.z})`;
  }

  // ── The photos ──

  const pose = (p: Pose, w: number, h: number) =>
    `translate(${(p.x - w / 2).toFixed(2)}px,${(p.y - h / 2 + (h * p.s * -p.q) / 2).toFixed(2)}px) rotate(${p.r.toFixed(4)}rad) scale(${(p.s / (1 + p.q * 0.8)).toFixed(4)},${(p.s * (1 + p.q)).toFixed(4)})`;

  /** Something heavy lands on photo i: it and its neighbours give, less and less further away. */
  function thud(i: number, force: number) {
    const at = slots[i];
    state.forEach((c, j) => {
      const s = slots[j];
      if (!c.landed || !s) return;
      const d = Math.hypot(s.x - at.x, s.y - at.y) / (110 * unit);
      const k = force * Math.exp(-d * 0.9);
      c.vq -= k;
      if (j !== i) c.vx += Math.sign(s.x - at.x) * k * 34 * unit;
      c.jelly = Math.max(c.jelly, k / 5);
    });
    for (const t of trims) t.speed += (t.x < at.x ? 1 : -1) * force * 0.75 ** Math.abs(t.row - at.row);
  }

  /** A few videos play at once: the ones near him while he builds, then a different few every couple of bars. */
  function look() {
    let live: number[] = [];
    const ready = state.flatMap((c, i) => (c.landed && videos[i] ? [i] : []));
    if (!calm && focused === null && stage !== 'packing') {
      if (stage === 'building') {
        live = ready.map((i) => ({ i, d: Math.hypot(slots[i].x - cam.x, slots[i].y - cam.y) })).sort((a, b) => a.d - b.d).slice(0, PLAYING).map((o) => o.i);
      } else {
        turn = Math.floor(T / (2 * BAR));
        live = Array.from({ length: Math.min(PLAYING, ready.length) }, (_, k) => ready[((turn + k) * 3) % ready.length]);
      }
    }
    state.forEach((c, i) => {
      const on = live.includes(i);
      if (c.on === on) return;
      c.on = on;
      if (stage === 'gallery') c.vq += on ? -2.4 : -1;
      const v = videos[i];
      if (v && focused !== i) on ? v.play().catch(() => {}) : v.pause();
    });
  }

  function step(dt: number) {
    const before = T - dt;
    for (const i of order) {
      const at = slots[i].lands;
      if (before < at && T >= at) {
        Object.assign(state[i], { landed: true, vq: -3.2, jelly: 1 });
        thud(i, 1.2);
      }
      if (before < at + 0.24 && T >= at + 0.24) thud(i, 2.8);
    }
    if (stage === 'building' && T >= built() + POST) {
      stage = 'gallery';
      parts.onStage('gallery');
      post();
    }

    if (stage === 'packing' && T >= packed.at + IN + 0.6) {
      packed.done();
      packed.done = () => {};
    }

    const goal = view();
    const wide = goal[2] !== 1;
    (['x', 'y', 'z'] as const).forEach((key, i) => {
      cam.v[i] += ((goal[i] - cam[key]) * (wide ? 9 : 30) - cam.v[i] * (wide ? 6 : 10.5)) * dt;
      cam[key] += cam.v[i] * dt;
    });

    state.forEach((c, i) => {
      const slot = slots[i];
      if (!slot || !c.landed) return;
      let px = 0, py = 0, w = slot.w, h = slot.h;
      const mine = focused === i;
      if (mine) {
        const v = videos[i], img = views[i].querySelector('img');
        const ratio = v?.videoWidth ? v.videoWidth / v.videoHeight : img?.naturalWidth ? img.naturalWidth / img.naturalHeight : slot.w / slot.h;
        h = Math.min(vh * 0.82, (vw * 0.88) / ratio, 780) / cam.z;
        w = h * ratio;
        px = cam.x - slot.x;
        py = cam.y - slot.y;
      }
      const stiff = calm ? 900 : 160, soft = calm ? 60 : mine ? 18 : 15;
      const swell = c.on && focused === null && stage === 'gallery' ? 1.07 : 1;
      c.vx += ((px - c.x) * stiff - c.vx * soft) * dt;
      c.vy += ((py - c.y) * stiff - c.vy * soft) * dt;
      c.vs += ((swell - c.s) * 190 - c.vs * 13) * dt;
      c.vq += (-c.q * 330 - c.vq * 11) * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.s += c.vs * dt;
      c.q = calm ? 0 : clamp(c.q + c.vq * dt, -0.3, 0.3);
      if (Math.abs(w - c.w) > 0.6 || Math.abs(c.vw) > 4) {
        c.vw += ((w - c.w) * stiff - c.vw * soft * 1.25) * dt;
        c.vh += ((h - c.h) * stiff - c.vh * soft * 1.25) * dt;
        c.w = Math.max(20, c.w + c.vw * dt);
        c.h = Math.max(20, c.h + c.vh * dt);
        c.jelly = Math.max(c.jelly, 0.4);
      } else if (c.w !== w) { c.w = w; c.h = h; c.vw = c.vh = 0; }
      c.jelly = calm ? 0 : c.jelly * Math.exp(-dt * 3);
    });

    if (arrived) {
      const open = focused === 'letter';
      const to = open
        ? [vw / 2 - home.x, vh * 0.46 - home.y, Math.min((vh * 0.76) / home.h, (vw * 0.88) / home.w, 1.35), -0.035]
        : [vw / 2 - home.x, vh - 53 - home.y + (stage === 'packing' ? 200 : 0), 88 / home.h, 0.05];
      (['x', 'y', 's', 'r'] as const).forEach((key, i) => {
        mail.v[i] += ((to[i] - mail[key]) * (calm ? 900 : 70) - mail.v[i] * (calm ? 60 : 11.5)) * dt;
        mail[key] += mail.v[i] * dt;
      });
    }

    for (const t of trims) {
      t.speed += (-t.swing * 40 - t.speed * 2.2) * dt;
      t.swing = clamp(t.swing + t.speed * dt, -0.8, 0.8);
    }
  }

  /** The letter flutters down in front of the tree. */
  function post() {
    arrived = true;
    mail = { x: vw * 0.1, y: -home.y - home.h * 0.8, s: 0.9, r: 0.5, v: [0, 0, 0, 0] };
    focused = 'letter';
    volume();
    parts.onFocus('letter');
  }

  function draw() {
    const take = calm ? 0 : Math.floor(Math.max(0, T + LEAD) * 5) % 3;
    aim();
    state.forEach((c, i) => {
      const slot = slots[i], el = cards[i];
      const fall = fallen(slot?.row ?? 0, (i % 3) * 0.06);
      const show = !!slot && (c.landed || T > slot.lands - 0.5) && fall.t < 1.2;
      const vis = show ? 'visible' : 'hidden';
      if (el.style.visibility !== vis) el.style.visibility = vis;
      if (!show) return;
      const start: Pose = { x: slot.x + slot.from * (vw * 0.75 + slot.w), y: slot.y - 24 * unit, s: 1, r: slot.from * 0.35, q: 0 };
      const still = focused === i ? 1 : 0;
      const p = c.landed
        ? { x: slot.x + c.x, y: slot.y + c.y + fall.y, s: c.s, r: slot.tilt * (1 - still) + fall.t * (i % 2 ? 0.5 : -0.5), q: c.q }
        : hop(T, slot.lands - 0.5, slot.lands, start, { x: slot.x, y: slot.y, s: 1, r: slot.tilt, q: 0 }, 30 * unit);
      el.style.transform = pose(p, c.w, c.h);
      const z = focused === i ? '30' : c.w > slot.w * 1.12 ? '25' : c.on && stage === 'gallery' ? '12' : '11';
      if (el.style.zIndex !== z) el.style.zIndex = z;

      // Its border only needs drawing again when it moves or its clip is playing
      const key = `${c.w.toFixed(0)}x${c.h.toFixed(0)}`;
      const how = `${key} ${c.jelly > 0.02 || !c.landed ? T : c.on || focused === i ? take : 0}`;
      if (c.drawn === how) return;
      const { u, res, pad } = fitCard(i);
      c.drawn = how;
      const g = borders[i].getContext('2d')!;
      g.setTransform(res, 0, 0, res, 0, 0);
      drawFrame(g, c.w, c.h, i, u, calm ? 0 : c.landed ? c.jelly : 0.5, take, T, pad, res);
    });

    letter.style.visibility = arrived ? 'visible' : 'hidden';
    if (arrived) letter.style.transform = `translate(${mail.x}px,${mail.y}px) rotate(${mail.r}rad) scale(${mail.s})`;

    for (const t of trims) {
      const age = calm ? 9 : T - t.at;
      const fall = fallen(t.row, t.kind === 'garland' ? 0 : 0.08);
      const vis = age > 0 && fall.t < 1.2 ? 'visible' : 'hidden';
      if (t.el.style.visibility !== vis) t.el.style.visibility = vis;
      if (age <= 0) continue;
      const pop = calm ? 1 : 1 - Math.exp(-age * 8) * Math.cos(age * 13);
      if (t.kind === 'garland') {
        const open = ease(clamp(age / 0.45));
        t.el.style.clipPath = open < 1 ? (t.row % 2 ? `inset(0 ${(1 - open) * 100}% 0 0)` : `inset(0 0 0 ${(1 - open) * 100}%)`) : '';
        t.el.style.transform = `translateY(${fall.y}px) rotate(${fall.t * (t.row % 2 ? 0.25 : -0.25)}rad) scaleY(${(1 + t.swing * 0.3).toFixed(3)})`;
      } else {
        t.el.style.transform = `translateY(${fall.y}px) rotate(${(t.swing + fall.t * 1.5).toFixed(4)}rad) scale(${pop.toFixed(3)})`;
      }
      const k = take % t.takes.length;
      if (t.shown !== k) {
        t.shown = k;
        const g = t.el.getContext('2d')!;
        g.clearRect(0, 0, t.el.width, t.el.height);
        g.drawImage(t.takes[k], 0, 0);
      }
    }
    moveBox();
    drawDinoAt(dinoPose(T));
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const n = Math.max(1, Math.ceil(dt / 0.009));
    const base = T;
    for (let i = 1; i <= n; i++) {
      T = base + (dt * i) / n;
      step(dt / n);
    }
    if (T - looked > 0.2) {
      looked = T;
      look();
    }
    music?.tick(T);
    draw();
  }

  const visibility = () => {
    if (stage === 'off') return;
    cancelAnimationFrame(raf);
    if (document.hidden) audio?.suspend();
    else {
      audio?.resume();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', visibility);

  const image = new Image();
  image.src = '/letters/dino_smaller.png';
  const ready = image.decode().then(() => {
    dino = drawDino(image);
    const c = parts.dino.querySelector('canvas')!;
    c.width = dino[0].width;
    c.height = dino[0].height;
    if (!dead && stage === 'off') hide();
  }, () => {});

  function hide() {
    if (!dino.length) return;
    measure();
    if (!home.w) return;
    T = -LEAD;
    drawn = null;
    world.style.transform = 'none';
    drawBoxAt(home.x, home.y + home.h / 2, 1, 0);
    drawDinoAt({ x: found.x, y: found.y, s: found.s, r: 0, q: 0, flip: 1 });
  }

  const volume = () => {
    const playing = typeof focused === 'number' && videos[focused];
    music?.volume(muted ? 0 : playing ? 0.15 : 1);
  };

  return {
    hide,
    async start(ac) {
      if (stage !== 'off') return;
      stage = 'building';
      await ready;
      if (dead) return;
      focused = null;
      arrived = false;
      jumped = looked = -9;
      packed.at = Infinity;
      state.forEach((c) => Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, q: 0, vq: 0, vw: 0, vh: 0, on: false, landed: calm, jelly: 0, drawn: '' }));
      T = -LEAD;
      layout();
      if (calm) T = built() + POST + 1;
      const [x, y, z] = view();
      cam = { x, y, z, v: [0, 0, 0] };
      parts.onStage('building');
      if (calm) {
        stage = 'gallery';
        parts.onStage('gallery');
        post();
      } else if (ac) {
        audio = ac;
        music = createMusic(ac);
        volume();
      }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    pack(done) {
      if (stage !== 'gallery') return;
      if (calm) {
        done();
        return;
      }
      stage = 'packing';
      focused = null;
      jumped = -9;
      packed = { at: T, done };
      volume();
      parts.onFocus(null);
      parts.onStage('packing');
    },
    stop() {
      if (stage === 'off') return;
      stage = 'off';
      focused = null;
      arrived = false;
      cancelAnimationFrame(raf);
      music?.stop();
      music = null;
      videos.forEach((v) => { if (v) { v.pause(); v.muted = true; } });
      cards.forEach((c) => { c.style.visibility = 'hidden'; });
      letter.style.visibility = 'hidden';
      parts.trimmings.replaceChildren();
      hide();
      parts.onFocus(null);
      parts.onStage('off');
    },
    focus(which) {
      if (stage !== 'gallery') return;
      const was = focused;
      focused = which === was ? null : which;
      if (typeof was === 'number') {
        const v = videos[was];
        if (v) {
          v.muted = true;
          v.pause();
          state[was].on = false;
        }
        state[was].vq -= 3;
      }
      if (typeof focused === 'number') {
        const v = videos[focused];
        state[focused].vq += 4;
        state[focused].jelly = 1;
        if (v) {
          v.currentTime = 0;
          v.muted = muted;
          v.play().catch(() => {});
        }
      }
      looked = -9;
      volume();
      parts.onFocus(focused);
    },
    mute(on) {
      muted = on;
      const v = typeof focused === 'number' ? videos[focused] : null;
      if (v) v.muted = on;
      volume();
    },
    jump() {
      if (stage !== 'gallery' || T - jumped < 1.4 || calm) return;
      jumped = T;
      setTimeout(() => { if (stage !== 'off') thud(order[order.length - 1], 3); }, 950);
      [74, 79, 83].forEach((m, i) => setTimeout(() => { if (!muted) music?.chime(m); }, 200 + i * 110));
    },
    resize() {
      if (stage === 'off') {
        hide();
        return;
      }
      layout();
      const [x, y, z] = view();
      cam = { x, y, z, v: [0, 0, 0] };
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      music?.stop();
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
