/** The wobbly borders the clips wear. */

const STYLES = [
  { fill: '#d8323f', shape: 'scallop', trim: '#ffd9dc' },
  { fill: '#fff4ea', shape: 'round', trim: '#d8323f', stripes: '#e0404c' },
  { fill: '#2f9a63', shape: 'wave', trim: '#c9f3d9' },
  { fill: '#f6a5b8', shape: 'scallop', trim: '#fff1f4' },
  { fill: '#7a4a35', shape: 'wave', trim: '#f3d3bb' },
  { fill: '#ffc244', shape: 'round', trim: '#fff3d2' },
  { fill: '#fff4ea', shape: 'round', trim: '#2f9a63', stripes: '#3aa66c' },
] as const;

export const FRAME_PAD = 26;
export const BULBS = ['#ff5564', '#ffc53d', '#57e08f', '#6fb8ff', '#ff93bd'];

/** A point on a rounded rectangle, `s` px along it, with the way out from it. */
function along(s: number, w: number, h: number, r: number) {
  const a = w - 2 * r, b = h - 2 * r, q = (Math.PI * r) / 2;
  const sides = [a, q, b, q, a, q, b, q];
  let i = 0;
  while (i < 7 && s > sides[i]) s -= sides[i++];
  const turn = s / r - Math.PI / 2;
  switch (i) {
    case 0: return { x: r + s, y: 0, nx: 0, ny: -1 };
    case 1: return { x: w - r + Math.cos(turn) * r, y: r + Math.sin(turn) * r, nx: Math.cos(turn), ny: Math.sin(turn) };
    case 2: return { x: w, y: r + s, nx: 1, ny: 0 };
    case 3: return { x: w - r - Math.sin(turn) * r, y: h - r + Math.cos(turn) * r, nx: -Math.sin(turn), ny: Math.cos(turn) };
    case 4: return { x: w - r - s, y: h, nx: 0, ny: 1 };
    case 5: return { x: r - Math.cos(turn) * r, y: h - r - Math.sin(turn) * r, nx: -Math.cos(turn), ny: -Math.sin(turn) };
    case 6: return { x: 0, y: h - r - s, nx: -1, ny: 0 };
    default: return { x: r + Math.sin(turn) * r, y: r - Math.cos(turn) * r, nx: Math.sin(turn), ny: -Math.cos(turn) };
  }
}

/**
 * Draws one border. `jelly` (0..1) is how much it is shaking, `time` moves the wave along it, and `lit` (0..1) is how
 * bright its bulbs are.
 */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, kind: number, unit: number, jelly: number, time: number, lit: number) {
  const style = STYLES[kind % STYLES.length];
  const r = 12 * unit;
  const length = 2 * (w + h) - 8 * r + 2 * Math.PI * r;
  const waves = Math.round(length / ((style.shape === 'scallop' ? 13 : 24) * unit));
  g.save();
  g.translate(FRAME_PAD, FRAME_PAD);
  g.beginPath();
  const steps = Math.round(length / 3);
  for (let i = 0; i < steps; i++) {
    const f = i / steps;
    const p = along(f * length, w, h, r);
    let out = 7 * unit;
    if (style.shape === 'scallop') out = 4.5 * unit + 4.5 * unit * Math.abs(Math.sin(f * waves * Math.PI + time * 1.5));
    if (style.shape === 'wave') out = 6.5 * unit + 2.4 * unit * Math.sin(f * waves * Math.PI * 2 + time * 4);
    out += jelly * 5 * unit * Math.sin(f * Math.PI * 2 * 5 + time * 17) + 0.9 * unit * Math.sin(f * Math.PI * 6 + kind);
    out = Math.max(2, out);
    const x = p.x + p.nx * out, y = p.y + p.ny * out;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
  g.fillStyle = style.fill;
  g.shadowColor = lit > 0.05 ? `rgba(255,190,120,${0.75 * lit})` : 'rgba(0,0,0,0.4)';
  g.shadowBlur = (lit > 0.05 ? 16 : 8) * 2;
  g.fill();
  g.shadowColor = 'transparent';
  if ('stripes' in style) {
    g.save();
    g.clip();
    g.strokeStyle = style.stripes;
    g.lineWidth = 6 * unit;
    const gap = 14 * unit;
    const slide = (time * 16 * unit) % gap;
    g.beginPath();
    for (let x = -h - 40; x < w + 40; x += gap) {
      g.moveTo(x + slide, h + 20);
      g.lineTo(x + slide + h + 40, -20);
    }
    g.stroke();
    g.restore();
  }
  // Inner lip
  g.strokeStyle = style.trim;
  g.lineWidth = 1.6 * unit;
  g.beginPath();
  g.roundRect(-0.8 * unit, -0.8 * unit, w + 1.6 * unit, h + 1.6 * unit, 10 * unit);
  g.stroke();
  // Bulbs, chasing each other round
  const bulbs = Math.round(length / (19 * unit));
  for (let i = 0; i < bulbs; i++) {
    const p = along((i / bulbs) * length, w, h, r);
    const x = p.x + p.nx * 5.4 * unit, y = p.y + p.ny * 5.4 * unit;
    const on = lit * (0.35 + 0.65 * Math.max(0, Math.sin((i - time * 5) * ((Math.PI * 2) / 3))));
    const color = BULBS[i % BULBS.length];
    if (on > 0.3) {
      g.globalAlpha = on * 0.45;
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, 5.5 * unit, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, 2.5 * unit, 0, 7);
    g.fill();
    g.fillStyle = on > 0.4 ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.38)';
    g.beginPath();
    g.arc(x, y, (on > 0.4 ? 1.5 : 2.5) * unit, 0, 7);
    g.fill();
  }
  g.restore();
}
