import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { AQUARIUM, BALCONY_DOOR, BEANBAGS, BOOKSHELF, CABINET, DARTBOARD, DESKS, DESK_SIZE, ELEVATOR, ELEVATOR_FRONT, EXIT_DOOR, FLOOR, GONG, JUKEBOX, KIOSK, LADDER, LOFT, MEETING_ROOM, PLANTS, POLE, POLES, POOL_TABLE, SEATING, SNAKE_CABINET, SPAWN, STAIRS, STATIONS, WHITEBOARD, seatPlace } from '../src/shared/layout.js';
import { HOOP } from '../src/shared/hoop.js';
import { deskPoint, route, walkable } from '../src/shared/nav.js';
import { FOOTPRINTS } from '../src/client/world/bunker/clutter/place.js';
import { DECOR, FEED_FLOOR_MS, FEED_PERSON_MS, FISH_COUNT, FISH_KINDS, FLAKES, FLAKE_FADE, SWIM, TANK, alongTank, clearOfDecor, flakeShown, fromTank, hunger, inWater, makeFish, makeFlakes, makeWorld, seeded, stepFlakes, swim } from '../src/shared/aquarium.js';
import { Aquariums } from '../src/server/aquarium.js';

type Rect = readonly [minX: number, maxX: number, minZ: number, maxZ: number];
const overlaps = (a: Rect, b: Rect) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
const around = (x: number, z: number, r: number): Rect => [x - r, x + r, z - r, z + r];
const bounds = (pts: [number, number][]): Rect => [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
/** The tank and its cabinet on the floor, and the floor in front of it where you stand to feed the fish. */
const TANK_RECT: Rect = [AQUARIUM.x - AQUARIUM.depth / 2, AQUARIUM.x + AQUARIUM.depth / 2, AQUARIUM.z - AQUARIUM.width / 2, AQUARIUM.z + AQUARIUM.width / 2];
const FRONT: Rect = [TANK_RECT[0] - 1.2, TANK_RECT[0], TANK_RECT[2], TANK_RECT[3]];

/** Everything on the floor the tank has to keep clear of, with room to use it or walk up to it (as tests/bunker-props.test.ts has it). */
function taken(): [string, Rect][] {
  const out: [string, Rect][] = [];
  const hw = DESK_SIZE.width / 2;
  const hd = DESK_SIZE.depth / 2;
  for (const d of DESKS) out.push([d.id, bounds([deskPoint(d, -hw, -hd), deskPoint(d, hw, -hd), deskPoint(d, -hw, 1.6), deskPoint(d, hw, 1.6)])]);
  for (const b of BEANBAGS) out.push([b.id, bounds([deskPoint(b, -0.62, -1.1), deskPoint(b, 0.62, -1.1), deskPoint(b, -0.62, 1.2), deskPoint(b, 0.62, 1.2)])]);
  for (const k of STATIONS) out.push([k.id, bounds([deskPoint(k, -KIOSK.width / 2, -1), deskPoint(k, KIOSK.width / 2, -1), deskPoint(k, -KIOSK.width / 2, KIOSK.stand + 0.35), deskPoint(k, KIOSK.width / 2, KIOSK.stand + 0.35)])]);
  for (const s of SEATING) if (!s.roof && !s.casino && s.y === 0 && s.z < FLOOR.maxZ) s.places.forEach((_, i) => out.push([`${s.id}:${i}`, around(seatPlace(s, i).x, seatPlace(s, i).z, 0.9)]));
  for (const [x, z, s] of PLANTS) out.push([`plant ${x},${z}`, around(x, z, 0.32 * s)]);
  out.push(['exit door', [FLOOR.minX, FLOOR.minX + 2, EXIT_DOOR.u - EXIT_DOOR.width / 2 - 0.15, EXIT_DOOR.u + EXIT_DOOR.width / 2 + 0.15]]);
  out.push(['balcony doors', [BALCONY_DOOR.u - BALCONY_DOOR.width / 2 - 0.2, BALCONY_DOOR.u + BALCONY_DOOR.width / 2 + 0.2, FLOOR.maxZ - 2, FLOOR.maxZ]]);
  out.push(['elevator', [ELEVATOR.x - ELEVATOR.width / 2, ELEVATOR.x + ELEVATOR.width / 2, FLOOR.minZ, ELEVATOR_FRONT + 2]]);
  out.push(['meeting room door', [MEETING_ROOM.door.x0 - 0.3, MEETING_ROOM.door.x1 + 0.3, MEETING_ROOM.minZ - 2, MEETING_ROOM.minZ + 1]]);
  // Outside the meeting room, its glass included.
  out.push(['meeting room', [MEETING_ROOM.minX - 0.07, MEETING_ROOM.maxX, MEETING_ROOM.minZ - 0.07, MEETING_ROOM.maxZ]]);
  out.push(['stairs', [STAIRS.fromX - 1.5, STAIRS.toX, STAIRS.minZ - 0.3, STAIRS.maxZ]]);
  for (const x of [LOFT.minX + 0.15, (LOFT.minX + LOFT.maxX) / 2]) out.push(['loft post', around(x, LOFT.minZ + 0.15, 0.2)]);
  const dart = DARTBOARD.cabinet.width / 2 + DARTBOARD.cabinet.door;
  out.push(['dart lane', [DARTBOARD.oche.x - 0.8, FLOOR.maxX, DARTBOARD.z - dart, DARTBOARD.z + dart]]);
  out.push(['pool table', [POOL_TABLE.x - POOL_TABLE.outer.length / 2 - POOL_TABLE.clear, POOL_TABLE.x + POOL_TABLE.outer.length / 2 + POOL_TABLE.clear, POOL_TABLE.z - POOL_TABLE.outer.width / 2 - POOL_TABLE.clear, POOL_TABLE.z + POOL_TABLE.outer.width / 2 + POOL_TABLE.clear]]);
  out.push(['cue rack', [POOL_TABLE.rack.x - POOL_TABLE.rack.width / 2, POOL_TABLE.rack.x + POOL_TABLE.rack.width / 2, FLOOR.maxZ - 1, FLOOR.maxZ]]);
  out.push(['hoop court', [FLOOR.minX, HOOP.face + HOOP.line + 0.3, HOOP.z - 1.5, HOOP.z + 1.5]]);
  out.push(['coffee machine', [-17, -10.75, 10.4, FLOOR.maxZ]]);
  out.push(['jukebox', [JUKEBOX.x - JUKEBOX.depth / 2 - 1, FLOOR.maxX, JUKEBOX.z - JUKEBOX.width / 2, JUKEBOX.z + JUKEBOX.width / 2]]);
  out.push(['arcade cabinet', [CABINET.x - 1.2, FLOOR.maxX, CABINET.z - CABINET.width / 2, CABINET.z + CABINET.width / 2]]);
  out.push(['snake machine', [SNAKE_CABINET.x - 1.2, FLOOR.maxX, SNAKE_CABINET.z - SNAKE_CABINET.width / 2, SNAKE_CABINET.z + SNAKE_CABINET.width / 2]]);
  out.push(['bookshelf', [BOOKSHELF.x - BOOKSHELF.width / 2, BOOKSHELF.x + BOOKSHELF.width / 2, FLOOR.maxZ - 1.2, FLOOR.maxZ]]);
  out.push(['gong', [GONG.x - GONG.width / 2 - 0.3, GONG.x + GONG.width / 2 + 0.4, FLOOR.minZ, GONG.z + 1.2]]);
  out.push(['whiteboard', [WHITEBOARD.x - WHITEBOARD.width / 2 - 0.3, WHITEBOARD.x + WHITEBOARD.width / 2 + 0.3, WHITEBOARD.z - 0.6, WHITEBOARD.z + 1.5]]);
  out.push(['ladder', [FLOOR.minX, FLOOR.minX + 1.5, LADDER.z - LADDER.width / 2 - 0.1, LADDER.z + LADDER.width / 2 + 0.1]]);
  for (const p of POLES) out.push(['pole', around(p.x, p.z, POLE.rail + 0.5)]);
  // And what stands round the walls on a floor in the bunker look.
  for (const [name, r] of Object.entries(FOOTPRINTS)) out.push([`bunker ${name}`, r]);
  return out;
}

test("the aquarium stands on the floor against the meeting room's glass, clear of everything, with room in front to feed the fish", () => {
  const [x0, x1, z0, z1] = TANK_RECT;
  assert.ok(x0 > FLOOR.minX && x1 < FLOOR.maxX && z0 > FLOOR.minZ && z1 < FLOOR.maxZ, 'on the floor');
  const gap = MEETING_ROOM.minX - x1;
  assert.ok(gap > 0.06 && gap < 0.15, `its back is against the glass (${gap.toFixed(3)} m off it)`);
  assert.ok(z0 > MEETING_ROOM.minZ && z1 < STAIRS.minZ, 'between the loft corner and the stairs');
  assert.ok(AQUARIUM.height < LOFT.y, 'under the loft');
  for (const [what, r] of taken()) {
    assert.ok(!overlaps(TANK_RECT, r), `the tank is in the way of ${what}`);
    // The pool table's cueing room may reach the floor in front, but nothing stands there.
    if (what !== 'pool table') assert.ok(!overlaps(FRONT, r), `the floor in front of it is taken by ${what}`);
  }
});

test('nobody walks through the aquarium, and the floor round it stays open', () => {
  assert.ok(!walkable(AQUARIUM.x, AQUARIUM.z), 'the dog and the workers go round it');
  for (let z = TANK_RECT[2]; z <= TANK_RECT[3] + 1e-9; z += 0.25) assert.ok(walkable(TANK_RECT[0] - 0.9, z), `you can stand in front of it at z ${z.toFixed(2)}`);
  // From the elevator to the foot of the stairs, the meeting room door and the tank, round it.
  const lift: [number, number] = [ELEVATOR.x, ELEVATOR_FRONT + 0.8];
  for (const [to, what] of [
    [[STAIRS.fromX - 0.6, STAIRS.minZ + 0.6], 'to the stairs'],
    [[(MEETING_ROOM.door.x0 + MEETING_ROOM.door.x1) / 2, MEETING_ROOM.minZ - 0.6], 'to the meeting room'],
    [[SPAWN.x, SPAWN.z], 'to where you start'],
    [[AQUARIUM.x - 1.2, AQUARIUM.z], 'to the aquarium'],
  ] as [[number, number], string][]) {
    const way = [lift, ...route(lift, to)];
    assert.ok(way.length > 1, `there's a way ${what}`);
    assert.deepEqual(way[way.length - 1], to, `the way ${what} gets there`);
    for (let i = 1; i < way.length; i++) {
      const [ax, az] = way[i - 1];
      const [bx, bz] = way[i];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        assert.ok(!overlaps(around(x, z, 0.25), TANK_RECT), `the way ${what} goes through the tank at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
  }
});

test('the tank holds 20–40 fish of several kinds, in a tank big enough for them', () => {
  assert.ok(FISH_COUNT >= 20 && FISH_COUNT <= 40, `${FISH_COUNT} fish`);
  assert.ok(FISH_KINDS.length >= 4);
  assert.ok(FISH_KINDS.some((k) => k.school && k.count >= 8), 'a school of small fish');
  assert.ok(FISH_KINDS.some((k) => k.bottom), 'a catfish on the bottom');
  assert.ok(SWIM.minY > TANK.gravel && SWIM.maxY < TANK.water && SWIM.maxX < TANK.halfLength && SWIM.maxZ < TANK.halfDepth);
  for (const d of DECOR) assert.ok(Math.abs(d.x) + d.r <= TANK.halfLength && Math.abs(d.z) + d.r <= TANK.halfDepth && d.top < TANK.water, `${d.what} at ${d.x} is inside the tank`);
});

test('the fish swim about, staying in the water, out of the decor and out of each other, fed or hungry', () => {
  const rand = seeded(11);
  const fish = makeFish(rand);
  const world = makeWorld(rand);
  const dt = 1 / 30;
  let closest = Infinity;
  const travelled = fish.map(() => 0);
  let last = fish.map((f) => [f.x, f.y, f.z]);
  for (let i = 0; i < 30 * 150; i++) {
    // Hungry for a while, then fed, then hungry again; and a frame now and then as slow as a busy tab's.
    world.hunger = i < 30 * 50 ? 1 : 0.2;
    if (i === 30 * 50) {
      world.flakes = makeFlakes(99, -0.5);
      world.feeding = 99;
    }
    const step = i % 97 === 0 ? 0.1 : dt;
    stepFlakes(world.flakes, step);
    swim(fish, world, step, rand);
    for (const f of fish) {
      const kind = FISH_KINDS[f.kind];
      assert.ok(inWater(kind, f.x, f.y, f.z), `a ${kind.id} left the water at (${f.x.toFixed(3)}, ${f.y.toFixed(3)}, ${f.z.toFixed(3)})`);
      assert.ok(clearOfDecor(f.x, f.y, f.z, kind.r - 1e-6), `a ${kind.id} swam into the decor at (${f.x.toFixed(3)}, ${f.y.toFixed(3)}, ${f.z.toFixed(3)})`);
      assert.ok([f.x, f.y, f.z, f.yaw, f.speed].every(Number.isFinite));
    }
    fish.forEach((f, k) => (travelled[k] += Math.hypot(f.x - last[k][0], f.y - last[k][1], f.z - last[k][2])));
    last = fish.map((f) => [f.x, f.y, f.z]);
    for (let a = 0; a < fish.length; a++)
      for (let b = a + 1; b < fish.length; b++) {
        const [p, q] = [fish[a], fish[b]];
        closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / (FISH_KINDS[p.kind].r + FISH_KINDS[q.kind].r));
      }
  }
  assert.ok(closest > 0.75, `two fish swam through each other (${closest.toFixed(2)} of their room apart)`);
  // They get about the tank: every one swims meters in those minutes.
  travelled.forEach((m, k) => assert.ok(m > 2, `a ${FISH_KINDS[fish[k].kind].id} only swam ${m.toFixed(2)} m`));
});

test('fed, the fish rush up and eat the flakes; the rest settle on the gravel and fade; hungry fish swim slower and higher', () => {
  const rand = seeded(3);
  const fish = makeFish(rand);
  const world = makeWorld(rand);
  for (let i = 0; i < 30 * 20; i++) swim(fish, world, 1 / 30, rand);
  world.flakes = makeFlakes(7, 0.4);
  world.feeding = 7;
  // The same flakes on every page.
  assert.deepEqual(makeFlakes(7, 0.4), makeFlakes(7, 0.4));
  assert.notDeepEqual(makeFlakes(7, 0.4), makeFlakes(8, 0.4));
  assert.equal(world.flakes.length, FLAKES);
  for (const f of world.flakes) assert.ok(Math.abs(f.y - TANK.water) < 0.01 && Math.abs(f.x - 0.4) < 0.4, 'sprinkled on the surface where you stood');
  const before = fish.filter((f) => !FISH_KINDS[f.kind].bottom).reduce((s, f) => s + f.y, 0);
  for (let i = 0; i < 30 * 4; i++) {
    stepFlakes(world.flakes, 1 / 30);
    swim(fish, world, 1 / 30, rand);
  }
  const after = fish.filter((f) => !FISH_KINDS[f.kind].bottom).reduce((s, f) => s + f.y, 0);
  assert.ok(after > before, 'they rush up to the surface');
  for (let i = 0; i < 30 * 30; i++) {
    stepFlakes(world.flakes, 1 / 30);
    swim(fish, world, 1 / 30, rand);
  }
  const eaten = world.flakes.filter((f) => f.eaten).length;
  assert.ok(eaten >= FISH_COUNT * 0.6, `${eaten} flakes eaten`);
  assert.ok(eaten < FLAKES, 'a few are left over');
  for (const f of world.flakes) if (!f.eaten) assert.ok(f.settled !== null && Math.abs(f.y - TANK.gravel) < 0.01, 'what nobody ate is on the gravel');
  stepFlakes(world.flakes, FLAKE_FADE);
  assert.ok(world.flakes.every((f) => !flakeShown(f)), 'and fades away');

  // Hungry: slower, and up near the top.
  const watch = (h: number) => {
    const r = seeded(5);
    const fs = makeFish(r);
    const w = makeWorld(r);
    w.hunger = h;
    let speed = 0;
    let y = 0;
    for (let i = 0; i < 30 * 60; i++) {
      swim(fs, w, 1 / 30, r);
      if (i > 30 * 20)
        for (const f of fs) {
          if (FISH_KINDS[f.kind].bottom) continue;
          speed += f.speed;
          y += (f.y - SWIM.minY) / (SWIM.maxY - SWIM.minY);
        }
    }
    return { speed, y };
  };
  const full = watch(0);
  const starving = watch(1);
  assert.ok(starving.speed < full.speed * 0.8, 'hungry fish swim slower');
  assert.ok(starving.y > full.y * 1.1, 'and nearer the top');
});

test("hunger comes on slowly after a feeding, and that's all: the fish never die", () => {
  assert.equal(hunger(0), 0);
  assert.equal(hunger(10 * 60_000), 0);
  assert.ok(hunger(2 * 3600_000) > 0 && hunger(2 * 3600_000) < 1);
  assert.equal(hunger(30 * 24 * 3600_000), 1);
  assert.equal(hunger(null), 1);
  // Even after a month without food, they swim on.
  const fish = makeFish(seeded(1));
  const world = makeWorld(seeded(2));
  world.hunger = hunger(30 * 24 * 3600_000);
  for (let i = 0; i < 300; i++) swim(fish, world, 1 / 30);
  assert.equal(fish.length, FISH_COUNT);
  assert.ok(fish.every((f) => f.speed > 0));
});

test('feeding: near the tank only, the tin empties for a while, each person waits a few minutes, and it lasts over a restart', () => {
  let now = 1_000_000;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'aquarium-'));
  mkdirSync(path.join(dir, '.agent-office'));
  const tanks = new Aquariums(() => now);
  const front = { x: AQUARIUM.x - 1.2, y: 0, z: AQUARIUM.z + 0.5 };
  assert.deepEqual(tanks.state('f1', dir), { fedAgo: null, by: null, seed: 1, at: 0, flakesIn: 0 });
  // Too far away, or up in the loft over it.
  assert.deepEqual(tanks.feed('f1', { id: 'ann', name: 'Ann', x: 0, y: 0, z: 0 }, dir), { ok: false, why: 'far', wait: 0 });
  assert.deepEqual(tanks.feed('f1', { id: 'ann', name: 'Ann', ...front, y: 3 }, dir), { ok: false, why: 'far', wait: 0 });
  const fed = tanks.feed('f1', { id: 'ann', name: 'Ann', ...front }, dir);
  assert.ok(fed.ok);
  assert.equal(fed.state.by, 'Ann');
  assert.equal(fed.state.fedAgo, 0);
  assert.equal(fed.state.flakesIn, FEED_FLOOR_MS);
  assert.ok(Math.abs(fed.state.at - 0.5) < 1e-9, 'sprinkled where Ann stands along the tank');
  // Bob straight after: the tin's empty for now.
  now += 10_000;
  assert.deepEqual(tanks.feed('f1', { id: 'bob', name: 'Bob', ...front }, dir), { ok: false, why: 'floor', wait: FEED_FLOOR_MS - 10_000 });
  assert.equal(tanks.state('f1', dir).flakesIn, FEED_FLOOR_MS - 10_000);
  // Another floor's fish are their own.
  assert.ok(tanks.feed('f2', { id: 'bob', name: 'Bob', ...front }).ok);
  now += FEED_FLOOR_MS;
  // Flakes again: Ann has to wait her turn, Bob doesn't.
  const again = tanks.feed('f1', { id: 'ann', name: 'Ann', ...front }, dir);
  assert.deepEqual(again, { ok: false, why: 'you', wait: FEED_PERSON_MS - FEED_FLOOR_MS - 10_000 });
  const bob = tanks.feed('f1', { id: 'bob', name: 'Bob', ...front }, dir);
  assert.ok(bob.ok && bob.state.by === 'Bob' && bob.state.seed !== fed.state.seed);
  now += FEED_PERSON_MS;
  assert.ok(tanks.feed('f1', { id: 'ann', name: 'Ann', ...front }, dir).ok, "Ann's turn again");
  // After a restart, the office still knows when they were fed, and by whom.
  assert.equal(JSON.parse(readFileSync(path.join(dir, '.agent-office', 'aquarium.json'), 'utf8')).by, 'Ann');
  now += 60_000;
  const later = new Aquariums(() => now).state('f1', dir);
  assert.deepEqual([later.fedAgo, later.by, later.flakesIn], [60_000, 'Ann', 0]);
});

test('where you stand along the tank, and how far from it you are', () => {
  assert.ok(Math.abs(alongTank(AQUARIUM.x - 1, AQUARIUM.z)) < 1e-9);
  assert.ok(Math.abs(alongTank(AQUARIUM.x - 1, AQUARIUM.z + 0.7) - 0.7) < 1e-9, "the tank's +x runs along the room's +z");
  assert.ok(Math.abs(alongTank(AQUARIUM.x - 1, AQUARIUM.z + 9) - TANK.halfLength) < 1e-9);
  assert.equal(fromTank(AQUARIUM.x, AQUARIUM.z), 0);
  assert.ok(Math.abs(fromTank(AQUARIUM.x - AQUARIUM.depth / 2 - 1, AQUARIUM.z) - 1) < 1e-9);
  assert.ok(Math.abs(fromTank(AQUARIUM.x, AQUARIUM.z + AQUARIUM.width / 2 + 2) - 2) < 1e-9);
});

// ---- In the running office ------------------------------------------------------------------------

const bundled = ['public', 'dist/public'].some((d) => existsSync(path.join(import.meta.dirname, '..', d, 'index.html')));

async function freePort(): Promise<number> {
  const srv = createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const port = (srv.address() as { port: number }).port;
  await new Promise((r) => srv.close(r));
  return port;
}

test('everyone on the floor sees a feeding; feeding again straight away, or from across the room, is turned down', { skip: !bundled && 'needs the client bundle (npm run build)' }, async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'aquarium-office-'));
  process.env.AGENT_OFFICE_HOME = path.join(root, 'home');
  const project = path.join(root, 'project');
  mkdirSync(project);
  execFileSync('git', ['init', '-q'], { cwd: project });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'start'], { cwd: project });
  const { loadConfig } = await import('../src/server/config.js');
  const { startServer } = await import('../src/server/server.js');
  const port = await freePort();
  const office = await startServer(loadConfig([project, '--port', String(port), '--password', 'dev', '--no-open']));
  const origin = `http://127.0.0.1:${port}`;
  const login = await fetch(`${origin}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ password: 'dev' }) });
  const cookie = login.headers.get('set-cookie')!.split(';')[0];
  const sockets: WebSocket[] = [];
  const join = (name: string) => {
    const chips = Buffer.from(name.padEnd(16, '_')).toString('hex');
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?name=${name}&chips=${chips}`, { headers: { cookie, origin } });
    sockets.push(ws);
    const msgs: any[] = [];
    const waiting: (() => void)[] = [];
    ws.on('message', (d) => {
      msgs.push(JSON.parse(String(d)));
      for (const w of waiting.splice(0)) w();
    });
    let seen = 0;
    return {
      msgs,
      send: (msg: object) => ws.send(JSON.stringify(msg)),
      next: (t: string): Promise<any> =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`${name} never got ${t}`)), 5000);
          const look = () => {
            for (; seen < msgs.length; seen++)
              if (msgs[seen].t === t) {
                clearTimeout(timer);
                return resolve(msgs[seen++]);
              }
            waiting.push(look);
          };
          look();
        }),
    };
  };
  try {
    const ann = join('Ann');
    const bob = join('Bob');
    const welcome = await ann.next('welcome');
    assert.deepEqual([welcome.aquarium.fedAgo, welcome.aquarium.by], [null, null]);
    await bob.next('welcome');
    // Bob, across the room, can't reach it.
    bob.send({ t: 'move', x: -10, y: 0, z: -8, rotY: 0, moving: false });
    bob.send({ t: 'aquarium.feed' });
    assert.equal((await bob.next('aquarium.wait')).why, 'far');
    // Ann steps up to it and feeds them: both of them see it.
    ann.send({ t: 'move', x: AQUARIUM.x - 1.2, y: 0, z: AQUARIUM.z, rotY: 0, moving: false });
    ann.send({ t: 'aquarium.feed' });
    for (const p of [ann, bob]) {
      const m = await p.next('aquarium');
      assert.equal(m.fed, true);
      assert.equal(m.aquarium.by, 'Ann');
      assert.ok(m.aquarium.fedAgo < 1000 && m.aquarium.flakesIn > FEED_FLOOR_MS - 1000);
    }
    // Again straight away: the tin's empty.
    ann.send({ t: 'aquarium.feed' });
    const wait = await ann.next('aquarium.wait');
    assert.equal(wait.why, 'floor');
    assert.ok(wait.ms > 0 && wait.ms <= FEED_FLOOR_MS);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(bob.msgs.filter((m) => m.t === 'aquarium').length, 1, 'nothing more went out to the floor');
    // Whoever comes in later hears who fed them.
    const cid = join('Cid');
    const cidIn = await cid.next('welcome');
    assert.equal(cidIn.aquarium.by, 'Ann');
  } finally {
    for (const ws of sockets) ws.close();
    await office.shutdown();
  }
});
