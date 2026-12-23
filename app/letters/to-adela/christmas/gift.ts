/**
 * The wrapping on the present: a satin ribbon that unties when a tail is pulled, and paper that tears
 * wherever it is dragged, folding over to show its white back. Drawn on a canvas laid over the print, and only while something is moving.
 */

export type Phase = 'tied' | 'wrapped' | 'open';
export type Gift = { resize(): void; advance(): void; /** Wraps the box up again, then calls `done`. */ close(done: () => void): void; destroy(): void };

type Pt = { x: number; y: number };
type Node = Pt & { px: number; py: number; home: Pt };
type Rope = { nodes: Node[]; seg: number };
/** One rip in the paper. The torn piece folds back over the line through `front`, so it reaches as far past it as it is long. */
type Tear = {
  finger: Pt; front: Pt; n: Pt; length: number; seed: number;
  left: Pt; right: Pt; piece: HTMLCanvasElement; back: HTMLCanvasElement;
  loose: boolean; x: number; y: number; vx: number; vy: number; a: number; va: number; alpha: number; mid: Pt;
};
type Sheet = { image: HTMLCanvasElement; x: number; y: number; vx: number; vy: number; a: number; va: number; alpha: number };
type Scrap = Pt & { vx: number; vy: number; a: number; va: number; r: number; pink: boolean; shape: number[] };

const STEP = 3;
const GRID = { w: 24, h: 31 };
/** Once this little of the paper is left, the rest drops off by itself. */
const ENOUGH = 0.42;
const KNOT_Y = 0.41;
const RIBBON = { dark: [58, 33, 24], mid: [112, 69, 51], light: [186, 137, 112] };

/** Where the present sits on a screen of this size. */
export function giftRect(vw: number, vh: number) {
  const w = Math.round(Math.min(vw * 0.78, 390, (vh * 0.7) / 1.3));
  const h = Math.round(w * 1.3);
  return { x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2 - vh * 0.035), w, h };
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const swift = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

export function createGift(canvas: HTMLCanvasElement, opts: { font: string; onPhase(p: Phase): void; onReady(): void }): Gift {
  const ctx = canvas.getContext('2d')!;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, X = 0, Y = 0, vw = 0, vh = 0, dpr = 1;
  let paper: HTMLCanvasElement | null = null;
  let dino: HTMLImageElement | null = null;
  let loaded = false, dead = false;

  let phase: Phase = 'tied';
  let sheet: HTMLCanvasElement | null = null; // what is left of the paper
  let covered: boolean[] = [];
  let tears: Tear[] = [];
  let sheets: Sheet[] = [];
  let demo: { tear: Tear; from: Pt; to: Pt; t: number } | null = null;
  let scraps: Scrap[] = [];

  let knot: Node;
  let tails: Rope[] = [];
  let arms: Rope[] = [];
  let ribbonGone = false;
  let pull = 0; // how far the bow is undone, 0..1
  let side = 1; // which tail is being pulled
  let grip: { offset: Pt; at: Pt } | null = null;
  let auto = 0; // seconds into being untied by a tap
  let tag = { a: -0.16, v: 0 };
  let closing: number | null = null; // seconds into being wrapped up again
  let closed = () => {};

  let pointer: { id: number; start: Pt; at: Pt; t: number; v: Pt; tear: Tear | null; moved: boolean } | null = null;
  let raf = 0, last = 0, still = 0;
  let nudge: ReturnType<typeof setTimeout>;

  // ── Setup ──

  const node = (x: number, y: number): Node => ({ x, y, px: x, py: y, home: { x, y } });

  function tie() {
    knot = node(X + W / 2, Y + H * KNOT_Y);
    const rope = (n: number, at: (t: number) => Pt): Rope => {
      const nodes = [knot];
      for (let i = 1; i <= n; i++) {
        const p = at(i / n);
        nodes.push(node(p.x, p.y));
      }
      return { nodes, seg: nodes.slice(1).reduce((s, p, i) => s + dist(p, nodes[i]), 0) / n };
    };
    const tail = (dx: number, dy: number, bend: number) =>
      rope(14, (t) => ({ x: knot.x + W * (dx * t + bend * Math.sin(t * Math.PI)), y: knot.y + W * dy * (0.35 * t + 0.65 * t ** 1.35) }));
    tails = [tail(-0.27, 0.5, -0.03), tail(0.17, 0.56, 0.035)];
    const arm = (x: number, y: number) => rope(12, (t) => ({ x: knot.x + (x - knot.x) * t, y: knot.y + (y - knot.y) * t }));
    arms = [arm(knot.x, Y), arm(knot.x, Y + H), arm(X, knot.y), arm(X + W, knot.y)];
    ribbonGone = false;
    pull = 0;
    grip = null;
    auto = 0;
    tag = { a: -0.16, v: 0 };
  }

  const layer = () => {
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    c.getContext('2d')!.scale(dpr, dpr);
    return c;
  };

  function wrap() {
    sheet = layer();
    if (paper) sheet.getContext('2d')!.drawImage(paper, 0, 0, W, H);
    covered = Array(GRID.w * GRID.h).fill(true);
    tears = [];
    sheets = [];
    scraps = [];
    demo = null;
  }

  /** The printed paper: his dinosaur in a santa hat on pink. */
  function print() {
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    g.fillStyle = '#f3b6c0';
    g.fillRect(0, 0, W, H);

    const size = W * 0.25;
    const stamp = document.createElement('canvas');
    stamp.width = Math.ceil(size * dpr);
    stamp.height = Math.ceil(size * 0.647 * dpr);
    const s = stamp.getContext('2d', { willReadFrequently: true })!;
    if (dino) {
      s.imageSmoothingQuality = 'high';
      s.drawImage(dino, 0, 0, stamp.width, stamp.height);
      const px = s.getImageData(0, 0, stamp.width, stamp.height);
      for (let i = 0; i < px.data.length; i += 4) {
        const green = clamp(px.data[i + 1] / 255);
        px.data[i] = 98 + (255 - 98) * green;
        px.data[i + 1] = 55 + (240 - 55) * green;
        px.data[i + 2] = 40 + (230 - 40) * green;
      }
      s.putImageData(px, 0, 0);
    }
    const rows = 6, cols = 4;
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const x = (k + (r % 2 ? 0.5 : 0) + 0.1) * (W / 3.2);
        const y = (r + 0.42) * (H / 5.6);
        g.save();
        g.translate(x, y);
        g.rotate(((r * 7 + k * 5) % 5 - 2) * 0.09);
        if ((r + k) % 2) g.scale(-1, 1);
        g.drawImage(stamp, -size / 2, -size * 0.32, size, size * 0.647);
        // The hat, sat on the back of the head
        g.translate(-size * 0.385, -size * 0.262);
        g.rotate(-0.12);
        const u = size * 0.05;
        g.fillStyle = '#c62f3b';
        g.beginPath();
        g.moveTo(-1.5 * u, 0);
        g.quadraticCurveTo(-0.6 * u, -2.6 * u, 1.9 * u, -2.7 * u);
        g.quadraticCurveTo(1.2 * u, -1.5 * u, 1.6 * u, 0);
        g.fill();
        g.fillStyle = '#fffaf5';
        g.beginPath();
        g.roundRect(-1.9 * u, -0.45 * u, 3.9 * u, 0.95 * u, 0.5 * u);
        g.arc(2.1 * u, -2.6 * u, 0.62 * u, 0, 7);
        g.fill();
        g.restore();
        // A small snowflake in each gap
        g.save();
        g.translate(x + W / 6.4, y + size * 0.06);
        g.rotate((r + k) * 0.7);
        g.strokeStyle = '#fff3ee';
        g.lineWidth = Math.max(1.2, W * 0.0055);
        g.lineCap = 'round';
        const f = W * 0.022;
        for (let a = 0; a < 3; a++) {
          g.rotate(Math.PI / 3);
          g.beginPath();
          g.moveTo(-f, 0);
          g.lineTo(f, 0);
          g.stroke();
        }
        g.restore();
      }
    }

    // Creases and folded ends
    const rnd = seeded(77);
    for (let i = 0; i < 16; i++) {
      const x = rnd() * W, y = rnd() * H, a = rnd() * 6.3, l = W * (0.1 + rnd() * 0.28);
      const nx = Math.cos(a + Math.PI / 2) * 16, ny = Math.sin(a + Math.PI / 2) * 16;
      const shade = g.createLinearGradient(x, y, x + nx, y + ny);
      const light = rnd() > 0.45;
      shade.addColorStop(0, light ? 'rgba(255,255,255,0.13)' : 'rgba(110,40,45,0.07)');
      shade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = shade;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.lineTo(x + Math.cos(a) * l * 0.5 + nx, y + Math.sin(a) * l * 0.5 + ny);
      g.fill();
    }
    const edge = (x0: number, y0: number, x1: number, y1: number, color: string) => {
      const e = g.createLinearGradient(x0, y0, x1, y1);
      e.addColorStop(0, color);
      e.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = e;
      g.fillRect(0, 0, W, H);
    };
    edge(0, 0, 0, H * 0.018, 'rgba(255,255,255,0.6)');
    edge(0, 0, W * 0.02, 0, 'rgba(255,255,255,0.4)');
    edge(W, 0, W * 0.965, 0, 'rgba(110,40,45,0.3)');
    edge(0, H, 0, H * 0.972, 'rgba(110,40,45,0.38)');
    const sheen = g.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(120,45,50,0.13)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, W, H);
    paper = c;
  }

  // ── Motion ──

  function setPhase(p: Phase) {
    phase = p;
    clearTimeout(nudge);
    opts.onPhase(p);
  }

  function verlet(dt: number, loose: boolean) {
    const ropes = loose ? [...tails, ...arms] : tails;
    const held = grip ? tails[side > 0 ? 1 : 0] : null;
    const seen = new Set<Node>();
    for (const rope of ropes) {
      for (const p of rope.nodes) {
        if (seen.has(p) || (p === knot && !loose)) continue;
        seen.add(p);
        const vx = (p.x - p.px) * (loose ? 0.996 : 0.93), vy = (p.y - p.py) * (loose ? 0.996 : 0.93);
        p.px = p.x;
        p.py = p.y;
        p.x += vx;
        p.y += vy + (loose ? 2600 : 0) * dt * dt;
        if (!loose && rope !== held) {
          p.x += (p.home.x - p.x) * 0.05;
          p.y += (p.home.y - p.y) * 0.05;
        }
      }
    }
    for (let k = 0; k < 14; k++) {
      for (const rope of ropes) {
        const seg = rope === held && !loose ? rope.seg * (1 + pull) : rope.seg;
        if (rope === held && grip) Object.assign(rope.nodes[rope.nodes.length - 1], grip.at);
        for (let i = 1; i < rope.nodes.length; i++) {
          const a = rope.nodes[i - 1], b = rope.nodes[i];
          const d = dist(a, b) || 0.001;
          const e = (d - seg) / d;
          const fixA = a === knot && !loose;
          const s = fixA ? 1 : 0.5;
          b.x -= (b.x - a.x) * e * s;
          b.y -= (b.y - a.y) * e * s;
          if (!fixA) {
            a.x += (b.x - a.x) * e * 0.5;
            a.y += (b.y - a.y) * e * 0.5;
          }
        }
        if (rope === held && grip) Object.assign(rope.nodes[rope.nodes.length - 1], grip.at);
      }
    }
  }

  function untied() {
    if (phase !== 'tied') return;
    if (auto) grip = null;
    auto = 0;
    if (calm) {
      ribbonGone = true;
      grip = null;
    } else {
      // The ends slip out from behind the box, so nothing starts from a dead stop
      arms.forEach((arm, i) => arm.nodes.forEach((p, k) => {
        p.px = p.x + (i === 2 ? -1 : i === 3 ? 1 : 0) * k * 0.05;
        p.py = p.y;
      }));
    }
    setPhase('wrapped');
  }

  function wrapped() {
    closing = null;
    tag.v = 1.5;
    setPhase('tied');
    closed();
    invite(4000);
  }

  // ── Tearing ──

  const cell = (i: number) => ({ x: (((i % GRID.w) + 0.5) / GRID.w) * W, y: ((Math.floor(i / GRID.w) + 0.5) / GRID.h) * H });

  function isPaper(p: Pt) {
    if (p.x < 0 || p.x >= W || p.y < 0 || p.y >= H) return false;
    return covered[Math.floor((p.y / H) * GRID.h) * GRID.w + Math.floor((p.x / W) * GRID.w)];
  }

  function startTear(p: Pt): Tear {
    const t: Tear = {
      finger: p, front: p, n: { x: 0, y: 0 }, length: 0, seed: Math.random() * 100, left: p, right: p, piece: layer(), back: layer(),
      loose: false, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, alpha: 1, mid: p,
    };
    tears.push(t);
    return t;
  }

  /** Moves the tear on by one step, taking that sliver of paper out of the sheet and into the torn piece. */
  function advanceTear(t: Tear, taper = 1) {
    const at = (t.length += STEP);
    t.front = { x: t.front.x + t.n.x * STEP, y: t.front.y + t.n.y * STEP };
    const wide = W * (0.015 + 0.2 * (1 - Math.exp(-at / (W * 0.17)))) * taper;
    const rag = (o: number) => wide * (1 + 0.16 * Math.sin(at / (W * 0.055) + t.seed + o) + 0.1 * Math.sin(at / (W * 0.021) + o * 3)) + (Math.random() - 0.5) * 3.2;
    const l = rag(0), r = rag(2);
    const left = { x: t.front.x - t.n.y * l, y: t.front.y + t.n.x * l };
    const right = { x: t.front.x + t.n.y * r, y: t.front.y - t.n.x * r };
    const quad = [t.left, left, right, t.right];

    const live = sheet!.getContext('2d')!;
    const torn = t.piece.getContext('2d')!;
    const x0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.x)) - 2)), x1 = Math.min(W, Math.ceil(Math.max(...quad.map((p) => p.x)) + 2));
    const y0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.y)) - 2)), y1 = Math.min(H, Math.ceil(Math.max(...quad.map((p) => p.y)) + 2));
    if (x1 > x0 && y1 > y0) {
      torn.save();
      // A little past the rip's front, so no seam shows between one sliver and the next
      const over = { x: t.n.x * 1.6, y: t.n.y * 1.6 };
      outline(torn, [t.left, { x: left.x + over.x, y: left.y + over.y }, { x: right.x + over.x, y: right.y + over.y }, t.right]);
      torn.clip();
      torn.drawImage(sheet!, x0 * dpr, y0 * dpr, (x1 - x0) * dpr, (y1 - y0) * dpr, x0, y0, x1 - x0, y1 - y0);
      torn.restore();
      // The bare fibre along both sides of the rip, then the hole
      live.save();
      live.globalCompositeOperation = 'source-atop';
      live.strokeStyle = '#fff8f4';
      live.lineCap = 'round';
      for (const [a, b] of [[t.left, left], [t.right, right]]) {
        live.lineWidth = 5 + Math.random() * 6;
        live.beginPath();
        live.moveTo(a.x, a.y);
        live.lineTo(b.x, b.y);
        live.stroke();
      }
      live.globalCompositeOperation = 'destination-out';
      outline(live, quad);
      live.lineWidth = 1;
      live.fill();
      live.stroke();
      live.restore();
    }
    t.left = left;
    t.right = right;
    const reach = Math.max(l, r);
    covered.forEach((on, i) => {
      if (!on) return;
      const c = cell(i);
      const dx = c.x - t.front.x, dy = c.y - t.front.y;
      const across = -dx * t.n.y + dy * t.n.x;
      if (Math.abs(dx * t.n.x + dy * t.n.y) <= STEP * 1.5 && across < l && across > -r && reach > 0) covered[i] = false;
    });
  }

  /** Tears towards the finger until the folded piece reaches it. */
  function follow(t: Tear) {
    if (!t.length) {
      const d = dist(t.finger, t.front);
      if (d < 5) return;
      t.n = { x: (t.finger.x - t.front.x) / d, y: (t.finger.y - t.front.y) / d };
    }
    for (let i = 0; i < 80; i++) {
      const dx = t.finger.x - t.front.x, dy = t.finger.y - t.front.y;
      const d = Math.hypot(dx, dy);
      if (d <= t.length + STEP * 2 || dx * t.n.x + dy * t.n.y < 0) return;
      const x = t.n.x + (dx / d) * 0.09, y = t.n.y + (dy / d) * 0.09;
      const l = Math.hypot(x, y) || 1;
      t.n = { x: x / l, y: y / l };
      advanceTear(t);
    }
  }

  /** The piece comes away and falls. */
  function detach(t: Tear, v: Pt) {
    if (!t.length) {
      tears = tears.filter((o) => o !== t);
      return;
    }
    // The rip runs on a little and narrows to a point
    const n = Math.min(16, Math.round(t.length / STEP / 2));
    for (let i = 1; i <= n; i++) advanceTear(t, 1 - i / (n + 0.5));
    fold(t);
    t.loose = true;
    t.mid = { x: t.front.x + (t.n.x * t.length) / 2, y: t.front.y + (t.n.y * t.length) / 2 };
    const cap = (k: number) => clamp(k, -1100, 1100);
    t.vx = cap(v.x * 0.7) + t.n.x * 130;
    t.vy = cap(v.y * 0.7) + t.n.y * 130 - 60;
    t.va = (t.n.x || 0.5) * 1.6 + (Math.random() - 0.5);
    if (!calm) {
      for (let k = 0; k < 6; k++) {
        const back = Math.random() * t.length;
        scraps.push({
          x: X + t.front.x - t.n.x * back + (Math.random() - 0.5) * W * 0.3, y: Y + t.front.y - t.n.y * back + (Math.random() - 0.5) * W * 0.2,
          vx: t.n.x * 140 + (Math.random() - 0.5) * 240, vy: t.n.y * 100 - 120 - Math.random() * 160,
          a: Math.random() * 6, va: (Math.random() - 0.5) * 12, r: W * (0.01 + Math.random() * 0.016), pink: Math.random() > 0.35,
          shape: Array.from({ length: 6 }, () => 0.55 + Math.random() * 0.6),
        });
      }
    }
    if (covered.filter(Boolean).length / covered.length < ENOUGH) finish();
  }

  /** Whatever is still on slides off in two halves. */
  function finish() {
    if (phase !== 'wrapped') return;
    const dents = Array.from({ length: 27 }, (_, i) => ({ x: W * (0.5 + 0.05 * Math.sin(i * 0.9)) + (Math.random() - 0.5) * 9, y: (i / 26) * H }));
    for (const dir of [-1, 1]) {
      const half = layer();
      const g = half.getContext('2d')!;
      const side = dir < 0 ? -5 : W + 5;
      outline(g, [{ x: side, y: 0 }, ...dents, { x: side, y: H }]);
      g.clip();
      g.drawImage(sheet!, 0, 0, W, H);
      sheets.push({ image: half, x: 0, y: 0, vx: dir * 130, vy: -40, a: 0, va: dir * 0.5, alpha: 1 });
    }
    sheet = null;
    setPhase('open');
  }

  /** Tears from one point to another by itself, for a tap or the keyboard. */
  function show(from: Pt, to: Pt) {
    demo = { tear: startTear(from), from, to, t: 0 };
    wake();
  }

  /** The pull that would take off the most paper. */
  function bestPull(from?: Pt) {
    let best = { from: { x: W / 2, y: H * 0.1 }, to: { x: W / 2, y: H }, score: -1 };
    const starts = from ? [from] : Array.from({ length: 30 }, () => cell(Math.floor(Math.random() * covered.length))).filter(isPaper);
    for (const p of starts) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const n = { x: Math.cos(a), y: Math.sin(a) };
        const score = covered.filter((on, i) => {
          if (!on) return false;
          const c = cell(i);
          const along = (c.x - p.x) * n.x + (c.y - p.y) * n.y;
          return along > 0 && along < W * 0.72 && Math.abs((c.y - p.y) * n.x - (c.x - p.x) * n.y) < W * 0.2;
        }).length + (n.y > 0 ? 6 : 0);
        if (score > best.score) best = { from: p, to: { x: p.x + n.x * W * 1.44, y: p.y + n.y * W * 1.44 }, score };
      }
    }
    return best;
  }

  /** Moves everything on by dt; returns whether anything still moves. */
  function step(dt: number) {
    if (closing !== null) {
      closing += dt;
      if (closing > 2.4) wrapped();
      return true;
    }
    let busy = false;
    if (!ribbonGone) {
      if (phase === 'tied') {
        if (auto > 0) {
          auto += dt;
          const end = tails[1].nodes[14].home;
          const t = clamp(auto / 0.75);
          const e = t * t * (3 - 2 * t);
          grip = { offset: { x: 0, y: 0 }, at: { x: end.x + W * 0.36 * e, y: end.y + W * 0.52 * e } };
        }
        if (grip) {
          const len = tails[0].seg * 14;
          pull = Math.max(pull, clamp((dist(grip.at, knot) - len) / (W * 0.42)));
          busy = true;
          if (pull >= 1) untied();
        } else if (pull > 0) {
          pull = Math.max(0, pull - dt * 5);
          busy = true;
        }
      }
      verlet(dt, phase !== 'tied');
      const lean = clamp((knot.x - knot.px) * 0.12, -0.6, 0.6);
      tag.v += ((-0.16 - tag.a) * 70 - tag.v * 5 - lean * 60) * dt;
      tag.a += tag.v * dt;
      const speed = Math.max(...tails.flatMap((t) => t.nodes.map((p) => Math.hypot(p.x - p.px, p.y - p.py))));
      if (speed > 0.012 || Math.abs(tag.v) > 0.01) busy = true;
      if (phase !== 'tied') {
        busy = true;
        if (!grip && [...tails, ...arms].every((r) => r.nodes.every((p) => p.y > vh + 60))) ribbonGone = true;
      }
    }

    if (demo) {
      busy = true;
      demo.t += dt / (calm ? 0.05 : 0.6);
      const e = clamp(demo.t) ** 1.7;
      demo.tear.finger = { x: demo.from.x + (demo.to.x - demo.from.x) * e, y: demo.from.y + (demo.to.y - demo.from.y) * e };
      follow(demo.tear);
      if (demo.t >= 1) {
        const { tear, from, to } = demo;
        demo = null;
        detach(tear, { x: to.x - from.x, y: to.y - from.y });
      }
    }
    for (const o of [...tears.filter((t) => t.loose), ...sheets]) {
      busy = true;
      if (calm) o.alpha = Math.max(0, o.alpha - dt * 4);
      else {
        o.vy += 2100 * dt;
        o.vx *= 1 - dt * 0.8;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.a += o.va * dt;
      }
    }
    if (tears.length) tears = tears.filter((t) => t.alpha > 0 && Y + t.mid.y + t.y < vh + H);
    if (sheets.length) sheets = sheets.filter((o) => o.alpha > 0 && Y + o.y < vh + H * 0.4);

    if (scraps.length) busy = true;
    scraps.forEach((p) => {
      p.vx *= 1 - dt * 1.6;
      p.vy = Math.min(p.vy + 900 * dt, 420);
      p.x += (p.vx + Math.sin(p.a) * 40) * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
    });
    scraps = scraps.filter((p) => p.y < vh + 30);
    return busy;
  }

  // ── Drawing ──

  function outline(c: CanvasRenderingContext2D, poly: Pt[]) {
    c.beginPath();
    poly.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  }
  const trace = (poly: Pt[]) => outline(ctx, poly);

  /** Draws only the soft shadow of whatever `paint` draws. */
  function shadow(paint: () => void, blur: number, dy: number, color: string) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * dpr;
    ctx.shadowOffsetX = 6000 * dpr;
    ctx.shadowOffsetY = dy * dpr;
    // Moved along the screen, like the shadow, however far what is being painted is turned
    const m = ctx.getTransform();
    ctx.setTransform(m.a, m.b, m.c, m.d, m.e - 6000 * dpr, m.f);
    paint();
    ctx.restore();
  }

  /** Paints the back of a torn piece: white, with the print just showing through, darker where it bends. */
  function fold(t: Tear) {
    const g = t.back.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.drawImage(t.piece, 0, 0, W, H);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,250,247,0.88)';
    g.fillRect(0, 0, W, H);
    const reach = W * 0.26;
    const bend = g.createLinearGradient(t.front.x, t.front.y, t.front.x - t.n.x * reach, t.front.y - t.n.y * reach);
    bend.addColorStop(0, 'rgba(120,60,55,0.34)');
    bend.addColorStop(0.12, 'rgba(120,60,55,0.12)');
    bend.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    bend.addColorStop(0.6, 'rgba(120,60,55,0.03)');
    bend.addColorStop(1, 'rgba(120,60,55,0.08)');
    g.fillStyle = bend;
    g.fillRect(0, 0, W, H);
  }

  function lift(color: string, blur: number, dy: number) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * dpr;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = dy * dpr;
  }

  function drawPaper() {
    ctx.save();
    ctx.translate(X, Y);
    if (closing !== null) {
      // The paper comes round from behind the box, one side and then the other
      for (const dir of [0, 1]) {
        const u = swift((closing - dir * 0.3) / 0.55);
        if (!u) continue;
        const half = W * 0.505;
        ctx.save();
        ctx.translate(dir * W, 0);
        ctx.scale(u, 1);
        ctx.save();
        if (closing < 1) lift('rgba(60,25,15,0.35)', 14, 5);
        ctx.drawImage(sheet!, dir * (W - half) * dpr, 0, half * dpr, H * dpr, dir * -half, 0, half, H);
        ctx.restore();
        ctx.fillStyle = `rgba(110,40,45,${0.4 * (1 - u)})`;
        ctx.fillRect(dir * -half, 0, half, H);
        ctx.restore();
      }
    }
    if (sheet && phase !== 'open') {
      ctx.save();
      if (covered.includes(false) || tears.length) lift('rgba(60,25,15,0.4)', 6, 2);
      ctx.drawImage(sheet, 0, 0, W, H);
      ctx.restore();
    }
    for (const o of sheets) {
      ctx.save();
      ctx.globalAlpha = o.alpha;
      ctx.translate(W / 2 + o.x, H / 2 + o.y);
      ctx.rotate(o.a);
      lift('rgba(60,25,15,0.3)', 18, 10);
      ctx.drawImage(o.image, -W / 2, -H / 2, W, H);
      ctx.restore();
    }
    for (const t of tears) {
      if (!t.length) continue;
      if (!t.loose) fold(t);
      const { front, n } = t;
      const k = 2 * (front.x * n.x + front.y * n.y);
      ctx.save();
      ctx.globalAlpha = t.alpha;
      ctx.translate(t.mid.x + t.x, t.mid.y + t.y);
      ctx.rotate(t.a);
      ctx.translate(-t.mid.x, -t.mid.y);
      ctx.transform(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.y, 1 - 2 * n.y * n.y, k * n.x, k * n.y);
      lift('rgba(60,25,15,0.36)', t.loose ? 18 : 12, t.loose ? 10 : 6);
      ctx.drawImage(t.back, 0, 0, W, H);
      ctx.restore();
    }
    ctx.restore();
  }

  const tone = (t: number) => {
    const [a, b, k] = t < 0.5 ? [RIBBON.dark, RIBBON.mid, t * 2] : [RIBBON.mid, RIBBON.light, t * 2 - 1];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  };

  /** A length of satin along a line of points. */
  function satin(pts: Pt[], width: (t: number) => number, shade: (t: number, angle: number) => number, notch = false) {
    const last = pts.length - 1;
    const rim = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(last, i + 1)];
      const l = dist(a, b) || 1;
      const w = width(i / last) / 2;
      const nx = (-(b.y - a.y) / l) * w, ny = ((b.x - a.x) / l) * w;
      return { l: { x: p.x + nx, y: p.y + ny }, r: { x: p.x - nx, y: p.y - ny }, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    });
    for (let i = 0; i < last; i++) {
      const p = rim[i], q = rim[i + 1];
      const color = tone(clamp(shade((i + 0.5) / last, p.angle)));
      ctx.beginPath();
      ctx.moveTo(p.l.x, p.l.y);
      ctx.lineTo(q.l.x, q.l.y);
      if (notch && i === last - 1) ctx.lineTo((p.l.x + p.r.x) / 2, (p.l.y + p.r.y) / 2);
      ctx.lineTo(q.r.x, q.r.y);
      ctx.lineTo(p.r.x, p.r.y);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineWidth = 0.7;
      ctx.fill();
      ctx.stroke();
    }
    // Woven edges
    ctx.lineWidth = Math.max(0.7, W * 0.0024);
    ctx.strokeStyle = 'rgba(255,225,205,0.28)';
    for (const k of ['l', 'r'] as const) {
      ctx.beginPath();
      rim.forEach((p, i) => (i ? ctx.lineTo(p[k].x, p[k].y) : ctx.moveTo(p[k].x, p[k].y)));
      ctx.stroke();
    }
  }

  function smooth(pts: Pt[], per = 4) {
    const out: Pt[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t;
        const f = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t2 + (3 * q - p - 3 * r + s) * t3);
        out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  const cast = (pts: Pt[], w: number, blur: number, dy: number) =>
    shadow(() => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.lineWidth = w;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }, blur, dy, 'rgba(70,20,20,0.42)');

  function loop(dir: 1 | -1, size: number, w: number) {
    if (size < 0.03) return;
    const L = W * 0.4 * size;
    const at = (a: number, r: number) => ({ x: knot.x + dir * Math.cos(a) * r, y: knot.y + Math.sin(a) * r });
    const a = at(-1.02, L * 1.12), b = at(0.12, L * 1.42);
    const pts = Array.from({ length: 91 }, (_, i) => {
      const t = i / 90, u = 1 - t;
      const f = (k: 'x' | 'y') => u ** 3 * knot[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t ** 3 * knot[k];
      return { x: f('x'), y: f('y') };
    });
    const width = (t: number) => w * (0.5 + 0.75 * Math.sin(Math.min(t, 1 - t) * Math.PI));
    cast(pts, w * 0.8, 9, 5);
    // The far side of the loop shows the inside of the ribbon, the near side its face
    const inside = pts.slice(0, 50), face = pts.slice(45);
    satin(inside, (t) => width(t * 0.55), (t) => 0.12 + 0.3 * t * t);
    satin(face, (t) => width(0.5 + t * 0.5), (t) => 0.42 + 0.5 * Math.sin(t * Math.PI * 1.15) ** 2 - 0.3 * t ** 4);
  }

  function drawTag(w: number, grown: number) {
    const L = W * 0.21;
    ctx.save();
    ctx.translate(knot.x, knot.y);
    ctx.scale(grown, grown);
    ctx.rotate(tag.a - 0.72);
    ctx.strokeStyle = '#a98363';
    ctx.lineWidth = Math.max(1, W * 0.004);
    ctx.beginPath();
    ctx.moveTo(0, w * 0.2);
    ctx.quadraticCurveTo(-W * 0.012, L * 0.6, 0, L);
    ctx.moveTo(0, w * 0.2);
    ctx.quadraticCurveTo(W * 0.02, L * 0.5, 0, L);
    ctx.stroke();
    ctx.translate(0, L);
    ctx.rotate(0.72);
    const tw = W * 0.33, th = W * 0.17, c = th * 0.27;
    const shape = [{ x: 0, y: -th / 2 + c }, { x: c, y: -th / 2 }, { x: tw, y: -th / 2 }, { x: tw, y: th / 2 }, { x: c, y: th / 2 }, { x: 0, y: th / 2 - c }].map((p) => ({ x: p.x - W * 0.028, y: p.y }));
    shadow(() => { trace(shape); ctx.fill(); }, 8, 4, 'rgba(70,20,20,0.4)');
    trace(shape);
    ctx.fillStyle = '#fdf3e4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, W * 0.011, 0, 7);
    ctx.fillStyle = '#6b4231';
    ctx.fill();
    ctx.fillStyle = '#5b3526';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${W * 0.078}px ${opts.font}`;
    ctx.fillText('to adela', W * 0.035, -th * 0.17);
    ctx.font = `500 ${W * 0.052}px ${opts.font}`;
    ctx.fillText('from bryan', W * 0.037, th * 0.24);
    ctx.restore();
  }

  function drawRibbon() {
    if (ribbonGone) return;
    const w = W * 0.066;
    const flat = (t: number) => 0.46 + 0.2 * Math.sin(t * 9 + 1);
    const tied = phase === 'tied' || closing !== null;
    // While it is being tied: the bands reach the middle, then the bow grows out of it
    const done = (from: number, secs: number) => (closing === null ? 1 : swift((closing - from) / secs));
    const pop = (from: number) => (closing === null ? 1 : closing < from ? 0 : 1 - Math.exp(-(closing - from) * 9) * Math.cos((closing - from) * 14));
    arms.forEach((arm, i) => {
      const all = smooth(arm.nodes, 5);
      const pts = all.slice(Math.round((1 - done(i < 2 ? 0.85 : 1.05, 0.4)) * all.length));
      if (pts.length < 2) return;
      cast(pts, w, tied ? 5 : 12, tied ? 2 : 8);
      satin(pts, () => w, (t, a) => flat(t) - (tied ? 0.25 * (1 - t) ** 6 : 0) + 0.12 * Math.sin(a * 2));
    });
    tails.forEach((tail) => {
      const all = smooth(tail.nodes, 6);
      const pts = all.slice(0, Math.round(done(1.5, 0.45) * all.length));
      if (pts.length < 3) return;
      cast(pts, w * 0.9, 9, 5);
      satin(pts, (t) => w * (0.5 + 0.5 * Math.min(1, t * 4)), (t, a) => 0.5 + 0.3 * Math.sin(t * 7 + a * 1.5), true);
    });
    const bow = pop(1.4), label = pop(1.75);
    if (label) drawTag(w, label);
    if (tied && bow) {
      // The loop on the pulled side slips through first, then the other
      const near = 1 - clamp(pull * 1.7), far = 1 - clamp(pull * 1.7 - 0.7);
      loop(-1, (side < 0 ? near : far) * bow, w);
      loop(1, (side > 0 ? near : far) * pop(1.48), w);
      const k = w * (0.62 - 0.12 * pull);
      const knotPts = Array.from({ length: 9 }, (_, i) => ({ x: knot.x - k * 0.8 + (i / 8) * k * 1.6, y: knot.y + Math.sin((i / 8) * Math.PI) * -k * 0.12 }));
      cast(knotPts, k * 1.9, 6, 3);
      satin(knotPts, (t) => k * (1.7 + 0.5 * Math.sin(t * Math.PI)), (t) => 0.3 + 0.6 * Math.sin(t * Math.PI) ** 2);
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    drawPaper();
    drawRibbon();
    for (const p of scraps) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.scale(1, Math.cos(p.a * 1.7) * 0.6 + 0.4);
      trace(p.shape.map((r, i) => ({ x: Math.cos((i / 6) * 6.283) * r * p.r, y: Math.sin((i / 6) * 6.283) * r * p.r })));
      ctx.fillStyle = p.pink ? '#f0aab6' : '#fff6f1';
      ctx.fill();
      ctx.restore();
    }
  }

  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 1 / 24);
    last = now;
    const n = Math.max(1, Math.round(dt * 120));
    let busy = false;
    for (let i = 0; i < n; i++) busy = step(1 / 120) || busy;
    draw();
    still = busy || pointer ? 0 : still + 1;
    raf = still > 10 ? 0 : requestAnimationFrame(frame);
  }

  function wake() {
    still = 0;
    if (raf || !loaded || dead) return;
    last = performance.now() - 8;
    raf = requestAnimationFrame(frame);
  }

  /** A small tug on a tail now and then, until someone touches it. */
  function invite(wait: number) {
    clearTimeout(nudge);
    if (calm) return;
    nudge = setTimeout(() => {
      if (phase !== 'tied' || pointer || auto) return;
      const t = tails[1].nodes;
      t.forEach((p, i) => { if (i) { p.px -= i * 0.13; p.py -= i * 0.07; } });
      tag.v += 1.1;
      wake();
      invite(6000);
    }, wait);
  }

  // ── Touch ──

  const place = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const inBox = (p: Pt): Pt => ({ x: p.x - X, y: p.y - Y });

  function down(e: PointerEvent) {
    if (pointer || phase === 'open' || auto || demo || !loaded) return;
    const p = place(e);
    const near = p.x > X - W * 0.12 && p.x < X + W * 1.12 && p.y > Y - 20 && p.y < Y + H + 20;
    if (!near) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, start: p, at: p, t: e.timeStamp, v: { x: 0, y: 0 }, tear: null, moved: false };
    clearTimeout(nudge);
    if (phase === 'tied') {
      const ends = tails.map((t) => t.nodes[t.nodes.length - 1]);
      side = dist(p, ends[1]) <= dist(p, ends[0]) ? 1 : -1;
      const end = ends[side > 0 ? 1 : 0];
      grip = { offset: { x: end.x - p.x, y: end.y - p.y }, at: { x: end.x, y: end.y } };
    } else if (isPaper(inBox(p))) pointer.tear = startTear(inBox(p));
    wake();
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointer?.id) {
      if (!pointer && e.pointerType === 'mouse') canvas.style.cursor = phase !== 'open' && isPaper(inBox(place(e))) ? 'grab' : '';
      return;
    }
    const p = place(e);
    const dt = Math.max(1, e.timeStamp - pointer.t) / 1000;
    pointer.v = { x: pointer.v.x * 0.6 + ((p.x - pointer.at.x) / dt) * 0.4, y: pointer.v.y * 0.6 + ((p.y - pointer.at.y) / dt) * 0.4 };
    pointer.at = p;
    pointer.t = e.timeStamp;
    if (dist(p, pointer.start) > 6) pointer.moved = true;
    canvas.style.cursor = 'grabbing';
    if (grip) grip.at = { x: p.x + grip.offset.x, y: p.y + grip.offset.y };
    else if (phase === 'wrapped') {
      const q = inBox(p);
      if (!pointer.tear && isPaper(q)) pointer.tear = startTear(q);
      if (pointer.tear) {
        pointer.tear.finger = q;
        follow(pointer.tear);
      }
    }
    wake();
  }

  function up(e: PointerEvent) {
    if (e.pointerId !== pointer?.id) return;
    const { tear, v, moved, start } = pointer;
    pointer = null;
    canvas.style.cursor = '';
    if (grip) {
      if (phase === 'tied' && !moved && e.type === 'pointerup') auto = 0.001;
      else grip = null;
      if (phase === 'tied' && moved) invite(5000);
    }
    if (tear) {
      detach(tear, moved ? v : { x: 0, y: 0 });
      if (!moved && e.type === 'pointerup') {
        const pull = bestPull(inBox(start));
        show(pull.from, pull.to);
      }
    }
    wake();
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  function resize() {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh) return;
    vw = nw;
    vh = nh;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = vw * dpr;
    canvas.height = vh * dpr;
    const r = giftRect(vw, vh);
    X = r.x; Y = r.y; W = r.w; H = r.h;
    pointer = null;
    if (loaded) print();
    wrap();
    tie();
    ribbonGone = phase !== 'tied' && closing === null;
    if (loaded) draw();
  }

  const image = new Image();
  image.src = '/letters/dino_smaller.png';
  Promise.all([
    image.decode().then(() => { dino = image; }, () => {}),
    document.fonts.load(`700 20px ${opts.font}`).catch(() => {}),
    document.fonts.load(`500 20px ${opts.font}`).catch(() => {}),
  ]).then(() => {
    if (dead) return;
    loaded = true;
    resize();
    opts.onReady();
    invite(2500);
  });

  return {
    resize,
    advance() {
      if (!loaded || pointer) return;
      if (phase === 'tied') {
        if (auto) return;
        clearTimeout(nudge);
        side = 1;
        auto = 0.001;
      } else if (phase === 'wrapped') {
        if (demo) return;
        const pull = bestPull();
        show(pull.from, pull.to);
      }
      wake();
    },
    close(done) {
      wrap();
      tie();
      closed = done;
      if (calm) {
        wrapped();
        draw();
        return;
      }
      closing = 0;
      wake();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(nudge);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    },
  };
}
