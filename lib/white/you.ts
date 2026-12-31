/** You, in light. Close a hand and all of you winds into it; open it and you burst, then find your way back. */
import type { Field, Layer, Vec3 } from './engine';
import { blooms, clamp, core, ease, frames, haze, inflow, strings, wake, WAKE, WAKE_STEP } from './layers';
import type { Mirror } from './mirror';

/** What to try next, in order; each goes away once it has been done. */
export type Step = 'show' | 'close' | 'open' | 'both' | null;
const apart = (layer: Layer): Layer => ({ ...layer, apart: true });
/** Seconds to wind in; to forgive losing sight of a fist; and to come back together before a fist counts again. */
const GATHER = 0.5, GRACE = 0.35, RETURN = 2.4;

export class You {
  /** 0 is all of you, 1 is a point in your hand. */
  grip = 0;
  burst: { at: Vec3; born: number } | null = null;
  layers: Layer[];
  private at: Vec3 = [0, 0, 0];
  private trail: Vec3[] = Array.from({ length: WAKE }, () => [0, 0, 0] as Vec3);
  private newest = 0;
  private lastFist = -9;
  private lastSeen: number;
  private pairs: [Vec3, Vec3][] = [];
  private bond = 0;
  private done = { close: false, open: false, both: 0 };

  /** `screen` is half the visible width and height, in world units. */
  constructor(private mirror: Mirror, private screen: () => { x: number; y: number }, private clock: number, private on: { burst?: (charge: number) => void; gather?: () => void } = {}) {
    this.lastSeen = clock;
    this.newest = clock;
    const held = () => ease(0.55, 1, this.grip), tips = () => this.mirror.hands.filter((h) => !h.fist).flatMap((h) => h.tips.map((p) => this.place(p)));
    this.layers = [
      haze({ count: 22000, at: [0, 0, 0], radius: [1.9, 1.5, 0.8], wind: [0.05, -0.09, 0], light: 0.7 }),
      mirror.dust({ half: () => this.half(), light: () => 1.45 * (1 - 0.95 * ease(0.4, 1, this.grip)), burst: () => this.burst }),
      apart(inflow({ count: 16000, at: () => this.at, radius: () => 0.3 + 0.38 * this.grip + 0.03 * Math.sin(this.clock * 5), light: () => 1.2 * ease(0.05, 0.6, this.grip) })),
      apart(core({ at: () => this.at, radius: () => 0.012 + 0.03 * held(), light: () => 0.45 * held() })),
      apart(wake({ trail: () => ({ places: this.trail, newest: this.newest }), width: 0.06, light: () => 1.6 * held() })),
      blooms({ max: 8, list: (t) => (this.burst && t - this.burst.born < 2 ? [{ at: this.burst.at, born: this.burst.born, size: 0.8, life: 1.5, light: 0.55 }] : []) }),
      strings({ max: 5, pairs: () => this.pairs, light: () => this.bond * (1 - this.grip) }),
      frames({ max: 11, points: () => [
        ...tips().map((at) => ({ at, half: [4, 4] as [number, number], light: 0.55 * (1 - this.grip) })),
        ...(this.grip > 0.05 ? [{ at: this.at, half: [40 - 26 * this.grip, 40 - 26 * this.grip] as [number, number], light: this.grip }] : []),
      ].slice(0, 11) }),
    ];
  }

  get step(): Step {
    const d = this.done;
    return this.clock - this.lastSeen > 1.2 ? 'show' : !d.close ? 'close' : !d.open ? 'open' : d.both < 1.5 ? 'both' : null;
  }

  /** The picture covers the screen, like a mirror that size. */
  private half(): [number, number] {
    const s = this.screen(), a = this.mirror.aspect, h = Math.max(s.y, s.x / a);
    return [h * a, h];
  }
  private place = ([x, y]: [number, number]): Vec3 => { const [w, h] = this.half(); return [(x * 2 - 1) * w, (1 - y * 2) * h, 0]; };

  get field(): Field { return this.grip > 0 ? { pull: { at: this.at, amount: 0.985 * this.grip ** 2, swirl: -1.5 } } : {}; }

  explode(at = this.at, charge = 1) {
    this.burst = { at: [...at], born: this.clock };
    this.grip = 0; this.lastFist = -9;
    this.on.burst?.(charge);
  }

  /** `press` is a finger or mouse held on the screen: it works like a fist. */
  update(clock: number, dt: number, press: { x: number; y: number } | null) {
    this.clock = clock;
    this.mirror.look(clock);
    if (this.mirror.present > 0.015) this.lastSeen = clock;
    const back = !this.burst || clock - this.burst.born > RETURN, fists = this.mirror.hands.filter((h) => h.fist && back).map((h) => this.place(h.palm));
    // two fists: stay with the one that has you
    const fist = press ? ([press.x, press.y, 0] as Vec3) : fists.sort((a, b) => Math.hypot(a[0] - this.at[0], a[1] - this.at[1]) - Math.hypot(b[0] - this.at[0], b[1] - this.at[1]))[0];
    if (fist) {
      if (!this.grip) { this.at = fist; this.trail.fill(fist); this.on.gather?.(); }
      this.lastFist = clock;
      const follow = 1 - Math.exp(-dt * 18);
      this.at = this.at.map((v, i) => v + (fist[i] - v) * follow) as Vec3;
    }
    const here = clock - this.lastFist < (press ? 0 : GRACE);
    if (fist || here) this.grip = clamp(this.grip + dt / GATHER, 0, 1);
    else if (this.grip > 0.6) { this.done.open = true; this.explode(); }
    else this.grip = clamp(this.grip - dt / 0.3);
    if (this.grip === 1) this.done.close = true;
    while (this.newest + WAKE_STEP <= clock) { this.newest += WAKE_STEP; this.trail.unshift([...this.at]); this.trail.length = WAKE; }

    const open = this.mirror.hands.filter((h) => !h.fist);
    if (open.length > 1) { this.pairs = open[0].tips.map((p, i) => [this.place(p), this.place(open[1].tips[i])]); if (this.done.open) this.done.both += dt; }
    this.bond = clamp(this.bond + (open.length > 1 ? dt / 0.35 : -dt / 0.5));
  }
}
