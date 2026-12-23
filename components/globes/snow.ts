import * as THREE from 'three';

/** What floats in a globe's water: small shapes that lift when the globe is moved and sink back to its ground. */
export type Flakes = { geometry: THREE.BufferGeometry; colors: string[]; count: number; size: number; sink: number; glow?: boolean; map?: THREE.Texture };

export const GROUND = -0.5;
/** Height of the mound every world stands on. */
export const groundAt = (x: number, z: number) => GROUND + 0.1 * (1 - Math.min(1, (x * x + z * z) / 0.72));

const WALL = 0.93;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

export class Snow {
  readonly mesh: THREE.InstancedMesh;
  private at: Float32Array;
  private speed: Float32Array;
  private spin: Float32Array; // angle x, angle y, own rate, own size
  private energy = 0;
  /** Something is still floating. Once everything has landed, `step` costs nothing until the next stir. */
  private moving = true;
  private swirl = new THREE.Vector3();

  constructor(private flakes: Flakes) {
    const { count, colors, glow, map = null } = flakes;
    const material = glow
      ? new THREE.MeshBasicMaterial({ map, transparent: !!map, depthWrite: !map, side: THREE.DoubleSide, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map, roughness: 0.75, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(flakes.geometry, material, count);
    this.mesh.frustumCulled = false;
    this.at = new Float32Array(count * 3);
    this.speed = new Float32Array(count * 3);
    this.spin = new Float32Array(count * 4);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.78;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      this.at.set([x, groundAt(x, z), z], i * 3);
      this.spin.set([Math.random() * 6, Math.random() * 6, Math.random() - 0.5, 0.6 + Math.random() * 0.7], i * 4);
      color.set(colors[i % colors.length]);
      if (glow) color.multiplyScalar(1.6);
      this.mesh.setColorAt(i, color);
    }
    this.step(0, 0);
  }

  /** Flakes are being thrown about, not just sinking. */
  get stirred() { return this.energy > 0.12; }

  /** The globe was moved: `push` is its change of speed, in the globe's own frame. */
  stir(push: THREE.Vector3) {
    const force = push.length();
    if (force < 0.02) return;
    this.energy = Math.min(1.5, this.energy + force * 0.16);
    this.swirl.x = THREE.MathUtils.clamp(this.swirl.x + push.z * 0.35, -2.2, 2.2);
    this.swirl.z = THREE.MathUtils.clamp(this.swirl.z - push.x * 0.35, -2.2, 2.2);
    this.swirl.y = THREE.MathUtils.clamp(this.swirl.y + push.x * 0.3, -2.4, 2.4);
  }

  step(dt: number, now: number) {
    const { at, speed, spin, swirl, flakes } = this;
    const energy = this.energy;
    if (dt && !this.moving && energy < 0.12) { this.calm(dt); return; }
    this.moving = false;
    const k = Math.min(1, dt * 3.2);
    for (let i = 0, j = 0; i < flakes.count; i++, j += 3) {
      let x = at[j], y = at[j + 1], z = at[j + 2];
      const floor = groundAt(x, z) + 0.004;
      const resting = y <= floor + 0.001;
      if (dt && !(resting && energy < 0.12)) {
        this.moving = true;
        const w = spin[i * 4 + 2];
        // the water turns as a whole, with smaller eddies on top; heavy flakes always sink a little
        const fx = swirl.y * z - swirl.z * y + Math.sin(y * 5 + now * 1.3 + w * 9) * energy * 0.55;
        const fy = swirl.z * x - swirl.x * z + (Math.sin(x * 4 + now * 1.7 + i) * 0.5 + 0.42) * energy * 0.95 - flakes.sink * (0.75 + w * 0.5);
        const fz = swirl.x * y - swirl.y * x + Math.cos(x * 5 - now * 1.1 + w * 7) * energy * 0.55;
        speed[j] += (fx - speed[j]) * k;
        speed[j + 1] += (fy - speed[j + 1]) * k;
        speed[j + 2] += (fz - speed[j + 2]) * k;
        x += speed[j] * dt; y += speed[j + 1] * dt; z += speed[j + 2] * dt;
        const d = Math.hypot(x, y, z);
        if (d > WALL) { // slides along the glass
          const nx = x / d, ny = y / d, nz = z / d, out = Math.max(0, speed[j] * nx + speed[j + 1] * ny + speed[j + 2] * nz);
          x = nx * WALL; y = ny * WALL; z = nz * WALL;
          speed[j] -= nx * out; speed[j + 1] -= ny * out; speed[j + 2] -= nz * out;
        }
        const g = groundAt(x, z) + 0.004;
        if (y < g) { y = g; speed[j] = speed[j + 1] = speed[j + 2] = 0; }
        spin[i * 4] += dt * (1 + w * 4); spin[i * 4 + 1] += dt * (1.4 - w * 5);
        at[j] = x; at[j + 1] = y; at[j + 2] = z;
      }
      e.set(spin[i * 4], spin[i * 4 + 1], 0);
      m.compose(p.set(x, y, z), q.setFromEuler(e), s.setScalar(flakes.size * spin[i * 4 + 3]));
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.calm(dt);
  }

  private calm(dt: number) {
    this.energy *= Math.exp(-dt * 0.62);
    this.swirl.multiplyScalar(Math.exp(-dt * 0.8));
  }
}
