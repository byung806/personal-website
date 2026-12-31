/**
 * White: a particle and line renderer that draws everything as light on black.
 *
 * Three things make the look: every grain is drawn as the streak it covers while the shutter is open (its own motion
 * and the camera's), streaks add up in a float buffer, and a glow plus a soft shoulder turns that sum into white.
 *
 * There is no simulation. A layer is a formula for where grain `id` is at time `t`, so any frame can be drawn on its
 * own, in any order, and always comes out the same. That is what lets a page play it live and a video renderer step it.
 *
 * No dependencies here: WebGL2 and a canvas. See README.md in this folder.
 */
import { DUST, LINE, BOX, HEAD, POST_VERT, DOWN, UP, FINAL } from './glsl';

export type Vec3 = [number, number, number];
type Value = number | readonly number[];

export type Camera = {
  eye: Vec3;
  at: Vec3;
  /** Radians, clockwise. */
  roll?: number;
};

export type Layer = {
  /**
   * dust: `vec3 at(int id, float t, out float light)` places grain `id`.
   * line: `vec3 at(int strand, float u, float t, out float light)` places the point `u` (0..1) along a strand.
   * box:  same as dust, drawn as a small hollow square. Set `gHalf` (px) to size it.
   */
  kind: 'dust' | 'line' | 'box';
  /** The `at` function plus any uniforms it needs. Helpers it can call are in glsl.ts. */
  glsl: string;
  /** Grains, strands or boxes. */
  count: number;
  /** line only: pieces per strand. */
  pieces?: number;
  /** Uniforms for this moment, or null while there is nothing to draw. `uLight`, `uSize` and `uShutter` are built in. */
  at: (t: number, clock: number) => Record<string, Value> | null;
  /** Not moved by the frame's field, for what surrounds the thing pulling. */
  apart?: boolean;
  /** Where the whole layer sits, if that moves: its motion then blurs like everything else. */
  origin?: (t: number) => Vec3;
  /** Float textures, read in `at` with texelFetch. */
  data?: Record<string, { width: number; height: number; values: Float32Array }>;
  /** Textures the layer keeps up to date itself: called with the right unit active, to bind (and fill) one. */
  bind?: Record<string, (gl: WebGL2RenderingContext) => void>;
  /** Also draw it upside down under this height, this bright. */
  mirror?: { y: number; light: number };
};

export type Look = {
  /** Overall brightness. */
  exposure: number;
  /** Strength of the glow. */
  glow: number;
  /** 0 keeps the glow tight, 1 spreads it into haze. */
  haze: number;
  /** Lifts the dim parts. */
  gamma: number;
  /** Film noise. */
  grain: number;
  /** How quickly grains soften away from the focus distance, in px. */
  blur: number;
  /** Colour of the light, 0..1 each. */
  ink: Vec3;
  /** Page colour behind it, or null for a transparent canvas to lay over anything. */
  paper: Vec3 | null;
};

/** Bends every layer at once: `pull` winds it all into a point, `touch` parts it around a point. */
export type Field = {
  pull?: { at: Vec3; amount: number; swirl: number };
  touch?: { at: Vec3; radius: number; push: number };
};

export type Frame = {
  camera: Camera;
  /** Where the camera was 1/36 s ago. Each layer blurs by its share of that. */
  before?: Camera;
  field?: Field;
  /** Seconds that never jump back, for rain and shimmer that must survive a loop. Defaults to t. */
  clock?: number;
  layers: Layer[];
  look?: Partial<Look>;
};

export const LOOK: Look = { exposure: 1, glow: 1.7, haze: 0.62, gamma: 1.6, grain: 0.014, blur: 2.2, ink: [1, 1, 1], paper: [0.004, 0.004, 0.005] };

/** At distance LENS from the eye, 1 unit is half the reference width. */
export const LENS = 4;
const REF_W = 1080, REF_H = 1180, LEVELS = 6;

type Program = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation> };
type Target = { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number };

export class White {
  readonly gl: WebGL2RenderingContext;
  /** Share of the dust that is drawn, 0..1. Fewer grains are each made brighter. */
  quality = 1;
  private format!: [internal: number, format: number, type: number];
  private programs = new Map<string, Program>();
  private textures = new WeakMap<Float32Array, WebGLTexture>();
  private chain: Target[] = [];
  private vao: WebGLVertexArrayObject;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, options: { keep?: boolean } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!options.keep }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('White needs WebGL2');
    this.gl = gl;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    const format = ([[gl.R16F, gl.RED, gl.HALF_FLOAT], [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT]] as [number, number, number][]).find((f) => this.renderable(f));
    if (!format) throw new Error('White needs float render targets');
    this.format = format;
    this.resize(canvas.width, canvas.height);
  }

  private renderable(format: [number, number, number]) {
    const gl = this.gl;
    this.format = format;
    const t = this.target(4, 4);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    this.free(t);
    return ok;
  }

  private target(w: number, h: number): Target {
    const gl = this.gl, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.format[0], w, h, 0, this.format[1], this.format[2], null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex, w, h };
  }
  private free(t: Target) { this.gl.deleteFramebuffer(t.fbo); this.gl.deleteTexture(t.tex); }

  /** Size in real pixels. */
  resize(w: number, h: number) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (this.chain[0]?.w === w && this.chain[0]?.h === h) return;
    this.canvas.width = w; this.canvas.height = h;
    this.chain.forEach((t) => this.free(t));
    this.chain = [this.target(w, h)];
    for (let i = 1; i <= LEVELS; i++) this.chain.push(this.target(Math.max(2, w >> i), Math.max(2, h >> i)));
  }

  /** px per reference px: the whole 1080 x 1180 reference frame always fits. */
  get scale() { return Math.min(this.canvas.width / REF_W, this.canvas.height / REF_H); }

  /** Canvas px to the point at the camera's focus distance under it (for a camera looking straight down -z). */
  unproject(x: number, y: number, camera: Camera): Vec3 {
    const unit = (REF_W / 2) * this.scale * (LENS / (camera.eye[2] - camera.at[2]));
    return [camera.at[0] + (x - this.canvas.width / 2) / unit, camera.at[1] - (y - this.canvas.height / 2) / unit, camera.at[2]];
  }

  private program(vert: string, frag: string): Program {
    const key = vert + frag, known = this.programs.get(key);
    if (known) return known;
    const gl = this.gl, program = gl.createProgram()!;
    const shaders = ([[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const).map(([type, source]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s);
      return s;
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`White shader: ${shaders.map((s) => gl.getShaderInfoLog(s)).join('\n')}${gl.getProgramInfoLog(program)}`);
    const uniforms = new Map<string, WebGLUniformLocation>();
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name, size } = gl.getActiveUniform(program, i)!;
      for (let k = 0; k < size; k++) { // arrays are listed once, as name[0]
        const one = size > 1 ? name.replace('[0]', `[${k}]`) : name;
        uniforms.set(one, gl.getUniformLocation(program, one)!);
      }
    }
    const made = { program, uniforms };
    this.programs.set(key, made);
    return made;
  }

  private layerProgram(layer: Layer) {
    const [tail, frag] = { dust: DUST, line: LINE, box: BOX }[layer.kind];
    return this.program(HEAD + layer.glsl + tail, frag);
  }

  /** Compiles a scene's shaders and uploads its data ahead of time, so nothing hitches on first use. */
  prepare(layers: Layer[]) {
    for (const layer of layers) {
      this.layerProgram(layer);
      for (const d of Object.values(layer.data ?? {})) this.texture(d);
    }
  }

  private texture({ width, height, values }: { width: number; height: number; values: Float32Array }) {
    const known = this.textures.get(values);
    if (known) return known;
    const gl = this.gl, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, values);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.textures.set(values, tex);
    return tex;
  }

  private set(p: Program, values: Record<string, Value>) {
    const gl = this.gl;
    for (const [name, v] of Object.entries(values)) {
      const at = p.uniforms.get(name);
      if (!at) continue;
      if (typeof v === 'number') gl.uniform1f(at, v);
      else if (v.length === 2) gl.uniform2fv(at, v);
      else if (v.length === 3) gl.uniform3fv(at, v);
      else if (v.length === 4) gl.uniform4fv(at, v);
      else gl.uniformMatrix3fv(at, false, v);
    }
  }

  render(t: number, frame: Frame) {
    const gl = this.gl, look = { ...LOOK, ...frame.look }, clock = frame.clock ?? t, scale = this.scale;
    const [w, h] = [this.canvas.width, this.canvas.height];
    const now = view(frame.camera), then = view(frame.before ?? frame.camera), field = frame.field ?? {}, eye0 = (frame.before ?? frame.camera).eye;
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.chain[0].fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const shared: Record<string, Value> = {
      uT: t, uClock: clock, uRes: [w, h], uScale: scale, uFocal: LENS * (REF_W / 2) * scale, uFocus: LENS, uBlur: look.blur,
      uEye: frame.camera.eye, uView: now,
      uPull: [...(field.pull?.at ?? [0, 0, 0]), field.pull?.amount ?? 0], uSwirl: field.pull?.swirl ?? 0,
      uTouch: [...(field.touch?.at ?? [0, 0, 0]), field.touch?.radius ?? 1], uPush: field.touch?.push ?? 0,
    };
    for (const layer of frame.layers) {
      const values = layer.at(t, clock);
      if (!values || values.uLight === 0) continue;
      const p = this.layerProgram(layer), pieces = layer.pieces ?? 1;
      const thin = layer.kind === 'dust' ? this.quality : 1, count = Math.ceil(layer.count * thin);
      gl.useProgram(p.program);
      const open = (values.uShutter as number) ?? 1 / 36, here = layer.origin?.(t), past = layer.origin?.(t - open), k = open * 36;
      this.set(p, { uSize: 1, uShutter: open, uShift: here && past ? past.map((v, i) => v - here[i]) : [0, 0, 0], ...shared, uEye0: blend(frame.camera.eye, eye0, k), uView0: blend(now, then, k), uPieces: pieces, uFlip: [0, 0], ...(layer.apart ? { uPull: [0, 0, 0, 0], uPush: 0 } : {}), ...values, uLight: ((values.uLight as number) ?? 1) / thin });
      Object.entries(layer.data ?? {}).forEach(([name, d], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, this.texture(d));
        gl.uniform1i(p.uniforms.get(name) ?? null, unit);
      });
      Object.entries(layer.bind ?? {}).forEach(([name, bind], i) => {
        const unit = Object.keys(layer.data ?? {}).length + i;
        gl.activeTexture(gl.TEXTURE0 + unit);
        bind(gl);
        gl.uniform1i(p.uniforms.get(name) ?? null, unit);
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count * pieces);
      if (layer.mirror) {
        this.set(p, { uFlip: [1, layer.mirror.y], uLight: (((values.uLight as number) ?? 1) / thin) * layer.mirror.light });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count * pieces);
      }
    }
    // the glow: halve it down, then add each size back up
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    const pass = (p: Program, from: Target, to: Target | null, values: Record<string, Value>) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null);
      gl.viewport(0, 0, to?.w ?? w, to?.h ?? h);
      gl.useProgram(p.program);
      gl.bindTexture(gl.TEXTURE_2D, from.tex);
      this.set(p, { uTexel: [1 / from.w, 1 / from.h], ...values });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const down = this.program(POST_VERT, DOWN), up = this.program(POST_VERT, UP), final = this.program(POST_VERT, FINAL);
    for (let i = 1; i <= LEVELS; i++) pass(down, this.chain[i - 1], this.chain[i], {});
    gl.enable(gl.BLEND);
    for (let i = LEVELS; i > 1; i--) pass(up, this.chain[i], this.chain[i - 1], { uGain: 0.35 + look.haze * 0.75 });
    gl.disable(gl.BLEND);
    gl.useProgram(final.program);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.chain[1].tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(final.uniforms.get('uGlowTex') ?? null, 1);
    pass(final, this.chain[0], null, {
      uExposure: look.exposure, uGlow: look.glow * 0.16, uGamma: 1 / look.gamma, uNoise: look.grain, uSeed: (clock * 60) % 997,
      uInk: look.ink, uPaper: [...(look.paper ?? [0, 0, 0]), look.paper ? 1 : 0], uTexelGlow: [1 / this.chain[1].w, 1 / this.chain[1].h],
    });
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

const blend = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);

/** World to camera rotation, column major. */
function view({ eye, at, roll = 0 }: Camera): number[] {
  const norm = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = norm(eye.map((e, i) => e - at[i])), x0 = norm(cross([0, 1, 0], z)), y0 = cross(z, x0), c = Math.cos(roll), s = Math.sin(roll);
  const x = x0.map((v, i) => v * c + y0[i] * s), y = y0.map((v, i) => v * c - x0[i] * s);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
