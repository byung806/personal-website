/**
 * The 14.3 second piece on /play/light, after "White Figure" by terne: a person in the rain is swept into a comet, which
 * throws threads, weaves a nerve, collapses to a point, bursts, and falls back to the floor as the person.
 *
 * Places are written on a 380 x 415 sheet of the frame (`S`), which is how the reference was measured.
 */
import type { Field, Frame, Layer, Vec3 } from './engine';
import { burst, clamp, comet, core, dice, ease, figure, frames, haze, orb, rays, shell, splash, threads, vortex, type Strand } from './layers';

export const DURATION = 14.3;
const FLOOR = -0.37, MIRROR = { y: FLOOR, light: 0.3 };
/** A place on the measuring sheet, seen from the resting camera. */
const S = (x: number, y: number, z = 0): Vec3 => [(x - 190) / 190, (208 - y) / 190, z];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Smooth path through [time, place] marks. */
function track(marks: [number, Vec3][]) {
  return (t: number): Vec3 => {
    const n = marks.length - 1;
    if (t <= marks[0][0]) return marks[0][1];
    if (t >= marks[n][0]) return marks[n][1];
    let i = 0;
    while (t > marks[i + 1][0]) i++;
    const [t1, p1] = marks[i], [t2, p2] = marks[i + 1], [t0, p0] = marks[Math.max(0, i - 1)], [t3, p3] = marks[Math.min(n, i + 2)];
    const u = (t - t1) / (t2 - t1), d = t2 - t1, h1 = 2 * u ** 3 - 3 * u * u + 1, h2 = u ** 3 - 2 * u * u + u, h3 = -2 * u ** 3 + 3 * u * u, h4 = u ** 3 - u * u;
    return [0, 1, 2].map((x) => h1 * p1[x] + h2 * d * ((p2[x] - p0[x]) / (t2 - t0 || 1)) + h3 * p2[x] + h4 * d * ((p3[x] - p1[x]) / (t3 - t1 || 1))) as Vec3;
  };
}

// ---- the comet and the camera that chases it ----
// where the head sits on screen, and how far the camera has gone by then; their sum is where it is in the world
const headSeen = track([[0.4, S(400, 235)], [0.5, S(180, 235)], [0.6, S(32, 232)], [0.7, S(-60, 200)], [0.8, S(20, 175)], [0.9, S(112, 172)], [1.0, S(180, 176)], [1.1, S(202, 186)], [1.2, S(205, 194)], [1.4, S(195, 222)], [1.6, S(192, 246)], [1.75, S(203, 250)], [1.9, S(232, 235)], [2.0, S(248, 224)], [2.15, S(252, 217)]]);
const chase = track([[0.62, [0, 0, 0]], [0.7, [-0.22, 0.02, 0]], [0.8, [-1.15, 0.12, 0]], [0.9, [-1.7, 0.4, 0]], [1.0, [-1.95, 0.72, 0]], [1.2, [-1.9, 1.25, 0]], [1.4, [-1.45, 1.75, 0]], [1.6, [-0.9, 2.0, 0]], [1.8, [-0.35, 1.95, 0]], [2.0, [0.1, 1.95, 0]], [2.15, [0.25, 2, 0]]]);
const headAt = (t: number) => add(headSeen(t), chase(t));
/** Where the weaving happens, and where the burst does. */
const A: Vec3 = [0.25, 2, 0], B: Vec3 = [0, 1.75, 0];

// ---- the threads ----
const rand = dice(64);
const spread = (n: number) => (rand() + rand() - 1) * n;
const near = (p: Vec3, r: number): Vec3 => [p[0] + spread(r), p[1] + spread(r), p[2] + spread(r * 1.6)];
const at = (...marks: [number, number][]) => marks.map(([x, y]) => S(x, y));
/** `n` strands that share a trunk, then part toward their own tips. */
function bundle(n: number, born: number, dur: number, trunk: Vec3[], tips: Vec3[], o: { stagger?: number; loose?: number; tip?: number; flare?: number; fray?: number } = {}): Strand[] {
  return Array.from({ length: n }, (_, i) => {
    const goal = near(tips[i % tips.length], o.tip ?? 0.1), last = trunk[trunk.length - 1], bow = near(mix(last, goal, 0.5), o.flare ?? 0.1);
    return { points: [...trunk.map((p, j) => near(p, (o.loose ?? 0.03) * (o.fray ? 1 + (o.fray * (trunk.length - 1 - j)) / trunk.length : 1))), bow, goal], born: born + rand() * (o.stagger ?? 0.1), dur: dur * (0.8 + rand() * 0.4) };
  });
}
/** Parallel strands, one after the other, like the teeth of a comb. */
function comb(n: number, born: number, dur: number, from: [Vec3, Vec3], to: [Vec3, Vec3], gap = 0.02): Strand[] {
  return Array.from({ length: n }, (_, i) => {
    const k = n > 1 ? i / (n - 1) : 0, a = mix(from[0], from[1], k), b = mix(to[0], to[1], k);
    return { points: [a, near(mix(a, b, 0.5), 0.03), near(b, 0.03)], born: born + i * gap, dur };
  });
}
/** A strand that sweeps around an oval. */
function sweep(c: Vec3, rx: number, ry: number, a0: number, a1: number, born: number, dur: number): Strand {
  const tilt = spread(0.7), deep = spread(0.9), n = 9;
  return { born, dur, points: Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1), x = Math.cos(a) * rx, y = Math.sin(a) * ry; return near([c[0] + x * Math.cos(tilt) - y * Math.sin(tilt), c[1] + x * Math.sin(tilt) + y * Math.cos(tilt), c[2] + Math.sin(a + deep) * 0.35], 0.05); }) };
}

const calm = 4.62, weave2 = 5.17, end = 8.36;
const leave = (a: number, b: number) => (t: number) => 1 - ease(a, b, t);

const wing: Strand[] = Array.from({ length: 24 }, (_, i) => {
  const left = i % 2 === 0, k = Math.floor(i / 2) / 11, y = left ? 217 - 40 * k : 217 - 3 * k;
  const tip = left ? S(236 - 158 * k, y) : S(258 + 190 * k, y + spread(6));
  return { points: [S(250, 219), near(mix(S(250, 219), tip, 0.5), 0.012), tip], born: 2.08 + rand() * 0.14, dur: 0.4 + 0.3 * k };
});
const cable = bundle(16, 2.86, 0.4, at([84, 262], [122, 232], [168, 196], [230, 188]), at([420, 180], [430, 205], [400, 190]), { loose: 0.05, tip: 0.1, stagger: 0.12 });
const throwOut = [
  ...bundle(17, 3.32, 0.75, at([92, 240], [150, 248], [240, 226]), at([340, 100], [364, 120], [380, 150], [310, 90], [400, 210]), { loose: 0.055, tip: 0.16, flare: 0.12, stagger: 0.16 }),
  ...bundle(17, 3.36, 0.75, at([88, 244], [170, 282], [270, 300]), at([345, 330], [400, 300], [380, 350], [420, 270], [300, 390]), { loose: 0.055, tip: 0.14, flare: 0.1, stagger: 0.16 }),
  ...bundle(9, 3.42, 0.5, at([88, 244], [70, 250]), at([20, 300], [60, 330], [10, 220], [90, 200], [40, 160]), { loose: 0.03, tip: 0.1, flare: 0.14, stagger: 0.25 }),
];
const loops = Array.from({ length: 54 }, () => { const a = rand() * 6.28, way = rand() < 0.5 ? 1 : -1; return sweep(S(195 + spread(130), 215 + spread(110)), 0.35 + rand() * 0.9, 0.3 + rand() * 0.75, a, a + way * (2 + rand() * 2.6), 3.55 + rand() * 0.6, 0.7 + rand() * 0.5); });
const knotted = [
  ...bundle(20, 4.12, 0.42, at([108, 60], [122, 96], [190, 140], [246, 215]), at([268, 268], [285, 262], [275, 285]), { loose: 0.035, tip: 0.06, flare: 0.03, stagger: 0.12 }),
  ...bundle(16, 4.08, 0.42, at([-10, 300], [60, 318], [150, 326], [225, 306]), at([270, 268], [285, 262]), { loose: 0.045, tip: 0.05, flare: 0.03, stagger: 0.12 }),
  ...bundle(16, 4.22, 0.4, at([272, 268]), at([330, 235], [370, 260], [340, 300], [310, 225], [350, 285], [390, 250]), { loose: 0.05, tip: 0.12, flare: 0.14, stagger: 0.25 }),
];
const braid = bundle(5, 3.95, 0.4, at([112, 90], [108, 50]), at([104, -20]), { loose: 0.012, tip: 0.02, flare: 0.012 });
const few = [...comb(4, 4.05, 0.4, [S(90, 150), S(20, 200)], [S(112, 245), S(60, 290)], 0.05), ...comb(4, 4.4, 0.3, [S(262, 180), S(262, 250)], [S(218, 185), S(210, 235)], 0.05)];
/** Lines let go one after another, so they stand open like a fan. */
const fan = (root: Vec3, a: Vec3, b: Vec3, n: number, born: number, bow: Vec3): Strand[] => Array.from({ length: n }, (_, i) => { const k = i / (n - 1), tip = mix(a, b, k), out = 1 + 0.12 * Math.sin(k * 3.1); const end_ = mix(root, tip, out); return { points: [root, add(mix(root, end_, 0.5), bow), end_], born: born + k * 0.18, dur: 0.4 }; });
const fans = [
  ...fan(S(214, 117), S(232, 24), S(286, 46), 22, 4.62, [-0.05, 0, 0]), ...fan(S(214, 117), S(292, 66), S(308, 88), 16, 4.66, [0, 0.05, 0]), ...fan(S(214, 117), S(306, 96), S(300, 126), 16, 4.7, [0, 0.03, 0]),
  ...fan(S(170, 302), S(275, 330), S(240, 400), 20, 4.82, [0.07, 0.03, 0]), ...fan(S(170, 302), S(232, 402), S(165, 392), 16, 4.86, [0.06, 0, 0]),
  ...fan(S(330, 215), S(262, 205), S(272, 160), 16, 4.8, [0, 0.05, 0]), ...fan(S(214, 117), S(128, 178), S(190, 235), 18, 4.6, [0.05, 0.08, 0]),
];
const nerve = [
  ...bundle(26, 5.18, 0.6, at([122, 200], [146, 210], [205, 214], [255, 250]), at([300, 312], [330, 290], [285, 330], [345, 318]), { loose: 0.085, tip: 0.13, flare: 0.05, stagger: 0.1 }),
  ...bundle(16, 5.32, 0.6, at([118, 206], [180, 206], [240, 208]), at([300, 172], [330, 190], [310, 215], [270, 150]), { loose: 0.05, tip: 0.13, flare: 0.06, stagger: 0.12 }),
  ...bundle(14, 5.38, 0.6, at([124, 204], [70, 206], [46, 180], [42, 135]), at([20, 80], [60, 70], [100, 90], [90, 120], [120, 128]), { loose: 0.045, tip: 0.1, flare: 0.05, stagger: 0.12 }),
  ...bundle(12, 5.36, 0.55, at([124, 206], [62, 214], [30, 250]), at([-8, 330], [20, 380], [70, 350], [-20, 290]), { loose: 0.04, tip: 0.1, flare: 0.05, stagger: 0.12 }),
];
const network = [
  ...comb(9, 5.95, 0.42, [S(262, 262), S(320, 300)], [S(180, 392), S(318, 405)], 0.022), ...comb(9, 6.0, 0.42, [S(300, 250), S(340, 290)], [S(372, 190), S(392, 322)], 0.022),
  ...bundle(10, 6.0, 0.5, at([240, 200]), at([300, 60], [340, 90], [365, 140], [390, 170], [275, 100]), { tip: 0.08, flare: 0.14, stagger: 0.25 }),
  ...comb(9, 6.32, 0.4, [S(-12, 330), S(70, 420)], [S(100, 236), S(178, 372)], 0.03),
  ...bundle(9, 5.95, 0.55, at([30, 90], [80, 90]), at([150, 110], [170, 120], [130, 60], [190, 60], [110, 20]), { tip: 0.1, flare: 0.1, stagger: 0.3 }),
  ...comb(9, 6.6, 0.35, [S(168, 150), S(238, 120)], [S(166, 62), S(232, 6)], 0.025), ...comb(8, 6.92, 0.35, [S(250, 330), S(372, 420)], [S(262, 236), S(378, 300)], 0.03),
  ...comb(8, 7.12, 0.3, [S(210, 180), S(300, 150)], [S(226, 122), S(312, 78)], 0.03),
  ...Array.from({ length: 52 }, () => { const a = rand() * 6.28, way = rand() < 0.5 ? 1 : -1; return sweep(S(190 + spread(140), 210 + spread(120)), 0.4 + rand() * 0.95, 0.4 + rand() * 0.8, a, a + way * (1.4 + rand() * 2.2), 6.1 + rand() * 1.2, 0.6 + rand() * 0.5); }),
];
const neuron = [
  ...bundle(26, 7.5, 0.5, at([60, -70], [112, 30], [150, 82], [182, 108], [206, 150]), at([190, 208], [182, 226]), { loose: 0.06, tip: 0.05, flare: 0.04, stagger: 0.16, fray: 3 }),
  ...bundle(24, 7.42, 0.5, at([520, 215], [420, 196], [320, 180], [250, 180], [212, 190]), at([190, 208], [185, 224]), { loose: 0.05, tip: 0.05, flare: 0.03, stagger: 0.16, fray: 3 }),
  ...bundle(26, 7.46, 0.5, at([-140, 215], [-40, 252], [40, 264], [110, 258], [160, 244]), at([188, 218], [184, 206]), { loose: 0.045, tip: 0.05, flare: 0.03, stagger: 0.16, fray: 3 }),
  ...bundle(22, 7.52, 0.46, at([470, 470], [390, 372], [318, 318], [256, 278], [215, 250]), at([190, 222], [182, 212]), { loose: 0.05, tip: 0.05, flare: 0.03, stagger: 0.16, fray: 3 }),
];

// ---- the seed: how it hangs in front of the camera, and the drop that falls out of it ----
const wander = (t: number): Vec3 => [0.1 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 5.1), 0.09 * Math.sin(t * 2.9 + 1) + 0.04 * Math.sin(t * 6.1), 0];
const hush: Vec3 = [0.01, -0.02, 0];
const lift = track([[11.3, B], [11.5, [0, 1.25, 0]], [11.7, [0, 0.72, 0]], [11.9, [0, 0.25, 0]], [12.05, [0, 0.06, 0]], [12.2, [0, 0, 0]]]);
const coreSeen = track([[8.7, S(190, 212)], [9.0, S(188, 205)], [10, S(200, 222)], [10.5, S(202, 226)], [11.0, S(186, 222)], [11.5, S(188, 165)], [11.7, S(186, 168)], [11.9, S(190, 166)], [12.0, S(192, 187)], [12.1, S(191, 215)], [12.2, S(190, 238)], [12.27, S(189, 278)]]);
const coreAt = (t: number) => add(coreSeen(t), t < 11.3 ? B : lift(t));
const seedAt = (t: number): Vec3 => { const w = 1 - ease(11.3, 11.6, t), up = ease(11.5, 11.95, t); return add(coreAt(t), [wander(t)[0] * w * 0.5, wander(t)[1] * w * 0.5 + 0.04 * w + ease(11.35, 11.7, t) * 0.14 + up * 0.16, 0]); };
const hit = 12.26, burstAt = add(B, hush);

function shake(t: number): Vec3 {
  const k = 0.012 + 0.03 * ease(3.2, 4, t) * (1 - ease(8.0, 8.35, t)) + 0.035 * ease(8.75, 8.85, t) * (1 - ease(9.2, 11.2, t));
  return [Math.sin(t * 4.3) * k + Math.sin(t * 9.1 + 1) * k * 0.4, Math.cos(t * 3.7) * k + Math.sin(t * 8.3) * k * 0.4, 0];
}
function look(t: number) {
  const center = t < 2.15 ? chase(t) : t < 8.55 ? A : t < 11.3 ? B : lift(t), quiet = t < 0.55 || t > 11.9;
  const s = quiet ? [0, 0, 0] : shake(t), sway = quiet ? 0 : 0.16 * Math.sin((t - 2) * 0.9) * ease(2, 3, t) * (1 - ease(10.8, 11.8, t));
  const target: Vec3 = [center[0] + s[0], center[1] + s[1], 0];
  return { at: target, eye: [target[0] + Math.sin(sway) * 4, target[1] + 0.03, Math.cos(sway) * 4] as Vec3, roll: quiet ? 0 : 0.05 * Math.sin(t * 1.3) * ease(2, 3, t) * (1 - ease(10.8, 11.8, t)) };
}

/** Builds the piece. `frame(t, clock)` is everything `White.render` needs. */
export function figureScene() {
  const feet = add(S(188, 0), [0, 0, 0]); feet[1] = FLOOR;
  const chest: Vec3 = [feet[0], FLOOR + 0.17, 0];
  const strands = (list: Strand[]) => list;
  const O = () => A;
  const layers: Layer[] = [
    // rain, floor and person: the first and last seconds
    haze({ to: 0.95, count: 16000, at: chest, radius: [0.8, 0.75, 0.8], wind: [0.1, -1.05, 0], light: leave(0.75, 0.95), floor: FLOOR }),
    haze({ from: 11.35, count: 16000, at: (t) => add([0, lift(t)[1] * 0.3, 0], chest), radius: [0.85, 0.85, 0.8], wind: [0.1, -1.05, 0], light: (t) => ease(11.4, 12.1, t) * (1 + 1.6 * ease(11.9, 12.2, t) * (1 - ease(12.6, 13.6, t))), floor: FLOOR }),
    haze({ to: 0.9, count: 6000, at: [feet[0], FLOOR, 0.6], radius: [1.3, 0.1, 2.2], light: 0.3, flat: true }),
    haze({ from: 11.6, count: 6000, at: [feet[0], FLOOR, 0.6], radius: [1.3, 0.1, 2.2], light: (t) => 0.3 * ease(11.6, 12.2, t), flat: true }),
    figure({ to: 0.78, feet, height: 0.36, light: (t) => (0.15 + 0.95 * ease(0.48, 0.56, t)) * leave(0.66, 0.78)(t), blow: (t) => Math.max(0, t - 0.47), mirror: MIRROR }),
    figure({ from: 12.25, feet, height: 0.36, light: (t) => 0.15 * ease(12.25, 12.6, t) * (1 + 0.9 * (1 - ease(12.5, 13.1, t))), form: (t) => 0.25 + 0.75 * ease(12.2, 12.62, t), mirror: MIRROR }),
    frames({ max: 1, points: (t) => (t < 0.45 || t > 12.6 ? [{ at: [feet[0], FLOOR + 0.175, 0], half: [62, 95], light: t < 1 ? 0.42 : 0.42 * ease(12.6, 12.8, t) }] : []) }),
    // the comet
    comet({ from: 0.4, to: 3.3, until: 2.15, path: headAt, count: 42000, life: 1.15, width: [0.05, 0.115], light: (t) => (1.05 + 0.5 * (1 - ease(0.75, 1.0, t))) * leave(2.6, 3.2)(t), knot: 0.15, spray: 0.9, mirror: { y: FLOOR, light: 0.08 } }),
    comet({ from: 0.36, to: 0.95, until: 0.53, path: headAt, count: 40000, life: 0.6, width: [0.09, 0.13], light: (t) => 2.2 * leave(0.62, 0.9)(t), knot: 0.02, spray: 1.6, mirror: { y: FLOOR, light: 0.1 } }),
    haze({ from: 0.6, to: 3.4, count: 9000, at: (t) => add(t < 2.15 ? chase(t) : A, [0.05, -0.05, 0]), radius: [1.1, 1, 0.8], wind: [0.2, 0.3, 0], light: (t) => 0.7 * ease(0.6, 0.9, t) * leave(2.9, 3.4)(t) }),
    frames({ from: 0.56, to: 5.4, max: 1, points: (t) => { const p = t < 2.15 ? headAt(t) : add(A, track([[2.15, S(252, 217)], [2.5, S(230, 194)], [2.8, S(180, 204)], [2.9, S(155, 218)], [3.1, S(130, 254)], [3.4, S(94, 218)], [3.7, S(146, 188)], [3.9, S(188, 189)], [4.1, S(224, 195)], [4.3, S(262, 236)], [4.8, S(158, 240)], [5.0, S(118, 220)], [5.4, S(148, 190)]])(t)); return [{ at: p }]; } }),
    core({ from: 0.56, to: 4.9, at: (t) => (t < 2.15 ? headAt(t) : add(A, track([[2.15, S(252, 217)], [2.5, S(230, 194)], [2.8, S(180, 204)], [2.9, S(155, 218)], [3.1, S(130, 254)], [3.4, S(94, 218)], [3.7, S(146, 188)], [3.9, S(188, 189)], [4.1, S(224, 195)], [4.3, S(262, 236)], [4.8, S(158, 240)]])(t))), radius: 0.008, light: 0.07 }),
    // sparks and the first bubble
    ...threads({ to: 3.95, origin: O, strands: strands(wing), radius: 0.045, turns: 8, ply: 3, hot: 1.3, dim: 0.22, heat: 0.13, fade: 2.2, drift: 0.05, light: leave(3.3, 3.9) }),
    ...threads({ to: 4.6, origin: O, strands: cable, radius: 0.036, turns: 9, ply: 3, hot: 0.5, dim: 0.24, fade: 1.4, drift: 0.05, heads: false, light: leave(3.9, 4.5) }),
    shell({ born: 2.93, to: 4.7, at: (t) => add(A, mix(S(168, 212), S(206, 198), ease(2.95, 3.4, t))), radius: (t) => 0.6 * (1 - Math.exp(-(t - 2.93) * 7.5)) + 0.12 * ease(3.4, 4.2, t), count: 70000, light: (t) => 0.34 * leave(3.4, 4.6)(t), wobble: (t) => 0.05 + 0.24 * ease(3.3, 4.1, t), axis: [0.3, 0.2, 0], spin: 0.9 }),
    // the first weave
    ...threads({ to: 5.7, origin: O, strands: throwOut, radius: 0.024, turns: 7, ply: 3, hot: 1.1, dim: 0.26, heat: 0.17, fade: 2.4, drift: 0.07, light: leave(4.7, 5.5) }),
    ...threads({ to: 5.7, origin: O, strands: loops, radius: 0.02, turns: 6, hot: 1.3, dim: 0.3, heat: 0.16, fade: 3.2, drift: 0.16, light: leave(4.7, 5.6) }),
    ...threads({ to: 5.8, origin: O, strands: knotted, radius: 0.024, turns: 5, ply: 3, hot: 0.8, dim: 0.38, heat: 0.12, fade: 2.6, drift: 0.05, light: leave(4.9, 5.7) }),
    ...threads({ to: 5.7, origin: O, strands: [...braid, ...few], radius: 0.026, turns: 8, hot: 1.6, dim: 0.5, heat: 0.12, fade: 2.4, drift: 0.03, light: leave(4.9, 5.6) }),
    shell({ born: 3.92, to: 5.0, at: add(A, S(156, 180)), radius: (t) => 0.31 * (1 - Math.exp(-(t - 3.92) * 9)), count: 42000, light: (t) => 0.55 * leave(4.35, 4.9)(t), wobble: (t) => 0.1 + 0.35 * ease(4.2, 4.9, t), axis: [1.1, 0.3, 0], spin: 1.4, fill: 0.5 }),
    // calm
    haze({ from: 4.3, to: 5.9, count: 20000, at: add(A, S(190, 215)), radius: [0.75, 0.7, 0.4], wind: [0.32, -0.2, 0], light: (t) => 2.6 * ease(4.35, 4.8, t) * leave(5.2, 5.8)(t), size: 0.95 }),
    haze({ from: 4.5, to: 5.7, count: 14000, at: (t) => add(A, S(215 + 60 * ease(4.5, 5.2, t), 262)), radius: [0.32, 0.2, 0.3], wind: [0.5, -0.1, 0], light: (t) => 4.5 * ease(4.5, 4.8, t) * leave(5.1, 5.6)(t) }),
    ...threads({ to: 6, origin: O, strands: fans, radius: 0, ply: 1, hot: 0.05, dim: 0.2, heat: 0.25, fade: 1.6, drift: 0.04, heads: false, light: leave(5.25, 5.9) }),
    // the second weave
    shell({ born: 5.2, to: 6.4, at: (t) => add(A, mix(S(288, 284), S(252, 298), ease(5.3, 6.1, t))), radius: (t) => 0.86 * (1 - Math.exp(-(t - 5.2) * 5)), count: 80000, light: (t) => 0.4 * leave(5.95, 6.35)(t), wobble: (t) => 0.05 + 0.1 * ease(5.8, 6.3, t), axis: [0.25, -0.2, 0], spin: 1.3, fill: 0.3 }),
    ...threads({ to: end, origin: O, strands: nerve, radius: 0.032, turns: 6, ply: 4, hot: 0.8, dim: 0.4, heat: 0.24, fade: 1.6, drift: 0.05, light: leave(7.2, 8.1) }),
    ...threads({ to: end, origin: O, strands: network, radius: 0.026, turns: 6.5, hot: 1.4, dim: 0.4, heat: 0.15, fade: 1.9, drift: 0.06, light: leave(8.02, 8.18) }),
    haze({ from: 6.0, to: end, count: 36000, at: add(A, S(190, 220)), radius: [1, 0.95, 0.4], wind: [-0.1, 0.3, 0], light: (t) => 1.9 * ease(6.1, 6.7, t), size: 0.95 }),
    shell({ born: 6.75, to: 7.9, at: add(A, S(142, 236)), radius: (t) => 0.27 * (1 - Math.exp(-(t - 6.75) * 6)), count: 42000, light: (t) => 0.6 * leave(7.35, 7.85)(t), wobble: 0.1, petals: 1.1, spin: 0.4, fill: 0.55 }),
    shell({ born: 6.85, to: 7.8, at: add(A, S(262, 212)), radius: (t) => 0.6 * (1 - Math.exp(-(t - 6.85) * 6)), count: 50000, light: (t) => 0.42 * leave(7.3, 7.75)(t), wobble: 0.08, axis: [0.9, 0.8, 0], spin: 0.7 }),
    shell({ born: 7.36, to: end, at: (t) => add(A, mix(S(240, 208), S(262, 190), ease(7.4, 7.8, t))), radius: (t) => 0.39 * (1 - Math.exp(-(t - 7.36) * 9)), count: 48000, light: (t) => 0.5 * leave(7.95, 8.2)(t), wobble: 0.03, axis: [0.2, 0.3, 0], spin: 1 }),
    ...threads({ to: end, origin: O, strands: neuron, radius: 0.02, turns: 4, ply: 3, hot: 0.7, dim: 0.34, heat: 0.22, fade: 3, drift: 0.07, heads: false, fadeIn: true, light: (t) => (1 + 0.5 * ease(7.8, 8.05, t)) * leave(8.06, 8.22)(t) }),
    core({ from: 7.6, to: 8.3, at: add(A, S(184, 218)), radius: (t) => 0.1 + 0.05 * ease(7.6, 8, t), light: (t) => 0.1 * ease(7.6, 8.0, t) * leave(8.12, 8.28)(t) }),
    // swallowed
    vortex({ from: 7.86, to: 8.36, at: add(A, hush), radius: 1.35, count: 70000, light: (t) => 1.1 * ease(7.86, 8.2, t), turns: 0.5 }),
    core({ from: 8.22, to: 8.45, at: add(A, hush), radius: (t) => 0.012 + 0.13 * (1 - ease(8.27, 8.4, t)), light: (t) => 0.28 * ease(8.2, 8.3, t) }),
    haze({ from: 8.25, to: 8.55, count: 9000, at: A, radius: [0.8, 0.75, 0.5], wind: [0.12, -0.12, 0], light: (t) => 0.5 * ease(8.25, 8.4, t) }),
    haze({ from: 8.55, to: 9.1, count: 9000, at: B, radius: [0.8, 0.75, 0.5], wind: [0.12, -0.12, 0], light: leave(8.85, 9.1) }),
    core({ from: 8.4, to: 8.8, at: (t) => add(t < 8.55 ? A : B, hush), radius: 0.012, light: 0.4 }),
    frames({ from: 8.38, to: 8.72, max: 1, points: (t) => [{ at: add(t < 8.55 ? A : B, hush) }] }),
    // the burst and the seed inside it
    burst({ born: 8.77, at: burstAt, light: (t) => 0.85 + 0.5 * leave(8.9, 9.2)(t), rays: 340, count: 100000, speed: 3.5, lasts: 2, tail: 0.16 }),
    core({ from: 8.77, to: 9.6, at: burstAt, radius: (t) => 0.1 + 0.18 * ease(8.77, 9.1, t), light: (t) => 0.24 * leave(8.85, 9.35)(t) }),
    haze({ from: 9.0, to: 10.6, count: 12000, at: B, radius: [1.2, 1.1, 0.8], wind: [0, -0.5, 0], light: (t) => 1.6 * ease(9.0, 9.4, t) * leave(9.8, 10.6)(t) }),
    burst({ born: 8.79, at: burstAt, light: (t) => 0.5 * ease(8.9, 9.2, t), rays: 5000, count: 26000, speed: 3.1, tail: 0.1, lasts: 1.5 }),
    orb({ from: 9.05, to: 12.16, at: seedAt, core: coreAt, radius: (t) => (0.3 + 0.12 * ease(9.05, 9.9, t) + 0.09 * ease(11.4, 11.75, t)) * (1 + 0.05 * Math.sin(t * 5.3)), light: (t) => 0.4 * ease(9.05, 9.35, t) * (1 + 0.3 * ease(11.7, 11.9, t)) * (1 - ease(12.02, 12.15, t)), melt: (t) => ease(11.66, 12.12, t) ** 1.2, tilt: (t) => [0.3 * Math.sin(t * 2.1), 0.35 * Math.sin(t * 1.7 + 1), t * 0.4], squash: (t) => [1 + 0.05 * Math.sin(t * 6.3), 1 + 0.06 * Math.sin(t * 5.1 + 2), 1] }),
    core({ from: 9.3, to: hit, at: coreAt, radius: (t) => 0.014 + 0.016 * ease(11.7, 12.1, t), light: (t) => 0.5 * ease(9.3, 9.8, t) + 0.5 * ease(11.7, 12, t), mirror: MIRROR }),
    rays({ from: 10.3, to: 11.7, at: coreAt, reach: 0.95, light: 0.05, beams: (t) => [0, 1, 2, 3].map((k) => { const beat = Math.floor(t * 3.4 + k * 0.4), r = dice(beat * 31 + k * 977), phase = (t * 3.4 + k * 0.4) % 1; return [r() * 6.283 + phase * 0.25, 0.12 + r() * 0.22, r() < 0.6 ? Math.sin(phase * Math.PI) ** 2 : 0]; }) }),
    // home
    splash({ born: hit, at: [feet[0], FLOOR, 0], radius: 0.95, light: 0.95, mirror: { y: FLOOR, light: 0.1 } }),
    haze({ from: hit, to: 13.6, count: 16000, at: (t) => [feet[0], FLOOR + 0.2, 0], radius: [0.75, 0.72, 0.5], wind: [0.05, -0.35, 0], light: (t) => 3.6 * ease(hit, 12.36, t) * leave(12.45, 13.5)(t), floor: FLOOR, mirror: { y: FLOOR, light: 0.3 } }),
  ];
  const field = (t: number): Field => {
    const k = clamp((t - 8.05) / 0.31);
    return t < 8.5 && k > 0 ? { pull: { at: add(A, hush), amount: k ** 2.6 * 0.98, swirl: -1.6 } } : {};
  };
  return {
    duration: DURATION, layers,
    /** `t` may be any time; it wraps. `clock` keeps running, so the rain doesn't jump when the piece starts over. */
    frame(time: number, clock = time): Frame {
      const t = ((time % DURATION) + DURATION) % DURATION, before = t - 1 / 36;
      const jump = before < 0 || (before < 8.55 && t >= 8.55) || t < 0.55;
      return { camera: look(t), before: look(jump ? t : before), field: field(t), clock, layers };
    },
  };
}
