// The aquarium on every office floor (AQUARIUM in layout.ts): its tank, its fish and how they swim,
// and feeding them. The office keeps when each floor's fish were last fed, by whom, and the flakes
// of that feeding (see server/aquarium.ts); every page swims its own fish with the code below
// (client/aquarium.ts), and sprinkles the same flakes from the same seed, so everyone on the floor
// sees the feeding. Fish get hungry, never ill: none of them ever dies.

import { AQUARIUM } from './layout.js';

// ---- The tank, in its own frame --------------------------------------------------------------------
// x runs along the tank (to the room's +z), z out of its front (the room's -x), y up from the floor.

/** The cabinet's top, the glass's foot, the gravel's top, the water's surface, the rim and the hood's top. */
export const TANK = {
  cabinet: 0.74,
  bottom: 0.76,
  gravel: 0.83,
  water: 1.42,
  rim: 1.48,
  top: AQUARIUM.height,
  /** Half the inside of the glass, along it and front to back. */
  halfLength: AQUARIUM.width / 2 - 0.03,
  halfDepth: AQUARIUM.depth / 2 - 0.03,
} as const;

/** Where a fish's middle may be: inside the glass, over the gravel, under the surface. */
export const SWIM = {
  minX: -TANK.halfLength + 0.06,
  maxX: TANK.halfLength - 0.06,
  minY: TANK.gravel + 0.035,
  maxY: TANK.water - 0.03,
  minZ: -TANK.halfDepth + 0.05,
  maxZ: TANK.halfDepth - 0.05,
} as const;

/** Something standing on the gravel the fish swim round: a column `r` round up to `top`. */
export interface Decor {
  what: 'rocks' | 'wood' | 'chest' | 'plant' | 'bubbler';
  x: number;
  z: number;
  r: number;
  top: number;
}

/** What's in the tank: rocks, a piece of driftwood (two columns), a treasure chest, clumps of plants along the back, and the bubbler. */
export const DECOR: readonly Decor[] = [
  { what: 'rocks', x: -0.74, z: -0.06, r: 0.17, top: 1.02 },
  { what: 'wood', x: 0.02, z: -0.13, r: 0.1, top: 1.0 },
  { what: 'wood', x: 0.24, z: -0.11, r: 0.1, top: 1.07 },
  { what: 'chest', x: 0.66, z: 0.07, r: 0.11, top: 0.97 },
  { what: 'rocks', x: 0.94, z: -0.14, r: 0.12, top: 0.96 },
  { what: 'plant', x: -1.03, z: -0.16, r: 0.08, top: 1.32 },
  { what: 'plant', x: -0.41, z: -0.18, r: 0.07, top: 1.26 },
  { what: 'plant', x: -0.16, z: 0.15, r: 0.05, top: 1.06 },
  { what: 'plant', x: 0.49, z: -0.18, r: 0.07, top: 1.34 },
  { what: 'plant', x: 1.06, z: 0.16, r: 0.06, top: 1.12 },
  { what: 'bubbler', x: 1.1, z: -0.19, r: 0.04, top: 0.88 },
];

// ---- The fish ------------------------------------------------------------------------------------

export type FishKindId = 'tetra' | 'guppy' | 'angelfish' | 'goldfish' | 'clownfish' | 'catfish';

export interface FishKind {
  id: FishKindId;
  count: number;
  /** Nose to tail, and how far from its middle it keeps from anything (glass, decor, other fish). */
  length: number;
  r: number;
  /** Cruising speed, m/s, and how fast it turns, rad/s. */
  speed: number;
  turn: number;
  /** The share of the water's height it likes to swim in, from the gravel (0) to the surface (1). */
  band: readonly [number, number];
  /** Swims in a school with the others of its kind. */
  school?: boolean;
  /** Keeps to the bottom, grubbing through the gravel (and eats the flakes that land there). */
  bottom?: boolean;
}

export const FISH_KINDS: readonly FishKind[] = [
  { id: 'tetra', count: 14, length: 0.075, r: 0.024, speed: 0.15, turn: 3.6, band: [0.3, 0.8], school: true },
  { id: 'guppy', count: 6, length: 0.08, r: 0.028, speed: 0.12, turn: 3.2, band: [0.45, 1] },
  { id: 'angelfish', count: 2, length: 0.13, r: 0.06, speed: 0.07, turn: 1.5, band: [0.35, 0.85] },
  { id: 'goldfish', count: 2, length: 0.15, r: 0.055, speed: 0.08, turn: 1.8, band: [0.15, 0.8] },
  { id: 'clownfish', count: 2, length: 0.1, r: 0.04, speed: 0.1, turn: 2.6, band: [0.2, 0.75] },
  { id: 'catfish', count: 2, length: 0.16, r: 0.04, speed: 0.045, turn: 1.4, band: [0, 0.05], bottom: true },
];

export const FISH_COUNT = FISH_KINDS.reduce((n, k) => n + k.count, 0);

export interface Fish {
  kind: number;
  x: number;
  y: number;
  z: number;
  /** Which way it heads (0 = along +z of the tank, out of its front) and how steeply it climbs. */
  yaw: number;
  pitch: number;
  speed: number;
  /** Where it's off to, and how long before it thinks again. */
  tx: number;
  ty: number;
  tz: number;
  retarget: number;
  /** Its own rhythm, for speeding up and slowing down, and its place in the school. */
  phase: number;
  ox: number;
  oy: number;
  oz: number;
  /** Flakes it's had of the current feeding (`feeding`). */
  ate: number;
  feeding: number;
  /** How long it's been getting nowhere (wedged against something): it thinks again. */
  stuck: number;
}

/** A snail on the inside of the front glass: where on it, and which way it creeps. */
export interface Snail {
  x: number;
  y: number;
  dir: number;
}

/** A flake of food: sprinkled on the surface, floats a moment, sinks, and settles on the gravel to fade, unless a fish gets it first. */
export interface Flake {
  x: number;
  y: number;
  z: number;
  /** When it lands on the water (s after the sprinkle), how long it floats, how fast it sinks, its sway. */
  delay: number;
  float: number;
  sink: number;
  sway: number;
  /** Seconds since the sprinkle. */
  age: number;
  /** Seconds on the gravel, or null while it's still in the water. */
  settled: number | null;
  eaten: boolean;
}

/** How many flakes one feeding sprinkles: one for every fish, a few left over for the catfish. */
export const FLAKES = 34;
/** How long a flake on the gravel takes to fade away. */
export const FLAKE_FADE = 12;
/** Longest a feeding lasts, from the sprinkle until the last flake has faded. */
export const FEEDING_SECS = 40;
/** How many flakes a fish eats of one feeding. */
const BITES = 1;

export type Rand = () => number;

/** A small, fast seeded random (mulberry32): the same flakes on every page for the same seed. */
export function seeded(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The angle from `a` to `b`, the short way round. */
const angleTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Whether a fish of radius `r` at (x, y, z) is clear of the decor. */
export function clearOfDecor(x: number, y: number, z: number, r: number): boolean {
  return DECOR.every((d) => y > d.top + r || Math.hypot(x - d.x, z - d.z) > d.r + r);
}

/** Whether a fish of `kind` at (x, y, z) is inside the water, clear of the glass, gravel and surface. */
export function inWater(kind: FishKind, x: number, y: number, z: number): boolean {
  const m = kind.r - 0.02;
  return x >= SWIM.minX + m - 1e-9 && x <= SWIM.maxX - m + 1e-9 && y >= SWIM.minY - 1e-9 && y <= SWIM.maxY + 1e-9 && z >= SWIM.minZ + Math.max(0, m) - 1e-9 && z <= SWIM.maxZ - Math.max(0, m) + 1e-9;
}

/** Somewhere in the water a fish of `kind` would like to go, clear of the decor; `hunger` draws it up to the surface. */
function spot(kind: FishKind, rand: Rand, hunger: number): [number, number, number] {
  const lo = kind.bottom ? kind.band[0] : lerp(kind.band[0], 0.72, hunger * 0.85);
  const hi = kind.bottom ? kind.band[1] : lerp(kind.band[1], 1, hunger);
  for (let i = 0; i < 20; i++) {
    const x = lerp(SWIM.minX + kind.r, SWIM.maxX - kind.r, rand());
    const y = lerp(SWIM.minY, SWIM.maxY, lerp(lo, hi, rand()));
    const z = lerp(SWIM.minZ + kind.r, SWIM.maxZ - kind.r, rand());
    if (clearOfDecor(x, y, z, kind.r + 0.03)) return [x, y, z];
  }
  return [lerp(SWIM.minX, SWIM.maxX, rand()), SWIM.maxY - 0.05, 0.1];
}

/** A tank's fish, spread about it to start with. */
export function makeFish(rand: Rand = Math.random): Fish[] {
  const fish: Fish[] = [];
  FISH_KINDS.forEach((kind, k) => {
    for (let i = 0; i < kind.count; i++) {
      const [x, y, z] = spot(kind, rand, 0);
      const [tx, ty, tz] = spot(kind, rand, 0);
      fish.push({ kind: k, x, y, z, yaw: rand() * Math.PI * 2, pitch: 0, speed: kind.speed * 0.5, tx, ty, tz, retarget: rand() * 4, phase: rand() * 100, ox: (rand() - 0.5) * 0.28, oy: (rand() - 0.5) * 0.1, oz: (rand() - 0.5) * 0.16, ate: 0, feeding: -1, stuck: 0 });
    }
  });
  // Pulled apart where they start on top of each other.
  for (let i = 0; i < 6; i++) settle(fish);
  return fish;
}

export function makeSnails(rand: Rand = Math.random): Snail[] {
  return [
    { x: lerp(-0.9, -0.3, rand()), y: lerp(TANK.gravel + 0.1, TANK.water - 0.1, rand()), dir: rand() * Math.PI * 2 },
    { x: lerp(0.3, 0.9, rand()), y: lerp(TANK.gravel + 0.1, TANK.water - 0.1, rand()), dir: rand() * Math.PI * 2 },
  ];
}

/**
 * A feeding's flakes, as every page sprinkles them for the same `seed`: on the surface round `at`
 * (along the tank, where whoever fed them stood), a pinch at a time.
 */
export function makeFlakes(seed: number, at: number): Flake[] {
  const rand = seeded(seed);
  const flakes: Flake[] = [];
  const mid = clamp(at, SWIM.minX + 0.3, SWIM.maxX - 0.3);
  for (let i = 0; i < FLAKES; i++) {
    flakes.push({
      x: clamp(mid + (rand() + rand() - 1) * 0.32, SWIM.minX, SWIM.maxX),
      y: TANK.water - 0.005,
      z: clamp((rand() - 0.5) * 0.42, SWIM.minZ, SWIM.maxZ),
      delay: (i % 3) * 0.35 + rand() * 0.25,
      float: 0.8 + rand() * 1.6,
      sink: 0.035 + rand() * 0.025,
      sway: rand() * 100,
      age: 0,
      settled: null,
      eaten: false,
    });
  }
  return flakes;
}

/** Whether a flake is there to see (and eat): landed on the water, not eaten, not faded away. */
export function flakeShown(f: Flake): boolean {
  return !f.eaten && f.age >= f.delay && (f.settled === null || f.settled < FLAKE_FADE);
}

/** Moves the flakes on by `dt` seconds: floating, sinking with a little sway, then lying on the gravel. */
export function stepFlakes(flakes: Flake[], dt: number) {
  for (const f of flakes) {
    f.age += dt;
    if (f.eaten || f.age < f.delay) continue;
    if (f.settled !== null) {
      f.settled += dt;
      continue;
    }
    const t = f.age - f.delay;
    if (t < f.float) continue;
    f.y -= f.sink * dt;
    f.x = clamp(f.x + Math.sin(t * 1.7 + f.sway) * 0.012 * dt, SWIM.minX, SWIM.maxX);
    f.z = clamp(f.z + Math.cos(t * 1.3 + f.sway) * 0.01 * dt, SWIM.minZ, SWIM.maxZ);
    if (f.y <= TANK.gravel + 0.004) {
      f.y = TANK.gravel + 0.004;
      f.settled = 0;
    }
  }
}

/**
 * How hungry a floor's fish are, 0 (just fed) to 1, from how long ago (ms) they were fed (null: never).
 * They're full for a while, then get hungrier over a few hours. Nothing worse than that ever happens.
 */
export const FULL_MS = 20 * 60_000;
export const HUNGRY_MS = 4 * 3600_000;
export function hunger(fedAgo: number | null): number {
  if (fedAgo === null) return 1;
  return clamp((fedAgo - FULL_MS) / (HUNGRY_MS - FULL_MS), 0, 1);
}

export interface SwimWorld {
  /** Seconds, for the fish's rhythm. */
  t: number;
  /** 0–1, see hunger. */
  hunger: number;
  /** The current feeding's flakes (empty when there's none), and which feeding it is. */
  flakes: Flake[];
  feeding: number;
  /** Where the tetras' school is heading. */
  school: { x: number; y: number; z: number; retarget: number };
}

export function makeWorld(rand: Rand = Math.random): SwimWorld {
  const [x, y, z] = spot(FISH_KINDS[0], rand, 0);
  return { t: 0, hunger: 0, flakes: [], feeding: -1, school: { x, y, z, retarget: 3 } };
}

/**
 * Swims every fish on by `dt` seconds. Each heads for somewhere it wants to be (the tetras together,
 * as a school; the catfish along the bottom), turning at its own pace and speeding up and slowing
 * down as it goes, and keeps clear of the glass, the decor and each other. When there are flakes in
 * the water they rush up for them, a bite or two each; the catfish get the ones that reach the
 * gravel. Hungry fish swim slower and nearer the top.
 */
export function swim(fish: Fish[], world: SwimWorld, dt: number, rand: Rand = Math.random) {
  world.t += dt;
  const { hunger: h, flakes } = world;
  const school = world.school;
  school.retarget -= dt;
  if (school.retarget <= 0) {
    [school.x, school.y, school.z] = spot(FISH_KINDS[0], rand, h);
    school.retarget = 4 + rand() * 5;
  }
  const lazy = 1 - 0.45 * h;
  const moved: [number, number, number][] = new Array(fish.length);
  let fi = 0;

  for (const f of fish) {
    const kind = FISH_KINDS[f.kind];
    if (f.feeding !== world.feeding) {
      f.feeding = world.feeding;
      f.ate = 0;
    }
    // A flake to go for: the nearest one in the water (on the gravel, for a catfish).
    let food: Flake | null = null;
    if (f.ate < BITES) {
      let best = Infinity;
      for (const fl of flakes) {
        if (!flakeShown(fl) || fl.age - fl.delay < 0.3 || (fl.settled !== null) !== !!kind.bottom) continue;
        const d = (fl.x - f.x) ** 2 + (fl.y - f.y) ** 2 + (fl.z - f.z) ** 2;
        if (d < best) {
          best = d;
          food = fl;
        }
      }
    }
    let speed: number;
    if (food) {
      f.tx = food.x;
      f.ty = clamp(food.y, SWIM.minY, SWIM.maxY);
      f.tz = food.z;
      speed = kind.speed * (kind.bottom ? 1.6 : 2.6);
      if (Math.hypot(food.x - f.x, food.y - f.y, food.z - f.z) < kind.r + 0.03) {
        food.eaten = true;
        f.ate++;
      }
    } else {
      if (kind.school) {
        f.tx = clamp(school.x + f.ox, SWIM.minX + kind.r, SWIM.maxX - kind.r);
        f.ty = clamp(school.y + f.oy, SWIM.minY, SWIM.maxY);
        f.tz = clamp(school.z + f.oz, SWIM.minZ + kind.r, SWIM.maxZ - kind.r);
      } else {
        f.retarget -= dt;
        if (f.retarget <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y, f.tz - f.z) < kind.r + 0.05) {
          [f.tx, f.ty, f.tz] = spot(kind, rand, h);
          f.retarget = 3 + rand() * 6;
        }
      }
      // Speeding up and slowing down, each to its own rhythm.
      speed = kind.speed * lazy * (0.7 + 0.3 * Math.sin(world.t * 0.55 + f.phase) + 0.15 * Math.sin(world.t * 1.9 + f.phase * 2.3));
    }

    // Which way to go: toward where it's off to, away from fish just ahead, glass and decor.
    let dx = f.tx - f.x;
    let dy = f.ty - f.y;
    let dz = f.tz - f.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    for (const o of fish) {
      if (o === f) continue;
      const ox = f.x - o.x;
      const oy = f.y - o.y;
      const oz = f.z - o.z;
      const room = (kind.r + FISH_KINDS[o.kind].r) * 2.2;
      const d = Math.hypot(ox, oy, oz);
      if (d < room && d > 1e-6) {
        const push = ((room - d) / room) * 1.6;
        dx += (ox / d) * push;
        dy += (oy / d) * push * 0.5;
        dz += (oz / d) * push;
      }
    }
    for (const d of DECOR) {
      if (f.y > d.top + kind.r + 0.04) continue;
      const ox = f.x - d.x;
      const oz = f.z - d.z;
      const dist = Math.hypot(ox, oz);
      const room = d.r + kind.r + 0.06;
      if (dist < room && dist > 1e-6) {
        // Out from it, and round it on the side nearer where it's going.
        const near = (room - dist) / room;
        const side = Math.sign(-oz * (f.tx - f.x) + ox * (f.tz - f.z)) || 1;
        dx += (ox / dist) * 1.5 * near + (-oz / dist) * side * 1.2 * near;
        dz += (oz / dist) * 1.5 * near + (ox / dist) * side * 1.2 * near;
        if (!kind.bottom) dy += 0.6 * ((room - dist) / room);
      }
    }
    const wall = 0.08;
    if (f.x < SWIM.minX + wall) dx += 1.2;
    if (f.x > SWIM.maxX - wall) dx -= 1.2;
    if (f.z < SWIM.minZ + wall * 0.6) dz += 1.2;
    if (f.z > SWIM.maxZ - wall * 0.6) dz -= 1.2;
    if (f.y < SWIM.minY + 0.03 && !kind.bottom) dy += 0.8;
    if (f.y > SWIM.maxY - 0.03) dy -= 0.8;

    // Turn toward it at its own pace, and ease to its speed.
    const wantYaw = Math.atan2(dx, dz);
    const wantPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), kind.bottom ? -0.25 : -0.55, kind.bottom ? 0.25 : 0.55);
    const rate = kind.turn * (food ? 1.8 : 1) * dt;
    f.yaw += clamp(angleTo(f.yaw, wantYaw), -rate, rate);
    f.pitch += clamp(wantPitch - f.pitch, -rate * 0.6, rate * 0.6);
    f.speed += (speed - f.speed) * Math.min(1, dt * (food ? 3 : 1.2));
    const [px, py, pz] = [f.x, f.y, f.z];
    const flat = Math.cos(f.pitch);
    f.x += Math.sin(f.yaw) * flat * f.speed * dt;
    f.y += Math.sin(f.pitch) * f.speed * dt;
    f.z += Math.cos(f.yaw) * flat * f.speed * dt;
    // Catfish keep their bellies to the gravel.
    if (kind.bottom) f.y += (SWIM.minY + 0.01 - f.y) * Math.min(1, dt * 2);
    moved[fi++] = [px, py, pz];
  }
  settle(fish);
  // Wedged somewhere, getting nowhere: off somewhere else instead.
  fish.forEach((f, i) => {
    const [px, py, pz] = moved[i];
    const went = Math.hypot(f.x - px, f.y - py, f.z - pz);
    f.stuck = went < f.speed * dt * 0.3 ? f.stuck + dt : Math.max(0, f.stuck - dt);
    if (f.stuck > 1.5) {
      [f.tx, f.ty, f.tz] = spot(FISH_KINDS[f.kind], rand, h);
      f.retarget = 3 + rand() * 4;
      f.stuck = 0;
    }
  });
}

/** Nothing passes through anything: fish pushed apart, out of the decor and back inside the water. */
function settle(fish: Fish[]) {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < fish.length; i++) {
      const a = fish[i];
      const ra = FISH_KINDS[a.kind].r;
      for (let j = i + 1; j < fish.length; j++) {
        const b = fish[j];
        const room = ra + FISH_KINDS[b.kind].r;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const d = Math.hypot(dx, dy, dz);
        if (d >= room) continue;
        // Exactly on top of each other: apart along the tank.
        const [nx, ny, nz] = d > 1e-6 ? [dx / d, dy / d, dz / d] : [1, 0, 0];
        const half = (room - d) / 2;
        a.x += nx * half;
        a.y += ny * half;
        a.z += nz * half;
        b.x -= nx * half;
        b.y -= ny * half;
        b.z -= nz * half;
      }
    }
    for (const f of fish) {
      const kind = FISH_KINDS[f.kind];
      for (const d of DECOR) {
        if (f.y > d.top + kind.r) continue;
        const dx = f.x - d.x;
        const dz = f.z - d.z;
        const dist = Math.hypot(dx, dz);
        const room = d.r + kind.r;
        if (dist >= room) continue;
        // Out over its top when that's nearer (never for a catfish, which goes round), else out round its side.
        if (!kind.bottom && d.top + kind.r - f.y < room - dist) f.y = d.top + kind.r + 1e-6;
        else if (dist > 1e-6) {
          f.x = d.x + (dx / dist) * room;
          f.z = d.z + (dz / dist) * room;
        } else f.x = d.x + room;
      }
      intoWater(f, kind);
      // Pushed out of the decor into the glass and back: round it to the nearest side that's in the water.
      for (const d of DECOR) {
        if (f.y > d.top + kind.r || Math.hypot(f.x - d.x, f.z - d.z) >= d.r + kind.r) continue;
        let best: [number, number] | null = null;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const x = d.x + Math.cos(a) * (d.r + kind.r + 1e-4);
          const z = d.z + Math.sin(a) * (d.r + kind.r + 1e-4);
          if (!inWater(kind, x, f.y, z)) continue;
          if (!best || Math.hypot(x - f.x, z - f.z) < Math.hypot(best[0] - f.x, best[1] - f.z)) best = [x, z];
        }
        if (best) [f.x, f.z] = best;
        else f.y = d.top + kind.r + 1e-4;
        intoWater(f, kind);
      }
    }
  }
}

function intoWater(f: Fish, kind: FishKind) {
  const m = kind.r - 0.02;
  f.x = clamp(f.x, SWIM.minX + m, SWIM.maxX - m);
  f.y = clamp(f.y, SWIM.minY, SWIM.maxY);
  f.z = clamp(f.z, SWIM.minZ + Math.max(0, m), SWIM.maxZ - Math.max(0, m));
}

/** Creeps the snails across the front glass, turning now and then, staying on it. */
export function creep(snails: Snail[], dt: number, rand: Rand = Math.random) {
  for (const s of snails) {
    s.dir += (rand() - 0.5) * dt * 0.8;
    s.x += Math.cos(s.dir) * 0.012 * dt;
    s.y += Math.sin(s.dir) * 0.012 * dt;
    const minY = TANK.gravel + 0.03;
    const maxY = TANK.water - 0.04;
    const maxX = TANK.halfLength - 0.05;
    if (s.x < -maxX || s.x > maxX) s.dir = Math.PI - s.dir;
    if (s.y < minY || s.y > maxY) s.dir = -s.dir;
    s.x = clamp(s.x, -maxX, maxX);
    s.y = clamp(s.y, minY, maxY);
  }
}

// ---- Feeding, through the office ---------------------------------------------------------------------

/** How long the floor's tin of flakes is empty after a feeding, and how long until you may feed them again yourself. */
export const FEED_FLOOR_MS = 45_000;
export const FEED_PERSON_MS = 4 * 60_000;
/** How near the tank (m, from its footprint) you have to be to feed the fish. */
export const FEED_REACH = 3.5;

/** A floor's aquarium, as the office tells every page there. Times are ms before it was sent. */
export interface AquariumState {
  /** How long ago the fish were last fed, and by whom; null if never. */
  fedAgo: number | null;
  by: string | null;
  /** The last feeding's flakes: their seed, and where along the tank (its frame's x) they went in. */
  seed: number;
  at: number;
  /** How long until there are flakes in the tin again: 0 when there are. */
  flakesIn: number;
}

/** Where along the tank (its frame's x) someone standing at (x, z) on the floor is: where they'd sprinkle. */
export function alongTank(x: number, z: number): number {
  // The tank's frame turns by rotY: its +x is the room's (cos rotY, -sin rotY).
  const c = Math.cos(AQUARIUM.rotY);
  const s = -Math.sin(AQUARIUM.rotY);
  return clamp((x - AQUARIUM.x) * c + (z - AQUARIUM.z) * s, -TANK.halfLength, TANK.halfLength);
}

/** How far (m) someone at (x, z) on the floor is from the tank's footprint. */
export function fromTank(x: number, z: number): number {
  const along = Math.abs(Math.cos(AQUARIUM.rotY));
  const hx = (along * AQUARIUM.width + (1 - along) * AQUARIUM.depth) / 2;
  const hz = ((1 - along) * AQUARIUM.width + along * AQUARIUM.depth) / 2;
  return Math.hypot(Math.max(0, Math.abs(x - AQUARIUM.x) - hx), Math.max(0, Math.abs(z - AQUARIUM.z) - hz));
}
