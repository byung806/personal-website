/** Where a droplet is in the viewport right now, so the snow can lie on it. `wobble` is what the shader bends its edge by. */
export type Outline = { x: number; y: number; r: number; wobble: Float32Array };

export const outlines = new WeakMap<Element, Outline>();

/** Height of the droplet's top edge above its centre, `dx` from the middle (the same shape as drop() in shader.ts). */
export function topAt({ r, wobble }: Outline, dx: number) {
  let edge = r;
  for (let i = 0; i < 2; i++) {
    const y = -Math.sqrt(Math.max(0, edge * edge - dx * dx));
    const l = Math.hypot(dx, y) || 1, ux = dx / l, uy = y / l;
    const s2 = 2 * ux * uy, c2 = ux * ux - uy * uy, s3 = s2 * ux + c2 * uy, c3 = c2 * ux - s2 * uy;
    edge = r * (1 + 0.048 * (s2 * wobble[0] + c2 * wobble[1]) + 0.03 * (s3 * wobble[2] + c3 * wobble[3]));
  }
  return Math.sqrt(Math.max(0, edge * edge - dx * dx));
}
