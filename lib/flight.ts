import { useSyncExternalStore } from 'react';

import type { Drops } from '@/components/drops/engine';

/**
 * A project's painting and its picture on their way between two pages (drawn by components/flight.tsx, which stays
 * mounted across the navigation). `out` goes to the project's page; `back` goes home into its droplet.
 */
export type Flight = {
  id: string;
  way: 'out' | 'back';
  /** The droplets' canvas, when they are what the painting comes out of. */
  water?: { drops: Drops; index: number };
  /** Out: where the painting starts, in the viewport. */
  from?: { x: number; y: number; width: number; height: number; radius: number };
  /** The droplet the picture comes out of, or goes into. */
  drop?: { x: number; y: number; r: number };
  /** Back: how far the project's page was scrolled. */
  scroll?: number;
};

export type Pose = { x: number; y: number; width: number; height: number; angle: number; border: number };

export const EASE = [0.55, 0, 0.1, 1] as const;
export const OUT_MS = 900;
export const BACK_MS = 760;

let flight: Flight | null = null;
let waiting: (() => void)[] = [];
let lastOpened: { id: string; scroll: number; at: number } | null = null;
const listeners = new Set<() => void>();

export function setFlight(next: Flight | null) {
  if (flight?.water && flight.water !== next?.water) {
    flight.water.drops.stop();
    flight.water.drops.canvas.remove();
  }
  flight = next;
  if (!next) waiting.splice(0).forEach((f) => f());
  listeners.forEach((f) => f());
}
export const getFlight = () => flight;
export const useFlight = () =>
  useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getFlight, () => null);

/** Runs `f` once nothing is flying; returns a way to call it off. */
export function afterFlight(f: () => void) {
  if (!flight) f();
  else waiting.push(f);
  return () => { waiting = waiting.filter((g) => g !== f); };
}

/** The project whose page was open last, once: going home puts it back in its droplet. */
export function takeLastOpened() {
  const last = lastOpened;
  lastOpened = null;
  return last && performance.now() - last.at < 1500 ? last : null; // it was longer ago: came by another page
}
export function rememberOpened(id: string, scroll: number) {
  lastOpened = { id, scroll, at: performance.now() };
}

/** cubic-bezier(...EASE) as a function, so the canvas and the page's own animations move together. */
export function ease(t: number) {
  if (t <= 0 || t >= 1) return Math.min(1, Math.max(0, t));
  const [a, b, c, d] = EASE;
  const curve = (u: number, p: number, q: number) => 3 * (1 - u) * (1 - u) * u * p + 3 * (1 - u) * u * u * q + u * u * u;
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (curve(mid, a, c) < t) lo = mid; else hi = mid;
  }
  return curve(lo, b, d);
}
