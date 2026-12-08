import type * as THREE from 'three';
import { FEEDING_SECS, TANK, creep, hunger, makeFish, makeFlakes, makeSnails, makeWorld, stepFlakes, swim, type AquariumState } from '../shared/aquarium';
import { AQUARIUM } from '../shared/layout';
import type { ClientMsg, ServerMsg } from '../shared/protocol';
import type { OfficeSound } from './sound';
import type { Collider } from './world/office';
import { buildAquarium, type AquariumModel } from './world/aquarium';
import { toast } from './ui/dom';
import { t } from './i18n';

// The aquarium on your floor (see shared/aquarium.ts): its fish swim here, in this page; the office
// says when they were last fed and sends everyone on the floor the flakes of a feeding, which this
// sprinkles from the same seed.

export interface AquariumDeps {
  net: { send(msg: ClientMsg): void; onMessage(fn: (msg: ServerMsg) => void): void };
  sound: OfficeSound;
  /** The office floor's group and colliders, which the tank joins. */
  group: THREE.Group;
  colliders: Collider[];
}

/** What the hint says at the tank: `k` changes whenever it needs redrawing. */
export interface AquariumHint {
  k: string;
  about: string;
}

export class Aquarium {
  readonly model: AquariumModel;
  private fish = makeFish();
  private world = makeWorld();
  private snails = makeSnails();
  private state: AquariumState | null = null;
  /** When the state came, on performance.now()'s clock. */
  private got = 0;
  private t = 0;

  constructor(private readonly deps: AquariumDeps) {
    this.model = buildAquarium();
    deps.group.add(this.model.group);
    deps.colliders.push(this.model.collider);
    deps.net.onMessage((msg) => this.onMessage(msg));
  }

  private onMessage(msg: ServerMsg) {
    switch (msg.t) {
      case 'welcome':
      case 'floor.enter':
        this.set(msg.aquarium ?? null, false);
        break;
      case 'aquarium':
        this.set(msg.aquarium, !!msg.fed);
        break;
      case 'aquarium.wait':
        if (msg.why === 'far') toast(t('aquarium.far'), 'warn');
        else if (msg.why === 'floor') toast(t('aquarium.waitFloor', { s: Math.ceil(msg.ms / 1000) }), 'warn');
        else toast(t('aquarium.waitYou', { m: Math.max(1, Math.ceil(msg.ms / 60_000)) }), 'warn');
        break;
    }
  }

  /** The floor's aquarium as the office sent it; `fed` when someone just fed the fish (with a sprinkle to hear). */
  set(state: AquariumState | null, fed: boolean) {
    this.state = state;
    this.got = performance.now();
    if (!state || state.fedAgo === null || state.fedAgo > FEEDING_SECS * 1000) {
      this.world.flakes = [];
      return;
    }
    if (state.seed !== this.world.feeding || fed) {
      // A feeding still going on: its flakes, as far along as it is.
      this.world.flakes = makeFlakes(state.seed, state.at);
      this.world.feeding = state.seed;
      stepFlakes(this.world.flakes, state.fedAgo / 1000);
    }
    if (fed) this.sprinkle(state.at);
  }

  /** How long ago (ms) the fish were last fed, as of now; null if never. */
  fedAgo(): number | null {
    const s = this.state;
    return s && s.fedAgo !== null ? s.fedAgo + (performance.now() - this.got) : null;
  }

  /** E at the tank. */
  feed() {
    this.deps.net.send({ t: 'aquarium.feed' });
  }

  hint(): AquariumHint {
    const s = this.state;
    const ago = this.fedAgo();
    if (!s || ago === null || !s.by) return { k: 'never', about: t('aquarium.neverFed') };
    const min = Math.floor(ago / 60_000);
    const when = min < 1 ? t('aquarium.justNow') : min < 60 ? t('aquarium.minAgo', { n: min }) : t('aquarium.hoursAgo', { n: Math.floor(min / 60) });
    let about = t('aquarium.fedBy', { name: s.by, ago: when });
    if (hunger(ago) > 0.5) about += ` · ${t('aquarium.hungry')}`;
    const tin = Math.ceil((s.flakesIn - (performance.now() - this.got)) / 1000);
    if (tin > 0) about += ` · ${t('aquarium.tinEmpty', { s: tin })}`;
    return { k: about, about };
  }

  /** A frame: the fish swim on while the floor's in view. */
  update(dt: number, shown: boolean) {
    if (!shown) return;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    this.world.hunger = hunger(this.fedAgo());
    stepFlakes(this.world.flakes, dt);
    swim(this.fish, this.world, dt);
    creep(this.snails, dt);
    this.model.draw(this.fish, this.world.flakes, this.snails, this.t);
  }

  /** The tin's rattle over the water, and flakes plinking onto it. */
  private sprinkle(at: number) {
    const c = Math.cos(AQUARIUM.rotY);
    const s = -Math.sin(AQUARIUM.rotY);
    this.deps.sound.sprinkle({ x: AQUARIUM.x + at * c, y: TANK.water, z: AQUARIUM.z + at * s }, (ctx, out, noise) => {
      const t0 = ctx.currentTime + 0.02;
      // A few shakes of the tin.
      for (let i = 0; i < 4; i++) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 5200 + i * 300;
        band.Q.value = 1.6;
        const g = ctx.createGain();
        const at = t0 + i * 0.13;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.16, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
        src.connect(band).connect(g).connect(out);
        src.start(at, Math.random());
        src.stop(at + 0.1);
      }
      // The flakes landing: soft little plinks on the water.
      for (let i = 0; i < 9; i++) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        const at = t0 + 0.12 + i * 0.07 + Math.random() * 0.05;
        const f = 900 + Math.random() * 900;
        o.frequency.setValueAtTime(f, at);
        o.frequency.exponentialRampToValueAtTime(f * 0.55, at + 0.06);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.05, at + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + 0.1);
      }
    });
  }
}
