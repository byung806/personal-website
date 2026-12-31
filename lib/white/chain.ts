/**
 * The game's rules, with no drawing in it. Squares drift in the dark. You get one light a round: hold to draw them in,
 * let go to burst. Every square a bloom touches blooms too. Light enough of them and the next round has more.
 */
import { clamp, dice, opened, WAKE, WAKE_STEP, type Bloom, type Link } from './layers';
import type { Vec3 } from './engine';

/** Squares in the round, and how many must light. */
export const ROUNDS: [count: number, need: number][] = [[9, 2], [15, 4], [22, 7], [29, 10], [36, 14], [44, 18]];
export const SPREAD = 0.28, MAX = 45, LIFE = 2.3, FULL = 1.1, SLIPS = 2.6;
export type Square = { x: number; y: number; vx: number; vy: number; lit: number };
export type Phase = 'aim' | 'chain' | 'gather' | 'done';
export type Input = { x: number; y: number; down: boolean };

export class Chain {
  phase: Phase = 'aim';
  round = 0;
  now = 0;
  /** When this phase began. */
  since = 0;
  squares: Square[] = [];
  blooms: (Bloom & { order: number })[] = [];
  links: Link[] = [];
  light = { x: 0, y: 0 };
  /** Seconds the light has been held. */
  held = 0;
  won = false;
  trail: Vec3[] = Array.from({ length: WAKE }, () => [0, 0, 0] as Vec3);
  newest = 0;
  private armed = false;
  private rand: () => number;

  /** `half` is the arena's half width and height; `start` is where the squares fly out from. */
  constructor(public half: { x: number; y: number }, start = { x: 0, y: 0 }, seed = 1, private on: { bloom?: (order: number) => void; end?: (won: boolean) => void; burst?: (charge: number) => void } = {}) {
    this.rand = dice(seed);
    this.light = { ...start };
    this.trail = this.trail.map(() => [start.x, start.y, 0]);
    this.deal(start);
  }

  get need() { return ROUNDS[this.round][1]; }
  get lit() { return this.squares.filter((s) => s.lit >= 0).length; }
  get charge() { return clamp(this.held / FULL); }
  /** Blooms grow with the arena, so a phone and a wide screen play alike. */
  private get unit() { return Math.sqrt((this.half.x * this.half.y) / 1.1); }

  private to(phase: Phase) { this.phase = phase; this.since = this.now; }
  private deal(from: { x: number; y: number }) {
    this.squares = Array.from({ length: ROUNDS[this.round][0] }, () => {
      const a = this.rand() * Math.PI * 2, v = 1.2 + this.rand() * 2.6;
      return { x: from.x, y: from.y, vx: Math.cos(a) * v * this.half.x, vy: Math.sin(a) * v * this.half.y, lit: -1 };
    });
    this.blooms = []; this.links = []; this.held = 0; this.won = false; this.armed = false;
    this.to('aim');
  }

  private bloom(x: number, y: number, size: number) {
    this.blooms.push({ at: [x, y, 0], born: this.now, size: size * this.unit, life: LIFE, order: this.blooms.length });
  }

  step(dt: number, input: Input) {
    this.now += dt;
    const { x: w, y: h } = this.half, follow = 1 - Math.exp(-dt * 16), was = { ...this.light };
    if (this.phase === 'aim') { this.light.x += (clamp(input.x, -w, w) - this.light.x) * follow; this.light.y += (clamp(input.y, -h, h) - this.light.y) * follow; }
    while (this.newest + WAKE_STEP <= this.now) {
      this.newest += WAKE_STEP;
      const k = clamp(1 - (this.now - this.newest) / (dt || 1)); // sampled evenly, whatever the frame rate
      this.trail.unshift([was.x + (this.light.x - was.x) * k, was.y + (this.light.y - was.y) * k, 0]); this.trail.length = WAKE;
    }

    const holding = this.phase === 'aim' && this.armed && input.down;
    for (const s of this.squares) {
      if (s.lit >= 0) continue;
      const speed = Math.hypot(s.vx, s.vy) || 1, cruise = (0.17 + 0.012 * this.round) * this.unit;
      if (holding) {
        const dx = this.light.x - s.x, dy = this.light.y - s.y, d = Math.hypot(dx, dy) + 0.02, near = Math.exp(-((d / (0.62 * this.unit)) ** 2)) * this.charge;
        // drawn in and swung round, never quite caught
        s.vx += ((dx / d) * 2.4 - (dy / d) * 1.4) * near * dt * (d > 0.16 * this.unit ? 1 : -2);
        s.vy += ((dy / d) * 2.4 + (dx / d) * 1.4) * near * dt * (d > 0.16 * this.unit ? 1 : -2);
      }
      const settle = 1 + (cruise / speed - 1) * (1 - Math.exp(-dt * (speed > cruise * 3 ? 5 : 1.2)));
      s.vx *= settle; s.vy *= settle;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.abs(s.x) > w) { s.x = Math.sign(s.x) * w; s.vx = -s.vx; }
      if (Math.abs(s.y) > h) { s.y = Math.sign(s.y) * h; s.vy = -s.vy; }
    }

    if (this.phase === 'aim') {
      // a press only counts once the squares have flown out, and never carries over from the last round
      if (!input.down && this.now - this.since > 0.35) this.armed = true;
      if (holding) this.held += dt;
      if (this.held > 0 && (!input.down || this.held > SLIPS)) {
        this.on.burst?.(this.charge);
        this.bloom(this.light.x, this.light.y, 0.2 + 0.1 * this.charge);
        this.to('chain');
      }
    } else if (this.phase === 'chain') {
      for (const s of this.squares) {
        if (s.lit >= 0) continue;
        const by = this.blooms.find((b) => Math.hypot(b.at[0] - s.x, b.at[1] - s.y) < b.size * opened(this.now - b.born, b.life));
        if (!by) continue;
        s.lit = this.now;
        this.links.push({ from: by.at, to: [s.x, s.y, 0], born: this.now - 0.02 });
        this.bloom(s.x, s.y, SPREAD);
        this.on.bloom?.(this.lit);
      }
      if (this.blooms.every((b) => this.now - b.born > b.life)) { this.won = this.lit >= this.need; this.on.end?.(this.won); this.to('gather'); }
    } else if (this.phase === 'gather' && this.now - this.since > 0.75) {
      if (this.won && this.round === ROUNDS.length - 1) return this.to('done');
      if (this.won) this.round++;
      this.light = { x: 0, y: 0 };
      this.deal(this.light);
    }
  }
}
