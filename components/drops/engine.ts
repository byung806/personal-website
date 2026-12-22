import { dropImage, type ShowcaseItem } from '@/content/showcase';
import { fragment, vertex } from './shader';

const PICTURE = 768;
const REST = [0.62, 0.66, 0.74];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export type Drops = { open: (index: number) => void; hover: (index: number) => void; press: (index: number) => void; stop: () => void };

/**
 * Runs the droplets on `canvas`, which covers `stage`. Returns null when the browser can't draw them quickly (no
 * WebGL2, or only a software one); the plain images underneath are the page then.
 */
export function startDrops(
  canvas: HTMLCanvasElement,
  labels: HTMLElement[],
  items: ShowcaseItem[],
  { from, onReady, onSlow }: { from: number; onReady: () => void; onSlow: () => void },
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
  const at = Object.fromEntries(['size', 'tint', 'scale', 'drops', 'motion', 'wobble'].map((n) => [n, gl.getUniformLocation(program, n)]));

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, PICTURE, PICTURE, items.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);

  let stopped = false;
  let frame = 0;
  let W = 0, H = 0, phone = false, density = 1, quality = 1;
  const measure = () => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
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
  // A swollen drop covers the visible part of the page
  const full = () => [W / 2, scrollY + innerHeight / 2, Math.hypot(W, innerHeight) * 0.62];

  const state = items.map((_, i) => {
    const [x, y, r] = i === from ? full() : home(i);
    return { x, y, r, vx: 0, vy: 0, vr: 0 };
  });
  const data = { drops: new Float32Array(items.length * 4), motion: new Float32Array(items.length * 4), wobble: new Float32Array(items.length * 4) };
  let tint = [...REST];
  let mouse: [number, number] | null = null;
  let focused = -1;
  let opened = -1;
  let pressed = -1;

  const move = (e: PointerEvent) => { mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY + scrollY] : null; };
  const leave = () => { mouse = null; };
  addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);

  let last = 0;
  let slow = 0, counted = 0;
  const draw = (now: number) => {
    if (stopped) return;
    frame = requestAnimationFrame(draw);
    const gap = last ? now - last : 16;
    const dt = Math.min(0.033, gap / 1000);
    last = now;

    // Too slow for this machine: draw fewer pixels, then give up and leave the plain images
    if (gap < 250 && opened < 0) {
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
    if (mouse && opened < 0) {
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
      if (opened === i) {
        [tx, ty, tr] = full();
      } else if (opened >= 0) { // pushed out of the way
        const [cx, cy] = full();
        const a = Math.atan2(ty - cy, tx - cx);
        tx += Math.cos(a) * W * 0.5;
        ty += Math.sin(a) * innerHeight * 0.5;
      } else if (hovered === i) {
        tr *= pressed === i ? 0.97 : 1.09;
        if (mouse) { tx += (mouse[0] - tx) * 0.12; ty += (mouse[1] - ty) * 0.12; }
      } else if (hovered >= 0) {
        const o = state[hovered];
        const dx = tx - o.x, dy = ty - o.y, l = Math.hypot(dx, dy) || 1;
        tx += (dx / l) * 10;
        ty += (dy / l) * 10;
      }
      const [k, c] = opened === i ? [38, 12] : [60, 8.5];
      s.vx += ((tx - s.x) * k - s.vx * c) * dt;
      s.vy += ((ty - s.y) * k - s.vy * c) * dt;
      s.vr += ((tr - s.r) * k - s.vr * c) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r = Math.max(2, s.r + s.vr * dt);

      const wet = 1 - Math.min(1, Math.max(0, (s.r - unit * 0.26) / (unit * 0.3)));
      data.drops.set([s.x * density, s.y * density, s.r * density, wet], i * 4);
      data.motion.set([s.vx / 900, s.vy / 900, 1 + (1 - wet) * 0.35, 1], i * 4);
      const p = now / 1430 + i * 2, q = -now / 1110 + i;
      data.wobble.set([Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)], i * 4);
      labels[i].style.transform = `translate(${(s.x - hx).toFixed(1)}px, ${(s.y + s.r - hy - hr).toFixed(1)}px)`;
    });

    const active = opened >= 0 ? opened : hovered;
    const target = active < 0 ? REST : rgb(items[active].color);
    tint = tint.map((v, i) => v + (target[i] - v) * 0.05);

    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.scale, density);
    gl.uniform3fv(at.tint, tint);
    gl.uniform4fv(at.drops, data.drops);
    gl.uniform4fv(at.motion, data.motion);
    gl.uniform4fv(at.wobble, data.wobble);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  Promise.all(items.map(async (item, i) => {
    const picture = await createImageBitmap(await (await fetch(dropImage(item.id))).blob());
    if (stopped) return;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, PICTURE, PICTURE, 1, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    picture.close();
  })).then(() => {
    if (stopped) return;
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    // they land one after another, each with a wobble
    state.forEach((s, i) => { if (i !== from) setTimeout(() => { s.vr -= s.r * 1.9; s.vy += s.r * 0.8; }, i * 55); });
    draw(performance.now());
    onReady();
  }, onSlow);

  return {
    open: (i) => { opened = i; },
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
