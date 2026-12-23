/**
 * What happens after the present is open: the photos and videos pile up on top of the letter, a row at a time to the music,
 * and a dinosaur jumps up onto each new one, so he is always at the top. Then she can scroll back down through the pile.
 *
 * Places are measured from the top left of the screen as it is when the present opens, so the pile grows into negative y.
 */
import { BAR, BEAT, createMusic, SONG_BARS } from './music';
import { drawFrame, FRAME_PAD } from './frames';
import { drawDino, drawGarland, drawOrnament, GARLAND_HEIGHT, ORNAMENT_COUNT } from './doodles';

export type Stage = 'off' | 'building' | 'gallery';
export type Focus = number | 'print' | null;
export type Show = {
  start(audio: AudioContext | null): void;
  stop(): void;
  focus(which: Focus): void;
  mute(on: boolean): void;
  jump(): void;
  resize(): void;
  destroy(): void;
};

type Parts = {
  scroller: HTMLElement;
  /** Fills the scroller; made taller as the pile grows. */
  tower: HTMLElement;
  /** Empty; the garlands and ornaments go in here. */
  trimmings: HTMLElement;
  figure: HTMLElement;
  hint: HTMLElement;
  /** Holds a canvas that he is painted on. */
  dino: HTMLElement;
  cards: HTMLElement[];
  /** Portrait or landscape, one for each card. */
  shapes: ('p' | 'l')[];
  onStage(s: Stage): void;
  onFocus(f: Focus): void;
};

type Pose = { x: number; y: number; s: number; r: number; q: number };
type Row = { top: number; bottom: number; left: number; right: number; cards: number[]; lands: number };
type Slot = { x: number; y: number; w: number; h: number; tilt: number; row: number; side: number };
type Trim = { el: HTMLCanvasElement; takes: HTMLCanvasElement[]; x: number; y: number; w: number; h: number; row: number; swing: number; speed: number; garland: boolean; shown: number };

const LEAD = 1.5; // before the first downbeat, which the dinosaur lands on
const EACH = 2 * BAR; // every row gets this long to itself
const END = SONG_BARS * BAR;
const PLAYING = 4;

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
  const { figure, cards, scroller } = parts;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = cards.map((c) => c.querySelector('video'));
  const views = cards.map((c) => c.querySelector<HTMLElement>('[data-view]')!);
  const borders = cards.map((c) => c.querySelector('canvas')!);

  let vw = 0, vh = 0, dpr = 1, unit = 1;
  let stage: Stage = 'off';
  let T = 0, last = 0, raf = 0, looked = -9;
  let music: ReturnType<typeof createMusic> | null = null;
  let audio: AudioContext | null = null;
  let muted = false, dead = false;
  let focused: Focus = null;

  let dino: HTMLCanvasElement[] = [];
  let drawn: HTMLCanvasElement | null = null;
  let size = 0; // how wide he is
  let rows: Row[] = []; // bottom to top; the first is the letter
  let slots: Slot[] = [];
  let trims: Trim[] = [];
  let home = { x: 0, y: 0, w: 0, h: 0 };
  let summit = 0; // how far up the view ends
  let cam = 0, camSpeed = 0;
  let jumped = -9;
  let letter = { x: 0, y: 0, s: 0, q: 0, v: [0, 0, 0, 0] };

  const state = cards.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, w: 0, h: 0, vw: 0, vh: 0, q: 0, vq: 0, on: false, landed: false, jelly: 0, drawn: '' }));

  // ── Setup ──

  function layout() {
    vw = scroller.clientWidth;
    vh = scroller.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // offset* ignores the transforms the show puts on it
    home = { x: figure.offsetLeft + figure.offsetWidth / 2, y: figure.offsetTop + figure.offsetHeight / 2, w: figure.offsetWidth, h: figure.offsetHeight };

    // Two portraits side by side, or one landscape about as wide
    const w = Math.min((vw - 62) / 2, vh * 0.31, 250);
    unit = w / 172;
    const gap = 12 * unit;
    const sizes = { p: { w, h: w * 1.32 }, l: { w: w * 1.82, h: w * 1.32 } };
    const waiting = { p: parts.shapes.flatMap((s, i) => (s === 'p' ? [i] : [])), l: parts.shapes.flatMap((s, i) => (s === 'l' ? [i] : [])) };
    const pile: number[][] = []; // top to bottom
    if (waiting.p.length) pile.push(waiting.p.splice(0, waiting.p.length % 2 || 2));
    while (waiting.p.length || waiting.l.length) {
      if (waiting.l.length) pile.push(waiting.l.splice(0, 1));
      if (waiting.p.length) pile.push(waiting.p.splice(0, 2));
    }

    size = clamp(vw * 0.4, 120, 200);
    let y = home.y - (home.h * 1.03) / 2;
    rows = [{ top: y, bottom: home.y + home.h / 2, left: home.x - home.w / 2, right: home.x + home.w / 2, cards: [], lands: 0 }];
    slots = [];
    pile.reverse().forEach((row, n) => {
      const alone = row.length === 1 && parts.shapes[row[0]] === 'p' ? 1.3 : 1;
      const box = row.map((i) => ({ w: sizes[parts.shapes[i]].w * alone, h: sizes[parts.shapes[i]].h * alone }));
      const wide = box.reduce((s, b) => s + b.w + gap, -gap);
      const high = Math.max(...box.map((b) => b.h));
      const shift = Math.sin(n * 2.4 + 1) * Math.min(12 * unit, (vw - wide) / 2 - 8);
      const bottom = y - 13 * unit;
      let x = home.x - wide / 2 + shift;
      row.forEach((i, k) => {
        slots[i] = { x: x + box[k].w / 2, y: bottom - high / 2, w: box[k].w, h: box[k].h, tilt: Math.sin(i * 4.7 + n) * 0.024, row: n + 1, side: row.length > 1 ? (k ? 1 : -1) : n % 4 ? 1 : -1 };
        x += box[k].w + gap;
      });
      y = bottom - high - 7 * unit;
      rows.push({ top: y, bottom: bottom + 7 * unit, left: home.x - wide / 2 + shift, right: home.x + wide / 2 + shift, cards: row, lands: BAR + n * EACH });
    });
    summit = -(y - size * 0.8 - 92);
    if (stage !== 'off') parts.tower.style.height = `${vh + Math.max(0, summit)}px`;
    parts.hint.style.top = `${y - size * 0.8 - 50}px`;

    state.forEach((c, i) => {
      if (focused === i || !slots[i]) return;
      c.w = slots[i].w;
      c.h = slots[i].h;
      fitCard(i);
    });
    hang();
  }

  /** Puts a garland across every join in the pile, and an ornament or two on each. */
  function hang() {
    parts.trimmings.replaceChildren();
    trims = [];
    const scale = Math.max(1, unit);
    const add = (takes: HTMLCanvasElement[], x: number, y: number, w: number, h: number, row: number, garland: boolean) => {
      const el = document.createElement('canvas');
      el.width = takes[0].width;
      el.height = takes[0].height;
      el.style.cssText = `position:absolute;left:${x - w / 2}px;top:${y}px;width:${w}px;height:${h}px;z-index:${garland ? 13 : 14};transform-origin:50% 3px;visibility:hidden;${garland ? 'pointer-events:none' : 'cursor:pointer'}`;
      const trim: Trim = { el, takes, x, y, w, h, row, swing: 0, speed: 0, garland, shown: -1 };
      if (!garland) el.addEventListener('pointerdown', () => {
        trim.speed += trim.speed > 0 ? 9 : -9;
        if (!muted) music?.chime(74 + (row * 5) % 13);
      });
      parts.trimmings.append(el);
      trims.push(trim);
    };
    let kind = 0;
    for (let n = 1; n < rows.length; n++) {
      const under = rows[n - 1], over = rows[n];
      const left = Math.max(2, Math.min(under.left, over.left) - 12 * unit), right = Math.min(vw - 2, Math.max(under.right, over.right) + 12 * unit);
      const wide = (right - left) / scale;
      const y = under.top - 20 * unit;
      add(drawGarland(n - 1, wide, scale * dpr), (left + right) / 2, y, right - left, GARLAND_HEIGHT * scale, n, true);
      // They hang off alternate ends, out of the way of faces
      const w = 47 * scale;
      const ends = n % 2 ? [left + w * 0.46, right - w * 0.5] : [right - w * 0.46];
      for (const x of ends) {
        if (kind >= ORNAMENT_COUNT + 2) break;
        add(drawOrnament(kind++, (w / 100) * dpr), x, y + 13 * scale, w, w * 1.3, n, false);
      }
    }
  }

  function fitCard(i: number) {
    const c = state[i];
    cards[i].style.width = views[i].style.width = `${c.w}px`;
    cards[i].style.height = views[i].style.height = `${c.h}px`;
    views[i].style.borderRadius = `${7 * unit}px`;
    const b = borders[i];
    b.width = (c.w + FRAME_PAD * 2) * dpr;
    b.height = (c.h + FRAME_PAD * 2) * dpr;
    b.style.width = `${c.w + FRAME_PAD * 2}px`;
    b.style.height = `${c.h + FRAME_PAD * 2}px`;
    c.drawn = '';
  }

  // ── The dinosaur ──

  /** A little squash on every beat, bigger on the first of the bar. */
  function bob(t: number, amount: number) {
    if (calm || t < 0) return 0;
    const beat = Math.floor(t / BEAT), d = t - beat * BEAT;
    return -amount * clamp((END - t) / 2) * (beat % 3 ? 0.5 : 1) * Math.exp(-d * 7) * Math.cos(d * 17);
  }

  /** Where he stands on row n. He turns round each time he goes up. */
  const perch = (n: number): Pose => ({ x: (rows[n].left + rows[n].right) / 2 + (n % 2 ? -1 : 1) * Math.min(size * 0.16, 30), y: rows[n].top + 3, s: 1, r: 0, q: 0 });

  function dinoPose(now: number): Pose & { flip: number } {
    // Animated by hand, 15 drawings a second
    const t = calm ? now : Math.floor(now * 15) / 15;
    const top = rows.length - 1;
    let n = 0;
    while (n < top && t >= rows[n + 1].lands - 0.8) n++;
    const flip = (k: number) => (k % 2 ? -1 : 1);
    if (n === 0) {
      const p = hop(t, -0.75, 0, { x: vw + size, y: home.y + home.h / 2, s: 1, r: 0, q: 0 }, perch(0), vh * 0.2);
      return { ...p, q: p.q + (t > 0.6 ? bob(t, 0.1) : 0), flip: 1 };
    }
    const lands = rows[n].lands + 0.24, leaves = rows[n].lands - 0.5;
    let p = hop(t, leaves, lands, perch(n - 1), perch(n), 105 * Math.max(1, unit));
    if (t > lands + 0.6) p = { ...p, q: p.q + bob(t, 0.1) };
    const j = t - jumped;
    if (j < 1.4) {
      const f = hop(j, 0.2, 0.95, { x: 0, y: 0, s: 1, r: 0, q: 0 }, { x: 0, y: 0, s: 1, r: 0, q: 0 }, size * 0.75);
      p = { ...p, y: p.y + f.y, q: f.q, r: j > 0.2 && j < 0.95 ? -flip(n) * ease((j - 0.2) / 0.75) * Math.PI * 2 : 0 };
    }
    return { ...p, flip: t < (leaves + lands) / 2 ? flip(n - 1) : flip(n) };
  }

  function drawDinoAt() {
    const d = dinoPose(T);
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
    parts.dino.style.transform = `translate(${d.x}px,${d.y - h * 0.5}px) rotate(${d.r}rad) translate(0,${h * 0.5}px) scale(${d.flip / (1 + d.q * 0.8)},${1 + d.q}) translate(${-w / 2}px,${-h * 0.895}px)`;
  }

  // ── The pile ──

  const pose = (p: Pose, w: number, h: number) =>
    `translate(${(p.x - w / 2).toFixed(2)}px,${(p.y - h / 2 + (h * p.s * -p.q) / 2).toFixed(2)}px) rotate(${p.r.toFixed(4)}rad) scale(${(p.s / (1 + p.q * 0.8)).toFixed(4)},${(p.s * (1 + p.q)).toFixed(4)})`;

  /** Something heavy lands on row n: everything under it gives, less and less further down. */
  function thud(n: number, force: number) {
    state.forEach((c, i) => {
      if (!c.landed || !slots[i] || slots[i].row > n) return;
      const k = force * 0.6 ** (n - slots[i].row);
      c.vq -= k;
      c.vx += slots[i].side * k * 14;
      c.jelly = Math.max(c.jelly, k / 5);
    });
    letter.v[3] -= force * 0.6 ** n;
    for (const t of trims) if (t.row <= n) t.speed += (t.x < home.x ? 1 : -1) * force * 0.8 ** (n - t.row);
  }

  /** Only the few videos nearest the middle of the screen play. */
  function look() {
    const middle = vh * 0.5 - cam;
    const near = state
      .map((c, i) => ({ i, d: c.landed && slots[i] ? Math.abs(slots[i].y - middle) + Math.abs(slots[i].x - vw / 2) * 0.01 : Infinity }))
      .filter((o) => videos[o.i] && o.d < vh * 0.48)
      .sort((a, b) => a.d - b.d)
      .slice(0, PLAYING)
      .map((o) => o.i);
    state.forEach((c, i) => {
      const on = !calm && focused === null && near.includes(i);
      if (c.on === on) return;
      c.on = on;
      const v = videos[i];
      if (v && focused !== i) on ? v.play().catch(() => {}) : v.pause();
    });
  }

  function step(dt: number) {
    const from = T - dt;
    rows.forEach((row, n) => {
      const down = row.lands + (n ? 0.24 : 0);
      if (n && from < row.lands && T >= row.lands) {
        row.cards.forEach((i) => Object.assign(state[i], { landed: true, vq: -3.2, jelly: 1 }));
        thud(n - 1, 2.4);
      }
      if (from < down && T >= down) thud(n, 2.6);
    });
    if (stage === 'building' && T >= rows[rows.length - 1].lands + 1.4) {
      stage = 'gallery';
      scroller.style.overflowY = 'auto';
      parts.onStage('gallery');
    }

    // The view climbs with him
    if (stage === 'building') {
      let n = 0;
      while (n < rows.length - 1 && T >= rows[n + 1].lands - 0.65) n++;
      const goal = clamp(n === rows.length - 1 ? summit : vh * 0.37 - rows[n].top, 0, Math.max(0, summit));
      camSpeed += ((goal - cam) * 34 - camSpeed * 11) * dt;
      cam += camSpeed * dt;
    }

    state.forEach((c, i) => {
      const slot = slots[i];
      if (!slot || !c.landed) return;
      let px = 0, py = 0, w = slot.w, h = slot.h;
      const mine = focused === i;
      if (mine) {
        const v = videos[i], img = views[i].querySelector('img');
        const ratio = v?.videoWidth ? v.videoWidth / v.videoHeight : img?.naturalWidth ? img.naturalWidth / img.naturalHeight : slot.w / slot.h;
        h = Math.min(vh * 0.8, (vw * 0.88) / ratio, 760);
        w = h * ratio;
        px = vw / 2 - slot.x;
        py = vh / 2 - cam - slot.y;
      }
      const stiff = calm ? 900 : 160, soft = calm ? 60 : mine ? 18 : 15;
      const swell = c.on && focused === null ? 1.03 : 1;
      c.vx += ((px - c.x) * stiff - c.vx * soft) * dt;
      c.vy += ((py - c.y) * stiff - c.vy * soft) * dt;
      c.vs += ((swell - c.s) * 190 - c.vs * 13) * dt;
      c.vq += (-c.q * 330 - c.vq * 11) * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.s += c.vs * dt;
      c.q = calm ? 0 : clamp(c.q + c.vq * dt, -0.3, 0.3);
      if (Math.abs(w - c.w) > 0.4 || Math.abs(c.vw) > 3) {
        c.vw += ((w - c.w) * stiff - c.vw * soft * 1.25) * dt;
        c.vh += ((h - c.h) * stiff - c.vh * soft * 1.25) * dt;
        c.w = Math.max(20, c.w + c.vw * dt);
        c.h = Math.max(20, c.h + c.vh * dt);
        c.jelly = Math.max(c.jelly, 0.4);
      } else if (c.w !== w) { c.w = w; c.h = h; c.vw = c.vh = 0; }
      c.jelly = calm ? 0 : c.jelly * Math.exp(-dt * 3);
    });

    const goal = focused === 'print' ? [vw / 2 - home.x, vh / 2 - cam - home.y, Math.min((vh * 0.82) / home.h, (vw * 0.9) / home.w, 1.4) - 1.03, 0] : [0, 0, 0, 0];
    (['x', 'y', 's', 'q'] as const).forEach((key, i) => {
      const [stiff, soft] = i === 3 ? [330, 11] : calm ? [900, 60] : [160, 18];
      letter.v[i] += ((goal[i] - letter[key]) * stiff - letter.v[i] * soft) * dt;
      letter[key] += letter.v[i] * dt;
    });

    for (const t of trims) {
      t.speed += (-t.swing * 40 - t.speed * 2.2) * dt;
      t.swing = clamp(t.swing + t.speed * dt, -0.9, 0.9);
    }
  }

  function draw() {
    const take = calm ? 0 : Math.floor(Math.max(0, T + LEAD) * 5) % 3;
    const inView = (y: number, h: number) => y + h > -cam - 80 && y < vh - cam + 80;

    state.forEach((c, i) => {
      const slot = slots[i], el = cards[i];
      const lands = slot ? rows[slot.row].lands : Infinity;
      const show = !!slot && (c.landed || T > lands - 0.55);
      const vis = show ? 'visible' : 'hidden';
      if (el.style.visibility !== vis) el.style.visibility = vis;
      if (!show) return;
      const start: Pose = { x: slot.side < 0 ? -slot.w : vw + slot.w, y: slot.y - 30 * unit, s: 1, r: slot.side * 0.35, q: 0 };
      const still = focused === i ? clamp(1 - Math.hypot(c.x - vw / 2 + slot.x, c.y - vh / 2 + cam + slot.y) / 200) : 0;
      const p = c.landed
        ? { x: slot.x + c.x, y: slot.y + c.y, s: c.s, r: slot.tilt * (1 - still) + c.vx * 0.00012, q: c.q }
        : hop(T, lands - 0.55, lands, start, { x: slot.x, y: slot.y, s: 1, r: slot.tilt, q: 0 }, 50 * unit);
      const key = `${c.w.toFixed(0)}x${c.h.toFixed(0)}`;
      if (views[i].dataset.size !== key) {
        views[i].dataset.size = key;
        fitCard(i);
      }
      el.style.transform = pose(p, c.w, c.h);
      const z = focused === i ? '30' : c.w > slot.w * 1.12 ? '25' : '11';
      if (el.style.zIndex !== z) el.style.zIndex = z;
      if (!inView(slot.y - slot.h / 2, slot.h) && focused !== i) return;

      // Its border only needs drawing again when it moves or its clip is playing
      const look = c.jelly > 0.02 || !c.landed ? `${T}` : `${c.on || focused === i ? take : 0}`;
      if (c.drawn === look) return;
      c.drawn = look;
      const g = borders[i].getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, c.w + FRAME_PAD * 2, c.h + FRAME_PAD * 2);
      drawFrame(g, c.w, c.h, i, unit * (c.w > slot.w * 1.3 ? 1.3 : 1), calm ? 0 : c.landed ? c.jelly : 0.5, take, T);
    });

    const lp: Pose = { x: home.x + letter.x, y: home.y + letter.y, s: 1.03 + letter.s, r: -0.035 * (focused === 'print' ? 0.4 : 1), q: letter.q };
    figure.style.transform = `translate(${-(home.x - home.w / 2)}px,${-(home.y - home.h / 2)}px) ${pose(lp, home.w, home.h)}`;
    const z = focused === 'print' || letter.s > 0.03 ? '30' : '';
    if (figure.style.zIndex !== z) figure.style.zIndex = z;

    for (const t of trims) {
      // Thrown on just after its row lands: a garland unrolls, an ornament drops
      const age = calm ? 9 : T - rows[t.row].lands - (t.garland ? 0.3 : 0.62);
      const show = age > 0 && inView(t.y, t.h);
      const vis = show ? 'visible' : 'hidden';
      if (t.el.style.visibility !== vis) t.el.style.visibility = vis;
      if (!show) continue;
      if (t.garland) {
        const open = ease(clamp(age / 0.4));
        t.el.style.clipPath = open < 1 ? (t.row % 2 ? `inset(0 ${(1 - open) * 100}% 0 0)` : `inset(0 0 0 ${(1 - open) * 100}%)`) : '';
        t.el.style.transform = `scaleY(${(1 + t.swing * 0.35).toFixed(3)})`;
      } else {
        const pop = calm ? 1 : 1 - Math.exp(-age * 9) * Math.cos(age * 15);
        t.el.style.transform = `rotate(${t.swing.toFixed(4)}rad) scale(${pop.toFixed(3)})`;
      }
      if (t.shown !== take) {
        t.shown = take;
        const g = t.el.getContext('2d')!;
        g.clearRect(0, 0, t.el.width, t.el.height);
        g.drawImage(t.takes[take], 0, 0);
      }
    }
    drawDinoAt();
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (stage === 'gallery') cam = Math.max(0, summit) - scroller.scrollTop;
    const n = Math.max(1, Math.ceil(dt / 0.009));
    const base = T;
    for (let i = 1; i <= n; i++) {
      T = base + (dt * i) / n;
      step(dt / n);
    }
    if (stage === 'building') scroller.scrollTop = Math.max(0, summit) - cam;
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
  }, () => {});

  const volume = () => {
    const playing = typeof focused === 'number' && videos[focused];
    music?.volume(muted ? 0 : playing ? 0.15 : 1);
  };

  return {
    async start(ac) {
      if (stage !== 'off') return;
      stage = 'building';
      await ready;
      if (dead) return;
      focused = null;
      jumped = looked = -9;
      cam = camSpeed = 0;
      letter = { x: 0, y: 0, s: 0, q: 0, v: [0, 0, 0, 0] };
      state.forEach((c) => Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0, s: 1, vs: 0, q: 0, vq: 0, vw: 0, vh: 0, on: false, landed: calm, jelly: 0, drawn: '' }));
      figure.style.transition = 'none';
      T = -LEAD;
      layout();
      if (calm) {
        T = rows[rows.length - 1].lands + 3;
        cam = Math.max(0, summit);
        stage = 'gallery';
        scroller.style.overflowY = 'auto';
        parts.onStage('building');
      } else if (ac) {
        audio = ac;
        music = createMusic(ac);
        volume();
      }
      scroller.scrollTop = Math.max(0, summit) - cam;
      parts.onStage(stage);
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
      parts.trimmings.replaceChildren();
      parts.tower.style.height = '100%';
      scroller.style.overflowY = 'hidden';
      scroller.scrollTop = 0;
      figure.style.transform = 'none';
      figure.style.zIndex = '';
      requestAnimationFrame(() => { figure.style.transition = ''; });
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
      scroller.style.overflowY = focused === null ? 'auto' : 'hidden';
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
      setTimeout(() => { if (stage !== 'off') thud(rows.length - 1, 3); }, 950);
      [74, 79, 83].forEach((m, i) => setTimeout(() => { if (!muted) music?.chime(m); }, 200 + i * 110));
    },
    resize() {
      if (stage === 'off') return;
      const up = cam / Math.max(1, summit);
      layout();
      cam = up * Math.max(0, summit);
      scroller.scrollTop = Math.max(0, summit) - cam;
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      music?.stop();
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
