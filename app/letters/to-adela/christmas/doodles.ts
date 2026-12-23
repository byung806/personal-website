/** Everything drawn by hand: the dinosaur, the ornaments and the garlands, in the marker and scribble of Bryan's drawing. */

type P = number[];
type G = CanvasRenderingContext2D;

// The colours of the letter and its wrapping
const INK = '#5b3526', CREAM = '#fffaf5';
const RED = '#cf3b47', PINK = '#f09fae', BROWN = '#a8735a', RIBBON = '#7d4e3a', TAN = '#efc78c', GREEN = '#9ad36f', PINE = '#6fa95c';
const BULBS = [PINK, RED, CREAM, GREEN];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const ring = (x: number, y: number, rx: number, ry = rx, n = 12): P[] =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283 - 1.3) * rx * (1 + Math.sin(i * 2.3) * 0.025), y + Math.sin((i / n) * 6.283 - 1.3) * ry * (1 + Math.sin(i * 3.1) * 0.03)]);

/** A line through the points that a hand could have drawn. Each `take` wobbles differently. */
function trace(points: P[], take: number, closed: boolean, sharp = false) {
  const p = points.map(([x, y], i) => [x + Math.sin(i * 7.1 + take * 2.3) * 0.7, y + Math.cos(i * 5.3 + take * 3.1) * 0.7]);
  const path = new Path2D();
  const mid = (a: P, b: P) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  if (sharp || p.length < 3) p.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  else if (closed) {
    path.moveTo(...mid(p[p.length - 1], p[0]));
    p.forEach((a, i) => path.quadraticCurveTo(a[0], a[1], ...mid(a, p[(i + 1) % p.length])));
  } else {
    path.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) path.quadraticCurveTo(p[i][0], p[i][1], ...(i === p.length - 2 ? ([p[i + 1][0], p[i + 1][1]] as const) : mid(p[i], p[i + 1])));
  }
  if (closed) path.closePath();
  return path;
}

function mark(g: G, points: P[], color: string, width: number, take: number, sharp = false) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.stroke(trace(points, take, false, sharp));
}

/** A shape in marker, coloured in with one long zigzag that doesn't quite reach everywhere. */
function shape(g: G, points: P[], color: string | null, take: number, { sharp = false, solid = false, line = 3.2, gap = 5.2, crayon = gap * 0.78 } = {}) {
  const path = trace(points, take, true, sharp);
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = solid && color ? color : CREAM;
  g.fill(path);
  if (color && !solid) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const high = y1 - y0;
    g.save();
    g.clip(path);
    g.strokeStyle = color;
    g.lineWidth = crayon;
    g.beginPath();
    let up = false;
    for (let x = x0 - high * 0.6; x < x1 + 6; x += gap * 0.5) {
      const off = Math.sin(x * 1.7 + take) * 1.6;
      if (up) g.lineTo(x + high * 0.6 + off, y0 + 2 + off);
      else g.lineTo(x + off, y1 - 2 + off);
      up = !up;
    }
    g.stroke();
    g.restore();
  }
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.stroke(path);
}

/** What hangs on the pile. Each is drawn in a box 100 wide and 130 high, from a string at the top middle. */
const ORNAMENTS: ((g: G, t: number) => void)[] = [
  function bauble(g, t) {
    shape(g, ring(50, 78, 36), RED, t);
    mark(g, [[17, 70], [28, 82], [39, 70], [50, 82], [61, 70], [72, 82], [83, 71]], CREAM, 6, t, true);
    shape(g, [[42, 32], [58, 32], [59, 43], [41, 43]], TAN, t, { sharp: true, solid: true });
  },
  function tomato(g, t) {
    shape(g, [[50, 50], [70, 46], [88, 62], [87, 88], [70, 107], [50, 110], [30, 107], [13, 88], [12, 62], [30, 46]], RED, t);
    shape(g, [[50, 30], [55, 44], [73, 41], [62, 52], [68, 65], [51, 56], [36, 66], [40, 52], [27, 43], [45, 44]], GREEN, t, { sharp: true, solid: true });
  },
  function candyCane(g, t) {
    const cane = [[66, 120], [66, 90], [66, 58], [58, 38], [42, 36], [32, 48], [32, 64]];
    mark(g, cane, INK, 22, t);
    mark(g, cane, CREAM, 15.5, t);
    g.save();
    g.setLineDash([9, 13]);
    g.lineCap = 'butt';
    g.strokeStyle = RED;
    g.lineWidth = 15.5;
    g.stroke(trace(cane, t, false));
    g.restore();
  },
  function icedCoffee(g, t) {
    mark(g, [[58, 52], [66, 14]], INK, 9, t);
    mark(g, [[58, 52], [66, 14]], PINK, 4, t);
    shape(g, [[26, 48], [74, 48], [67, 120], [33, 120]], null, t, { sharp: true });
    shape(g, [[28, 66], [72, 66], [67, 120], [33, 120]], BROWN, t, { sharp: true });
    shape(g, [[38, 70], [51, 68], [52, 81], [40, 83]], null, t, { sharp: true, line: 2.4 });
    shape(g, [[53, 79], [65, 81], [62, 93], [51, 91]], null, t, { sharp: true, line: 2.4 });
    shape(g, [[21, 40], [79, 40], [78, 51], [22, 51]], null, t, { sharp: true });
  },
  function star(g, t) {
    shape(g, Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * 6.283 - 1.52, d = i % 2 ? 19 : 42;
      return [50 + Math.cos(a) * d, 72 + Math.sin(a) * d];
    }), TAN, t, { sharp: true });
  },
  function grapes(g, t) {
    mark(g, [[50, 20], [49, 34], [53, 46]], INK, 5, t);
    for (const [x, y] of [[34, 54], [52, 50], [69, 56], [27, 71], [44, 70], [61, 71], [36, 88], [54, 88], [46, 104]]) shape(g, ring(x, y, 11.5, 11.5, 9), GREEN, t, { gap: 4 });
  },
  function iceCream(g, t) {
    shape(g, [[28, 72], [72, 72], [50, 126]], BROWN, t, { sharp: true });
    shape(g, ring(50, 58, 27, 23), PINK, t);
    shape(g, ring(50, 34, 20, 17), null, t);
    for (const [x, y, c] of [[42, 30, 0], [55, 27, 2], [58, 39, 1], [46, 41, 3]]) mark(g, [[x, y], [x + 4, y + 3]], BULBS[c], 3.5, t);
  },
  function camera(g, t) {
    shape(g, [[58, 38], [76, 38], [77, 50], [57, 50]], null, t, { sharp: true });
    shape(g, [[10, 50], [90, 50], [90, 106], [10, 106]], PINK, t, { sharp: true });
    shape(g, ring(46, 79, 21), null, t);
    shape(g, ring(46, 79, 11), BROWN, t, { gap: 4 });
    shape(g, [[71, 57], [83, 57], [83, 65], [71, 65]], TAN, t, { sharp: true, solid: true, line: 2.6 });
  },
  function stocking(g, t) {
    shape(g, [[34, 46], [68, 46], [67, 74], [70, 88], [64, 112], [42, 118], [18, 116], [11, 100], [22, 90], [35, 84], [36, 66]], RED, t);
    shape(g, [[28, 32], [74, 32], [74, 51], [28, 51]], null, t, { sharp: true });
  },
  function gingerbread(g, t) {
    shape(g, [[50, 62], [72, 60], [88, 66], [86, 80], [67, 82], [68, 96], [76, 114], [62, 122], [50, 106], [38, 122], [24, 114], [32, 96], [33, 82], [14, 80], [12, 66], [28, 60]], BROWN, t);
    shape(g, ring(50, 44, 21, 19), BROWN, t);
    for (const x of [43, 57]) shape(g, ring(x, 42, 1.6, 1.6, 6), INK, t, { solid: true });
    mark(g, [[42, 50], [50, 55], [58, 50]], INK, 2.8, t);
    for (const y of [74, 88]) shape(g, ring(50, y, 3.4, 3.4, 7), RED, t, { solid: true, line: 2.2 });
  },
  function bell(g, t) {
    shape(g, ring(50, 108, 8, 8, 8), INK, t, { solid: true });
    shape(g, [[50, 32], [66, 42], [72, 66], [76, 88], [90, 104], [50, 106], [10, 104], [24, 88], [28, 66], [34, 42]], TAN, t);
    shape(g, [[50, 34], [28, 22], [27, 44], [50, 36], [73, 44], [72, 22]], RED, t, { solid: true });
  },
];

export const ORNAMENT_COUNT = ORNAMENTS.length;
const TAKES = [0, 1, 2];

function sheet(w: number, h: number, scale: number, draw: (g: G, take: number) => void) {
  return TAKES.map((take) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const g = c.getContext('2d')!;
    g.scale(scale, scale);
    draw(g, take);
    return c;
  });
}

export function drawOrnament(kind: number, scale: number) {
  return sheet(100, 130, scale, (g, take) => {
    mark(g, [[50, 2], [51, 18], [50, 36]], INK, 2.6, take);
    ORNAMENTS[kind % ORNAMENTS.length](g, take);
  });
}

export const GARLAND_HEIGHT = 74;

/** A garland `w` wide that hangs from its two ends: pine with berries, a string of bulbs, the brown ribbon from the present, or a paper chain. */
export function drawGarland(kind: number, w: number, scale: number) {
  const at = (u: number) => [10 + u * (w - 20), 14 + 4 * 26 * u * (1 - u)];
  const count = (every: number) => Math.round((w - 20) / every);
  const line = Array.from({ length: 13 }, (_, i) => at(i / 12));
  return sheet(w, GARLAND_HEIGHT, scale, (g, take) => {
    if (kind % 4 === 0) {
      const rnd = seeded(7 + kind);
      mark(g, line, '#4f8646', 5, take);
      const n = count(2.1);
      for (let i = 0; i <= n; i++) {
        const [x, y] = at(i / n);
        const a = (i % 2 ? 1 : -1) * (0.7 + rnd() * 0.7) + Math.sin(take * 2 + i) * 0.08, long = 9 + rnd() * 5;
        mark(g, [[x, y], [x + Math.cos(a) * long, y + Math.sin(a) * long]], [PINE, GREEN, '#4f8646'][i % 3], 3, take);
      }
      for (let i = 1; i < count(36); i++) {
        const [x, y] = at(i / count(36));
        shape(g, ring(x - 4, y + 2, 5, 5, 8), RED, take, { solid: true, line: 2.4 });
        shape(g, ring(x + 5, y + 5, 5, 5, 8), RED, take, { solid: true, line: 2.4 });
      }
    } else if (kind % 4 === 1) {
      mark(g, line, INK, 2.8, take);
      const n = count(25);
      for (let i = 1; i < n; i++) {
        const [x, y] = at(i / n);
        g.save();
        g.translate(x, y);
        g.rotate(Math.sin(i * 2.7) * 0.4);
        shape(g, [[0, 5], [8, 9], [8, 18], [0, 27], [-8, 18], [-8, 9]], BULBS[i % 4], take, { gap: 4, line: 2.6 });
        shape(g, [[-4, 0], [4, 0], [4, 7], [-4, 7]], PINE, take, { sharp: true, solid: true, line: 2.4 });
        g.restore();
      }
    } else if (kind % 4 === 2) {
      // It drapes from bow to bow
      const bows = w > 300 ? [0.2, 0.5, 0.8] : [0.3, 0.7];
      const knot = (u: number) => [10 + u * (w - 20), 17 + 18 * u * (1 - u)];
      const stops = [0, ...bows, 1];
      stops.slice(1).forEach((u, i) => {
        const [x0, y0] = knot(stops[i]), [x1, y1] = knot(u);
        const drape = Array.from({ length: 7 }, (_, k) => [mix(x0, x1, k / 6), mix(y0, y1, k / 6) + 4 * 13 * (k / 6) * (1 - k / 6)]);
        mark(g, drape, INK, 11, take);
        mark(g, drape, RIBBON, 6.5, take);
        mark(g, drape.slice(1, 5).map(([x, y]) => [x, y - 1.5]), '#b5836b', 1.6, take);
      });
      for (const u of bows) {
        const [x, y] = knot(u);
        g.save();
        g.translate(x, y);
        g.rotate((0.5 - u) * 0.5);
        shape(g, [[-3, 2], [4, 3], [-5, 27], [-11, 21], [-17, 24]], RIBBON, take, { sharp: true, solid: true });
        shape(g, [[-4, 3], [3, 2], [17, 24], [11, 21], [5, 27]], RIBBON, take, { sharp: true, solid: true });
        shape(g, [[0, 0], [-13, -12], [-25, -9], [-25, 7], [-13, 9]], RIBBON, take, { solid: true });
        shape(g, [[0, 0], [13, -12], [25, -9], [25, 7], [13, 9]], RIBBON, take, { solid: true });
        shape(g, ring(0, 0, 5.5, 6, 8), '#a26f58', take, { solid: true });
        g.restore();
      }
    } else {
      const n = count(17);
      for (let i = 0; i <= n; i++) {
        const [x, y] = at(i / n);
        const lean = (0.5 - i / n) * 0.7, wide = i % 2 ? 12.5 : 9;
        const loop = ring(0, 0, wide, i % 2 ? 7 : 9.5, 10).map(([a, b]) => [x + a * Math.cos(lean) - b * Math.sin(lean), y + a * Math.sin(lean) + b * Math.cos(lean)]);
        g.lineJoin = 'round';
        g.strokeStyle = INK;
        g.lineWidth = 8.5;
        g.stroke(trace(loop, take, true));
        g.strokeStyle = [PINK, CREAM, RED, CREAM][i % 4];
        g.lineWidth = 4;
        g.stroke(trace(loop, take, true));
      }
    }
  });
}

/** The box he comes in, seen from the front, as wide as 300 and as high as 390. He goes between its back and its front. */
export function drawBox(part: 'back' | 'front', scale: number) {
  return sheet(300, 390, scale, (g, take) => {
    const card = { sharp: true, gap: 9, crayon: 5 };
    if (part === 'back') {
      shape(g, [[34, 26], [266, 26], [266, 240], [34, 240]], BROWN, take, card);
      shape(g, [[5, 5], [34, 26], [34, 240], [5, 240]], TAN, take, card);
      shape(g, [[295, 5], [266, 26], [266, 240], [295, 240]], TAN, take, card);
      shape(g, [[5, 5], [295, 5], [266, 26], [34, 26]], TAN, take, card);
      return;
    }
    // Tissue paper, then the front of the box with holes for him to breathe
    const tissue = Array.from({ length: 15 }, (_, i) => [8 + i * 20.3, i % 2 ? 163 + Math.sin(i * 2.4) * 9 : 188 + Math.sin(i * 1.7) * 5]);
    shape(g, [...tissue, [292, 225], [8, 225]], PINK, take, { sharp: true, gap: 7, line: 2.6 });
    shape(g, [[5, 200], [295, 200], [295, 385], [5, 385]], TAN, take, card);
    for (const [x, y] of [[126, 262], [150, 254], [174, 262], [137, 284], [163, 284]]) shape(g, ring(x, y, 7, 7, 9), INK, take, { solid: true, line: 1 });
    for (const x of [42, 258]) {
      mark(g, [[x, 352], [x, 316]], INK, 4, take);
      mark(g, [[x - 11, 328], [x, 314], [x + 11, 328]], INK, 4, take, true);
    }
    mark(g, [[24, 364], [276, 364]], INK, 3, take);
  });
}

/**
 * Bryan's own drawing of a dinosaur, cut out of paper, dressed like the ones outside the natural history museum in New York:
 * light green, strung with lights, and wearing a wreath. Three tracings that never quite match keep the line alive.
 */
export function drawDino(image: HTMLImageElement): HTMLCanvasElement[] {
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
  half.getContext('2d')!.drawImage(image, 0, 0, 1360, 880);
  art.drawImage(half, 20, 90, 680, 440);
  const px = art.getImageData(0, 0, w, h);
  const line = layer(), crayon = layer();
  const a = line.getImageData(0, 0, w, h), b = crayon.getImageData(0, 0, w, h);
  for (let i = 0; i < px.data.length; i += 4) {
    const alpha = px.data[i + 3], green = clamp((px.data[i + 1] - 30) / 170);
    a.data.set([91, 53, 38, alpha * (1 - green)], i);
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
  return [0, 1, 2].map((f) => {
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
    for (const wire of [[[168, 236], [196, 252], [222, 246]], [[262, 372], [300, 410], [352, 432]], [[330, 344], [390, 420], [452, 440]], [[430, 340], [492, 408], [560, 446]]]) {
      mark(g, wire, INK, 3.5, f);
      wire.forEach(([x, y], i) => shape(g, ring(x, y + 9, 9, 11, 8), BULBS[(i + wire[0][0]) % BULBS.length], f, { solid: true, line: 3.5 }));
    }
    // Shrunk to about the size he is shown, so his outline stays smooth
    const small = document.createElement('canvas');
    small.width = w / 2;
    small.height = h / 2;
    const d = small.getContext('2d')!;
    d.imageSmoothingQuality = 'high';
    d.shadowColor = 'rgba(80,40,25,0.35)';
    d.shadowBlur = 5;
    d.shadowOffsetY = 3;
    d.drawImage(g.canvas, 0, 0, w / 2, h / 2);
    return small;
  });
}
