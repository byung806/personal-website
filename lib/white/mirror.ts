/**
 * Turns a camera into light: finds the person and their hands in a video, on this device, and draws them as dust.
 *
 * The dust still has no memory. The last second of video is kept instead, and every grain is born where the person was
 * at the moment of its birth. Stand still and all those moments agree, so you come out sharp; move and you smear.
 */
import type { Layer, Vec3 } from './engine';
import type { Ask, Seen } from './tracker.worker';

/** Pictures kept, and their size (tracker.worker.ts has the same). */
const KEPT = 28, SIZE = 384;

/** Places are 0..1 across the picture, already mirrored. */
export type Hand = { tips: [number, number][]; palm: [number, number]; fist: boolean };

export class Mirror {
  /** Clock time of the newest picture, and seconds between pictures. */
  newest = 0;
  step = 1 / 30;
  hands: Hand[] = [];
  /** How much of the picture is a person, 0..1. */
  present = 0;
  /** A picture is being read. */
  busy = false;
  private head = 0;
  private filled = 0;
  private spare: Uint8Array | null = new Uint8Array(SIZE * SIZE * 4);
  private fresh: Uint8Array | null = null;
  private made: { gl: WebGL2RenderingContext; tex: WebGLTexture } | null = null;
  private seen = -1;
  private taken = 0;
  private turn = 0;
  private cost = 0;
  private clock = 0;
  private box = [0, 0, 1, 1];

  private constructor(readonly video: HTMLVideoElement, private worker: Worker) {
    worker.onmessage = ({ data }: MessageEvent<Seen>) => this.take(data);
  }

  /** `models` is the folder holding seg.tflite and hand.task. */
  static open(video: HTMLVideoElement, models = '/white') {
    return new Promise<Mirror>((ok, no) => {
      const worker = new Worker(new URL('./tracker.worker.ts', import.meta.url)), fail = (why: unknown) => { worker.terminate(); no(why); };
      worker.onerror = fail;
      worker.onmessage = ({ data }) => (data === 'ready' ? ok(new Mirror(video, worker)) : fail(data));
      worker.postMessage({ models: new URL(models, location.href).href } satisfies Ask);
    });
  }

  /** Width over height. */
  get aspect() { return this.video.videoWidth / this.video.videoHeight || 4 / 3; }

  /** Call every frame: hands the worker a new picture whenever there is one and it is free. */
  look(clock: number) {
    const v = this.video;
    this.clock = clock;
    if (this.busy || !this.spare || v.readyState < 2 || v.currentTime === this.seen) return;
    this.seen = v.currentTime; this.busy = true;
    const at = performance.now(), wide = Math.min(480, v.videoWidth);
    createImageBitmap(v, { resizeWidth: wide, resizeHeight: Math.round(wide / this.aspect) }).then((picture) => {
      const spare = this.spare!;
      this.spare = null; this.taken = at;
      // hands cost the most: on a slow machine they're looked for in every other picture
      this.worker.postMessage({ picture, spare, hands: this.cost < 30 || this.turn++ % 2 === 0 } satisfies Ask, [picture, spare.buffer]);
    }, () => { this.busy = false; });
  }

  private take({ pixels, hands, present, box }: Seen) {
    this.busy = false;
    this.cost += (performance.now() - this.taken - this.cost) * 0.1;
    if (hands) this.hands = hands;
    this.present = present; this.box = box;
    const gap = this.clock - this.newest;
    if (gap > 0 && gap < 0.3) this.step += (gap - this.step) * 0.1;
    this.newest = this.clock;
    this.head = (this.head + 1) % KEPT;
    this.filled = Math.min(KEPT, this.filled + 1);
    if (this.fresh) this.spare = this.fresh;
    this.fresh = pixels;
  }

  private bind = (gl: WebGL2RenderingContext) => {
    if (this.made?.gl !== gl) {
      this.made = { gl, tex: gl.createTexture()! };
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.made.tex);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, SIZE, SIZE, KEPT);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    } else gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.made.tex);
    const pixels = this.fresh;
    if (!pixels) return;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, this.head, SIZE, SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    this.fresh = null; this.spare = pixels;
  };

  /**
   * The person as dust, filling `half` (half the picture's width and height in world units). `burst` is where and when
   * they last flew apart; they find their way back over the next two seconds.
   */
  dust(o: { half: () => [number, number]; light: (t: number) => number; burst?: () => { at: Vec3; born: number } | null; count?: number }): Layer {
    return {
      kind: 'dust', count: o.count ?? 150000, bind: { uPast: this.bind },
      glsl: `
uniform highp sampler2DArray uPast; uniform vec4 uBox, uFrom; uniform vec2 uHalf; uniform float uNewest, uStep, uHead, uKept;
vec4 past(vec2 uv, float t) { float back = clamp(floor((uNewest - t) / uStep + 0.5), 0.0, max(uKept - 1.0, 0.0)); return texture(uPast, vec3(uv, mod(uHead - back + ${KEPT}.0, ${KEPT}.0))); }
vec3 at(int id, float t, out float light) {
  float life = 0.22 + 0.6 * rnd(id, 1) * rnd(id, 2), lap = floor(uT / life + rnd(id, 3)), born = (lap - rnd(id, 3)) * life, age = max(0.0, t - born), k = age / life;
  int s = id + int(mod(lap, 1024.0)) * 7919;
  vec2 uv; vec4 c; bool found = false;
  for (int i = 0; i < 6 && !found; i++) { // try a few places; bright ones and edges are likelier to be taken
    uv = mix(uBox.xy, uBox.zw, vec2(rnd(s, 10 + i * 3), rnd(s, 11 + i * 3))); c = past(uv, born);
    found = c.r > 0.3 && rnd(s, 12 + i * 3) < 0.03 + 0.9 * c.g * c.g * c.g + 0.45 * c.b;
  }
  float deep = c.a * 0.45 + c.g * 0.12;
  vec3 home = vec3((1.0 - 2.0 * uv.x) * uHalf.x, (1.0 - 2.0 * uv.y) * uHalf.y, 0.0) * (4.0 - deep) / 4.0 + vec3(0.0, 0.0, deep);
  home += flow(home * 4.0, uT * 0.5) * 0.03 * k * k + bell(s, 30) * 0.004;
  light = found ? (0.1 + 2.3 * c.g * c.g + 0.8 * c.b) * smoothstep(0.0, 0.12, k) * (1.0 - k) * (0.35 + 1.5 * pow(rnd(s, 31), 3.0)) : 0.0;
  gSize = 0.62 + 0.3 * rnd(s, 32);
  float a = uFrom.w + t - uT;
  if (uFrom.w >= 0.0 && a < 3.6) {
    // three in four ride one of 420 rays, bright at the tip; the rest is loose dust
    bool loose = rnd(id, 44) < 0.25; int ray = loose ? id : id % 420 + 900000; float lag = loose ? rnd(id, 45) : pow(rnd(id, 45), 1.6), slow = rnd(id, 40), back = smoothstep(0.55 + 1.1 * slow, 1.7 + 1.3 * slow, a);
    vec3 dir = onSphere(rnd(ray, 41), rnd(ray, 42)), out_ = uFrom.xyz + dir * (0.6 + 1.5 * rnd(ray, 46)) * (1.0 - 0.6 * lag) * (1.0 - exp(-max(a, 0.0) * 3.4)) * vec3(1.0, 1.0, 0.7);
    out_.y -= 0.16 * a * a; out_ += flow(out_ * 1.5, uT * 0.6) * 0.12 * min(a, 1.0);
    vec3 way = mix(out_, home, back); float mid = back * (1.0 - back) * 4.0, w = 1.6 * mid; way.xy += vec2(-(home - out_).y, (home - out_).x) * 0.22 * w * 0.6;
    light = mix((loose ? 1.2 * pow(rnd(id, 43), 6.0) : 0.05 + 0.75 * pow(1.0 - lag, 5.0)) * (1.0 + 2.0 * exp(-a * 4.0)) * smoothstep(0.0, 0.06, a), light, back * back);
    return way;
  }
  return home;
}`,
      at: (t) => {
        const light = o.light(t), b = o.burst?.();
        if (!this.filled || light <= 0) return null;
        const area = (this.box[2] - this.box[0]) * (this.box[3] - this.box[1]);
        return { uBox: this.box, uHalf: o.half(), uNewest: this.newest, uStep: this.step, uHead: this.head, uKept: this.filled, uFrom: b ? [...b.at, Math.max(0, t - b.born)] : [0, 0, 0, -1], uLight: light * Math.sqrt(area), uShutter: 1 / 70 };
      },
    };
  }

  close() {
    (this.video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    this.worker.terminate();
  }
}
