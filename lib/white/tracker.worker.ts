/** The heavy half of mirror.ts, off the main thread: a picture goes in, light and hands come out. Nothing leaves this device. */
import type { HandLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { Hand } from './mirror';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)); // not from layers.ts, which would bring the whole body along
const SIZE = 384;
const CELLS = 32, TIPS = [4, 8, 12, 16, 20], KNUCKLES = [5, 9, 13, 17];
export type Seen = { pixels: Uint8Array; hands: Hand[] | null; present: number; box: number[] };
export type Ask = { models: string } | { picture: ImageBitmap; spare: Uint8Array; hands: boolean };

const ink = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!;
const mean = new Float32Array(CELLS * CELLS), deep = new Float32Array(CELLS * CELLS), luma = new Float32Array(SIZE * SIZE), on = new Float32Array(SIZE * SIZE);
let people: ImageSegmenter, finger: HandLandmarker, held: Hand[] = [], box = [0, 0, 1, 1];

declare const Vision: typeof import('@mediapipe/tasks-vision');
declare function importScripts(url: string): void;

async function open(models: string) {
  // the library as it is published (vision_bundle.js of the version in package.json): Next's minifier breaks its classes
  importScripts(`${models}/vision.js`);
  const wasm = {
    wasmLoaderPath: new URL('@mediapipe/tasks-vision/vision_wasm_internal.js', import.meta.url).href,
    wasmBinaryPath: new URL('@mediapipe/tasks-vision/vision_wasm_internal.wasm', import.meta.url).href,
  };
  const make = async (delegate: 'GPU' | 'CPU') => {
    people = await Vision.ImageSegmenter.createFromOptions(wasm, { baseOptions: { modelAssetPath: `${models}/seg.tflite`, delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
    finger = await Vision.HandLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: `${models}/hand.task`, delegate }, runningMode: 'VIDEO', numHands: 2 });
  };
  await make('GPU').catch(() => make('CPU'));
}

/** r: person or not. g: tone. b: edges. a: how deep inside the outline. */
function paint(picture: ImageBitmap, out: Uint8Array, mask: Float32Array, mw: number, mh: number) {
  ink.drawImage(picture, 0, 0, SIZE, SIZE);
  const rgb = ink.getImageData(0, 0, SIZE, SIZE).data, cell = SIZE / CELLS;
  mean.fill(0); deep.fill(0);
  let sum = 0, tone = 0, x0 = SIZE, y0 = SIZE, x1 = 0, y1 = 0;
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
    const l = luma[i] = (rgb[i * 4] * 0.3 + rgb[i * 4 + 1] * 0.59 + rgb[i * 4 + 2] * 0.11) / 255;
    const m = on[i] = clamp((mask[((y * mh / SIZE) | 0) * mw + ((x * mw / SIZE) | 0)] - 0.35) * 3), c = ((y / cell) | 0) * CELLS + ((x / cell) | 0);
    mean[c] += l / (cell * cell); deep[c] += m / (cell * cell); sum += m; tone += l * m;
    if (m > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  tone /= sum || 1;
  const present = sum / (SIZE * SIZE);
  const soft = (g: Float32Array, x: number, y: number) => { // bilinear
    const u = clamp(x / cell - 0.5, 0, CELLS - 1.001), v = clamp(y / cell - 0.5, 0, CELLS - 1.001), a = u | 0, b = v | 0, p = u - a, q = v - b, k = b * CELLS + a;
    return (g[k] * (1 - p) + g[k + 1] * p) * (1 - q) + (g[k + CELLS] * (1 - p) + g[k + CELLS + 1] * p) * q;
  };
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
    if (!on[i]) { out[i * 4] = 0; continue; }
    const right = luma[x < SIZE - 1 ? i + 1 : i], below = luma[y < SIZE - 1 ? i + SIZE : i], l = luma[i];
    const rim = Math.abs(on[i] - on[x > 1 ? i - 2 : i]) + Math.abs(on[i] - on[x < SIZE - 2 ? i + 2 : i]) + Math.abs(on[i] - on[y > 1 ? i - SIZE * 2 : i]);
    out[i * 4] = on[i] * 255;
    // lit by the room, but each patch against its own surroundings, so a face reads in any light
    out[i * 4 + 1] = clamp(0.4 + (l - soft(mean, x, y)) * 3.6 + (l - tone) * 0.9) * 255;
    out[i * 4 + 2] = clamp((l > right || l > below ? Math.abs(l - right) + Math.abs(l - below) - 0.02 : 0) * 4 + rim * 0.5) * 255;
    out[i * 4 + 3] = soft(deep, x, y) * 255;
  }
  // where grains may be born: grows at once, shrinks slowly, so the trail behind you still fits
  const want = present > 0.004 ? [x0 / SIZE - 0.02, y0 / SIZE - 0.02, x1 / SIZE + 0.02, y1 / SIZE + 0.02] : box;
  box = want.map((w, i) => { const grows = i < 2 ? w < box[i] : w > box[i]; return clamp(box[i] + (w - box[i]) * (grows ? 1 : 0.04)); });
  return present;
}

function reach(found: ReturnType<HandLandmarker['detectForVideo']>) {
  const old = held;
  held = found.landmarks.map((l, i) => {
    const w = found.worldLandmarks[i], far = (a: number) => Math.hypot(w[a].x - w[0].x, w[a].y - w[0].y, w[a].z - w[0].z);
    const curl = TIPS.slice(1).reduce((s, tip, k) => s + far(tip) / far(KNUCKLES[k]), 0) / 4;
    const mid = [0, 5, 17].reduce((s, k) => [s[0] + (1 - l[k].x) / 3, s[1] + l[k].y / 3], [0, 0]) as [number, number];
    const before = old.filter((h) => Math.hypot(h.palm[0] - mid[0], h.palm[1] - mid[1]) < 0.22)[0];
    const glide = (a: [number, number], b?: [number, number]): [number, number] => (b ? [b[0] + (a[0] - b[0]) * 0.6, b[1] + (a[1] - b[1]) * 0.6] : a);
    return { palm: glide(mid, before?.palm), tips: TIPS.map((k, j) => glide([1 - l[k].x, l[k].y], before?.tips[j])), fist: curl < (before?.fist ? 1.5 : 1.25) };
  });
}

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  if ('models' in data) return open(data.models).then(() => postMessage('ready'), (e) => postMessage(String(e)));
  const { picture, spare, hands } = data, now = performance.now();
  let present = 0;
  people.segmentForVideo(picture, now, (r) => { const m = r.confidenceMasks?.[0]; if (m) present = paint(picture, spare, m.getAsFloat32Array(), m.width, m.height); });
  if (hands) reach(finger.detectForVideo(picture, now));
  picture.close();
  const seen: Seen = { pixels: spare, hands: hands ? held : null, present, box };
  postMessage(seen, { transfer: [spare.buffer] });
};
