import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AQUARIUM } from '../../shared/layout';
import { DECOR, FISH_KINDS, FLAKE_FADE, FLAKES, TANK, flakeShown, type Decor, type Fish, type FishKindId, type Flake, type Snail } from '../../shared/aquarium';
import { mesh, toon } from './toon';
import type { Collider, Interactable } from './office';

// The aquarium (see shared/aquarium.ts for the tank's frame, its decor and how the fish swim): a long
// glass tank on a dark wooden cabinet against the meeting room's glass, lit from the hood above with
// a blue-green glow that carries the room at night. Gravel, rocks, a piece of driftwood, swaying
// plants, a treasure chest, a bubbler, and the fish: one instanced mesh per kind (and one for its
// dark outline), so the whole school is a dozen draws.

export interface AquariumModel {
  /** Stands at AQUARIUM, turned to face into the room: inside it, the tank's own frame (shared/aquarium.ts). */
  group: THREE.Group;
  collider: Collider;
  interactable: Interactable;
  /** Puts the fish, flakes and snails where the swim has them, sways the plants and runs the bubbles. */
  draw(fish: Fish[], flakes: Flake[], snails: Snail[], t: number): void;
}

const OUTLINE = '#2b2e42';
const L = AQUARIUM.width;
const D = AQUARIUM.depth;

const noOutline = <T extends THREE.Material>(m: T): T => {
  m.userData.outlineParameters = { visible: false };
  return m;
};

/** A toon material whose colors come from the geometry (each part painted as it's built). */
function painted(opts: { side?: THREE.Side } = {}): THREE.MeshToonMaterial {
  const m = toon('#ffffff').clone();
  m.vertexColors = true;
  if (opts.side !== undefined) m.side = opts.side;
  return m;
}

type Paint = THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.ColorRepresentation);
const tmp = new THREE.Color();

/** `geo` ready to merge with the others: no index, no uv, and each face painted by `paint` at its middle (in the part's own coordinates, before `place`). */
function part(geo: THREE.BufferGeometry, paint: Paint, place?: (g: THREE.BufferGeometry) => void): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    tmp.set(typeof paint === 'function' ? paint(cx, cy, cz) : paint);
    for (let k = 0; k < 3; k++) colors.set([tmp.r, tmp.g, tmp.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  place?.(g);
  return g;
}

/** A flat fin or tail: the outline [z, y] (z toward the head), `thick` across. */
function fin(points: [number, number][], thick: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 2 });
  // The shape's x runs along the fish (z), its extrusion across it (x).
  g.rotateY(-Math.PI / 2);
  g.translate(thick / 2, 0, 0);
  return g;
}

/** A fish's body: an egg `w` wide, `h` high and `l` long, nose to +z, narrowing toward the tail. */
function body(w: number, h: number, l: number, taper = 0.4): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 14, 10);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const k = z < 0 ? 1 + z * taper : 1;
    p.setXYZ(i, p.getX(i) * (w / 2) * k, p.getY(i) * (h / 2) * k, z * (l / 2));
  }
  g.computeVertexNormals();
  return g;
}

function eyes(w: number, h: number, l: number, r: number): THREE.BufferGeometry[] {
  return [-1, 1].map((s) => part(new THREE.SphereGeometry(r, 6, 4), '#15161c', (g) => g.translate(s * w * 0.36, h * 0.12, l * 0.3)));
}

/** Each kind of fish, nose to +z, its middle at the origin, painted. */
function fishGeometry(id: FishKindId): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  switch (id) {
    case 'tetra': {
      const [w, h, l] = [0.014, 0.022, 0.06];
      parts.push(
        part(body(w, h, l), (_x, y, z) => {
          const ny = y / (h / 2);
          const nz = z / (l / 2);
          if (ny > 0.08 && ny < 0.5 && nz > -0.8) return '#22d3ff';
          if (ny <= 0.08 && nz < 0.15) return '#ff2e4c';
          return ny >= 0.5 ? '#6f7d5c' : '#e6eef2';
        }),
        part(fin([[0, 0.002], [-0.02, 0.011], [-0.016, 0], [-0.02, -0.011], [0, -0.002]], 0.002), '#d5dde2', (g) => g.translate(0, 0, -l / 2 + 0.004)),
        ...eyes(w, h, l, 0.0035),
      );
      break;
    }
    case 'guppy': {
      // Pale, so each one's own color (its instance color) shows; a big fan of a tail.
      const [w, h, l] = [0.013, 0.019, 0.045];
      parts.push(
        part(body(w, h, l), (_x, y) => (y > 0.003 ? '#d9d4cc' : '#f4f1ea')),
        part(fin([[0, 0.004], [-0.038, 0.022], [-0.044, 0], [-0.038, -0.022], [0, -0.004]], 0.002), '#ffffff', (g) => g.translate(0, 0, -l / 2 + 0.004)),
        part(fin([[0.008, 0], [-0.006, 0.014], [-0.012, 0]], 0.0015), '#ffffff', (g) => g.translate(0, h / 2 - 0.003, 0)),
        ...eyes(w, h, l, 0.003),
      );
      break;
    }
    case 'angelfish': {
      const [w, h, l] = [0.018, 0.072, 0.075];
      const stripes = (_x: number, _y: number, z: number) => {
        const nz = z / (l / 2);
        return (nz > 0.22 && nz < 0.4) || (nz > -0.18 && nz < 0.02) || (nz > -0.62 && nz < -0.5) ? '#23262d' : '#eef1f2';
      };
      parts.push(
        part(body(w, h, l, 0.2), stripes),
        part(fin([[0.02, 0.02], [-0.03, 0.095], [-0.035, 0.08], [-0.02, 0.015]], 0.002), stripes),
        part(fin([[0.02, -0.02], [-0.03, -0.095], [-0.035, -0.08], [-0.02, -0.015]], 0.002), stripes),
        part(fin([[0, 0.006], [-0.03, 0.026], [-0.03, -0.026], [0, -0.006]], 0.002), '#dfe3e5', (g) => g.translate(0, 0, -l / 2 + 0.004)),
        ...eyes(w, h, l, 0.005),
      );
      break;
    }
    case 'goldfish': {
      const [w, h, l] = [0.045, 0.055, 0.095];
      parts.push(
        part(body(w, h, l, 0.3), (_x, y) => (y < -h * 0.18 ? '#ffc27a' : '#ff8a1e')),
        // A double tail, spread a little either way.
        ...[-1, 1].map((s) =>
          part(fin([[0, 0.008], [-0.055, 0.04], [-0.045, 0], [-0.055, -0.035], [0, -0.008]], 0.002), '#ffa64d', (g) => {
            g.rotateY(s * 0.25);
            g.translate(s * 0.006, 0, -l / 2 + 0.008);
          }),
        ),
        part(fin([[0.02, 0], [-0.005, 0.03], [-0.025, 0]], 0.002), '#ffa64d', (g) => g.translate(0, h / 2 - 0.006, 0)),
        ...eyes(w, h, l, 0.007),
      );
      break;
    }
    case 'clownfish': {
      const [w, h, l] = [0.025, 0.04, 0.08];
      const bands = (_x: number, _y: number, z: number) => {
        const nz = z / (l / 2);
        const band = (a: number, b: number) => nz > a && nz < b;
        if (band(0.3, 0.52) || band(-0.12, 0.08) || band(-0.78, -0.64)) return '#ffffff';
        if (band(0.24, 0.58) || band(-0.18, 0.14) || band(-0.84, -0.58)) return '#1b1b22';
        return '#ff7a00';
      };
      parts.push(
        part(body(w, h, l, 0.3), bands),
        part(fin([[0, 0.006], [-0.022, 0.017], [-0.026, 0], [-0.022, -0.017], [0, -0.006]], 0.002), '#ff7a00', (g) => g.translate(0, 0, -l / 2 + 0.004)),
        part(fin([[0.02, 0], [0.004, 0.016], [-0.02, 0.012], [-0.03, 0]], 0.002), '#ff7a00', (g) => g.translate(0, h / 2 - 0.006, 0)),
        ...eyes(w, h, l, 0.005),
      );
      break;
    }
    case 'catfish': {
      const [w, h, l] = [0.042, 0.034, 0.12];
      const g = body(w, h, l, 0.35);
      // A flat belly to grub along the gravel on.
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.45);
      g.computeVertexNormals();
      parts.push(
        part(g, (x, y, z) => {
          if (y < -0.004) return '#d8d0bd';
          const spot = Math.sin(x * 700) * Math.sin(z * 260) > 0.35;
          return spot ? '#4b463d' : '#8e897c';
        }),
        part(fin([[0, 0.006], [-0.03, 0.02], [-0.026, 0], [-0.03, -0.016], [0, -0.004]], 0.002), '#7a7468', (g2) => g2.translate(0, 0, -l / 2 + 0.006)),
        part(fin([[0.015, 0], [0.005, 0.03], [-0.012, 0]], 0.002), '#6d685d', (g2) => g2.translate(0, h / 2 - 0.006, 0.005)),
        // Whiskers either side of its mouth.
        ...[-1, 1].map((s) => part(new THREE.CylinderGeometry(0.0015, 0.0015, 0.03, 3), '#d8d0bd', (g2) => g2.rotateZ(Math.PI / 2 + s * 0.4).rotateY(s * 0.5).translate(s * 0.012, -0.006, l / 2 - 0.004))),
        ...eyes(w, h, l, 0.0045),
      );
      break;
    }
  }
  return mergeGeometries(parts)!;
}

/** The same shape pushed out `by` along its normals, for drawing back faces dark: an outline that works on instances. */
function hull(geo: THREE.BufferGeometry, by: number): THREE.BufferGeometry {
  const g = geo.clone();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by);
  g.deleteAttribute('color');
  return g;
}

const GUPPY_COLORS = ['#ff6b3d', '#ffd23f', '#3dc8ff', '#ff4fa3', '#9b6bff', '#ff9f1c'];

/** A canvas texture: a gradient from `stops` down its height (top first). */
function gradient(stops: [number, string][], streaks = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  if (streaks) {
    // Faint light ripples near the top of the back of the tank.
    g.strokeStyle = 'rgba(190, 255, 250, 0.18)';
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      const y = 6 + i * 6;
      for (let x = 0; x <= 128; x += 8) g.lineTo(x, y + Math.sin(x * 0.12 + i * 1.7) * 3);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rocks(d: Decor, seed: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const greys = ['#8a8780', '#6f6c68', '#a29d92', '#7d776c'];
  const n = d.r > 0.14 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = seed + i * 2.1;
    const s = d.r * (i === 0 ? 0.75 : 0.45 + 0.1 * Math.sin(a * 3));
    const g = new THREE.DodecahedronGeometry(1, 0);
    g.scale(s, (d.top - TANK.gravel) * (i === 0 ? 0.95 : 0.55), s * 0.85);
    out.push(
      part(g, greys[(i + seed) % greys.length], (p) => {
        p.rotateY(a);
        p.translate(d.x + (i ? Math.cos(a) * d.r * 0.55 : 0), TANK.gravel + (d.top - TANK.gravel) * (i === 0 ? 0.42 : 0.2), d.z + (i ? Math.sin(a) * d.r * 0.45 : 0));
      }),
    );
  }
  return out;
}

/** The plants: a clump of long ribbon leaves for each, swaying from its foot (each clump is its own mesh, to sway). */
function plant(d: Decor, seed: number): THREE.Mesh {
  const blades: THREE.BufferGeometry[] = [];
  const n = 6 + (seed % 3);
  const tall = d.top - TANK.gravel;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed;
    const h = tall * (0.65 + 0.35 * Math.abs(Math.sin(a * 2.3 + seed)));
    const g = new THREE.PlaneGeometry(0.026, h, 1, 6);
    g.translate(0, h / 2, 0);
    const p = g.getAttribute('position');
    const lean = 0.06 + 0.06 * Math.sin(a * 1.7);
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      const u = y / h;
      p.setX(k, p.getX(k) * (1 - u * 0.7) + lean * u * u * h * 2);
    }
    g.computeVertexNormals();
    const light = seed % 2 ? '#7bd389' : '#9ad36b';
    blades.push(
      part(g, (_x, y) => (y > h * 0.55 ? light : y > h * 0.25 ? '#3fa35a' : '#2a7a45'), (b) => {
        b.rotateY(a);
        b.translate(Math.cos(a) * d.r * 0.4, 0, Math.sin(a) * d.r * 0.4);
      }),
    );
  }
  const m = mesh(mergeGeometries(blades)!, noOutline(painted({ side: THREE.DoubleSide })), d.x, TANK.gravel - 0.01, d.z, false);
  return m;
}

export function buildAquarium(): AquariumModel {
  const group = new THREE.Group();
  group.name = 'aquarium';
  group.position.set(AQUARIUM.x, 0, AQUARIUM.z);
  group.rotation.y = AQUARIUM.rotY;

  // ---- The cabinet, and the tank's black frame -------------------------------------------------------
  const wood = toon('#4a3122');
  const woodLight = toon('#5e4030');
  const black = toon('#1f2128');
  const brass = toon('#d6b25e');
  const cabinet = new THREE.Group();
  cabinet.add(mesh(new THREE.BoxGeometry(L, TANK.cabinet - 0.06, D), wood, 0, 0.06 + (TANK.cabinet - 0.06) / 2, 0));
  cabinet.add(mesh(new THREE.BoxGeometry(L - 0.04, 0.06, D - 0.04), black, 0, 0.03, 0));
  for (const s of [-1, 1]) {
    const w = L / 2 - 0.08;
    cabinet.add(mesh(new THREE.BoxGeometry(w, TANK.cabinet - 0.2, 0.02), woodLight, s * (L / 4), 0.4, D / 2 + 0.005));
    cabinet.add(mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), brass, s * 0.06, 0.42, D / 2 + 0.025));
  }
  group.add(cabinet);
  // The tank's base and rim, and its corners.
  group.add(mesh(new THREE.BoxGeometry(L, TANK.bottom - TANK.cabinet, D), black, 0, (TANK.cabinet + TANK.bottom) / 2, 0));
  const rimH = 0.025;
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(L, rimH, 0.025), black, 0, TANK.rim - rimH / 2, s * (D / 2 - 0.0125)));
    group.add(mesh(new THREE.BoxGeometry(0.025, rimH, D), black, s * (L / 2 - 0.0125), TANK.rim - rimH / 2, 0));
    group.add(mesh(new THREE.BoxGeometry(L, 0.03, 0.025), black, 0, TANK.bottom + 0.015, s * (D / 2 - 0.0125)));
    for (const t of [-1, 1]) group.add(mesh(new THREE.BoxGeometry(0.025, TANK.rim - TANK.bottom, 0.025), black, s * (L / 2 - 0.0125), (TANK.rim + TANK.bottom) / 2, t * (D / 2 - 0.0125)));
  }
  // The hood, with its lamp along the underside.
  const hood = mesh(new THREE.BoxGeometry(L + 0.02, TANK.top - TANK.rim, D + 0.02), black, 0, (TANK.rim + TANK.top) / 2, 0);
  group.add(hood);
  const lamp = mesh(new THREE.BoxGeometry(L - 0.12, 0.012, 0.08), noOutline(new THREE.MeshBasicMaterial({ color: '#e9fffb' })), 0, TANK.rim - 0.008, -0.02, false);
  group.add(lamp);

  // ---- The water: a glowing back, light falling through it, the gravel ----------------------------------
  const backMat = noOutline(new THREE.MeshBasicMaterial({ map: gradient([[0, '#5fd6d0'], [0.35, '#1e8f9e'], [1, '#0b3a57']], true) }));
  const back = mesh(new THREE.PlaneGeometry(L - 0.04, TANK.rim - TANK.bottom), backMat, 0, (TANK.rim + TANK.bottom) / 2, -TANK.halfDepth - 0.005, false);
  group.add(back);
  // Light from the hood falling down through the water, faintly.
  const shaftMat = noOutline(
    new THREE.MeshBasicMaterial({ map: gradient([[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]), color: '#a8fff4', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  const shafts: THREE.Mesh[] = [];
  for (const [x, w, lean] of [
    [-0.9, 0.22, 0.12],
    [-0.25, 0.3, 0.08],
    [0.45, 0.2, 0.14],
    [1.0, 0.26, 0.1],
  ]) {
    const s = mesh(new THREE.PlaneGeometry(w, TANK.water - TANK.gravel), shaftMat, x, (TANK.water + TANK.gravel) / 2, -0.05, false);
    s.rotation.z = lean;
    s.renderOrder = 2;
    shafts.push(s);
    group.add(s);
  }
  const sand = ['#d8c39a', '#b9a27c', '#8f8a83', '#e8dcc2', '#6f6a66', '#c98f5a'];
  const gravel: THREE.BufferGeometry[] = [part(new THREE.BoxGeometry(L - 0.05, TANK.gravel - TANK.bottom, D - 0.05), '#cdb68c', (g) => g.translate(0, (TANK.gravel + TANK.bottom) / 2, 0))];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 160; i++) {
    const g = new THREE.IcosahedronGeometry(0.008 + rnd() * 0.01, 0);
    gravel.push(part(g, sand[i % sand.length], (p) => p.translate((rnd() - 0.5) * (L - 0.1), TANK.gravel - 0.002, (rnd() - 0.5) * (D - 0.1))));
  }
  // Rocks, the driftwood, the chest and the bubbler's stone, all in one mesh with the gravel.
  DECOR.forEach((d, i) => {
    if (d.what === 'rocks') gravel.push(...rocks(d, i));
    if (d.what === 'bubbler') gravel.push(part(new THREE.CylinderGeometry(d.r * 0.8, d.r, d.top - TANK.gravel, 8), '#5b6a72', (g) => g.translate(d.x, (d.top + TANK.gravel) / 2, d.z)));
  });
  const woods = DECOR.filter((d) => d.what === 'wood');
  if (woods.length === 2) {
    const [a, b] = woods;
    const trunk = new THREE.CylinderGeometry(0.035, 0.055, 0.5, 6);
    gravel.push(part(trunk, '#7a5233', (g) => g.rotateZ(-1.05).rotateY(0.15).translate((a.x + b.x) / 2, TANK.gravel + 0.09, (a.z + b.z) / 2)));
    gravel.push(part(new THREE.CylinderGeometry(0.018, 0.03, 0.26, 5), '#8a6040', (g) => g.rotateZ(0.5).translate(b.x + 0.02, b.top - 0.08, b.z)));
    gravel.push(part(new THREE.CylinderGeometry(0.014, 0.025, 0.2, 5), '#6b4529', (g) => g.rotateZ(-0.7).rotateX(0.3).translate(a.x - 0.05, a.top - 0.06, a.z + 0.02)));
  }
  const chest = DECOR.find((d) => d.what === 'chest');
  if (chest) {
    const { x, z } = chest;
    const y0 = TANK.gravel - 0.01;
    gravel.push(part(new THREE.BoxGeometry(0.17, 0.085, 0.11), '#7b4a24', (g) => g.rotateY(0.3).translate(x, y0 + 0.0425, z)));
    gravel.push(part(new THREE.BoxGeometry(0.175, 0.015, 0.115), '#e0b84a', (g) => g.rotateY(0.3).translate(x, y0 + 0.07, z)));
    // The lid, propped open, and gold showing inside.
    gravel.push(part(new THREE.CylinderGeometry(0.055, 0.055, 0.17, 8, 1, false, 0, Math.PI), '#8a5429', (g) => g.rotateZ(Math.PI / 2).rotateX(-0.9).rotateY(0.3).translate(x - Math.sin(0.3) * 0.05, y0 + 0.11, z - Math.cos(0.3) * 0.05)));
    for (let i = 0; i < 6; i++) gravel.push(part(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 8), '#ffd54a', (g) => g.rotateX(0.5 * i).translate(x - 0.06 + i * 0.024, y0 + 0.088 + (i % 2) * 0.006, z + 0.01)));
  }
  group.add(mesh(mergeGeometries(gravel)!, painted(), 0, 0, 0, false));
  const plants = DECOR.filter((d) => d.what === 'plant').map((d, i) => {
    const m = plant(d, i * 3 + 1);
    group.add(m);
    return m;
  });

  // ---- The fish, one instanced mesh per kind (and its outline) ---------------------------------------
  const fishMat = noOutline(painted());
  const hullMat = noOutline(new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide }));
  const kinds = FISH_KINDS.map((kind) => {
    const geo = fishGeometry(kind.id);
    const skin = new THREE.InstancedMesh(geo, fishMat, kind.count);
    const line = new THREE.InstancedMesh(hull(geo, kind.length > 0.1 ? 0.0045 : 0.003), hullMat, kind.count);
    for (const m of [skin, line]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = false;
      group.add(m);
    }
    for (let i = 0; i < kind.count; i++) skin.setColorAt(i, tmp.set(kind.id === 'guppy' ? GUPPY_COLORS[i % GUPPY_COLORS.length] : '#ffffff'));
    return { skin, line, n: 0 };
  });

  // ---- Snails on the front glass, flakes, bubbles --------------------------------------------------------
  const snailGeo = mergeGeometries([
    // Its foot against the glass (+z), seen through it from the room; its shell behind.
    part(new THREE.SphereGeometry(1, 8, 6), '#c9b27a', (g) => g.scale(0.022, 0.011, 0.005).translate(0, 0, 0)),
    part(new THREE.SphereGeometry(0.014, 8, 6), (x, y) => (Math.sin(Math.atan2(y, x) * 3 + Math.hypot(x, y) * 400) > 0 ? '#8a4f2a' : '#d99a4e'), (g) => g.scale(1, 1, 0.8).translate(-0.004, 0, -0.012)),
    ...[-1, 1].map((s) => part(new THREE.CylinderGeometry(0.0012, 0.0012, 0.012, 3), '#c9b27a', (g) => g.rotateZ(-Math.PI / 2 + s * 0.3).translate(0.024, s * 0.004, -0.003))),
  ])!;
  const snails = new THREE.InstancedMesh(snailGeo, noOutline(painted()), 2);
  snails.frustumCulled = false;
  group.add(snails);

  const flakeMat = noOutline(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const flakes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.016, 0.003, 0.012), flakeMat, FLAKES);
  flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flakes.frustumCulled = false;
  const flakeColors = ['#e8553f', '#f2a93b', '#f5d76e', '#7cbf5a', '#d9773a'];
  for (let i = 0; i < FLAKES; i++) flakes.setColorAt(i, tmp.set(flakeColors[i % flakeColors.length]));
  group.add(flakes);

  const BUBBLES = 22;
  const bubbler = DECOR.find((d) => d.what === 'bubbler') ?? DECOR[0];
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), noOutline(new THREE.MeshBasicMaterial({ color: '#e6fffe', transparent: true, opacity: 0.7, depthWrite: false })), BUBBLES);
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 3;
  group.add(bubbles);

  // ---- The glass and the water, see-through, over everything inside ------------------------------------------
  const waterMat = noOutline(new THREE.MeshBasicMaterial({ color: '#3fb8c4', transparent: true, opacity: 0.16, depthWrite: false }));
  const water = mesh(new THREE.BoxGeometry(L - 0.05, TANK.water - TANK.gravel, D - 0.05), waterMat, 0, (TANK.water + TANK.gravel) / 2, 0, false);
  water.renderOrder = 4;
  group.add(water);
  const surface = mesh(new THREE.PlaneGeometry(L - 0.05, D - 0.05), noOutline(new THREE.MeshBasicMaterial({ color: '#bff6f2', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })), 0, TANK.water, 0, false);
  surface.rotation.x = -Math.PI / 2;
  surface.renderOrder = 4;
  group.add(surface);
  const glassMat = noOutline(new THREE.MeshBasicMaterial({ color: '#d4f4f7', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  const glassH = TANK.rim - TANK.bottom;
  const front = mesh(new THREE.PlaneGeometry(L - 0.03, glassH), glassMat, 0, (TANK.rim + TANK.bottom) / 2, D / 2 - 0.012, false);
  front.renderOrder = 5;
  group.add(front);
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.PlaneGeometry(D - 0.03, glassH), glassMat, s * (L / 2 - 0.012), (TANK.rim + TANK.bottom) / 2, 0, false);
    side.rotation.y = Math.PI / 2;
    side.renderOrder = 5;
    group.add(side);
  }
  // A glint across the front glass.
  const glint = mesh(new THREE.PlaneGeometry(0.05, glassH * 0.8), noOutline(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, depthWrite: false })), -0.7, (TANK.rim + TANK.bottom) / 2, D / 2 - 0.008, false);
  glint.rotation.z = -0.5;
  glint.renderOrder = 6;
  group.add(glint);

  const half = AQUARIUM.depth / 2;
  const collider: Collider = { minX: AQUARIUM.x - half, maxX: AQUARIUM.x + half + 0.1, minZ: AQUARIUM.z - AQUARIUM.width / 2, maxZ: AQUARIUM.z + AQUARIUM.width / 2, top: AQUARIUM.height };
  const interactable: Interactable = { kind: 'aquarium', x: AQUARIUM.x - half - 0.9, z: AQUARIUM.z, radius: 1.6 };
  group.userData.interact = interactable;

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const sc = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  const draw = (fish: Fish[], flakeList: Flake[], snailList: Snail[], t: number) => {
    for (const k of kinds) k.n = 0;
    for (const f of fish) {
      const kind = FISH_KINDS[f.kind];
      const k = kinds[f.kind];
      // Swimming: the whole fish wags, quicker the faster it goes.
      const pace = Math.min(2.5, f.speed / kind.speed);
      const wag = Math.sin(t * (5 + 6 * pace) + f.phase) * (0.08 + 0.1 * pace);
      e.set(-f.pitch, f.yaw + wag, 0);
      q.setFromEuler(e);
      m4.compose(p.set(f.x, f.y, f.z), q, one);
      k.skin.setMatrixAt(k.n, m4);
      k.line.setMatrixAt(k.n, m4);
      k.n++;
    }
    for (const k of kinds) {
      k.skin.instanceMatrix.needsUpdate = true;
      k.line.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < FLAKES; i++) {
      const f = flakeList[i];
      if (!f || !flakeShown(f)) {
        flakes.setMatrixAt(i, zero);
        continue;
      }
      // On the gravel they fade away: shrinking, here.
      const s = f.settled === null ? 1 : Math.max(0, 1 - f.settled / FLAKE_FADE);
      e.set(Math.sin(f.age * 2 + f.sway) * 0.6, f.sway, Math.cos(f.age * 1.6 + f.sway) * 0.5);
      q.setFromEuler(e);
      m4.compose(p.set(f.x, f.y, f.z), q, sc.setScalar(s));
      flakes.setMatrixAt(i, m4);
    }
    flakes.instanceMatrix.needsUpdate = true;
    snailList.forEach((s, i) => {
      e.set(0, 0, s.dir);
      q.setFromEuler(e);
      m4.compose(p.set(s.x, s.y, TANK.halfDepth - 0.006), q, one);
      snails.setMatrixAt(i, m4);
    });
    snails.instanceMatrix.needsUpdate = true;
    const rise = TANK.water - bubbler.top;
    for (let i = 0; i < BUBBLES; i++) {
      const u = (t * 0.32 + i / BUBBLES) % 1;
      const r = 0.004 + 0.004 * ((i * 7) % 5) / 4 + u * 0.003;
      m4.compose(p.set(bubbler.x + Math.sin(t * 5 + i * 1.3) * 0.01 * u, bubbler.top + u * rise, bubbler.z + Math.cos(t * 4 + i) * 0.008 * u), q.identity(), sc.setScalar(r));
      bubbles.setMatrixAt(i, m4);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    plants.forEach((pl, i) => {
      pl.rotation.z = Math.sin(t * 0.8 + i * 1.9) * 0.07;
      pl.rotation.x = Math.sin(t * 0.6 + i * 2.7) * 0.05;
    });
    shaftMat.opacity = 0.13 + 0.04 * Math.sin(t * 0.5);
  };
  draw([], [], [], 0);

  return { group, collider, interactable, draw };
}
