/** The coloured paper the clips are stuck on, cut out by hand. */

const PAPERS = [
  { fill: '#c9343c', edge: 'scallop' },
  { fill: '#f6efe2', edge: 'cut' },
  { fill: '#2f6b45', edge: 'zigzag' },
  { fill: '#efa9b4', edge: 'cut' },
  { fill: '#f6efe2', edge: 'scallop' },
  { fill: '#a9d98a', edge: 'cut' },
  { fill: '#7b4b36', edge: 'zigzag' },
] as const;

export const FRAME_PAD = 26;

/**
 * Draws one border. `jelly` (0..1) is how much it is shaking, `time` changes the cut a few times a second as if it had been
 * redrawn, and `lit` (0..1) is how much light falls on it.
 */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, kind: number, unit: number, jelly: number, time: number, lit: number) {
  const { fill, edge } = PAPERS[kind % PAPERS.length];
  const take = Math.floor(time * 5) % 3;
  const wide = 7.5 * unit;
  // Each corner is a little off, the way scissors leave it
  const off = (i: number) => Math.sin(kind * 12.9 + i * 7.3) * 2.2 * unit;
  const corners = [[-wide + off(0), -wide + off(1)], [w + wide + off(2), -wide + off(3)], [w + wide + off(4), h + wide + off(5)], [-wide + off(6), h + wide + off(7)]];
  g.save();
  g.translate(FRAME_PAD, FRAME_PAD);
  g.beginPath();
  corners.forEach(([x, y], c) => {
    const [x2, y2] = corners[(c + 1) % 4];
    const length = Math.hypot(x2 - x, y2 - y), nx = (y2 - y) / length, ny = -(x2 - x) / length;
    const teeth = Math.round(length / ((edge === 'scallop' ? 11 : 7.5) * unit));
    const steps = edge === 'cut' ? 14 : teeth * (edge === 'scallop' ? 6 : 2);
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      let out = Math.sin(f * 9 + kind * 3 + c * 5 + take * 0.9) * 0.7 * unit + Math.sin(f * 23 + c + take * 2) * 0.35 * unit;
      if (edge === 'scallop') out += (Math.abs(Math.sin(f * teeth * Math.PI)) * 3.6 - 1.6) * unit;
      if (edge === 'zigzag') out += (i % 2 ? 1.6 : -1.2) * unit;
      out += jelly * 5 * unit * Math.sin(f * Math.PI * 3 + time * 17 + c);
      const px = x + (x2 - x) * f + nx * out, py = y + (y2 - y) * f + ny * out;
      if (c || i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
  });
  g.closePath();
  g.fillStyle = fill;
  g.shadowColor = lit > 0.05 ? `rgba(255,190,110,${0.5 * lit})` : 'rgba(0,0,0,0.6)';
  g.shadowBlur = lit > 0.05 ? 26 : 12;
  g.shadowOffsetY = lit > 0.05 ? 0 : 4;
  g.fill();
  g.shadowColor = 'transparent';
  // Out of the light when its clip is resting
  g.fillStyle = `rgba(8,9,11,${0.4 * (1 - lit)})`;
  g.fill();
  g.restore();
}
