/**
 * The glass word's shape, as a round tube: from the word's coverage (one alpha byte per pixel) work out each pixel's
 * depth across its stroke, hence a surface normal. Pure math, no DOM, so it can run in a Web Worker
 * (glass-field.worker.ts) and keep typing smooth.
 */

export type Field = { data: Uint8Array; w: number; h: number; tube: number; glints: number[] };

// Felzenszwalb & Huttenlocher: exact squared Euclidean distance transform, one row/column at a time
export function edt(grid: Float32Array, w: number, h: number) {
  const n = Math.max(w, h), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  const pass = (len: number) => {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    pass(h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
}

/** Per pixel: the surface normal (r, g) and coverage (b); plus the tube radius and spots for glints. */
export function fieldFromAlpha(alpha: Uint8Array, w: number, h: number): Field {
  const n = w * h;
  const inside = new Float32Array(n);
  for (let i = 0; i < n; i++) inside[i] = alpha[i] > 127 ? 1e20 : 0;
  edt(inside, w, h);
  let tube = 1;
  for (let i = 0; i < n; i++) { inside[i] = Math.sqrt(inside[i]); if (inside[i] > tube) tube = inside[i]; }

  // each stroke's own half-width (the deepest point near it), so thin strokes are as round as thick ones
  const local = new Float32Array(n), span = Math.ceil(tube);
  const tmp = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let k = Math.max(0, x - span); k <= Math.min(w - 1, x + span); k++) m = Math.max(m, inside[y * w + k]);
    tmp[y * w + x] = m;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let k = Math.max(0, y - span); k <= Math.min(h - 1, y + span); k++) m = Math.max(m, tmp[k * w + x]);
    local[y * w + x] = m;
  }
  // the profile across the stroke, smoothed so neither the pixel grid nor the stroke's spine shows in the normals
  const height = new Float32Array(n), smooth = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = Math.max(1, local[i]), t = Math.min(1, inside[i] / r); height[i] = Math.pow(Math.max(0, 1 - Math.pow(1 - t, 2.5)), 1 / 2.5) * r; }  // round, with a slightly flatter top
  for (let pass = 0; pass < 8; pass++) {
    const src = pass % 2 ? smooth : height, dst = pass % 2 ? height : smooth;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += src[yy * w + xx]; c++; }
      }
      dst[y * w + x] = s / c;
    }
  }

  const data = new Uint8Array(n * 4), glints: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const hx = height[Math.min(w - 1, x + 1) + y * w] - height[Math.max(0, x - 1) + y * w];
    const hy = height[x + Math.min(h - 1, y + 1) * w] - height[x + Math.max(0, y - 1) * w];
    // y up for GL: the slope along y flips
    let nx = -hx / 2, ny = hy / 2, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len;
    const a = alpha[i];
    data[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = a;
    data[i * 4 + 3] = 255;
    // glints sit on the bright shoulder of the tube
    if (a > 200 && Math.hypot(nx, ny) > 0.45 && Math.random() < 0.02 && glints.length < 800) glints.push(x / w, 1 - y / h);
  }
  return { data, w, h, tube, glints };
}

