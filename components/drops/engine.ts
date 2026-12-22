import { dropImage, painting, type ShowcaseItem } from '@/content/showcase';
import { BACK_MS, ease, OUT_MS, type Pose } from '@/lib/flight';
import { type Outline, outlines } from './outline';
import { fragment, vertex } from './shader';

const PICTURE = 768;
const REST = [0.62, 0.66, 0.74];
const WINTER = [0.36, 0.46, 0.62];
const EVAPORATED = -9999;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export type Drops = {
  canvas: HTMLCanvasElement;
  /** Loads the clean painting a droplet turns into. */
  prepare: (index: number) => Promise<boolean>;
  /** The droplet flattens into its framed painting at `pose`. The canvas has just become a full-screen layer. */
  open: (index: number, pose: Pose) => void;
  /** The painting this started as (`from`) goes back into its droplet. */
  close: () => void;
  spot: (index: number) => { x: number; y: number; r: number };
  hover: (index: number) => void; press: (index: number) => void;
  stop: () => void;
};

/**
 * Runs the droplets on `canvas`, which covers `stage`. Returns null when the browser can't draw them quickly (no
 * WebGL2, or only a software one); the plain images underneath are the page then.
 */
export function startDrops(
  canvas: HTMLCanvasElement,
  labels: HTMLElement[],
  items: ShowcaseItem[],
  { from, pose, onReady, onSlow }: { from: number; pose?: () => Pose; onReady: () => void; onSlow: () => void },
): Drops | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment(items.length)]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const at = Object.fromEntries(['size', 'tint', 'scale', 'drops', 'motion', 'wobble', 'card', 'box', 'look', 'under', 'blank', 'winter', 'clean'].map((n) => [n, gl.getUniformLocation(program, n)]));

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, PICTURE, PICTURE, items.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);

  gl.uniform1i(at.clean, 1);
  let prepared = -1;
  let preparing: Promise<boolean> = Promise.resolve(false);
  const prepare = (i: number) => {
    if (prepared === i || card) return preparing;
    prepared = i;
    preparing = fetch(painting(items[i].id)).then((r) => r.blob()).then(createImageBitmap).then((picture) => {
      if (stopped || prepared !== i) return false;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
      picture.close();
      return true;
    }).catch(() => { prepared = -1; return false; });
    return preparing;
  };

  // The droplet that is its framed painting right now, or on the way there or back. `start` is 0 while it waits.
  let card: { index: number; pose: Pose; back: boolean; start: number; x: number; y: number; r: number } | null = null;
  let layer = false; // the canvas is a full-screen layer over the next page, not the homepage any more
  let stopped = false;
  let frame = 0;
  let W = 0, H = 0, phone = false, density = 1, quality = 1;
  const measure = () => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!W) return; // between two places in the document
    phone = W < 768;
    density = Math.min(devicePixelRatio, phone ? 2 : 1.5) * quality;
    canvas.width = Math.round(W * density);
    canvas.height = Math.round(H * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const observer = new ResizeObserver(measure);
  observer.observe(canvas);
  measure();

  const home = (i: number) => {
    const [x, y, r] = phone ? items[i].phone : items[i].desktop;
    return phone ? [x * W, y * W, r * W] : [x * W, y * H, r * Math.min(W, H * 1.6)];
  };
  const state = items.map((_, i) => {
    const [x, y, r] = home(i);
    return { x, y, r, vx: 0, vy: 0, vr: 0 };
  });
  const data = { drops: new Float32Array(items.length * 4), motion: new Float32Array(items.length * 4), wobble: new Float32Array(items.length * 4) };
  let tint = [...(document.documentElement.classList.contains('snow-day') ? WINTER : REST)];
  const outline: Outline[] = items.map((_, i) => ({ x: 0, y: 0, r: 0, wobble: data.wobble.subarray(i * 4, i * 4 + 4) }));
  labels.forEach((l, i) => outlines.set(l.parentElement!, outline[i]));
  gl.uniform4f(at.look, 1, 0, 0, 0);
  let mouse: [number, number] | null = null;
  let focused = -1;
  let winter = document.documentElement.classList.contains('snow-day') ? 1 : 0;
  let pressed = -1;

  const move = (e: PointerEvent) => { mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY + scrollY] : null; };
  const leave = () => { mouse = null; };
  addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);

  // One shape and one picture the whole way: the circle's corners square off while the painting grows evenly inside it
  const drawCard = (now: number, unit: number) => {
    const c = card!;
    const { index: i, pose, back } = c;
    const time = c.start ? now - c.start : 0;
    const t = Math.min(1, time / (back ? BACK_MS : OUT_MS));
    const p = back ? 1 - ease(t) : ease(t);
    const [hx, hy, hr] = back ? home(i) : [c.x, c.y, c.r];
    const mix = (a: number, b: number) => a + (b - a) * p;
    const top = back ? 0 : layer && location.pathname !== '/' ? -scrollY : 0;
    const x = mix(hx, pose.x), y = mix(hy, pose.y) + top;
    const w = mix(hr, pose.width / 2), h = mix(hr, pose.height / 2);
    const inner = [pose.width - pose.border * 2, pose.height - pose.border * 2];
    const edge = pose.border * smooth(0.3, 0.9, p);
    const painted = Math.max(mix((2 * hr) / 0.74, Math.max(inner[1], inner[0] / 1.6)), 2 * (h - edge), (2 * (w - edge)) / 1.6);
    const wet = 1 - smooth(0, 0.6, p);
    // The frame swings a little as it comes to rest on its nail
    const swing = back ? p : 1 - Math.exp(-time / 210) * Math.cos(time / 135);
    data.drops.set([x * density, y * density, Math.min(w, h) * density, wet], i * 4);
    data.motion.set([0, 0, 1, 1], i * 4);
    gl.uniform4f(at.box, w * density, h * density, Math.min(w, h) * (1 - smooth(0.2, 0.92, p)) * density, pose.angle * swing);
    gl.uniform4f(at.look, painted * density, edge * density, back ? 1 - smooth(0.85, 1, t) : smooth(60, 150, time), smooth(0.2, 1, p));
    gl.uniform2f(at.under, phone ? 60 : 100, phone ? 56 : 84);
    gl.uniform1f(at.blank, smooth(0, 0.55, p));
    if (back && t === 1) { // back in the water, with a plop
      const s = state[i];
      [s.x, s.y, s.r] = [hx, hy, hr];
      s.vx = s.vy = 0;
      s.vr = unit * 0.28;
      gl.uniform1f(at.blank, 0);
      gl.uniform4f(at.look, 1, 0, 0, 0);
      card = null;
    }
  };

  let last = 0;
  let slow = 0, counted = 0;
  const draw = (now: number) => {
    if (stopped) return;
    frame = requestAnimationFrame(draw);
    const gap = last ? now - last : 16;
    const dt = Math.min(0.033, gap / 1000);
    last = now;

    // Too slow for this machine: draw fewer pixels, then give up and leave the plain images
    if (gap < 250 && !card) {
      counted++;
      if (gap > 42) slow++; // a steady 30 fps (Safari in Low Power Mode) is fine
      if (counted === 90) {
        if (slow > 45) {
          if (quality <= 0.5) return onSlow();
          quality *= 0.7;
          measure();
        }
        counted = slow = 0;
      }
    }

    let hovered = focused;
    if (mouse && !card) {
      let best = 0;
      state.forEach((s, i) => {
        const d = Math.hypot(mouse![0] - s.x, mouse![1] - s.y) - s.r;
        if (d < best) { best = d; hovered = i; }
      });
    }

    const unit = phone ? W : Math.min(W, H * 1.6);
    state.forEach((s, i) => {
      const [hx, hy, hr] = home(i);
      let tx = hx + Math.sin(now / 2300 + i * 2) * 5;
      let ty = hy + Math.cos(now / 2700 + i) * 6;
      let tr = hr;
      if (card && card.index !== i && !(card.back && now - card.start > 40 + i * 40 && card.start)) {
        // The others evaporate, drifting out of the way; on the way back they condense again one after another
        const a = Math.atan2(s.y - state[card.index].y, s.x - state[card.index].x);
        [tx, ty] = card.back ? [hx, hy] : [s.x + Math.cos(a) * 30, s.y + Math.sin(a) * 30];
        tr = 0;
      } else if (hovered === i) {
        tr *= pressed === i ? 0.97 : 1.09;
        if (mouse) { tx += (mouse[0] - tx) * 0.12; ty += (mouse[1] - ty) * 0.12; }
      } else if (hovered >= 0) {
        const o = state[hovered];
        const dx = tx - o.x, dy = ty - o.y, l = Math.hypot(dx, dy) || 1;
        tx += (dx / l) * 10;
        ty += (dy / l) * 10;
      }
      const [k, c] = tr === 0 ? [150, 22] : [60, 8.5];
      s.vx += ((tx - s.x) * k - s.vx * c) * dt;
      s.vy += ((ty - s.y) * k - s.vy * c) * dt;
      s.vr += ((tr - s.r) * k - s.vr * c) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r = Math.max(2, s.r + s.vr * dt);

      const p = now / 1430 + i * 2, q = -now / 1110 + i;
      data.wobble.set([Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)], i * 4);
      if (card?.index === i) {
        outline[i].r = 0;
        return;
      }
      const gone = tr === 0 && s.r < hr * 0.12;
      data.drops.set([gone ? EVAPORATED : s.x * density, s.y * density, s.r * density, 1], i * 4);
      data.motion.set([s.vx / 900, s.vy / 900, 1, 1], i * 4);
      outline[i].x = s.x;
      outline[i].y = layer ? s.y : s.y - scrollY;
      outline[i].r = gone ? 0 : s.r;
      if (layer) return;
      labels[i].style.transform = `translate(${(s.x - hx).toFixed(1)}px, ${(s.y + s.r - hy - hr).toFixed(1)}px)`;
    });

    if (card) drawCard(now, unit);
    gl.uniform1i(at.card, card ? card.index : -1);
    winter += ((document.documentElement.classList.contains('snow-day') ? 1 : 0) - winter) * 0.05;
    gl.uniform1f(at.winter, winter);

    const active = card ? card.index : hovered;
    const target = active < 0 ? (winter > 0.5 ? WINTER : REST) : rgb(items[active].color);
    tint = tint.map((v, i) => v + (target[i] - v) * 0.05);

    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.scale, density);
    gl.uniform3fv(at.tint, tint);
    gl.uniform4fv(at.drops, data.drops);
    gl.uniform4fv(at.motion, data.motion);
    gl.uniform4fv(at.wobble, data.wobble);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  Promise.all([...(from >= 0 ? [prepare(from)] : []), ...items.map(async (item, i) => {
    const picture = await createImageBitmap(await (await fetch(dropImage(item.id))).blob());
    if (stopped) return;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, PICTURE, PICTURE, 1, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    picture.close();
  })]).then(() => {
    if (stopped) return;
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    if (from >= 0 && pose) {
      const at = pose();
      card = { index: from, pose: { ...at, y: at.y + scrollY }, back: true, start: 0, x: 0, y: 0, r: 0 };
      state.forEach((s) => { s.r = 0; });
    } else state.forEach((s, i) => { setTimeout(() => { s.vr -= s.r * 1.9; s.vy += s.r * 0.8; }, i * 55); }); // they land one after another, each with a wobble
    draw(performance.now());
    onReady();
  }, onSlow);

  return {
    canvas,
    prepare,
    open: (index, pose) => {
      layer = true;
      state.forEach((s) => { s.y -= scrollY; });
      const { x, y, r } = state[index];
      card = { index, pose, back: false, start: last, x, y, r };
      measure();
      cancelAnimationFrame(frame);
      draw(last + 1);
    },
    close: () => { if (card) card.start = last; },
    spot: (i) => {
      const [x, y, r] = card ? home(i) : [state[i].x, state[i].y, state[i].r];
      return { x, y: y - scrollY, r };
    },
    hover: (i) => { focused = i; },
    press: (i) => { pressed = i; },
    stop: () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
