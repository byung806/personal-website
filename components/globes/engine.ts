import * as THREE from 'three';

import { glassMaterial, roomMaterial, screenMaterial } from './glass';
import { Snow } from './snow';
import { buildWorlds, drawn, put, solid, type World } from './worlds';

export type Globes = {
  show: (index: number) => void;
  /** The camera goes into the centred globe, or comes back out. */
  dive: (inside: boolean) => void;
  /** Stops drawing while an experiment covers the shelf. */
  sleep: (asleep: boolean) => void;
  shake: () => void;
  stop: () => void;
};
type Options = {
  start: number;
  onShow: (index: number) => void;
  onOpen: (x: number, y: number) => void;
  onShaken: () => void;
  onReady: () => void;
  onSlow: () => void;
};

const GAP = 2.75;
const COLLAR = -0.63; // where the ball meets its base
const TABLE = -1.24;

/** The room the glass and lacquer reflect: a big soft window and a warm bounce. */
function surroundings(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const lamp = (color: string, power: number, size: [number, number], at: [number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#8d8a90', side: THREE.BackSide })));
  lamp('#fff6ea', 9, [6, 8], [-8, 8, 6]);
  lamp('#dfeaff', 3, [3, 9], [10, 3, 3]);
  lamp('#ffe2c4', 1.6, [14, 8], [0, -9, 4]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return map;
}

/** Turned and lacquered, with the globe's name on a brass plate. */
function base(world: World, font: string) {
  const group = new THREE.Group();
  const shape = ([[0, TABLE], [0.9, TABLE], [0.925, TABLE + 0.012], [0.93, TABLE + 0.045], [0.915, TABLE + 0.075], [0.875, TABLE + 0.09], [0.862, TABLE + 0.12], [0.838, TABLE + 0.42], [0.835, TABLE + 0.45], [0.85, TABLE + 0.47], [0.868, TABLE + 0.5], [0.868, TABLE + 0.535], [0.85, TABLE + 0.565], [0.81, TABLE + 0.6], [0.783, TABLE + 0.625], [0.77, COLLAR + 0.012], [0, COLLAR + 0.012]] as const).map(([x, y]) => new THREE.Vector2(x, y));
  const lacquer = new THREE.MeshPhysicalMaterial({ color: world.base, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 });
  put(group, new THREE.LatheGeometry(shape, 96), lacquer);

  const plate = drawn(1024, 208, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 208);
    g.addColorStop(0, '#f3d695'); g.addColorStop(1, '#d9b36a');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 208);
    c.strokeStyle = 'rgba(92,62,18,.5)'; c.lineWidth = 4; c.beginPath(); c.roundRect(16, 16, 992, 176, 22); c.stroke();
    c.font = `600 104px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '-1px';
    c.fillStyle = 'rgba(255,246,214,.8)'; c.fillText(world.name, 512, 109);
    c.fillStyle = '#4e3511'; c.fillText(world.name, 512, 106);
  });
  const wide = 1.02;
  const curve = new THREE.CylinderGeometry(0.862, 0.875, 0.19, 48, 1, true, -wide / 2, wide);
  put(group, curve, solid('#ffffff', { map: plate, metal: 0.3, rough: 0.34, side: THREE.DoubleSide }), [0, TABLE + 0.272, 0]);
  return group;
}

/** The water's own colour, on the far wall of the ball. */
function sky([top, bottom, opacity]: World['sky']) {
  const material = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) }, opacity: { value: opacity } },
    vertexShader: 'varying float h; void main() { h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; uniform vec3 top; uniform vec3 bottom; uniform float opacity; void main() { gl_FragColor = vec4(mix(bottom, top, smoothstep(-.45, .75, h)), opacity); }',
    side: THREE.BackSide, transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.985, 48, 32), material);
  mesh.renderOrder = -1;
  return mesh;
}

/** Runs the shelf of globes on `canvas`. Returns null when the browser has no fast WebGL2; the tiles are the page then. */
export async function startGlobes(canvas: HTMLCanvasElement, { start, onShow, onOpen, onShaken, onReady, onSlow }: Options): Promise<Globes | null> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const font = getComputedStyle(document.body).fontFamily;
  await document.fonts.load(`600 40px ${font}`).catch(() => {});

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });

  const scene = new THREE.Scene();
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 0.62;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.5);
  sun.position.set(-3.2, 5.4, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.012;
  Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 3, bottom: -3, near: 1, far: 16 });
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b59a86', 0.5));

  const room = roomMaterial();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), room);
  wall.frustumCulled = false;
  wall.renderOrder = -10;
  scene.add(wall);

  const screen = new THREE.Scene();
  const view = screenMaterial();
  view.uniforms.picture.value = target.texture;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), view);
  quad.frustumCulled = false;
  screen.add(quad);
  const front = new THREE.Scene(); // the glass and its brass ring, drawn over the finished picture
  front.environment = scene.environment;
  const brass = solid('#e0b866', { metal: 1, rough: 0.25 });

  const contact = drawn(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 60, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.35, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  });
  const caustic = drawn(256, 256, (c) => { // what the ball focuses onto the table
    for (const [x, y, r, a] of [[128, 128, 120, 0.5], [118, 122, 62, 0.6], [150, 138, 34, 0.7]]) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    }
  });
  const flat = (map: THREE.Texture, color: string, opacity: number, w: number, h: number, additive = false) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    mesh.renderOrder = -5;
    return mesh;
  };

  const globes = buildWorlds.map((build) => {
    const world = build();
    const group = new THREE.Group(), inside = new THREE.Group();
    const snow = new Snow(world.flakes);
    inside.add(world.scene, snow.mesh);
    group.add(sky(world.sky), inside, base(world, font));
    const under = flat(contact, '#1a0f22', 0.55, 2.5, 2.5), cast = flat(contact, '#1a0f22', 0.3, 3.7, 2.2), light = flat(caustic, world.sky[1], 0.42, 1.9, 1.3, true);
    scene.add(group, under, cast, light);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 72, 0, Math.PI * 2, 0, Math.acos(COLLAR)), glassMaterial());
    glass.material.uniforms.picture.value = target.texture;
    put(glass, new THREE.TorusGeometry(0.788, 0.015, 12, 96), brass, [0, COLLAR + 0.012, 0], [Math.PI / 2, 0, 0]);
    front.add(glass);
    return {
      world, group, inside, snow, under, cast, light, glass,
      offset: new THREE.Vector3(), speed: new THREE.Vector3(), // where the hand (or its spring) has it
      tilt: new THREE.Vector2(), tiltSpeed: new THREE.Vector2(),
      last: new THREE.Vector3(), lastSpeed: new THREE.Vector3(), fresh: true,
      lively: 0, scale: 1, squash: 0,
    };
  });

  let W = 1, H = 1, quality = 1, phone = false, distance = 9, disposed = false, asleep = false, frame = 0;
  const measure = () => {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    phone = W < 768;
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 2 : 1.5) * quality);
    renderer.setSize(W, H, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    target.setSize(size.x, size.y);
    camera.aspect = W / H;
    // the whole globe with air around it, whichever way the screen is short
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    distance = Math.max(2.02 / half, (phone ? 1.24 : 1.9) / (half * camera.aspect));
    camera.updateProjectionMatrix();
    room.uniforms.aspect.value = camera.aspect;
    globes.forEach((g) => g.glass.material.uniforms.resolution.value.copy(size));
  };
  const observer = new ResizeObserver(measure);
  observer.observe(canvas);
  measure();

  let shown = start, at = start, atSpeed = 0;
  let depth = 0, inside = false; // the dive, 0..1
  const pointer = new THREE.Vector2(), look = new THREE.Vector2();
  let hovered = -1;
  let busy = true; // something is moving faster than the idle sway
  const tint = new THREE.Color(globes[start].world.room);

  const spot = (i: number) => {
    const p = globes[i].group.position.clone().project(camera);
    const e = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(globes[i].scale).add(globes[i].group.position).project(camera);
    return { x: (p.x * 0.5 + 0.5) * W, y: (0.5 - p.y * 0.5) * H, r: Math.abs(e.y - p.y) * 0.5 * H };
  };
  /** The globe (ball or base) under a point on the canvas. */
  const under = (x: number, y: number) => globes.findIndex((g, i) => {
    if (!g.group.visible) return false;
    const s = spot(i);
    return Math.hypot(x - s.x, y - s.y) < s.r || (Math.abs(x - s.x) < s.r * 0.93 && y > s.y && y < s.y + s.r * 1.32);
  });
  const show = (index: number) => {
    const next = Math.max(0, Math.min(globes.length - 1, index));
    if (next === shown) return;
    shown = next;
    busy = true;
    onShow(next);
  };
  const shake = () => {
    busy = true;
    const g = globes[shown];
    g.speed.set(7, 5, 0);
    g.tiltSpeed.set(1.5, -6);
    g.snow.stir(new THREE.Vector3(4.5, 0, 1.5));
  };

  // One gesture: hold the centred globe and it's in your hand; drag anywhere else and the shelf slides
  type Grab = { id: number; x: number; y: number; time: number; on: number; from: number; moved: number; travel: number; vx: number; lastX: number; lastT: number };
  let grab: Grab | null = null;
  const held = new THREE.Vector3();
  const local = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
  const unit = () => (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / H; // world units per pixel

  const down = (e: PointerEvent) => {
    if (grab || inside || e.button) return;
    busy = true;
    const [x, y] = local(e), on = under(x, y);
    grab = { id: e.pointerId, x, y, time: e.timeStamp, on, from: at, moved: 0, travel: 0, vx: 0, lastX: x, lastT: e.timeStamp };
    held.copy(globes[shown].offset);
    canvas.setPointerCapture(e.pointerId);
    if (on === shown) globes[shown].squash = 1;
    cursor(on);
  };
  const move = (e: PointerEvent) => {
    const [x, y] = local(e);
    busy = true;
    if (e.pointerType === 'mouse') pointer.set((x / W) * 2 - 1, (y / H) * 2 - 1);
    if (!grab) { hovered = e.pointerType === 'mouse' ? under(x, y) : -1; cursor(hovered); return; }
    if (e.pointerId !== grab.id) return;
    const dx = x - grab.x, dy = y - grab.y;
    grab.travel += Math.abs(x - grab.lastX);
    grab.moved = Math.max(grab.moved, Math.hypot(dx, dy));
    grab.vx = THREE.MathUtils.lerp(grab.vx, (x - grab.lastX) / Math.max(1, e.timeStamp - grab.lastT), 0.4);
    grab.lastX = x; grab.lastT = e.timeStamp;
    if (grab.on !== shown) {
      const raw = grab.from - (dx * unit()) / GAP, end = globes.length - 1;
      at = raw < 0 ? raw * 0.3 : raw > end ? end + (raw - end) * 0.3 : raw; // rubber-bands past the ends
      atSpeed = 0;
    } else {
      const reach = Math.hypot(dx, dy) * unit(), soft = reach ? (1.5 * (1 - Math.exp(-reach / 1.5))) / reach : 0;
      held.set(dx * unit() * soft, Math.max(-0.02, -dy * unit() * soft), 0);
    }
  };
  const up = (e: PointerEvent) => {
    if (!grab || e.pointerId !== grab.id) return;
    const g = grab, dx = g.lastX - g.x;
    grab = null;
    globes[shown].squash = 0;
    if (e.type === 'pointercancel') return;
    if (g.moved < 7) {
      if (g.on === shown) onOpen(g.x, g.y);
      else if (g.on >= 0) show(g.on);
    } else if (g.on !== shown) {
      const coast = at - (g.vx * 180 * unit()) / GAP;
      const next = Math.round(coast);
      show(next === Math.round(g.from) && Math.abs(g.vx) > 0.35 ? next - Math.sign(g.vx) : next);
    } else if (e.pointerType === 'touch' && Math.abs(dx) > W * 0.16 && Math.abs(dx) > g.travel * 0.85 && Math.abs(g.vx) > 0.15) {
      show(shown - Math.sign(dx)); // a clean swipe across the globe still turns the shelf
    } else if (g.travel > 160) onShaken();
    hovered = -1;
    cursor(-1);
  };
  const cursor = (on: number) => { canvas.style.cursor = grab ? 'grabbing' : on < 0 ? '' : on === shown ? 'grab' : 'pointer'; };
  const leave = () => { busy = true; if (!grab) { hovered = -1; pointer.set(0, 0); } };
  let wheeled = 0, wheelAt = 0;
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (inside) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.timeStamp - wheelAt > 160) wheeled = 0;
    const before = wheeled;
    wheelAt = e.timeStamp;
    wheeled += d;
    // one globe per flick, then one more for every long stretch of scrolling
    if (Math.floor(Math.abs(wheeled) / 260 + 0.88) > Math.floor(Math.abs(before) / 260 + 0.88)) show(shown + Math.sign(d));
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('wheel', wheel, { passive: false });

  const spring = (value: number, speed: number, to: number, k: number, c: number, dt: number) => speed + ((to - value) * k - speed * c) * dt;
  const push = new THREE.Vector3(), now3 = new THREE.Vector3(), axis = new THREE.Vector3(0, 1, 0);
  let last = 0, ticked = 0, counted = 0, slow = 0, slowish = 0, age = 0, odd = false;

  const draw = (time: number) => {
    frame = requestAnimationFrame(draw);
    if (asleep || document.hidden) { last = ticked = 0; return; }
    const tick = ticked ? time - ticked : 16;
    ticked = time;
    age += tick;
    if (tick < 250 && age > 1500) { // too slow for this machine: fewer pixels, then give up
      counted++;
      if (tick > 42) slow++; // a steady 30 fps (Safari in Low Power Mode) is fine
      if (busy && tick > 24) slowish++;
      if (counted === 90) {
        if (slowish > 60 && quality === 1) { quality = 0.8; measure(); }
        if (slow > 45) {
          if (quality < 0.55) return onSlow();
          quality *= 0.75;
          measure();
        }
        counted = slow = slowish = 0;
      }
    }

    // Every frame while it's in your hand or sliding, 60 a second while things settle, 30 for the idle sway
    if (last && time - last < (grab || Math.abs(shown - at) > 0.002 ? 0 : busy ? 13 : 30)) return;
    const gap = last ? time - last : 16;
    last = time;
    const now = time / 1000;

    const total = Math.min(0.05, Math.max(0, gap / 1000)), steps = Math.ceil(total / 0.009) || 1, dt = total / steps;
    for (let n = 0; n < steps; n++) {
      if (!grab || grab.on === shown) { atSpeed = spring(at, atSpeed, shown, 74, 14.5, dt); at += atSpeed * dt; }
      globes.forEach((g, i) => {
        const mine = grab && grab.on === shown && i === shown;
        const [k, c] = mine ? [420, 30] : [120, 9];
        g.speed.x = spring(g.offset.x, g.speed.x, mine ? held.x : 0, k, c, dt);
        g.speed.y = spring(g.offset.y, g.speed.y, mine ? held.y + 0.06 : i === shown && hovered === i ? 0.05 : 0, k, c, dt);
        g.offset.addScaledVector(g.speed, dt);
        if (g.offset.y < 0) { g.offset.y = 0; g.speed.y *= -0.25; } // lands on the table
        g.tiltSpeed.x = spring(g.tilt.x, g.tiltSpeed.x, mine ? held.y * 0.16 : 0, 130, 10, dt);
        g.tiltSpeed.y = spring(g.tilt.y, g.tiltSpeed.y, mine ? -g.speed.x * 0.045 : 0, 130, 10, dt);
        g.tilt.addScaledVector(g.tiltSpeed, dt);
      });
    }
    const ease = (rate: number) => 1 - Math.exp(-total * rate);
    depth += ((inside ? 1 : 0) - depth) * ease(inside ? 4.2 : 5.5);
    look.lerp(pointer, ease(5));

    busy = !!grab || Math.abs(shown - at) > 0.002 || Math.abs(atSpeed) > 0.01 || Math.abs((inside ? 1 : 0) - depth) > 0.002 || look.distanceTo(pointer) > 0.005;
    const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    globes.forEach((g, i) => {
      const d = i - at, away = Math.min(1, Math.abs(d));
      const x = d * GAP + g.offset.x - Math.sign(d) * Math.max(0, Math.abs(d) - 1) * 0.2, z = -1.25 * away * away;
      const near = Math.abs(d) < 2.6;
      g.under.visible = g.cast.visible = g.light.visible = near;
      // a ball past the edge of the screen isn't drawn, shadowed or simulated (its soft shadow may still reach in)
      g.group.visible = g.glass.visible = near && Math.abs(x) - 1.4 < slope * (camera.position.z - z);
      const lively = i === shown && (hovered === i || (grab?.on === shown && grab.on === i)) ? 1 : 0;
      g.lively += (lively - g.lively) * ease(6);
      g.scale = 1 - 0.2 * away - 0.02 * g.squash * (i === shown ? 1 : 0);
      const floor = TABLE * (1 - g.scale); // still standing on the table when it's smaller
      g.group.position.set(x, floor + g.offset.y, z);
      g.group.scale.setScalar(g.scale);
      g.group.rotation.set(-g.tilt.x, 0, g.tilt.y);
      g.inside.rotation.y = Math.sin(now * 0.22 + i) * 0.32 + look.x * 0.28 * (1 - away) - d * 0.55;

      if (!g.group.visible) {
        g.fresh = true;
      } else {
        // the water feels every change of speed: a shake, a bump on the table, or the shelf sliding past
        now3.copy(g.group.position);
        if (total > 0) {
          push.copy(now3).sub(g.last).divideScalar(total);
          if (!g.fresh) {
            const change = push.clone().sub(g.lastSpeed);
            g.snow.stir(change.multiplyScalar(0.55).applyAxisAngle(axis, -g.inside.rotation.y));
          } else push.set(0, 0, 0);
          g.lastSpeed.copy(push);
          g.fresh = false;
        }
        g.last.copy(now3);
        g.snow.step(total, now);
        g.world.animate?.(now + i * 3, g.lively);
        busy ||= g.snow.stirred || g.speed.lengthSq() + g.tiltSpeed.lengthSq() > 1e-4 || Math.abs(g.lively - lively) > 0.01;
      }

      const lift = Math.max(0, g.offset.y);
      g.under.position.set(g.group.position.x + lift * 0.3, TABLE + 0.002, g.group.position.z);
      g.under.scale.setScalar(g.scale * (1 + lift * 0.35));
      g.under.material.opacity = 0.55 / (1 + lift * 3.2);
      g.cast.position.set(g.group.position.x + 0.62 * g.scale + lift * 0.9, TABLE + 0.001, g.group.position.z - 0.34 - lift * 0.4);
      g.cast.scale.setScalar(g.scale * (1 + lift * 0.3));
      g.cast.material.opacity = 0.3 / (1 + lift * 1.4);
      g.light.position.set(g.group.position.x + 0.98 * g.scale + lift * 0.4, TABLE + 0.004, g.group.position.z + 0.16);
      g.light.scale.setScalar(g.scale * (1 + lift * 0.4));
      g.light.material.opacity = 0.34 / (1 + lift);
      g.glass.position.copy(g.group.position);
      g.glass.quaternion.copy(g.group.quaternion);
      g.glass.scale.copy(g.group.scale);
    });

    const from = Math.max(0, Math.min(globes.length - 1, Math.floor(at)));
    tint.set(globes[from].world.room).lerp(new THREE.Color(globes[Math.min(globes.length - 1, from + 1)].world.room), THREE.MathUtils.clamp(at - from, 0, 1));
    room.uniforms.color.value.copy(tint);

    const away = distance * (1 - depth) + 1.25 * depth, rise = 0.2 * (1 - depth);
    camera.position.set(look.x * 0.22 * (1 - depth), -0.14 * (1 - depth) + Math.sin(rise) * away - look.y * 0.08, Math.cos(rise) * away);
    camera.lookAt(0, -0.14 * (1 - depth), 0);
    camera.updateMatrixWorld();
    const pixels = renderer.getPixelRatio();
    globes.forEach((g, i) => {
      if (!g.glass.visible) return;
      g.glass.material.uniforms.radius.value = spot(i).r * pixels;
      g.glass.material.uniforms.room.value.copy(tint);
    });

    renderer.shadowMap.needsUpdate = (odd = !odd); // every other frame is plenty for soft shadows
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(screen, camera);
    renderer.render(front, camera);
  };

  const wake = () => { last = 0; };
  document.addEventListener('visibilitychange', wake);
  camera.position.set(0, 0, distance);
  camera.updateMatrixWorld();
  // Shaders depend on where they draw to and on how many lights are on (Pomodoro has its own), so each set is made
  // for what it will really meet. Otherwise the first frame, or the first slide, stops to make them again.
  const lit = globes.find((g) => g.world.lamp)!;
  const compile = (lamp: boolean) => {
    lit.group.visible = lamp;
    renderer.setRenderTarget(target);
    const done = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    return done;
  };
  const lamp = globes.indexOf(lit) - start < 2;
  await Promise.all([compile(lamp), renderer.compileAsync(front, camera), renderer.compileAsync(screen, camera)]);

  /** Once the page is up and nobody is touching it, readies the worlds off screen, one at a time, so sliding to them never waits. */
  const prepare = async () => {
    const quiet = async () => { do await new Promise((next) => setTimeout(next, 250)); while (!disposed && (busy || grab || asleep || inside || document.hidden)); return !disposed; };
    if (!(await quiet())) return;
    await compile(!lamp);
    const speck = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    for (const g of [...globes].sort((a, b) => Math.abs(globes.indexOf(a) - start) - Math.abs(globes.indexOf(b) - start))) {
      if (!(await quiet())) break;
      if (g.group.visible) continue;
      const seen = globes.map((o) => o.group.visible);
      globes.forEach((o) => { o.group.visible = o === g; });
      g.group.position.set(0, 0, 0);
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(speck);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      globes.forEach((o, i) => { o.group.visible = seen[i]; }); // the next frame puts everything back in place
      odd = false;
    }
    speck.dispose();
  };
  if (!disposed) {
    draw(performance.now());
    onReady();
    prepare();
    globes[start].snow.stir(new THREE.Vector3(5, 0, 2)); // arrives mid-flurry
  }

  return {
    show: (i) => { shown = i; busy = true; },
    dive: (into) => { inside = into; busy = true; if (into) { hovered = -1; canvas.style.cursor = ''; } else globes[shown].snow.stir(new THREE.Vector3(4, 0, 2)); },
    sleep: (value) => { asleep = value; last = ticked = 0; busy = true; },
    shake,
    stop: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', wake);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
