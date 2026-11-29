// A pop-up paper river town for bryan-yung.com/play, built on the papercraft kit (github.com/xikhar/papercraft, MIT:
// lib/, examples/ and harness.js are the kit's own files, unchanged). This file is the world.
//
// BRIEF    a small hillside river city in late autumn, golden hour: a slate river, a yellow steel truss bridge,
//          brick rowhouses stacked up the far hill with city steps and a funicular incline, a park on the near bank
//          with a fountain at the river's point. Calm, warm, a little nostalgic. Walkable: WASD / arrows.
// SUBJECT  the yellow bridge where the path crosses the river; the incline car creeping up the hill
// PALETTE  ground #cbbd96 / wash #b8ae86 #d3c59e, path #efe0bd, river #5d8e9c deep #3e6877 foam #f2e9d6,
//          bridge gold #e7b62e, brick #b45a3c #9c4b37 #c77a4e, painted siding #ddc59a #7c9590, slate #535767,
//          leaves #d9822b #b8452e #e2aa3a #8b3b30, pine #50694a, ink #33241a, windows #ffcf6a
// LIGHT    the harness's warm day key from the left, frontal fill; shadow tint warm amber
// LENS     harness defaults (fov 26, pitch 47): one sharp band across the bridge and the near bank
// LIFE     falling leaves, a flock of pigeons, chimney smoke, cloud shadows, squirrels that bolt, pigeons that peck,
//          a cat, a sternwheeler and a coal barge drifting, the incline car going up and down
// BANNED   flat vector fills, grey shadows, a sky or horizon, saturated greens, white halos
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, layeredCard, boxFold, clusterLayout } from 'papercraft/lib/paperkit-3d.js';
import { bridge } from 'papercraft/examples/built-ground.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';

const C = {
  ground: '#cbbd96', wash: '#b8ae86', washWarm: '#d3c59e', park: '#a9a777', path: '#efe0bd', river: '#5d8e9c', riverDeep: '#3e6877', foam: '#f2e9d6',
  gold: '#e7b62e', goldDark: '#b5861b', asphalt: '#857d72',
  brick: '#b45a3c', brickB: '#9c4b37', brickC: '#c77a4e', siding: '#ddc59a', sidingB: '#7c9590', slate: '#535767', slateB: '#6c4c40', trim: '#f1e4c6',
  leafA: '#d9822b', leafB: '#b8452e', leafC: '#e2aa3a', leafD: '#8b3b30', pine: '#50694a', bush: '#7a7f45', bushB: '#a0663a',
  hill: '#9b8a5e', hillB: '#b39b66', trunk: '#5e3a26', ink: '#33241a', window: '#ffcf6a', stone: '#b5a68a', wood: '#9a6a42',
};
const ink = C.ink;
// leading lines: the river runs from the top left to the bottom right; the path comes from the bottom left, crosses it
// once at the bridge and climbs into the rowhouses at the top right
const riverX = (z) => 4 + z * 1.1 + Math.sin(z * 0.14 + 0.6) * 2.6 + Math.sin(z * 0.27 + 2) * 1.4;
const pathX = (z) => -7.5 - z * 0.85 + Math.sin(z * 0.17 + 1.2) * 2.2 + Math.sin(z * 0.29) * 1.3;
const HERO_AT = [pathX(4) - 0.6, 4];
const H = createHarness({ ground: C.ground, view: { pitch: 47, dist: 64, target: [0, 1.5, -6] }, bounds: { x0: -64, x1: 64, z0: -62, z1: 38 }, play: true,
  walkArea: { x0: -22, x1: 22, z0: -26, z1: 8 }, camBox: { x0: -4, x1: 4, z0: -9, z1: -3 }, subject: HERO_AT });
const { walk, flags } = H;
let RES = 1;
const popup = (pts, paint, o = {}) => H.popup(pts, paint, { res: RES, ...o });
const sideOf = (x, z) => Math.sign(x - riverX(z));   // -1: the near bank (park), +1: the far bank (the hill town)

// ---- the printed ground -------------------------------------------------------------------------------------------
const FOUNTAIN = { x: riverX(6) - 7.5, z: 6.5, r: 2.6 };
H.printGround(({ g, ppu, X, Z, rnd, washes, torn, band, ribbon, drifts }) => {
  washes([C.wash, C.wash, C.washWarm, C.washWarm, C.park]);
  // the far bank's streets: a pale cobbled grid, torn paper strips running across the hill
  for (const [z0, w] of [[-15, 1.0], [-22.5, 0.9], [-30, 0.8]]) {
    const pts = []; for (let x = -10; x <= 60; x += 2) pts.push([x, z0 + Math.sin(x * 0.2) * 0.4 - w]);
    for (let x = 60; x >= -10; x -= 2) pts.push([x, z0 + Math.sin(x * 0.2) * 0.4 + w]);
    torn(pts.filter(([x, z]) => x > riverX(z) + 3.2), P2.rgba('#e4d2ac', 0.95));
  }
  // the river: a torn pale bank, the slate water, a deeper channel, ripples
  torn(band(riverX, (z) => 3.5 + Math.sin(z * 0.35) * 0.2), '#efe3c4');
  torn(band(riverX, (z) => 2.95 + Math.sin(z * 0.3 + 1) * 0.2), C.river, 'rgba(250,240,220,0.35)');
  ribbon(riverX, 2.6, P2.rgba(C.riverDeep, 0.55), undefined, undefined, 0.4);
  for (let k = 0, n = Math.round(3 * (H.bounds.z1 - H.bounds.z0)); k < n; k++) {
    const z = H.bounds.z0 + rnd() * (H.bounds.z1 - H.bounds.z0), x = riverX(z) + (rnd() - 0.5) * 4.6, l = (0.6 + rnd() * 1.2) * ppu, pale = k % 3 !== 0;
    g.strokeStyle = pale ? P2.rgba(C.foam, 0.8) : P2.rgba(C.riverDeep, 0.7); g.lineWidth = pale ? 0.12 * ppu : 0.09 * ppu;
    g.beginPath(); g.moveTo(X(x) - l / 2, Z(z)); g.quadraticCurveTo(X(x), Z(z) - 0.12 * ppu, X(x) + l / 2, Z(z)); g.stroke();
  }
  // the path: a torn strip of pale paper with a worn centre and grit
  torn(band(pathX, (z) => 1.3 + Math.sin(z * 0.5) * 0.1), C.path);
  ribbon(pathX, 0.7, P2.rgba('#faf0d6', 0.45), undefined, undefined, 0.2);
  for (let k = 0, n = Math.round(18 * (H.bounds.z1 - H.bounds.z0)); k < n; k++) {
    const z = H.bounds.z0 + rnd() * (H.bounds.z1 - H.bounds.z0), x = pathX(z) + (rnd() - 0.5) * 2.2, r = (0.05 + rnd() * 0.06) * ppu;
    g.fillStyle = rnd() < 0.6 ? P2.rgba(P2.shade(C.path, -0.3), 0.5) : P2.rgba('#fff6e2', 0.7);
    g.beginPath(); g.ellipse(X(x), Z(z), r * 1.3, r, rnd() * 3, 0, 7); g.fill();
  }
  // the fountain's basin at the point: a stone rim, the water, a ring of ripples
  const ring = (k) => Array.from({ length: 36 }, (_, i) => { const a = i / 36 * Math.PI * 2; return [FOUNTAIN.x + Math.cos(a) * FOUNTAIN.r * k, FOUNTAIN.z + Math.sin(a) * FOUNTAIN.r * k * 0.9]; });
  torn(ring(1.18), '#d9cbac'); torn(ring(1.0), '#7fb0ba', 'rgba(250,240,220,0.4)'); torn(ring(0.55), P2.rgba(C.riverDeep, 0.35), 'rgba(0,0,0,0)');
  for (let k = 0; k < 30; k++) { const a = rnd() * 6.283, rr = (0.3 + rnd() * 0.6) * FOUNTAIN.r, x = FOUNTAIN.x + Math.cos(a) * rr, z = FOUNTAIN.z + Math.sin(a) * rr * 0.9, l = 0.5 * ppu;
    g.strokeStyle = P2.rgba(C.foam, 0.8); g.lineWidth = 0.1 * ppu; g.beginPath(); g.moveTo(X(x) - l / 2, Z(z)); g.quadraticCurveTo(X(x), Z(z) - 0.1 * ppu, X(x) + l / 2, Z(z)); g.stroke(); }
  // fallen leaves gathered in drifts (this season's mark on the ground), grass ticks between them
  const fallen = [C.leafA, C.leafB, C.leafC, C.leafD];
  drifts((x, y) => {
    if (rnd() < 0.55) { g.fillStyle = P2.rgba(fallen[Math.floor(rnd() * 4)], 0.85); P2.fillLeaf(g, x, y, 4 + rnd() * 3, rnd() * 6.28, 0.42); }
    else { g.strokeStyle = P2.rgba(rnd() < 0.5 ? '#7c7a48' : '#9a9358', 0.7); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 4 - rnd() * 4); g.stroke(); }
  });
});

// ---- the pieces ---------------------------------------------------------------------------------------------------
let rnd = P2.rng(17);
const D = P2.draw2, between = (a, b) => a + rnd() * (b - a), pick = (a) => a[Math.floor(rnd() * a.length)];
const plain = (c, k = 0.1) => (P) => { P.gradient(P2.shade(c, k), P2.shade(c, -k), 0.5); P.felt(0.8); P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 8 }); };

// an autumn street tree: a lobed crown on a short trunk (cut), the crown printed as a felt sheet, the limbs as one cut
// layer, then ~20 fat leaves in two contrasting tones and a darker one (slotted cross: round from every side)
function treeShape(w, h) {
  const lobes = 5 + Math.floor(rnd() * 3), cy = h * 0.62, rx = w / 2, ry = h * 0.36, parts = [];
  for (let i = 0; i < lobes; i++) { const a = Math.PI * (0.05 + 0.9 * i / (lobes - 1)), r = 0.55 + rnd() * 0.12; parts.push([Math.cos(a) * rx * 0.62, cy + Math.sin(a) * ry * 0.55, rx * r * 0.62, ry * r * 0.7]); }
  parts.push([0, cy, rx * 0.8, ry * 0.75]);
  return P2.fromDrawing((gg) => { D.rect(gg, -w * 0.07, 0, w * 0.14, h * 0.4); for (const [x, y, a, b] of parts) D.ell(gg, x, y, a, b); }, { w: w * 1.1, h: h * 1.05, name: 'tree' });
}
const paintTree = (leaf, accents) => (P) => {
  const { box, r } = P, cx = (box.x0 + box.x1) / 2, top = box.y1, base = box.y0 + box.h * 0.32;
  P.gradient(P2.shade(leaf, 0.14), P2.shade(leaf, -0.12), 0.6); P.felt(1);
  P.layer((g) => {   // the trunk and four limbs reaching into the crown
    P2.fillLimb(g, cx, box.y0 - 0.1, cx, base, cx + (r() - 0.5) * 0.2, base + box.h * 0.1, box.w * 0.13, box.w * 0.08);
    for (const a of [-0.9, -0.35, 0.3, 0.85]) { const ex = cx + Math.sin(a) * box.w * 0.34, ey = base + box.h * (0.28 + r() * 0.12); P2.fillLimb(g, cx, base, cx + Math.sin(a) * box.w * 0.12, base + box.h * 0.14, ex, ey, box.w * 0.05, box.w * 0.018); }
  }, C.trunk, { lip: 0.8 });
  const L = box.w * 0.15, tones = [accents[0], accents[1], P2.shade(leaf, -0.28)], placed = [];
  for (let guard = 0; placed.length < 22 && guard < 600; guard++) {
    const a = r() * 6.283, rr = Math.sqrt(r()) * 0.88, x = cx + Math.cos(a) * box.w * 0.42 * rr, y = (base + top) / 2 + box.h * 0.06 + Math.sin(a) * box.h * 0.3 * rr;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < L * 0.8)) continue;
    placed.push([x, y, a + (r() - 0.5) * 1.2]);
  }
  P.layer((g) => placed.forEach(([x, y, a], i) => { g.fillStyle = tones[i % 7 < 4 ? 0 : i % 7 < 6 ? 1 : 2]; P2.fillLeaf(g, x, y, L * (0.9 + r() * 0.3), a, 0.34); }), accents[0], { lip: 0.7, depth: 0.8 });
  P.rim(); P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.3, blurPx: 10 });
};
const TREE_TONES = [[C.leafA, [C.leafC, C.leafB]], [C.leafB, [C.leafA, '#f0c45a']], [C.leafC, [C.leafB, '#f6dc8a']], [C.leafD, [C.leafA, '#e8b04a']]];
// a hillside pine: three stacked tiers on a trunk, each tier a cut layer a step lighter
const pineShape = (w, h) => P2.fromDrawing((gg) => { D.rect(gg, -w * 0.06, 0, w * 0.12, h * 0.3); for (let i = 0; i < 3; i++) { const y = h * (0.18 + i * 0.25), s = 1 - i * 0.24; D.poly(gg, [[-w / 2 * s, y], [w / 2 * s, y], [0, y + h * 0.42 * s]]); } }, { w: w * 1.05, h, name: 'pine' });
const paintPine = (P) => {
  const { box } = P; P.gradient(P2.shade(C.pine, 0.05), P2.shade(C.pine, -0.15), 0.4); P.felt(0.8);
  for (let i = 0; i < 3; i++) P.layer((g) => { const y = box.y0 + box.h * (0.18 + i * 0.25), s = 1 - i * 0.24, w = box.w * 0.82; D.poly(g, [[-w / 2 * s, y + box.h * 0.04], [w / 2 * s, y + box.h * 0.04], [0, y + box.h * 0.36 * s]]); }, P2.shade(C.pine, 0.1 + i * 0.08), { lip: 0.8 });
  P.marks('tick', { color: '#e9dfc0', alpha: 0.35, size: 0.06, angle: 0.6, density: 0.5 }); P.rim();
};

// a brick rowhouse: a box fold (front wall, gables, roof) with its own prints: courses of brick, a cornice band, two
// rows of tall sash windows that glow at dusk, a door with a transom, a stoop; a chimney card riding the ridge
const paintFront = (wall, { w, wallH, brick = true, floors = 2 }) => (P) => {
  const { box, g } = P;
  P.gradient(P2.shade(wall, 0.1), P2.shade(wall, -0.1), 0.3); P.felt(0.7);
  if (brick) P.marks('brick', { color: P2.shade(wall, -0.4), alpha: 0.45, size: 0.06 });
  else P.marks('stripe', { color: P2.shade(wall, -0.25), alpha: 0.4, size: 0.05 });
  P.layer((gg) => { gg.fillRect(box.x0 - 1, box.y1 - box.h * 0.1, box.w + 2, box.h * 0.1 + 1); gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.47, box.w + 2, box.h * 0.035); }, C.trim, { lip: 0.8, depth: 0.7 });
  const cols = Math.max(2, Math.round(w / 1.35)), ww = w / cols * 0.42, wh = wallH * 0.2;
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
    const x = box.x0 + (i + 0.5) * box.w / cols, y = box.y0 + box.h * (f ? 0.6 : 0.16);
    if (f === 0 && i === cols - 1) continue;   // the door takes that bay
    P.layer((gg) => D.rect(gg, x - ww / 2 - 0.08, y - 0.08, ww + 0.16, wh + 0.16, 0.04), C.trim, { lip: 0.7, depth: 0.6 });
    P.layer((gg) => D.rect(gg, x - ww / 2, y, ww, wh, 0.03), '#3c3a46', { lip: 0.3, depth: 0.5 });
    P.draw(() => { g.fillStyle = C.window; g.fillRect(x - ww / 2 + 0.06, y + 0.06, ww - 0.12, wh * 0.42); g.fillRect(x - ww / 2 + 0.06, y + wh * 0.52, ww - 0.12, wh * 0.42); });
    P.glow((gc) => { gc.fillRect(x - ww / 2 + 0.06, y + 0.06, ww - 0.12, wh - 0.12); });
  }
  const dx = box.x0 + (cols - 0.5) * box.w / cols;
  P.layer((gg) => D.rect(gg, dx - ww * 0.62, box.y0, ww * 1.24, wallH * 0.36, 0.05), C.trim, { lip: 0.8 });
  P.layer((gg) => D.rect(gg, dx - ww * 0.48, box.y0, ww * 0.96, wallH * 0.3, 0.04), pick(['#2f5a52', '#7a2e2a', '#2d3b5a']), { lip: 0.6 });
  P.draw(() => { g.fillStyle = C.window; g.fillRect(dx - ww * 0.4, box.y0 + wallH * 0.31, ww * 0.8, wallH * 0.035); });
  P.innerShade(P2.shade(wall, -0.6), { alpha: 0.3, blurPx: 10 });
};
const paintGable = (wall, brick) => (P) => { P.gradient(P2.shade(wall, 0.02), P2.shade(wall, -0.16), 0.3); P.felt(0.7); if (brick) P.marks('brick', { color: P2.shade(wall, -0.4), alpha: 0.4, size: 0.06 }); else P.marks('stripe', { color: P2.shade(wall, -0.25), alpha: 0.4, size: 0.05 }); P.innerShade(P2.shade(wall, -0.6), { alpha: 0.35, blurPx: 10 }); };
const paintRoof = (c) => (P) => { P.gradient(P2.shade(c, 0.12), P2.shade(c, -0.1), 0); P.felt(0.6); P.marks('scallop', { color: P2.shade(c, -0.35), alpha: 0.6, size: 0.09 }); P.marks('scallop', { color: P2.shade(c, 0.3), alpha: 0.25, size: 0.09 }); P.innerShade(P2.shade(c, -0.6), { alpha: 0.3, blurPx: 8 }); };
const CHIMNEYS = [];
function rowhouse(x, z, { w = 3.4, d = 3.2, wallH = 4.6, roofH = 1.4, wall = C.brick, roof = C.slate, brick = true, yaw = 0, seed = 1 } = {}) {
  const node = boxFold({ w, d, wallH, roofH, overhang: 0.25, paper: H.paper, seed, print: H.cardOpts(x, z, 1, null, z < -15 ? 0.5 : 0.8),
    paints: { front: paintFront(wall, { w, wallH, brick }), gable: paintGable(wall, brick), roof: paintRoof(roof) } });
  const cw = w * 0.16, chH = roofH * 0.9;
  const ch = makeCard(P2.shape.rect(cw, chH), { paper: H.paper, thickness: 0.08, edgeWidth: 0.06, back: 'kraft', seed: seed + 11, folds: ['bottom'], pxPerUnit: 24,
    paint: (P) => { P.gradient('#a8553a', '#7e3e2c', 0.5); P.marks('brick', { color: '#3e1c12', alpha: 0.5, size: 0.14 }); P.draw((gg) => { gg.fillStyle = '#4a2a20'; gg.fillRect(P.box.x0 - 1, P.box.y1 - P.box.h * 0.14, P.box.w + 2, P.box.h * 0.14 + 1); }); } });
  ch.position.set(w * 0.28, -roofH * 0.2, 0); node.userData.ridge.add(ch);
  CHIMNEYS.push({ object: ch, offset: [0, chH * 1.02, 0] });
  const h = popup(null, null, { node, height: wallH + roofH, x, z, yaw, solid: Math.min(w, d) * 0.62 });
  H.glowing(h.group);
  return h;
}

// small things, each one drawing cut and printed in layers
const K = {
  bush: () => { const w = between(3.6, 4.8); return [P2.roughen(P2.shape.mound(rnd, { w, h: w * 0.55, lobes: 7, depth: 0.2 }), rnd), (P) => { const c = pick([C.bush, C.bushB, '#8c8a4a']); P.gradient(P2.shade(c, 0.12), P2.shade(c, -0.12), 0.5); P.felt(1); P.layer((g) => { for (let i = 0; i < 9; i++) P2.fillLeaf(g, P.box.x0 + P.box.w * (0.12 + 0.76 * P.r()), P.box.y0 + P.box.h * (0.2 + 0.6 * P.r()), P.box.w * 0.2, P.r() * 6.28, 0.4); }, P2.shade(c, 0.22), { lip: 0.7 }); P.marks('dot', { color: pick([C.leafB, '#f0d48a']), alpha: 0.8, size: 0.05, density: 0.3 }); P.rim(); }]; },
  pumpkin: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#4f5a2e'); D.rect(g, -0.06, 0.62, 0.12, 0.22, 0.03); g.fillStyle = i('#d8742a'); D.ell(g, -0.28, 0.34, 0.3, 0.33); D.ell(g, 0.28, 0.34, 0.3, 0.33); g.fillStyle = i('#e88a34'); D.ell(g, 0, 0.35, 0.32, 0.36); g.fillStyle = i('#b65a20', 'print'); D.rect(g, -0.02, 0.05, 0.04, 0.6); }, { w: 1.3, h: 0.9, name: 'pumpkin' }),
  leafpile: () => [P2.roughen(P2.shape.mound(rnd, { w: 3.2, h: 1.1, lobes: 9, depth: 0.3 }), rnd), (P) => { P.gradient('#d98a36', '#a8452c', 0); P.felt(0.8); P.layer((g) => { for (let k = 0; k < 14; k++) { g.fillStyle = pick([C.leafC, C.leafB, '#f2c260', C.leafD]); P2.fillLeaf(g, P.box.x0 + P.box.w * P.r(), P.box.y0 + P.box.h * P.r() * 0.9, P.box.h * 0.42, P.r() * 6.28, 0.42); } }, C.leafC, { lip: 0.7 }); P.rim(); }],
  rock: () => { const w = between(2.4, 3.4); return [P2.roughen(P2.shape.mound(rnd, { w, h: w * 0.55, lobes: 4, depth: 0.1 }), rnd), (P) => { P.gradient(P2.shade(C.stone, 0.12), P2.shade(C.stone, -0.18), 0.4); P.layer((g) => { g.beginPath(); g.moveTo(P.box.x0 + P.box.w * 0.55, P.box.y0); g.lineTo(P.box.x1, P.box.y0); g.lineTo(P.box.x1, P.box.y1); g.closePath(); g.fill(); }, P2.shade(C.stone, -0.2), { lip: 0.6 }); P.marks('dot', { color: '#efe4c8', alpha: 0.4, size: 0.04, density: 0.5 }); P.rim(); }]; },
  bench: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3a3a36'); D.rect(g, -0.9, 0, 0.12, 0.62); D.rect(g, 0.78, 0, 0.12, 0.62); g.fillStyle = i('#7a4e2e'); D.rect(g, -1, 0.5, 2, 0.14, 0.03); D.rect(g, -1, 0.8, 2, 0.13, 0.03); D.rect(g, -1, 1.04, 2, 0.13, 0.03); g.fillStyle = i('#3a3a36'); D.rect(g, -0.94, 0.5, 0.1, 0.7); D.rect(g, 0.84, 0.5, 0.1, 0.7); }, { w: 2.2, h: 1.3, name: 'bench' }),
  lamp: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#2e3a36'); D.rect(g, -0.2, 0, 0.4, 0.2, 0.05); D.rect(g, -0.07, 0, 0.14, 2.7); D.rect(g, -0.28, 2.6, 0.56, 0.12, 0.03); g.fillStyle = i('#ffd98a'); D.poly(g, [[-0.24, 2.72], [0.24, 2.72], [0.3, 3.2], [-0.3, 3.2]]); g.fillStyle = i('#2e3a36'); D.poly(g, [[-0.36, 3.18], [0.36, 3.18], [0, 3.46]]); }, { w: 0.8, h: 3.5, name: 'lamp' }),
  hydrant: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d8a52a'); D.rect(g, -0.22, 0, 0.44, 0.75, 0.06); D.rect(g, -0.34, 0.38, 0.68, 0.14, 0.04); g.fillStyle = i('#e9bd3c'); D.ell(g, 0, 0.78, 0.24, 0.16); g.fillStyle = i('#3a3a36', 'print'); D.ell(g, 0, 0.45, 0.06, 0.06); }, { w: 0.8, h: 1.0, name: 'hydrant' }),
  steps: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#bfb39a'); for (let s = 0; s < 6; s++) D.rect(g, -0.9 + s * 0.3, 0, 0.3, 0.3 + s * 0.3); g.fillStyle = i('#3e4a48'); D.rect(g, -0.95, 0.3, 0.06, 0.9); D.poly(g, [[-0.95, 1.2], [0.85, 2.7], [0.85, 2.82], [-0.95, 1.32]]); D.rect(g, 0.8, 1.8, 0.06, 1.0); g.fillStyle = i('#9a8e76', 'print'); for (let s = 0; s < 6; s++) D.rect(g, -0.9 + s * 0.3, 0.26 + s * 0.3, 0.3, 0.04); }, { w: 2.0, h: 2.9, name: 'city steps' }),
  sign: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3e4a48'); D.rect(g, -0.05, 0, 0.1, 2.3); g.fillStyle = i('#2f6a4a'); D.rect(g, -0.75, 1.9, 1.5, 0.36, 0.05); g.fillStyle = i('#f1e4c6', 'print'); D.rect(g, -0.6, 2.05, 1.2, 0.05); }, { w: 1.6, h: 2.4, name: 'street sign' }),
  bin: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3d5a4e'); D.rect(g, -0.35, 0, 0.7, 0.9, 0.06); g.fillStyle = i('#2c4238'); D.rect(g, -0.4, 0.85, 0.8, 0.14, 0.04); g.fillStyle = i('#5b7a6a', 'print'); for (const x of [-0.18, 0, 0.18]) D.rect(g, x - 0.02, 0.12, 0.04, 0.6); }, { w: 0.9, h: 1.05, name: 'bin' }),
  squirrel: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#9a5a32'); D.ell(g, -0.34, 0.5, 0.2, 0.42, -0.3); g.fillStyle = i('#b06a3a'); D.ell(g, 0.05, 0.28, 0.24, 0.22); D.ell(g, 0.24, 0.5, 0.13, 0.12); D.ell(g, 0.2, 0.64, 0.04, 0.07); g.fillStyle = i('#f0dcb8', 'print'); D.ell(g, 0.12, 0.24, 0.1, 0.12); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.28, 0.53, 0.025, 0.025); }, { w: 1.1, h: 1.1, name: 'squirrel' }),
  pigeon: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#d06a3a'); D.rect(g, -0.04, 0, 0.04, 0.12); D.rect(g, 0.06, 0, 0.04, 0.12); g.fillStyle = i('#8a8e9a'); D.ell(g, 0, 0.26, 0.26, 0.16); D.poly(g, [[-0.2, 0.22], [-0.48, 0.3], [-0.42, 0.18]]); g.fillStyle = i('#6c7080'); D.ell(g, 0.2, 0.4, 0.1, 0.1); g.fillStyle = i('#7aa08a', 'print'); D.ell(g, 0.16, 0.32, 0.07, 0.04); g.fillStyle = i('#2a1608', 'print'); D.ell(g, 0.23, 0.42, 0.02, 0.02); }, { w: 1.1, h: 0.7, name: 'pigeon' }),
  cat: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#3a3432'); D.poly(g, [[-0.5, 0.18], [-0.7, 0.8], [-0.62, 0.82], [-0.42, 0.24]]); D.ell(g, -0.05, 0.3, 0.4, 0.24); D.ell(g, 0.36, 0.56, 0.18, 0.17); D.poly(g, [[0.24, 0.66], [0.27, 0.84], [0.36, 0.7]]); D.poly(g, [[0.4, 0.7], [0.48, 0.86], [0.52, 0.66]]); D.rect(g, -0.32, 0, 0.1, 0.2); D.rect(g, 0.16, 0, 0.1, 0.2); g.fillStyle = i('#f0e2c4', 'print'); D.ell(g, 0.36, 0.48, 0.08, 0.06); g.fillStyle = i('#e8c04a', 'print'); D.ell(g, 0.42, 0.58, 0.025, 0.03); }, { w: 1.6, h: 1.0, name: 'cat' }),
  sternwheeler: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#f1e4c6'); D.poly(g, [[-1.6, 0.4], [1.8, 0.4], [1.4, 0], [-1.5, 0]]); D.rect(g, -1.2, 0.4, 2.4, 0.5); D.rect(g, -0.8, 0.9, 1.6, 0.4); g.fillStyle = i('#2a2a30'); D.rect(g, 0.25, 1.2, 0.16, 0.8); D.rect(g, 0.55, 1.2, 0.16, 0.8); g.fillStyle = i('#b8362e'); D.ell(g, -1.75, 0.5, 0.5, 0.5); D.rect(g, -1.2, 0.36, 2.4, 0.08); g.fillStyle = i('#7a2420', 'print'); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; D.rect(g, -1.75 - Math.cos(a) * 0.45, 0.5 - Math.sin(a) * 0.45, 0.06, 0.06); } g.fillStyle = i('#3c3a46', 'print'); for (let k = 0; k < 5; k++) D.rect(g, -1.0 + k * 0.45, 0.58, 0.24, 0.18); }, { w: 4.6, h: 2.2, name: 'sternwheeler' }),
  barge: () => P2.drawnPiece((g, i) => { g.fillStyle = i('#8a4a32'); D.poly(g, [[-2.2, 0.5], [2.2, 0.5], [2.0, 0], [-2.0, 0]]); g.fillStyle = i('#2e2a2a'); for (let k = 0; k < 4; k++) D.ell(g, -1.5 + k * 1.0, 0.5, 0.52, 0.3); g.fillStyle = i('#6a3424', 'print'); D.rect(g, -2.1, 0.22, 4.2, 0.06); }, { w: 4.6, h: 0.9, name: 'coal barge' }),
  hill: (k, col) => { const w = 16 - k * 2.4, h = 7 - k * 1.5; return [P2.roughen(P2.shape.hill(rnd, { w, h, bumps: 3 }), rnd), (P) => { const c = P2.shade(col, -0.16 + k * 0.12); P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0); P.felt(0.8); P.marks('tick', { color: P2.shade(c, -0.3), alpha: 0.35, size: 0.04, angle: 0.4 }); P.layer((g) => { for (let n = 0; n < 7; n++) { const x = P.box.x0 + P.box.w * (0.1 + 0.8 * n / 6), y = P.box.y0 + P.box.h * (0.55 + 0.2 * Math.sin(n)); D.rect(g, x, y, P.box.w * 0.045, P.box.h * 0.12); } }, P2.shade(C.brick, -0.1 + k * 0.08), { lip: 0.6, depth: 0.6 }); P.rim(); }]; },
};

// the hillside behind the rows: nested sails stepped in value, the back one tallest and darkest
function hillock(x, z, { w = 6, h = 5, n = 4, col = C.hill } = {}) {
  const layers = Array.from({ length: n }, (_, k) => ({ pts: P2.roughen(P2.shape.hill(rnd, { w: w * (1 - k * 0.1), h: h * (1 - k * 0.18), bumps: 2 }), rnd).map(([px, py]) => [px + (k - 1) * w * 0.08, py]),
    paint: (P) => { const c = P2.shade(col, -0.2 + k * 0.12); P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0); P.felt(0.8); P.marks('tick', { color: P2.shade(c, -0.32), alpha: 0.3, size: 0.04, angle: 0.5 }); P.marks('dot', { color: pick([C.leafA, C.leafB, C.leafC]), alpha: 0.7, size: 0.035, density: 0.25 }); P.rim(); }, z: k * 0.5 }));
  return popup(null, null, { node: layeredCard(layers, H.cardOpts(x, z, 1, null, RES)), height: h, x, z, solid: w * 0.35 });
}

// the incline: a trestle climbing the hill and a red funicular car that rides it up and down all day
function incline(x, z) {
  const L = 8, rise = 5.4, ang = Math.atan2(rise, L);
  // the outline is the whole wedge; the open bays between the legs are cut as holes (a cut follows only the outer edge)
  const trestle = [[-L / 2, 0], [L / 2, 0], [L / 2, rise + 0.3], [-L / 2, 0.5]];
  const holes = [];
  for (let k = 0; k < 6; k++) {
    const xa = -L / 2 + k / 6 * L + 0.1, xb = -L / 2 + (k + 1) / 6 * L - 0.1, top = (x) => (x + L / 2) / L * rise - 0.06;
    if (top(xa) > 0.5) holes.push([[xa, 0.2], [xb, 0.2], [xb, top(xb)], [xa, top(xa)]]);
    else if (top(xb) > 0.5) holes.push([[xb - (xb - xa) * 0.55, 0.2], [xb, 0.2], [xb, top(xb)]]);
  }
  const tr = popup(trestle, (P) => { P.gradient('#9a7650', '#6e5238', 0.3); P.felt(0.6); P.marks('hatch', { color: '#4a3424', alpha: 0.45, size: 0.06, angle: 0.7 }); P.draw((gg) => { gg.strokeStyle = '#d9c9a0'; gg.lineWidth = 0.06; gg.beginPath(); gg.moveTo(-L / 2, 0.42); gg.lineTo(L / 2, rise + 0.22); gg.stroke(); }); P.rim(); }, { x, z, solid: 2, holes });
  const car = P2.drawnPiece((g, i) => { g.fillStyle = i('#a8302a'); D.poly(g, [[-0.9, 0], [0.9, 0], [0.9, 1.0], [-0.9, 1.6]]); g.fillStyle = i('#e9d9b0'); D.rect(g, -0.7, 0.35, 0.4, 0.45, 0.04); D.rect(g, -0.15, 0.35, 0.4, 0.45, 0.04); D.rect(g, 0.4, 0.35, 0.36, 0.4, 0.04); g.fillStyle = i('#f2d27a', 'print'); D.rect(g, -0.8, 0.12, 1.6, 0.06); }, { w: 2.0, h: 1.7, name: 'incline car' });
  const c = popup(car[0], car[1], { parent: tr.group.children[0] ?? tr.group, x: 0, z: 0.2, scale: 1 });
  // ride the slope on the harness clock: a slow ping-pong with an easing at each end (a cable car pauses at stations)
  const along = (u) => [-L / 2 + 0.9 + u * (L - 1.8), 0.45 + (u * (L - 1.8) + 0.9) * Math.tan(ang) - 0.05];
  H.onStep((t) => { const p = (t * 0.045) % 2, u0 = p < 1 ? p : 2 - p, u = u0 * u0 * (3 - 2 * u0); const [px, py] = along(u); c.group.position.x = px; c.group.position.y = py; });
  return tr;
}

// the hero: a CMU student in a grey hoodie, red scarf and gold beanie, a small paper model that turns as it walks.
// Each body part is a frontal card with a profile card behind it (a T), layered so no card cuts another mid-stride.
function student() {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03, SIDE = 0.01;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, { paint, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [], geomPts: cut });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const hoodie = '#6a7186', hoodieSide = '#5c6276', scarf = '#c0393a', beanie = '#e0ac38', jeans = '#36486a', skin = '#efd3b0', hair = '#2a1d16';
  const Z = { hat: 0.16, face: 0.08, torso: 0, legs: -0.16 };
  const torso = P2.drawnPiece((gg, i) => {
    gg.fillStyle = i(hoodie); D.rect(gg, -0.38, 0, 0.76, 1.25, 0.2);
    gg.fillStyle = i('#575d70', 'print'); D.rect(gg, -0.24, 0.16, 0.48, 0.24, 0.08);
    gg.fillStyle = i(scarf); D.rect(gg, -0.36, 1.02, 0.72, 0.22, 0.08); D.rect(gg, 0.06, 0.5, 0.2, 0.56, 0.05);
    gg.fillStyle = i('#f1e4c6', 'print'); D.rect(gg, 0.06, 0.6, 0.2, 0.04); D.rect(gg, 0.06, 0.72, 0.2, 0.04);
  }, { w: 0.85, h: 1.3, name: 'hoodie' });
  card(torso, 401, { y: 0.78, z: Z.torso, back: plain(P2.shade(hoodie, -0.06)), name: 'hoodie' });
  const torsoSide = P2.drawnPiece((gg, i) => { gg.fillStyle = i(hoodieSide); D.rect(gg, -0.22, 0, 0.44, 1.2, 0.16); gg.fillStyle = i(scarf); D.rect(gg, -0.22, 0.98, 0.44, 0.22, 0.08); }, { w: 0.5, h: 1.25, name: 'hoodie side' });
  card(torsoSide, 402, { y: 0.8, z: behind(torsoSide, Z.torso), ry: PROFILE, name: 'hoodie side' });
  const legArt = (c, name, side) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = i('#f1e4c6'); D.rect(gg, -0.12, 0, side ? 0.3 : 0.24, 0.22, 0.07); gg.fillStyle = i('#b8362e', 'print'); D.rect(gg, -0.12, 0.02, side ? 0.3 : 0.24, 0.04); }, { w: side ? 0.45 : 0.3, h: 1.0, name });
  const hipX = ext(legArt(jeans, 'leg', false)).x1 + T / 2 + SIDE;
  const legs = [-hipX, hipX].map((x, k) => {
    const hip = new H.THREE.Group(); hip.position.set(x, 0.95, Z.legs); body.add(hip);
    const side = legArt(P2.shade(jeans, -0.08), `leg ${k} side`, true);
    card(legArt(jeans, `leg ${k}`, false), 410 + k, { y: -0.97, parent: hip, name: `leg ${k}` });
    card(side, 420 + k, { y: -0.97, z: behind(side, 0), ry: PROFILE, parent: hip, name: `leg ${k} side` });
    return hip;
  });
  const face = P2.drawnPiece((gg, i) => {
    gg.fillStyle = i(skin); D.ell(gg, 0, 0.38, 0.35, 0.37);
    gg.fillStyle = i(hair, 'print'); D.rect(gg, -0.3, 0.52, 0.6, 0.12, 0.06);
    gg.fillStyle = i('#2a1608', 'print'); D.ell(gg, -0.12, 0.36, 0.035, 0.045); D.ell(gg, 0.12, 0.36, 0.035, 0.045);
    gg.fillStyle = i('#e39a86', 'print'); D.ell(gg, -0.2, 0.26, 0.05, 0.03); D.ell(gg, 0.2, 0.26, 0.05, 0.03);
    gg.fillStyle = i('#8a3a22', 'print'); D.rect(gg, -0.06, 0.18, 0.12, 0.03, 0.015);
  }, { w: 0.8, h: 0.8, name: 'face' });
  card(face, 404, { y: 1.9, z: Z.face, back: plain(hair), name: 'face' });
  const headSide = P2.drawnPiece((gg, i) => { gg.fillStyle = i(P2.shade(skin, -0.04)); D.ell(gg, 0, 0.38, 0.33, 0.37); gg.fillStyle = i(hair); D.ell(gg, -0.12, 0.44, 0.23, 0.3); gg.fillStyle = i('#2a1608', 'print'); D.ell(gg, 0.21, 0.36, 0.03, 0.045); }, { w: 0.75, h: 0.8, name: 'head side' });
  const band = (pts, lo, hi) => [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => {   // keep lo <= y <= hi
    const out = [], ok = (p) => s * (p[1] - v) >= 0;
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const t = (v - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, v]); } });
    return out;
  }, pts);
  card(headSide, 405, { y: 1.88, z: behind(headSide, Z.face), ry: PROFILE, name: 'head side', cut: band(headSide[0], 0.78 + 1.25 + GAP - 1.88, 2.44 - GAP - 1.88) });
  const hat = (c) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.35, 0, 0.7, 0.38, 0.17); gg.fillStyle = i(P2.shade(c, -0.2)); D.rect(gg, -0.36, 0, 0.72, 0.12, 0.04); gg.fillStyle = i('#33241a', 'print'); D.rect(gg, -0.35, 0.2, 0.7, 0.04); gg.fillStyle = i('#f1e4c6'); D.ell(gg, 0, 0.44, 0.12, 0.11); }, { w: 0.78, h: 0.6, name: 'beanie' });
  card(hat(beanie), 406, { y: 2.44, z: Z.hat, name: 'beanie' });
  const hatSide = hat(P2.shade(beanie, -0.06));
  card(hatSide, 407, { y: 2.44, z: behind(hatSide, Z.face), ry: PROFILE, name: 'beanie side' });
  const armArt = (c, name) => P2.drawnPiece((gg, i) => { gg.fillStyle = i(c); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09); gg.fillStyle = i(skin); D.ell(gg, 0, 0.08, 0.09, 0.08); }, { w: 0.3, h: 0.85, name });
  const shoulderX = ext(torso).x1 + ext(armArt(hoodie, 'arm')).x1 + SIDE;
  const arms = [-shoulderX, shoulderX].map((x, k) => {
    const sh = new H.THREE.Group(); sh.position.set(x, 1.98, Z.torso); body.add(sh);
    const side = armArt(hoodieSide, `arm ${k} side`);
    card(armArt(hoodie, `arm ${k}`), 430 + k, { y: -0.8, parent: sh, name: `arm ${k}` });
    card(side, 440 + k, { y: -0.8, z: behind(side, 0), ry: PROFILE, parent: sh, name: `arm ${k} side` });
    return sh;
  });
  // a backpack: a card behind the torso, its side card a plane aside
  const pack = P2.drawnPiece((gg, i) => { gg.fillStyle = i('#2f5a52'); D.rect(gg, -0.3, 0, 0.6, 0.85, 0.12); gg.fillStyle = i('#264a44'); D.rect(gg, -0.22, 0.08, 0.44, 0.34, 0.06); gg.fillStyle = i('#e0ac38', 'print'); D.rect(gg, -0.02, 0.5, 0.04, 0.3); }, { w: 0.7, h: 0.9, name: 'backpack' });
  card(pack, 450, { y: 0.95, z: behind(torsoSide, Z.torso) + ext(torsoSide).x0 - T - GAP, name: 'backpack', back: plain('#2f5a52') });
  const legLen = 0.97 * 1.25, stepLen = 1.2, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => {
    const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait);
    legs[0].rotation.x = -l0; legs[1].rotation.x = -l1; arms[0].rotation.x = l0 * 0.7; arms[1].rotation.x = l1 * 0.7;
    body.position.y = Math.abs(Math.sin(ph)) * 0.05 * gait;
  };
  return g;
}

// ---- placement helpers ----------------------------------------------------------------------------------------------
const riverDist = (x, z) => { let d = 1e9; for (let s = -7; s <= 7; s += 0.25) d = Math.min(d, Math.hypot(x - riverX(z + s), s)); return d; };
const pathDist = (x, z) => { let d = 1e9; for (let s = -5; s <= 5; s += 0.25) d = Math.min(d, Math.hypot(x - pathX(z + s), s)); return d; };
const keepOut = [], mark = (x, z, r) => keepOut.push([x, z, r]);
const free = (x, z, m = 0) => riverDist(x, z) > 3.9 + m && pathDist(x, z) > 1.8 + m && keepOut.every(([hx, hz, r]) => Math.hypot(x - hx, z - hz) > r + m);
const LIFE = { creatures: [], floaters: [] };
const BEHAVIOUR = { squirrel: 'shy', pigeon: 'peck', cat: 'pet' };
const ORDER = ['bush', 'leafpile', 'rock', 'bench', 'bin', 'pumpkin', 'hydrant', 'squirrel', 'pigeon', 'cat'];
const VARIANTS = {};
const variant = (kind) => {   // four printed variants of each small kind, stamped many times (one print, many cards)
  const list = VARIANTS[kind] ||= [];
  if (list.length < 4) { const [pts, paint] = K[kind](); list.push([pts, H.printed(pts, paint)]); return list[list.length - 1]; }
  return list[Math.floor(rnd() * list.length)];
};
function group(x, z, kinds, size = 1) {
  kinds = kinds.slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  clusterLayout(x, z, { n: kinds.length, size: size * 5, seed: Math.round(x * 13 + z * 7) & 1023 }).forEach((c, i) => {
    if (!free(c.x, c.z, 0.2)) return;
    const [pts, materials] = variant(kinds[i]);
    const big = { bench: 1.25, bin: 1.25, hydrant: 1.3, pumpkin: 1.6 }[kinds[i]] || 1;
    const h = popup(pts, null, { materials, x: c.x, z: c.z, yaw: c.yaw, scale: c.scale * size * big * (BEHAVIOUR[kinds[i]] ? 1.5 : 1), sway: kinds[i] === 'bush' ? 0.5 : 0 });
    if (BEHAVIOUR[kinds[i]]) LIFE.creatures.push([h, BEHAVIOUR[kinds[i]]]);
  });
}
const tree = (x, z, s = 1) => { const [leaf, acc] = pick(TREE_TONES), h = between(7, 9) * s; return popup(P2.roughen(treeShape(h * 0.8, h), rnd), paintTree(leaf, acc), { x, z, cross: true, sway: 0.7 }); };
const pine = (x, z) => { const h = between(7, 9.5); return popup(P2.roughen(pineShape(h * 0.55, h), rnd), paintPine, { x, z, cross: true, sway: 0.4 }); };

// ---- the world ------------------------------------------------------------------------------------------------------
// The build prints a few hundred cards. When this page is framed by /play it shares the host page's thread, so the
// build hands the thread back every ~12 ms (the host keeps scrolling and animating while the town prints).
let slice = performance.now();
const breathe = async () => { if (performance.now() - slice > 12) { await new Promise((r) => setTimeout(r, 0)); slice = performance.now(); } };
async function buildWorld() {
  // the bridge: a built span where the path crosses the river, with gold truss sides and an asphalt deck the hero walks
  let bz = -6; for (let z = -30; z < 10; z += 0.1) if (Math.sign(pathX(z) - riverX(z)) !== Math.sign(pathX(z + 0.1) - riverX(z + 0.1))) { bz = z; break; }
  {
    const dxp = pathX(bz + 0.5) - pathX(bz - 0.5), dxr = riverX(bz + 0.5) - riverX(bz - 0.5);
    const yawB = Math.atan2(dxp, 1), cross = Math.abs(Math.sin(yawB - Math.atan2(dxr, 1))), span = Math.min(16, 2 * 3.9 / Math.max(0.4, cross) + 1.8);
    const deck = (P) => { P.gradient(P2.shade(C.asphalt, 0.08), P2.shade(C.asphalt, -0.08), 0); P.felt(0.6); P.marks('dot', { color: '#d8ccb2', alpha: 0.3, size: 0.03, density: 0.4 }); P.draw((gg) => { gg.fillStyle = '#f2c94a'; const { box } = P; for (let y = box.y0; y < box.y1; y += 0.9) gg.fillRect((box.x0 + box.x1) / 2 - 0.05, y, 0.1, 0.5); }); };
    const side = (deckH, arch) => (P) => {   // two parameters: the kit calls it per side card
      const { box, U } = P;
      P.gradient(P2.shade(C.gold, 0.12), P2.shade(C.gold, -0.12), 0); P.felt(0.7);
      P.layer((gg) => {   // the truss: a top chord, verticals and alternating diagonals, cut in one darker layer
        const n = Math.max(4, Math.round(box.w / 1.4)), top = (x) => deckH(x) + U * 0.5;
        gg.lineWidth = U * 0.07; gg.lineCap = 'round'; gg.strokeStyle = P2.shade(C.gold, -0.22);
        gg.beginPath(); for (let k = 0; k <= 40; k++) { const x = box.x0 + box.w * k / 40; (k ? gg.lineTo : gg.moveTo).call(gg, x, Math.min(box.y1 - U * 0.04, top(x))); } gg.stroke();
        for (let k = 0; k <= n; k++) { const x = box.x0 + box.w * k / n; gg.beginPath(); gg.moveTo(x, deckH(x)); gg.lineTo(x, Math.min(box.y1, top(x))); gg.stroke();
          if (k < n) { const x2 = box.x0 + box.w * (k + 1) / n, up = k % 2 === 0; gg.beginPath(); gg.moveTo(up ? x : x2, deckH(up ? x : x2)); gg.lineTo(up ? x2 : x, Math.min(box.y1, top(up ? x2 : x))); gg.stroke(); } }
      }, P2.shade(C.gold, -0.22), { lip: 0.7, depth: 0.7 });
      P.layer((gg) => { gg.beginPath(); for (let i = 0; i <= 48; i++) { const x = box.x0 + box.w * i / 48; (i ? gg.lineTo : gg.moveTo).call(gg, x, deckH(x) - U * 0.03); } for (let i = 48; i >= 0; i--) { const x = box.x0 + box.w * i / 48; gg.lineTo(x, deckH(x) + U * 0.08); } gg.closePath(); gg.fill(); }, C.goldDark, { lip: 0.6, depth: 0.7 });
      P.marks('rivet', { color: P2.shade(C.gold, -0.45), alpha: 0.5, size: 0.04, density: 0.4 });
      P.innerShade(P2.shade(C.gold, -0.6), { alpha: 0.3, blurPx: 10 });
    };
    const br = popup(null, null, { node: bridge({ span, width: 3.4, railH: 1.6, paper: H.paper, seed: 91, arch: 0.7, paints: { deck, side } }), height: 4, x: riverX(bz), z: bz, yaw: yawB, self: true });
    br.pivot.children[0].name = 'bridge'; walk.add(br.pivot.children[0]); mark(riverX(bz), bz, span / 2 + 1.4); H.spots.bridge = [riverX(bz), bz, yawB, span];
  }
  walk.block((x, z) => riverDist(x, z) < 3.2);

  // the hill town: three rows of rowhouses along the far bank's streets, each row deeper and higher-feeling, with
  // nested hill sails behind and between them, city steps climbing between rows, an incline at the east end
  rnd = P2.rng(301);
  const WALLS = [[C.brick, true], [C.brickB, true], [C.brickC, true], [C.siding, false], [C.sidingB, false], [C.brick, true]];
  let seed = 500;
  for (const [rz, x1] of [[-12.5, 30], [-19.5, 34], [-26.5, 38]]) {
    for (let x = riverX(rz) + 5.5; x < x1;) {
      await breathe();
      const w = between(3, 3.8), z = rz + (rnd() - 0.5) * 0.4;
      if (riverDist(x, z) > 4.6 && pathDist(x, z) > 2.6) {
        const [wall, brick] = pick(WALLS);
        rowhouse(x, z, { w, d: 3.2, wallH: between(4.2, 5.4), roofH: between(1.1, 1.6), wall, brick, roof: rnd() < 0.7 ? C.slate : C.slateB, yaw: -0.08 + (rnd() - 0.5) * 0.06, seed: seed += 17 });
        mark(x, z, 2.6);
      }
      x += w + 0.12;
    }
  }
  for (const [x, z, o] of [[8, -16.5, { w: 7, h: 5.5 }], [24, -16.5, { w: 8, h: 6, col: C.hillB }], [0, -23.5, { w: 7, h: 6.5, col: C.hillB }], [18, -23.5, { w: 8, h: 6.5 }], [8, -31, { w: 9, h: 7 }], [28, -31, { w: 9, h: 7.5, col: C.hillB }]]) { await breathe(); hillock(x, z, o); }
  for (const [x, z] of [[13, -16], [5, -23]]) { if (free(x, z, -1)) { popup(...K.steps(), { x, z, yaw: -0.1, scale: 1.4 }); mark(x, z, 1.8); } }
  incline(15, -7.5); mark(15, -7.5, 5.8);
  // a small square between the bridge foot and the first row: street trees, a bench, a lamp
  for (const [x, z] of [[6.5, -6.5], [23, -8], [27, -4]]) if (free(x, z, 0.5)) { tree(x, z, 0.9); mark(x, z, 2.4); }
  for (const [x, z, kinds] of [[9.5, -3.5, ['bush', 'bench', 'pigeon', 'pigeon']], [22, -3, ['leafpile', 'bin', 'squirrel']]]) { group(x, z, kinds, 0.9); mark(x, z, 2.6); }
  // the far hills at the top edge: three stepped sails with a row of tiny houses printed on them
  for (const [hx, hz] of [[-26, -40], [20, -46], [-2, -48]]) { for (let k = 0; k < 3; k++) popup(...K.hill(k, k % 2 ? C.hillB : C.hill), { x: hx + (k - 1) * 0.9, z: hz + k * 1.4 }); mark(hx, hz + 1.4, 7); }
  // street life on the far bank: lamps, a sign, a hydrant at the corner by the bridge foot
  { const z = bz - 4, x = pathX(z) + 2.2; popup(...K.sign(), { x, z, yaw: -0.3, scale: 1.2 }); mark(x, z, 1.2); }
  for (const z of [-11, -19.5]) { const x = pathX(z) - 2.1; if (free(x, z, -1)) { const l = popup(...K.lamp(), { x, z, scale: 1.2 }); H.glowing(l.group); H.lamp(x, 3.8, z + 0.3, 0.7, 9); mark(x, z, 1); } }
  { const z = -13, x = pathX(z) + 2.4; popup(...K.hydrant(), { x, z, scale: 1.3 }); mark(x, z, 1); }

  // the near bank: a park on the point, the fountain, benches and lamps along the path
  {
    const { x, z, r } = FOUNTAIN;
    const spray = P2.fromDrawing((g) => { D.rect(g, -0.3, 0, 0.6, 0.9, 0.08); D.rect(g, -0.16, 0.8, 0.32, 1.6); D.ell(g, 0, 2.9, 0.75, 0.9); D.ell(g, -0.7, 2.3, 0.5, 0.6); D.ell(g, 0.7, 2.3, 0.5, 0.6); }, { w: 2.6, h: 4.0, name: 'fountain' });
    popup(spray, (P) => { P.gradient('#f4f0e4', '#b9d6da', 0); P.felt(0.5); P.layer((g) => { D.rect(g, P.box.x0 - 1, P.box.y0, P.box.w + 2, P.box.h * 0.22); }, '#c9bba0', { lip: 0.8 }); P.marks('wave', { color: '#7fb0ba', alpha: 0.5, size: 0.06 }); P.rim(); }, { x, z, cross: true, sway: 0.25 });
    mark(x, z, r * 1.35); walk.block((px, pz) => Math.hypot(px - x, (pz - z) / 0.9) < r * 1.05);
  }
  for (const [z, d] of [[0.5, -2.3], [-3.8, 2.4]]) { const x = pathX(z) + d; popup(...K.bench(), { x, z, yaw: d > 0 ? -0.6 : 0.5, scale: 1.3 }); mark(x, z, 1.8); }
  for (const z of [2.2, -2]) { const x = pathX(z) + (z > 0 ? 2.1 : -2.1); const l = popup(...K.lamp(), { x, z, scale: 1.2 }); H.glowing(l.group); H.lamp(x, 3.8, z + 0.3, 0.7, 9); mark(x, z, 1); }
  // the river's traffic: a sternwheeler and a coal barge drifting in the channel
  for (const [z, kind, sc] of [[-14, 'sternwheeler', 1.4], [3, 'barge', 1.3]]) LIFE.floaters.push([popup(...K[kind](), { x: riverX(z) + 0.4, z, scale: sc, sway: 0.2 }), 0.4]);

  // the hero
  const doll = student(), hero = popup(null, null, { node: doll, height: 3.1, x: HERO_AT[0], z: HERO_AT[1], sway: 0.2, scale: 1.25 });
  H.setHero(hero, { stride: doll.userData.stride }); mark(HERO_AT[0], HERO_AT[1], 2.4);

  // the fill: woods of autumn trees, groups of 4-7 different small things, clearings; only where the camera can see
  rnd = P2.rng(202);
  const cellSeed = (gx, gz, salt) => (Math.imul(Math.round(gx * 10), 73856093) ^ Math.imul(Math.round(gz * 10), 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
  const lush = (x, z) => 0.5 + 0.26 * Math.sin(x * 0.13 + 1.1) * Math.sin(z * 0.15 + 2.3) + 0.16 * Math.sin(x * 0.21 + z * 0.15 + 0.4);
  const placed = [], trees = [];
  const DRESS = ['bush', 'bush', 'leafpile', 'rock', 'pumpkin', 'pumpkin', 'bin', 'hydrant', 'bench', 'squirrel', 'squirrel', 'pigeon', 'pigeon', 'cat'];
  const CAP = { squirrel: 4, pigeon: 4, cat: 2, bin: 2, hydrant: 2, bench: 2 }, used = {};
  const kindsFor = (n) => { const out = []; for (let guard = 0; out.length < n && guard < 60; guard++) { const k = DRESS[Math.floor(rnd() * DRESS.length)]; if (!out.includes(k) && (used[k] || 0) < (CAP[k] ?? Infinity)) { out.push(k); used[k] = (used[k] || 0) + 1; } } return out; };
  const corridor = (x, z) => z > HERO_AT[1] - 1 && z < HERO_AT[1] + 16 && Math.abs(x - HERO_AT[0]) < 6 + (z - HERO_AT[1]) * 0.35;
  const fill = async (see) => { for (let gz = -40; gz <= 16; gz += 3.2) for (let gx = -46; gx <= 46; gx += 3.2) {
    await breathe();
    rnd = P2.rng(cellSeed(gx, gz, 19));
    const x = gx + (rnd() - 0.5) * 2.6, z = gz + (rnd() - 0.5) * 2.6, l = lush(x, z), far = sideOf(x, z) > 0;
    if (!see(x, z, 0.12, 4) || l < 0.3 || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < 3.0)) continue;
    placed.push([x, z]);
    if (l > 0.46 && free(x, z, 1.4) && !corridor(x, z) && trees.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 4.2)) { trees.push([x, z]); (far && rnd() < 0.35 ? pine : tree)(x, z); }
    else if (free(x, z, 0.9)) group(x, z, kindsFor(3 + Math.floor(rnd() * 3)), 1.1);
  } };
  await fill(H.inFrame);
  // big blurred trees across the bottom edge sell the miniature scale
  rnd = P2.rng(303);
  for (const [sx, dz, s] of [[-1.05, 5.5, 1.9], [0.95, 7, 2.0], [0.2, 8.5, 1.6]]) { const p = H.groundAt(sx, -1); if (p && riverDist(p.x, p.z + dz) > 4) tree(p.x, p.z + dz, s); }
  const ring = (x, z, m, y) => H.inReach(x, z, 0.02, y) && !H.inFrame(x, z, m, y);
  RES = 0.75; await fill(ring); RES = 1;
}

if (flags.TEST) { tree(-3, -8); rowhouse(6, -10, { seed: 3 }); popup(...K.pumpkin(), { x: 0, z: -3, scale: 1.4 }); const d = student(); H.setHero(popup(null, null, { node: d, height: 3.1, x: 2, z: -4, scale: 1.25 }), { stride: d.userData.stride }); }
else await buildWorld();

// ---- a living world: leaves in the trees' colours, pigeons crossing, chimney smoke, cloud shadows, creatures -----
if (!flags.TEST) {
  const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.9, 0.4] });
  life.fallers({ count: 55, cut: 'leaf', colors: [C.leafA, C.leafB, C.leafC, C.leafD], size: [0.2, 0.3], land: 9 });
  life.flock({ size: 6, height: 3.6, colors: ['#9a9ea8', '#b8bcc4'] });
  life.puffs({ at: CHIMNEYS.filter((_, i) => i % 3 === 0), perEmitter: 3, life: 4.5, rise: 0.45, size: [0.2, 0.45], colors: ['#efe6d4', '#e6dcc8'] });
  life.cloudShadows({ count: 3 });
  for (const [h, roam] of LIFE.floaters) life.critter(h.group, { behaviour: 'float', roam });
  for (const [h, behaviour] of LIFE.creatures) life.critter(h.group, { behaviour, hero: H.hero.group.position, walk: H.walk, roam: 1.2 });
  life.reset(H.target);
  H.onStep((t, dt) => life.update(dt, H.target));
  H.onRestart(() => life.reset(H.target));
}

H.start();
requestAnimationFrame(() => requestAnimationFrame(() => parent.postMessage({ papercraft: 'ready' }, location.origin)));
// the page around the world (bryan-yung.com/play) holds the clock while the town's card is off to the side: this frame
// shares that page's thread, so a town nobody is looking at should not keep rendering
addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.papercraft === 'run') { if (e.data.run) window.__papercraft.resume(); else window.__papercraft.step(0); } });
