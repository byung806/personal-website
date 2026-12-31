import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { groundAt, type Flakes } from './snow';

/** One experiment's globe. `animate` runs every frame while it's in view; `lively` rises to 1 under the pointer. */
export type World = {
  name: string;
  room: string;
  base: string;
  sky: [top: string, bottom: string, opacity: number];
  flakes: Flakes;
  scene: THREE.Group;
  /** Has a light of its own. */
  lamp?: boolean;
  animate?: (now: number, lively: number) => void;
};

type Look = { rough?: number; metal?: number; glow?: string | number; power?: number; flat?: boolean; map?: THREE.Texture; side?: THREE.Side };
const solid = (color: string, { rough = 0.62, metal = 0, glow, power = 1, flat = false, map, side = THREE.FrontSide }: Look = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: flat, map: map ?? null, side, emissive: glow ?? 0, emissiveIntensity: glow ? power : 0 });

function put(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, [x, y, z]: number[] = [0, 0, 0], [rx, ry, rz]: number[] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (w: number, h: number, d: number, r = 0.012) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

function drawn(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The mound: matches `groundAt`, so flakes come to rest on it. */
function ground(color: string, look: Look = {}) {
  const rings = new THREE.RingGeometry(0.0001, 0.862, 72, 18);
  rings.rotateX(-Math.PI / 2);
  const at = rings.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, groundAt(at.getX(i), at.getZ(i)));
  rings.computeVertexNormals();
  const mesh = new THREE.Mesh(rings, solid(color, { rough: 0.9, ...look }));
  mesh.receiveShadow = true;
  // its side, seen through the front of the glass, down to the collar
  const top = Math.acos(-0.49), side = new THREE.SphereGeometry(0.984, 72, 6, 0, Math.PI * 2, top, Math.acos(-0.65) - top);
  const up = side.attributes.normal;
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0); // lit like the top, so no edge shows
  mesh.add(new THREE.Mesh(side, mesh.material));
  return mesh;
}

/** Marks something `animate` moves, so `bake` leaves it alone. */
const moves = <T extends THREE.Object3D>(thing: T) => { thing.userData.moves = true; return thing; };

/** Joins everything that stands still into two meshes, glossy and matte: a world is then a handful of draws, not a hundred. */
function bake(scene: THREE.Group) {
  scene.updateMatrixWorld(true);
  const still: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  const visit = (thing: THREE.Object3D) => {
    if (thing.userData.moves) return;
    const { material } = thing as THREE.Mesh;
    if (thing instanceof THREE.Mesh && !(thing instanceof THREE.InstancedMesh) && thing.castShadow && material instanceof THREE.MeshStandardMaterial
      && material.type === 'MeshStandardMaterial' && !material.map && !material.emissiveIntensity && !material.metalness && material.side === THREE.FrontSide) still.push(thing);
    thing.children.forEach(visit);
  };
  visit(scene);
  for (const glossy of [true, false]) {
    const parts = still.filter((mesh) => mesh.material.roughness < 0.5 === glossy).map((mesh) => {
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      if (mesh.material.flatShading) g.computeVertexNormals();
      g = g.applyMatrix4(mesh.matrixWorld);
      const n = g.attributes.position.count, colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) mesh.material.color.toArray(colors, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.deleteAttribute('uv');
      return g;
    });
    if (!parts.length) continue;
    const joined = solid('#ffffff', { rough: glossy ? 0.33 : 0.85 });
    joined.vertexColors = true;
    put(scene, mergeGeometries(parts)!, joined);
  }
  still.forEach((mesh) => { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); });
}

/** Shrinks what stands on the mound (not the mound) so it clears the glass. */
function fit(scene: THREE.Group, scale: number) {
  bake(scene);
  const things = new THREE.Group(), floor = groundAt(0, 0);
  things.add(...scene.children.slice(1));
  things.scale.setScalar(scale);
  things.position.y = floor * (1 - scale);
  scene.add(things);
  return scene;
}

const glowSprite = (() => {
  let map: THREE.Texture;
  return (color: string, size: number, opacity: number) => {
    map ??= drawn(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.scale.setScalar(size);
    return sprite;
  };
})();

function envelope(seal: string) {
  return drawn(256, 176, (c) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 256, 176);
    const stripe = ['#e2544b', '#fffaf0', '#3f7fc4', '#fffaf0'];
    for (let i = -8; i < 40; i++) {
      c.fillStyle = stripe[((i % 4) + 4) % 4];
      c.beginPath(); c.moveTo(i * 14, 0); c.lineTo(i * 14 + 14, 0); c.lineTo(i * 14 - 146, 176); c.lineTo(i * 14 - 160, 176); c.fill();
    }
    c.fillStyle = '#fffaf0'; c.fillRect(12, 12, 232, 152);
    c.strokeStyle = '#d9cbb2'; c.lineWidth = 4; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(14, 14); c.lineTo(128, 98); c.lineTo(242, 14); c.stroke();
    c.fillStyle = seal; c.beginPath();
    c.moveTo(128, 122); c.bezierCurveTo(92, 98, 104, 72, 128, 88); c.bezierCurveTo(152, 72, 164, 98, 128, 122); c.fill();
  });
}

function letters(): World {
  const scene = new THREE.Group();
  scene.add(ground('#8fc46c'));
  const red = solid('#e0463c', { rough: 0.35 }), dark = solid('#8f2420', { rough: 0.6 }), white = solid('#f8f1e4');
  const top = groundAt(0, 0);
  put(scene, box(0.1, 0.52, 0.1), white, [0, top + 0.24, 0]);
  const arch = new THREE.Shape();
  arch.moveTo(-0.17, 0); arch.lineTo(-0.17, 0.17); arch.absarc(0, 0.17, 0.17, Math.PI, 0, true); arch.lineTo(0.17, 0); arch.closePath();
  const body = new THREE.Group();
  body.position.set(0, top + 0.5, 0); body.rotation.y = -0.62;
  scene.add(body);
  const shell = new THREE.ExtrudeGeometry(arch, { depth: 0.52, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 4, curveSegments: 28 });
  shell.translate(0, 0, -0.26);
  put(body, shell, red);
  const mouth = new THREE.ExtrudeGeometry(arch, { depth: 0.012, bevelEnabled: false, curveSegments: 28 });
  mouth.scale(0.86, 0.86, 1);
  put(body, mouth, dark, [0, 0.018, 0.27]);
  const door = put(body, mouth.clone().translate(0, 0, 0), red, [0, 0.012, 0.29], [1.75, 0, 0]);
  door.scale.set(1.12, 1.12, 1.4);
  put(body, box(0.02, 0.2, 0.028, 0.006), solid('#ffcf3f'), [0.196, 0.26, -0.05]);
  put(body, box(0.02, 0.075, 0.13, 0.006), solid('#ffcf3f'), [0.196, 0.335, 0.005]);
  // letters on their way in and out
  const paper = box(0.27, 0.186, 0.012, 0.005);
  const flying = [['#e2544b', -0.42, 0.33, 0.34], ['#3f7fc4', 0.5, 0.42, -0.05], ['#f0a93a', 0.1, 0.62, 0.02]].map(([seal, x, y, z], i) => {
    const face = solid('#ffffff', { map: envelope(seal as string), rough: 0.8 });
    const mesh = new THREE.Mesh(paper, face);
    mesh.castShadow = true;
    mesh.position.set(x as number, y as number, z as number);
    mesh.userData = { y, i };
    scene.add(moves(mesh));
    return mesh;
  });
  const half = put(body, paper, solid('#ffffff', { map: envelope('#6aa84f'), rough: 0.8 }), [0, 0.13, 0.32], [-0.25, 0, 0.08]);
  for (let i = 0; i < 46; i++) { // daisies and tufts
    const a = i * 2.399, r = 0.24 + 0.5 * Math.sqrt((i + 0.5) / 46), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 3) put(scene, new THREE.ConeGeometry(0.014, 0.075, 5), solid('#5fa04a'), [x, groundAt(x, z) + 0.03, z], [0.2 * Math.sin(i), 0, 0.25 * Math.cos(i)]);
    else put(scene, new THREE.SphereGeometry(0.022, 12, 8), solid(['#ffffff', '#ffd84d', '#ff9fb0'][(i / 3) % 3]), [x, groundAt(x, z) + 0.02, z]);
  }
  return {
    name: 'Letters', room: '#5e9fd0', base: '#f4ead6', sky: ['#7fc4ee', '#fff4dc', 0.62], scene: fit(scene, 0.92),
    flakes: { geometry: new THREE.PlaneGeometry(1, 0.68), colors: ['#ffffff'], count: 90, size: 0.068, sink: 0.17, map: envelope('#e2544b') },
    animate: (now, lively) => {
      flying.forEach((f) => {
        const { y, i } = f.userData;
        f.position.y = y + Math.sin(now * 1.1 + i * 2) * 0.04 + lively * 0.05;
        f.rotation.set(Math.sin(now * 0.9 + i) * 0.2, 0.3 * Math.sin(now * 0.5 + i * 2) + i * 0.4 - 0.4, Math.sin(now * 0.7 + i * 3) * 0.18);
      });
      half.position.z = 0.32 + lively * 0.09;
    },
  };
}

function tree(): World {
  const scene = new THREE.Group();
  scene.add(ground('#e9f2ff'));
  const glyph = (char: string) => drawn(96, 128, (c) => {
    c.fillStyle = '#fff'; c.font = '700 118px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(char, 48, char === '*' ? 84 : 66);
  });
  const spots: Record<string, { at: THREE.Vector3; yaw: number; color: string }[]> = { '/': [], '\\': [], '.': [], o: [], '*': [], '|': [] };
  const floor = groundAt(0, 0);
  const baubles = ['#ff5b57', '#7cc4ff', '#ffd66b', '#ff9ad1'];
  const rows = 11;
  for (let row = 0; row < rows; row++) {
    const t = (row + 0.6) / rows, radius = 0.045 + 0.47 * t, y = floor + 0.2 + 0.98 * (1 - t);
    const n = Math.max(4, Math.round((radius * Math.PI * 2) / 0.088));
    for (let i = 0; i < n; i++) {
      const yaw = ((i + (row % 2) / 2) / n) * Math.PI * 2;
      const pick = (i * 7 + row * 5) % 9;
      const char = pick === 0 ? 'o' : pick === 4 ? '*' : pick % 3 === 1 ? '.' : i % 2 ? '/' : '\\';
      const color = char === 'o' ? baubles[(i + row) % 4] : char === '*' ? '#ffe08a' : ['#3fae5e', '#58c974', '#2f9150'][(i + row) % 3];
      spots[char].push({ at: new THREE.Vector3(Math.sin(yaw) * radius, y, Math.cos(yaw) * radius), yaw, color });
    }
  }
  for (let i = 0; i < 18; i++) {
    const yaw = ((i % 6) / 6) * Math.PI * 2;
    spots['|'].push({ at: new THREE.Vector3(Math.sin(yaw) * 0.06, floor + 0.05 + Math.floor(i / 6) * 0.07, Math.cos(yaw) * 0.06), yaw, color: '#b9793f' });
  }
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), lean = new THREE.Euler();
  const color = new THREE.Color();
  const lights: { mesh: THREE.InstancedMesh; colors: THREE.Color[] }[] = [];
  for (const [char, list] of Object.entries(spots)) {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.105, 0.14), new THREE.MeshBasicMaterial({ map: glyph(char), alphaTest: 0.4, side: THREE.DoubleSide }), list.length);
    list.forEach((spot, i) => {
      m.compose(spot.at, turn.setFromEuler(lean.set(char === '|' ? 0 : -0.42, spot.yaw, 0, 'YXZ')), size.setScalar(1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(spot.color));
    });
    scene.add(mesh);
    if (char === 'o' || char === '*') lights.push({ mesh, colors: list.map((s) => new THREE.Color(s.color)) });
  }
  // something solid behind the characters, so the far side stays quiet
  put(scene, new THREE.ConeGeometry(0.43, 1.0, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#0b2a1f' }), [0, floor + 0.67, 0]);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.045 : 0.1; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const top = put(scene, new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3 }).translate(0, 0, -0.01), solid('#ffd35a', { glow: '#ffb52e', power: 1.1, rough: 0.3 }), [0, floor + 1.25, 0]);
  moves(top);
  const halo = glowSprite('#ffcf70', 0.75, 0.55);
  halo.position.copy(top.position);
  scene.add(halo);
  [[-0.5, 0.3, '#ff5b57'], [-0.36, 0.5, '#7cc4ff'], [0.52, 0.32, '#ffd66b']].forEach(([x, z, c], i) => {
    const gift = new THREE.Group(), h = 0.12 + i * 0.02;
    gift.position.set(x as number, groundAt(x as number, z as number) + h / 2 - 0.01, z as number); gift.rotation.y = i * 1.3 + 0.4;
    scene.add(gift);
    put(gift, box(0.16, h, 0.16), solid(c as string, { rough: 0.45 }));
    put(gift, box(0.165, h + 0.006, 0.034, 0.004), solid('#fffaf0'));
    put(gift, box(0.034, h + 0.006, 0.165, 0.004), solid('#fffaf0'));
  });
  return {
    name: 'Christmas tree', room: '#1f5a48', base: '#8c2f2b', sky: ['#0a1730', '#2c4a78', 0.93], scene: fit(scene, 0.84),
    flakes: { geometry: new THREE.IcosahedronGeometry(1, 1), colors: ['#ffffff', '#e4f0ff'], count: 260, size: 0.013, sink: 0.13 },
    animate: (now, lively) => {
      lights.forEach(({ mesh, colors }) => {
        colors.forEach((c, i) => mesh.setColorAt(i, color.copy(c).multiplyScalar(0.62 + (0.75 + lively * 0.6) * Math.max(0, Math.sin(now * (1.6 + lively * 2) + i * 2.1)))));
        mesh.instanceColor!.needsUpdate = true;
      });
      top.rotation.y = now * 0.9;
      halo.material.opacity = 0.45 + 0.12 * Math.sin(now * 2) + lively * 0.25;
    },
  };
}

function guestbook(): World {
  const scene = new THREE.Group();
  scene.add(ground('#f7d9c4'));
  const floor = groundAt(0, 0);
  const wood = solid('#c98d57', { rough: 0.55 });
  const board = new THREE.Group();
  board.position.set(0, floor + 0.62, -0.04); board.rotation.set(-0.12, 0, 0);
  scene.add(board);
  put(board, box(1.02, 0.78, 0.05, 0.03), wood);
  put(board, box(0.93, 0.69, 0.055, 0.02), solid('#e8c69a', { rough: 0.95 }));
  [-0.36, 0.36].forEach((x) => put(scene, box(0.055, 1.02, 0.05), wood, [x * 1.02, floor + 0.44, -0.07], [-0.12, 0, x * -0.16]));
  put(scene, box(0.05, 1.0, 0.05), wood, [0, floor + 0.42, -0.3], [0.32, 0, 0]);
  const scribble = (paper: string, kind: number) => drawn(160, 160, (c) => {
    c.fillStyle = paper; c.fillRect(0, 0, 160, 160);
    c.fillStyle = 'rgba(0,0,0,.05)'; c.fillRect(0, 0, 160, 26);
    c.strokeStyle = c.fillStyle = 'rgba(70,40,40,.72)'; c.lineWidth = 7; c.lineCap = 'round';
    if (kind === 1) { c.beginPath(); c.moveTo(80, 124); c.bezierCurveTo(22, 82, 44, 40, 80, 68); c.bezierCurveTo(116, 40, 138, 82, 80, 124); c.fill(); return; }
    if (kind === 2) { c.beginPath(); c.arc(80, 86, 40, 0, 7); c.stroke(); c.beginPath(); c.arc(66, 78, 5, 0, 7); c.arc(94, 78, 5, 0, 7); c.fill(); c.beginPath(); c.arc(80, 90, 18, 0.3, 2.85); c.stroke(); return; }
    for (let row = 0; row < 3; row++) {
      c.beginPath();
      for (let x = 26; x < (row === 2 ? 92 : 134); x += 4) c.lineTo(x, 60 + row * 28 + Math.sin(x * 0.24 + row * 2 + kind) * 6);
      c.stroke();
    }
  });
  const colors = ['#ffd95e', '#ff9d8a', '#9fd8b4', '#a8c8f5', '#f3b4dc', '#ffc27a', '#ffd95e', '#9fd8b4'];
  const notes = colors.map((c, i) => {
    const curl = new THREE.PlaneGeometry(0.205, 0.205, 1, 10); // held at the top, lifting at the bottom
    curl.translate(0, -0.1025, 0);
    const at = curl.attributes.position;
    for (let k = 0; k < at.count; k++) at.setZ(k, 0.32 * Math.pow(-at.getY(k), 1.6));
    curl.computeVertexNormals();
    const mesh = put(board, curl, solid('#ffffff', { map: scribble(c, [0, 1, 3, 2, 4, 5, 1, 6][i]), side: THREE.DoubleSide, rough: 0.85 }), [-0.33 + (i % 4) * 0.22, 0.27 - Math.floor(i / 4) * 0.3 + (i % 2) * 0.02, 0.031], [0, 0, Math.sin(i * 5) * 0.13]);
    put(board, new THREE.SphereGeometry(0.014, 14, 10), solid(['#e0463c', '#3f7fc4', '#ffffff'][i % 3], { rough: 0.25 }), [mesh.position.x, mesh.position.y - 0.012, 0.045]);
    return mesh;
  });
  const pencil = moves(new THREE.Group());
  pencil.position.set(0.52, floor + 0.23, 0.36); pencil.rotation.set(0.12, 0.3, -0.32);
  scene.add(pencil);
  put(pencil, new THREE.CylinderGeometry(0.043, 0.043, 0.46, 6), solid('#ffc42e', { rough: 0.35, flat: true }));
  put(pencil, new THREE.CylinderGeometry(0.044, 0.044, 0.05, 20), solid('#c9ced6', { metal: 0.9, rough: 0.3 }), [0, 0.25, 0]);
  put(pencil, new THREE.CapsuleGeometry(0.04, 0.03, 6, 20), solid('#ff8f98'), [0, 0.3, 0]);
  put(pencil, new THREE.CylinderGeometry(0.043, 0.012, 0.1, 6), solid('#f3d3a4', { flat: true }), [0, -0.28, 0]);
  return {
    name: 'Guestbook', room: '#ee8a78', base: '#5a3527', sky: ['#ffd9c2', '#fff3e4', 0.5], scene: fit(scene, 0.86),
    flakes: { geometry: new THREE.PlaneGeometry(1, 1), colors: ['#ffd95e', '#ff9d8a', '#9fd8b4', '#a8c8f5', '#f3b4dc'], count: 130, size: 0.044, sink: 0.16 },
    animate: (now, lively) => {
      notes.forEach((n, i) => { n.rotation.x = -(0.04 + 0.05 * Math.sin(now * 1.4 + i * 1.7) + lively * (0.22 + 0.16 * Math.sin(now * 6 + i * 2))); });
      pencil.rotation.z = -0.32 + lively * 0.09 * Math.sin(now * 11);
    },
  };
}

function rockets(): World {
  const scene = new THREE.Group();
  scene.add(ground('#a79fd0'));
  for (let i = 0; i < 9; i++) { // craters
    const a = i * 2.4 + 0.5, r = 0.42 + 0.3 * ((i * 0.618) % 1), x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(scene, new THREE.TorusGeometry(0.035 + (i % 3) * 0.02, 0.014, 10, 28), solid('#968dc4', { rough: 0.95 }), [x, groundAt(x, z), z], [Math.PI / 2, 0, 0]);
  }
  const floor = groundAt(0, 0);
  put(scene, new THREE.CylinderGeometry(0.27, 0.3, 0.05, 48), solid('#4a4380', { rough: 0.5 }), [0, floor + 0.02, 0]);
  put(scene, new THREE.TorusGeometry(0.235, 0.009, 10, 60), solid('#ffd35a', { glow: '#ffb52e', power: 0.8 }), [0, floor + 0.048, 0], [Math.PI / 2, 0, 0]);
  const rocket = moves(new THREE.Group());
  scene.add(rocket);
  const curve = new THREE.SplineCurve([[0.085, 0], [0.14, 0.12], [0.158, 0.3], [0.13, 0.5], [0.07, 0.64], [0, 0.73]].map(([x, y]) => new THREE.Vector2(x, y)));
  const profile = curve.getPoints(60);
  const part = (from: number, to: number) => new THREE.LatheGeometry(profile.slice(from, to + 1), 56);
  const white = solid('#fff8ee', { rough: 0.28 }), red = solid('#f0503f', { rough: 0.28 });
  put(rocket, part(0, 8), red); put(rocket, part(8, 43), white); put(rocket, part(43, 60), red);
  put(rocket, new THREE.TorusGeometry(0.056, 0.014, 14, 40), solid('#ffcf3f', { metal: 0.4, rough: 0.3 }), [0, 0.4, 0.143], [-0.12, 0, 0]);
  put(rocket, new THREE.SphereGeometry(0.052, 24, 16).scale(1, 1, 0.35), solid('#7fd0f5', { rough: 0.08, glow: '#2f8fc4', power: 0.35 }), [0, 0.4, 0.145], [-0.12, 0, 0]);
  const fin = new THREE.Shape();
  fin.moveTo(0, 0.2); fin.quadraticCurveTo(0.17, 0.12, 0.16, -0.1); fin.quadraticCurveTo(0.09, 0, 0, 0.01); fin.closePath();
  const wing = new THREE.ExtrudeGeometry(fin, { depth: 0.022, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 16 }).translate(0.115, 0.04, -0.011);
  for (let i = 0; i < 3; i++) put(rocket, wing, red, [0, 0, 0], [0, (i / 3) * Math.PI * 2 + Math.PI / 6, 0]);
  put(rocket, new THREE.CylinderGeometry(0.06, 0.085, 0.06, 32), solid('#6a6694', { metal: 0.7, rough: 0.35 }), [0, -0.02, 0]);
  const flame = new THREE.Group();
  flame.position.y = -0.06;
  rocket.add(flame);
  [['#ff7a2f', 0.062, 0.24], ['#ffe08a', 0.036, 0.15]].forEach(([c, r, h]) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r as number, h as number, 24).rotateX(Math.PI).translate(0, -(h as number) / 2, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(c as string).multiplyScalar(1.5) }));
    flame.add(f);
  });
  const fire = glowSprite('#ff9340', 0.7, 0.8);
  fire.position.y = -0.12;
  rocket.add(fire);
  const planet = moves(new THREE.Group());
  planet.position.set(-0.5, 0.42, -0.26); planet.rotation.set(0.35, 0, 0.35);
  scene.add(planet);
  put(planet, new THREE.SphereGeometry(0.115, 36, 24), solid('#ffb35c', { rough: 0.7 }));
  put(planet, new THREE.RingGeometry(0.15, 0.215, 56), solid('#ffe3b0', { side: THREE.DoubleSide }), [0, 0, 0], [Math.PI / 2, 0, 0]);
  put(scene, new THREE.SphereGeometry(0.06, 28, 18), solid('#7fd0c4', { rough: 0.7 }), [0.54, 0.28, -0.2]);
  const twinkle = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.007, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff').multiplyScalar(1.4) }), 90);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) {
    const y = -0.3 + 1.2 * ((i * 0.618) % 1), a = i * 2.399, r = Math.sqrt(Math.max(0, 0.86 - y * y));
    twinkle.setMatrixAt(i, m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r).scale(new THREE.Vector3().setScalar(0.5 + ((i * 7) % 5) * 0.3)));
  }
  scene.add(twinkle);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.45 : 1; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  return {
    name: 'Rockets', room: '#5a4fb0', base: '#2b2658', sky: ['#14123a', '#5a3f9c', 0.94], scene: fit(scene, 0.86),
    flakes: { geometry: new THREE.ShapeGeometry(star), colors: ['#ffd35a', '#fff0b8', '#ffb0c8'], count: 130, size: 0.024, sink: 0.15, glow: true },
    animate: (now, lively) => {
      rocket.position.y = floor + 0.2 + lively * 0.22 + Math.sin(now * 1.6) * 0.018;
      rocket.rotation.set(0.04 * Math.sin(now), 0, 0.05 * Math.sin(now * 1.3));
      flame.scale.set(1, 0.4 + lively * 0.75 + 0.12 * Math.sin(now * 31) + 0.08 * Math.sin(now * 47), 1);
      fire.material.opacity = 0.3 + lively * 0.45 + 0.06 * Math.sin(now * 23);
      planet.rotation.y = now * 0.3;
    },
  };
}

function town(): World {
  const scene = new THREE.Group();
  scene.add(ground('#a9bf72', { flat: true }));
  // the river, laid over the mound
  const river = new THREE.PlaneGeometry(0.3, 1.64, 6, 40).rotateX(-Math.PI / 2);
  const at = river.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const z = at.getZ(i), x = at.getX(i) + 0.13 * Math.sin(z * 2.8) + 0.02, k = Math.min(1, 0.852 / Math.hypot(x, z));
    at.setXYZ(i, x * k, groundAt(x * k, z * k) + 0.006, z * k);
  }
  river.computeVertexNormals();
  put(scene, river, solid('#5fa9c9', { rough: 0.25 }));
  const house = (x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, yaw: number) => {
    const g = new THREE.Group();
    g.position.set(x, groundAt(x, z) - 0.02, z); g.rotation.y = yaw;
    scene.add(g);
    const face = drawn(128, 192, (c) => {
      c.fillStyle = wall; c.fillRect(0, 0, 128, 192);
      c.fillStyle = 'rgba(60,20,10,.1)'; for (let y = 0; y < 192; y += 12) for (let k = 0; k < 7; k++) c.fillRect(k * 22 - ((y / 12) % 2) * 11, y, 20, 1.5);
      for (const [wx, wy] of [[22, 44], [78, 44], [78, 116]]) { c.fillStyle = '#fff6df'; c.fillRect(wx - 4, wy - 4, 36, 44); c.fillStyle = '#ffd98a'; c.fillRect(wx, wy, 28, 36); c.fillStyle = '#fff6df'; c.fillRect(wx + 12, wy, 4, 36); c.fillRect(wx, wy + 16, 28, 4); }
      c.fillStyle = '#4f3a2c'; c.fillRect(20, 124, 34, 68);
    });
    put(g, new THREE.BoxGeometry(w, h, d), solid('#ffffff', { map: face, rough: 0.95 }), [0, h / 2, 0]);
    const gable = new THREE.Shape(); // folded card: the ends in the wall colour, the roof overhanging
    gable.moveTo(-w / 2, 0); gable.lineTo(0, w * 0.52); gable.lineTo(w / 2, 0); gable.closePath();
    put(g, new THREE.ExtrudeGeometry(gable, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), solid(wall, { rough: 0.95 }), [0, h, 0]);
    const slope = Math.atan2(w * 0.52, w / 2), length = Math.hypot(w * 0.52, w / 2) + 0.035;
    [-1, 1].forEach((side) => put(g, new THREE.BoxGeometry(length, 0.012, d + 0.045), solid(roof, { rough: 0.9 }), [(side * w) / 4 + side * 0.006, h + w * 0.26, 0], [0, 0, -side * slope]));
    put(g, new THREE.BoxGeometry(0.035, 0.1, 0.035), solid('#8c5a44', { rough: 0.95 }), [w * 0.22, h + w * 0.42, -d * 0.2]);
  };
  house(-0.38, -0.12, 0.23, 0.27, 0.24, '#cf6a4f', '#5b4a55', 0.4);
  house(-0.55, 0.24, 0.2, 0.2, 0.2, '#e9b872', '#8f3f35', 0.7);
  house(-0.16, -0.46, 0.22, 0.36, 0.22, '#d98a78', '#4a5a6e', 0.12);
  house(0.46, -0.3, 0.24, 0.3, 0.22, '#e6d3ae', '#b04a3a', -0.4);
  house(0.58, 0.14, 0.2, 0.22, 0.2, '#b9554a', '#5b4a55', -0.6);
  // the yellow bridge
  const yellow = solid('#ffc02e', { rough: 0.6 });
  const bridge = new THREE.Group();
  bridge.position.set(0.1, groundAt(0.1, 0.24) + 0.06, 0.28); bridge.rotation.y = 0.12;
  scene.add(bridge);
  put(bridge, new THREE.BoxGeometry(0.66, 0.022, 0.17), solid('#c98d3a'));
  [-0.085, 0.085].forEach((z) => {
    const bow = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.32, 0, z), new THREE.Vector3(0, 0.36, z), new THREE.Vector3(0.32, 0, z));
    put(bridge, new THREE.TubeGeometry(bow, 40, 0.013, 8), yellow);
    for (let i = 1; i < 8; i++) { const pt = bow.getPoint(i / 8); put(bridge, new THREE.CylinderGeometry(0.0055, 0.0055, pt.y, 8), yellow, [pt.x, pt.y / 2, z]); }
  });
  const pine = (x: number, z: number, h: number, c: string) => {
    const y = groundAt(x, z);
    put(scene, new THREE.CylinderGeometry(0.01, 0.012, 0.06, 6), solid('#7d5a3c'), [x, y + 0.02, z]);
    [0, 1, 2].forEach((k) => put(scene, new THREE.ConeGeometry(h * (0.36 - k * 0.08), h * 0.5, 4), solid(c, { flat: true, rough: 0.95 }), [x, y + 0.05 + h * (0.24 + k * 0.26), z], [0, x * 9 + k * 0.5, 0]));
  };
  ([[-0.7, -0.08, 0.26, '#5f8f52'], [-0.36, 0.5, 0.2, '#74a35c'], [0.4, 0.55, 0.22, '#5f8f52'], [0.3, -0.58, 0.28, '#4f8052'], [0.72, -0.1, 0.24, '#74a35c'], [-0.42, -0.5, 0.26, '#74a35c'], [-0.1, 0.02, 0.17, '#5f8f52']] as const).forEach(([x, z, h, c]) => pine(x, z, h, c));
  const balloon = moves(new THREE.Group());
  scene.add(balloon);
  const stripes = drawn(256, 8, (c) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff3da' : '#e8563f'; c.fillRect((i * 256) / 12, 0, 22, 8); } });
  put(balloon, new THREE.SphereGeometry(0.12, 32, 24).scale(1, 1.12, 1), solid('#ffffff', { map: stripes, rough: 0.8 }));
  put(balloon, new THREE.CylinderGeometry(0.026, 0.02, 0.035, 10), solid('#a8713d'), [0, -0.205, 0]);
  [0, 1, 2, 3].forEach((i) => put(balloon, new THREE.CylinderGeometry(0.002, 0.002, 0.09, 4), solid('#7d5a3c'), [Math.cos(i * 1.57) * 0.035, -0.155, Math.sin(i * 1.57) * 0.035]));
  return {
    name: 'Paper town', room: '#e0a545', base: '#3f6b6a', sky: ['#8ccbe0', '#ffe2a6', 0.8], scene: fit(scene, 0.95),
    flakes: { geometry: new THREE.PlaneGeometry(1, 0.7), colors: ['#ffffff', '#ffe2a6', '#ff9d6e', '#ffffff'], count: 170, size: 0.026, sink: 0.14 },
    animate: (now, lively) => {
      balloon.position.set(0.2 + Math.sin(now * 0.3) * 0.12, 0.5 + Math.sin(now * 0.8) * 0.03 + lively * 0.05, -0.05 + Math.cos(now * 0.3) * 0.1);
      balloon.rotation.y = now * 0.25;
    },
  };
}

function pomodoro(): World {
  const scene = new THREE.Group();
  scene.add(ground('#3a0d10', { rough: 0.22, metal: 0.2 }));
  const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  const stroke = (points: THREE.Vector3[], tension = 0.5) => new THREE.CatmullRomCurve3(points, false, 'catmullrom', tension);
  const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 9) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (n - 1); return v(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); });
  const digits: Record<string, THREE.Curve<THREE.Vector3>[]> = {
    2: [stroke([...arc(0, 0.52, 0.17, 0.17, Math.PI * 0.95, -0.35), v(0.09, 0.32), v(-0.05, 0.15), v(-0.165, 0.02)]), stroke([v(-0.165, 0.02), v(0, 0.02), v(0.18, 0.02)])],
    5: [stroke([v(0.15, 0.69), v(0, 0.69), v(-0.12, 0.69)]), stroke([v(-0.12, 0.69), v(-0.135, 0.55), v(-0.15, 0.4)]), stroke([v(-0.15, 0.4), ...arc(0, 0.225, 0.18, 0.205, Math.PI * 0.62, -Math.PI * 0.78, 12)])],
  };
  const floor = groundAt(0, 0) + 0.09;
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffd9c9', roughness: 0.12, emissive: '#ff5a36', emissiveIntensity: 0.85, clearcoat: 1, clearcoatRoughness: 0.08 });
  const wire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a8').multiplyScalar(1.7) });
  const both = ['2', '5'].map((d, i) => {
    const g = moves(new THREE.Group());
    g.position.set(i ? 0.24 : -0.24, floor, 0);
    scene.add(g);
    const tube = (r: number) => mergeGeometries(digits[d].flatMap((c) => [new THREE.TubeGeometry(c, 60, r, 18), ...[0, 1].map((t) => { const p = c.getPoint(t); return new THREE.SphereGeometry(r, 18, 14).translate(p.x, p.y, p.z); })]).map((x) => x.toNonIndexed()))!;
    put(g, tube(0.052), glass);
    const core = new THREE.Mesh(tube(0.016), wire);
    core.position.z = 0.043;
    g.add(core);
    return g;
  });
  const glow = glowSprite('#ff4a2a', 2.0, 0.5);
  glow.position.set(0, 0.1, -0.35);
  scene.add(glow);
  const lamp = new THREE.PointLight('#ff6a3c', 1.1, 1.6, 1.6);
  lamp.position.set(0, 0.1, 0.35);
  scene.add(lamp);
  const lights = ['#ffb04a', '#ff5f4a', '#ffd98a', '#ff7f9a'].flatMap((c, k) => Array.from({ length: 6 }, (_, i) => {
    const n = k * 6 + i, a = Math.PI + (n / 24) * Math.PI + 0.1, s = glowSprite(c, 0.16 + (n % 5) * 0.05, 0.55);
    s.position.set(Math.cos(a) * 0.68, -0.2 + ((n * 0.618) % 1) * 0.85, Math.sin(a) * 0.5 - 0.05);
    scene.add(s);
    return s;
  }));
  return {
    name: 'Pomodoro', lamp: true, room: '#8a2a2c', base: '#1f1416', sky: ['#1c0508', '#5c1518', 0.95], scene: fit(scene, 0.9),
    flakes: { geometry: new THREE.IcosahedronGeometry(1, 0), colors: ['#ffc873', '#ff8a5c', '#ffe9c4'], count: 150, size: 0.009, sink: 0.12, glow: true },
    animate: (now, lively) => {
      both.forEach((g, i) => { g.position.y = floor + lively * 0.07 * Math.abs(Math.sin(now * 5 + i * 0.9)); });
      glass.emissiveIntensity = 0.75 + 0.1 * Math.sin(now * 1.7) + lively * 0.35;
      lights.forEach((s, i) => { s.material.opacity = 0.18 + 0.5 * Math.max(0, Math.sin(now * 0.8 + i * 1.9)) ** 2; });
    },
  };
}

function light(): World {
  const scene = new THREE.Group();
  scene.add(ground('#0b0c0f', { rough: 0.3, metal: 0.3 }));
  const bubble = moves(new THREE.Group()), at = 0.08;
  bubble.position.y = at;
  scene.add(bubble);
  // three lace shells, one inside another, each a stack of loose rings
  [0.42, 0.31, 0.17].forEach((r, k) => {
    const points: number[] = [];
    for (let ring = 1; ring < 22; ring++) {
      const c = Math.cos((ring / 22) * Math.PI), s = Math.sin((ring / 22) * Math.PI), wobble = (a: number) => 1 + 0.045 * Math.sin(a * 3 + ring * 0.35 + k) + 0.03 * Math.sin(a * 2 - ring * 0.2);
      for (let i = 0; i < 72; i++) for (const a of [i, i + 1].map((n) => (n / 72) * Math.PI * 2)) points.push(Math.cos(a) * s * r * wobble(a), c * r * wobble(a), Math.sin(a) * s * r * wobble(a));
    }
    const lace = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2 + k * 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
    lace.rotation.set(0.5 + k * 1.1, 0, 0.4 + k * 0.8);
    bubble.add(lace);
  });
  const heart = glowSprite('#ffffff', 0.3, 0.95), halo = glowSprite('#dfe8ff', 1.5, 0.22);
  bubble.add(heart, halo);
  const edge = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.05, 0.05));
  const squares = Array.from({ length: 11 }, (_, i) => {
    const square = moves(new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: '#ffffff' })));
    scene.add(square);
    return { square, a: i * 2.4, y: -0.25 + ((i * 0.618) % 1) * 0.75, r: 0.52 + ((i * 0.37) % 1) * 0.14 };
  });
  return {
    name: 'Light', room: '#5a5f68', base: '#17181b', sky: ['#000000', '#1b1d22', 0.97], scene: fit(scene, 0.95),
    flakes: { geometry: new THREE.IcosahedronGeometry(1, 0), colors: ['#ffffff', '#cfd6e4'], count: 190, size: 0.006, sink: 0.08, glow: true },
    animate: (now, lively) => {
      bubble.rotation.y = now * 0.22;
      bubble.scale.setScalar(1 + 0.03 * Math.sin(now * 1.3) + lively * 0.12);
      heart.material.opacity = 0.8 + 0.15 * Math.sin(now * 2.1) + lively * 0.05;
      squares.forEach(({ square, a, y, r }) => { const turn = a + now * 0.12; square.position.set(Math.cos(turn) * r * Math.sqrt(1 - y * y * 0.6), y + 0.02 * Math.sin(now + a), Math.sin(turn) * r * Math.sqrt(1 - y * y * 0.6)); });
    },
  };
}

/** In the shelf's order (SLUGS in components/fun/play-shelf.tsx). */
export const buildWorlds = [letters, tree, guestbook, rockets, town, pomodoro, light];
export { drawn, solid, put };
