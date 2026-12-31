/**
 * Runs the light on a canvas. A drop falls and becomes a person, who waits. Step in with a camera and the film plays
 * while it loads, then the person is you. Or press, and it is a game that ends the way it began.
 */
import { Chain, FULL, MAX, ROUNDS, SLIPS, type Input } from './chain';
import type { Mirror } from './mirror';
import { You, type Step } from './you';
import { White, type Camera, type Field, type Frame, type Layer, type Vec3 } from './engine';
import { figureScene } from './figure-scene';
import { blooms, core, ease, frames, haze, inflow, links, motes, wake } from './layers';

export type Meter = { need: number; lit: number; round: number };
export type Sound = { note: (n: number) => void; burst: (charge: number) => void };
export type Options = {
  /** The game's progress, or null while the film plays. */
  onMeter?: (meter: Meter | null) => void;
  /** The first burst has happened: the hint can go. */
  onBurst?: () => void;
  /** With the camera on: what to try next. */
  onStep?: (step: Step) => void;
  sound?: Sound;
  /** Reduced motion: the film rests on the person in the rain. */
  still?: boolean;
};

const REST: Camera = { eye: [0, 0.03, 4], at: [0, 0, 0] };
/** Where the film's point of light hangs, and the moment it does. */
const POINT: Vec3 = [0.01, -0.02, 0], AT_POINT = 8.45, SWALLOW = 0.55, IDLE = 25;
/** The film opens on the falling drop, waits on the person, and leaves with them. Time thickens in the first weave until the camera is ready. */
const OPEN = 11.95, WAIT = 13.95, LEAVE = 0.42, THICK = 4.3;
/** Pixel ratio and share of the dust, from best to lightest. */
const LEVELS: [ratio: number, quality: number][] = [[1.5, 1], [1.15, 0.75], [0.85, 0.5], [0.65, 0.3]];

export function play(canvas: HTMLCanvasElement, o: Options = {}) {
  const white = new White(canvas), film = figureScene();
  let mode: 'film' | 'swallow' | 'game' | 'you' = 'film', t = o.still ? WAIT : OPEN, leaving = false, you: You | null = null, mirror: Mirror | null = null, step: Step | undefined, clock = 0, since = 0, last = 0, raf = 0, live = false, gone = false;
  let game: Chain | null = null, level = 0, slow = 0, frame_ = 0, pace = 0.016, before = 0, settled = false, moved = -1, meter = '', keys = new Set<string>();
  const input: Input = { x: 0, y: 0, down: false }, mouth = { x: 0, y: 0 };

  const G = () => game!;
  const light = (): Vec3 => [G().light.x, G().light.y, 0];
  const aiming = () => (G().phase === 'aim' ? 1 : 0);
  const gathering = () => (G().phase === 'gather' || G().phase === 'done' ? Math.min(1, (G().now - G().since) / 0.7) : 0);
  const layers: Layer[] = [
    haze({ count: 22000, at: [0, 0, 0], radius: [1.9, 1.5, 0.8], wind: [0.05, -0.09, 0], light: 0.75 }),
    wake({ trail: () => ({ places: G().trail, newest: G().newest }), width: 0.045, light: aiming }),
    inflow({ at: light, radius: () => 0.25 + 0.5 * G().charge, light: () => (aiming() && G().held > 0 ? 0.3 + 0.9 * G().charge : 0) }),
    core({ at: light, radius: () => 0.009 + 0.022 * G().charge, light: () => 0.35 * aiming() }),
    core({ at: POINT, radius: () => 0.012 + 0.07 * Math.sin(Math.PI * gathering()), light: () => 0.4 * ease(0.3, 1, gathering()) }),
    links({ max: MAX, list: () => G().links }),
    // the round opens with a pop where the squares fly out
    blooms({ max: MAX + 1, list: (now) => [...G().blooms, ...(G().phase === 'aim' && now - G().since < 1 ? [{ at: [G().trail[0][0], G().trail[0][1], 0] as Vec3, born: G().since, size: 0.12, life: 0.8, light: 0.5 }] : [])] }),
    motes({ max: MAX, list: () => G().squares.map((s) => ({ at: [s.x, s.y, 0], velocity: [s.vx, s.vy, 0], light: s.lit < 0 ? 0.8 : 0 })) }),
    frames({
      max: MAX + 1, points: (now) => [
        ...G().squares.map((s) => ({ at: [s.x, s.y, 0] as Vec3, half: [5, 5] as [number, number], light: s.lit < 0 ? 1 : Math.max(0, 1 - (now - s.lit) * 1.5) })),
        { at: light(), half: [11 + 10 * G().charge, 11 + 10 * G().charge] as [number, number], light: aiming() * (G().held > FULL ? 0.6 + 0.4 * Math.sin(now * (20 + 30 * (G().held / SLIPS))) : 0.9) },
      ],
    }),
  ];
  // compiled before they're needed, a moment after the film is up
  const warm = [...film.layers.map((l) => [l]), ...layers.map((l) => [l])];

  const half = () => {
    const unit = 540 * white.scale;
    return { x: Math.min(1.95, canvas.width / 2 / unit - 0.07), y: Math.min(1.95, canvas.height / 2 / unit - 0.13) };
  };
  const tell = () => {
    const now = mode === 'game' && G().phase !== 'done' ? { need: G().need, lit: G().lit, round: G().round } : null, key = JSON.stringify(now);
    if (key !== meter) { meter = key; o.onMeter?.(now); }
  };
  const start = () => {
    game = new Chain(half(), mouth, (Date.now() % 1e6) + 1, { bloom: (n) => o.sound?.note(n), burst: (c) => { o.sound?.burst(c); o.onBurst?.(); } });
    game.now = game.since = game.newest = clock;
    mode = 'game';
  };
  const toFilm = (at: number) => { mode = 'film'; t = at; game = null; leaving = false; };
  const screen = () => ({ x: canvas.width / 1080 / white.scale, y: canvas.height / 1080 / white.scale });
  const meet = () => {
    mode = 'you'; game = null;
    you = new You(mirror!, screen, clock, { burst: (c) => o.sound?.burst(c) });
    white.prepare(you.layers);
    you.explode(POINT);
  };

  function draw(dt: number) {
    clock += dt;
    if (keys.size) {
      const speed = 1.5 * dt, h = half();
      input.x = Math.max(-h.x, Math.min(h.x, input.x + speed * (+keys.has('ArrowRight') - +keys.has('ArrowLeft'))));
      input.y = Math.max(-h.y, Math.min(h.y, input.y + speed * (+keys.has('ArrowUp') - +keys.has('ArrowDown'))));
      moved = clock;
    }
    let shown: Frame;
    if (mode === 'you') {
      const y = you!;
      y.update(clock, dt, input.down ? input : null);
      // the room turns a little, so you have depth
      const sway = 0.09 * Math.sin(clock * 0.5);
      white.render(clock, { camera: { eye: [Math.sin(sway) * 4, 0.03, Math.cos(sway) * 4], at: [0, 0, 0] }, clock, layers: y.layers, field: y.field });
      if (y.step !== step) { step = y.step; o.onStep?.(step); }
    } else if (mode === 'game') {
      G().half = half();
      G().step(dt, input);
      const g = G(), k = gathering(), field: Field = k > 0 ? { pull: { at: POINT, amount: k ** 2.2 * 0.98, swirl: -1.6 } } : {};
      shown = { camera: REST, clock, layers, field };
      white.render(clock, shown);
      if (g.phase === 'done') toFilm(o.still ? WAIT : AT_POINT);
      else if (g.phase === 'aim' && g.held === 0 && clock - Math.max(moved, g.since) > IDLE) toFilm(o.still ? WAIT : OPEN);
    } else {
      const k = mode === 'swallow' ? Math.min(1, (clock - since) / SWALLOW) : 0;
      if (!o.still) t += dt * (1 - 0.8 * k) * (leaving && !mirror && t < 9 ? Math.min(1, Math.max(0.03, 1 - (t - THICK) / 0.8)) : 1);
      t = Math.min(t, WAIT);
      shown = film.frame(t, clock);
      // the camera is ready: whatever is on screen goes into the point you come out of
      if (mirror && mode === 'film' && (t > 1.3 && t < 9 || o.still)) { mode = 'swallow'; since = clock; mouth.x = POINT[0]; mouth.y = POINT[1]; }
      const c = shown.camera.at, there = (p: { x: number; y: number }): Vec3 => [c[0] + p.x, c[1] + p.y, 0];
      if (mode === 'swallow') shown.field = { pull: { at: there(mouth), amount: k ** 2 * 0.98, swirl: -1.6 } };
      else if (moved >= 0) shown.field = { ...shown.field, touch: { at: there(input), radius: 0.24, push: 0.09 * Math.exp(-(clock - moved) * 1.2) } };
      white.render(t, shown);
      if (k >= 1) { if (mirror) meet(); else start(); }
    }
    tell();
  }

  function fit() {
    const box = canvas.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, LEVELS[level][0]);
    if (box.width && box.height) white.resize(box.width * ratio, box.height * ratio);
    white.quality = LEVELS[level][1];
  }
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const gap = (now - last) / 1000;
    last = now;
    const next = warm.pop();
    if (next) white.prepare(next);
    adapt(gap); // first: resizing clears the canvas
    draw(Math.min(0.05, Math.max(0, gap)));
  }
  function adapt(gap: number) {
    // steadily late frames, not a single hiccup, make it lighter; if that didn't help (a phone saving power runs at 30), go back
    if (++frame_ < 60 || gap > 0.4 || settled) return;
    pace += (gap - pace) * 0.05;
    slow = Math.max(0, slow + (gap > 0.024 ? 1 : -0.5));
    if (slow < 60) return;
    slow = 0;
    if (before && pace > before * 0.88) { level--; settled = true; } else if (level < LEVELS.length - 1) { before = pace; level++; } else settled = true;
    fit();
  }
  const place = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect(), p = white.unproject(((e.clientX - box.left) / box.width) * canvas.width, ((e.clientY - box.top) / box.height) * canvas.height, REST);
    input.x = p[0]; input.y = p[1]; moved = clock;
  };
  const press = () => {
    input.down = true; moved = clock;
    if (mode !== 'film' || leaving) return;
    mode = 'swallow'; since = clock; mouth.x = input.x; mouth.y = input.y;
  };
  const down = (e: PointerEvent) => { if (e.button) return; place(e); canvas.setPointerCapture(e.pointerId); press(); };
  const up = () => { input.down = false; };
  const key = (e: KeyboardEvent) => {
    if (!live || (e.target instanceof HTMLElement && e.target.closest('button, a, input'))) return;
    if (e.key.startsWith('Arrow')) { e.preventDefault(); keys.add(e.key); } else if (e.key === ' ') { e.preventDefault(); if (!e.repeat) press(); }
  };
  const keyUp = (e: KeyboardEvent) => { keys.delete(e.key); if (e.key === ' ') up(); };
  const run = () => {
    cancelAnimationFrame(raf);
    if (live && !gone && !document.hidden) { last = performance.now(); frame_ = 0; raf = requestAnimationFrame(loop); } else { keys.clear(); up(); }
  };
  const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); };
  const watch = new ResizeObserver(() => { fit(); draw(0); });
  watch.observe(canvas);
  canvas.addEventListener('pointermove', place); canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('webglcontextlost', lost);
  window.addEventListener('keydown', key); window.addEventListener('keyup', keyUp); window.addEventListener('blur', up); document.addEventListener('visibilitychange', run);
  fit();
  draw(0);

  return {
    /** Only runs while live. */
    live(on: boolean) { live = on; run(); },
    /** The person leaves, and the film covers the wait for the camera. `back` if there is none after all. */
    leave() { if (mode === 'film') { leaving = true; if (!o.still) t = LEAVE; } },
    back() { toFilm(o.still ? WAIT : OPEN); },
    /** The camera is ready. */
    meet(m: Mirror) { mirror = m; },
    get you() { return you; },
    /** For tests and recordings. */
    get state() { return { mode, t, clock, level, round: game?.round, phase: game?.phase, lit: game?.lit, need: game?.need, squares: game?.squares, blooms: game?.blooms.length }; },
    advance: draw, input, press, release: up, jump(round: number) { if (game) { game.round = Math.min(round, ROUNDS.length - 1); } },
    stop() {
      gone = true; run(); watch.disconnect();
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', keyUp); window.removeEventListener('blur', up); document.removeEventListener('visibilitychange', run);
      canvas.removeEventListener('pointermove', place); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('webglcontextlost', lost);
      mirror?.close();
      white.dispose();
    },
  };
}
