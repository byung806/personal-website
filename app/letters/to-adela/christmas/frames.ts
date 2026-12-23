/** The paper the clips are stuck on: prints like the one in the present, and offcuts of its wrapping, cut out by hand. */

const PAPERS = [
  { fill: '#fffdf9', edge: 'cut' },
  { fill: '#f3b6c0', edge: 'scallop' },
  { fill: '#fffdf9', edge: 'cut' },
  { fill: '#f3b6c0', edge: 'cut' },
  { fill: '#8f5d47', edge: 'zigzag' },
] as const;

/** Draws one border on a canvas that reaches `pad` past the picture at `res` pixels to one. `jelly` (0..1) is how much it is shaking at `time`, and each `take` is cut slightly differently. */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, kind: number, unit: number, jelly: number, take: number, time: number, pad: number, res: number) {
  const { fill, edge } = PAPERS[kind % PAPERS.length];
  const wide = 9 * unit;
  // Each corner is a little off, the way scissors leave it
  const off = (i: number) => Math.sin(kind * 12.9 + i * 7.3) * 2.2 * unit;
  const corners = [[-wide + off(0), -wide + off(1)], [w + wide + off(2), -wide + off(3)], [w + wide + off(4), h + wide + off(5)], [-wide + off(6), h + wide + off(7)]];
  g.save();
  g.translate(pad, pad);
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
  g.shadowColor = 'rgba(80,40,25,0.32)';
  g.shadowBlur = 9 * unit * res;
  g.shadowOffsetY = 3 * unit * res;
  g.fill();
  g.shadowColor = 'transparent';
  if (fill === '#f3b6c0') {
    // The snowflakes on the wrapping paper
    g.strokeStyle = '#fff6f1';
    g.lineWidth = 1.3 * unit;
    g.lineCap = 'round';
    g.beginPath();
    const flake = (x: number, y: number, turn: number) => {
      for (let a = 0; a < 3; a++) {
        const dx = Math.cos(turn + a * 1.047) * 3.2 * unit, dy = Math.sin(turn + a * 1.047) * 3.2 * unit;
        g.moveTo(x - dx, y - dy);
        g.lineTo(x + dx, y + dy);
      }
    };
    const across = Math.round(w / (30 * unit)), down = Math.round(h / (30 * unit));
    for (let i = 0; i <= across; i++) for (const y of [-5 * unit, h + 5 * unit]) flake((i / across) * w, y, i);
    for (let i = 1; i < down; i++) for (const x of [-5 * unit, w + 5 * unit]) flake(x, (i / down) * h, i + 0.5);
    g.stroke();
  }
  g.restore();
}
