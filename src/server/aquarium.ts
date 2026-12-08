import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FEED_FLOOR_MS, FEED_PERSON_MS, FEED_REACH, alongTank, fromTank, type AquariumState } from '../shared/aquarium.js';

// Every floor's aquarium (see shared/aquarium.ts): when its fish were last fed and by whom, kept in
// the floor's .agent-office/aquarium.json so they stay fed (or hungry) over a restart, and who may
// feed them now. A feeding empties the floor's tin of flakes for a little while, and each person can
// only feed a floor's fish every few minutes, so nobody can spam it.

interface Fed {
  fedAt: number | null;
  by: string | null;
  seed: number;
  at: number;
}

/** Where someone is, to feed the fish: on the floor, near enough the tank. */
export interface Feeder {
  /** Who they are to the office (stays the same over reconnects), and their name. */
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

export type FeedResult = { ok: true; state: AquariumState } | { ok: false; why: 'far' | 'floor' | 'you'; wait: number };

export class Aquariums {
  private floors = new Map<string, Fed>();
  /** When each person last fed each floor's fish, by `floor\0person`. */
  private feeders = new Map<string, number>();

  constructor(private now: () => number = Date.now) {}

  /** A floor's aquarium as of now; `dir` is the floor's checkout, whose .agent-office keeps it. */
  state(floorId: string, dir?: string): AquariumState {
    const fed = this.fed(floorId, dir);
    const now = this.now();
    return {
      fedAgo: fed.fedAt === null ? null : Math.max(0, now - fed.fedAt),
      by: fed.by,
      seed: fed.seed,
      at: fed.at,
      flakesIn: fed.fedAt === null ? 0 : Math.max(0, fed.fedAt + FEED_FLOOR_MS - now),
    };
  }

  /** `who` sprinkles flakes into the floor's tank, if they're near it and the flakes (and they) are ready. */
  feed(floorId: string, who: Feeder, dir?: string): FeedResult {
    if (Math.abs(who.y) > 1.5 || fromTank(who.x, who.z) > FEED_REACH) return { ok: false, why: 'far', wait: 0 };
    const now = this.now();
    const fed = this.fed(floorId, dir);
    if (fed.fedAt !== null && now - fed.fedAt < FEED_FLOOR_MS) return { ok: false, why: 'floor', wait: fed.fedAt + FEED_FLOOR_MS - now };
    const key = `${floorId}\0${who.id}`;
    const mine = this.feeders.get(key);
    if (mine !== undefined && now - mine < FEED_PERSON_MS) return { ok: false, why: 'you', wait: mine + FEED_PERSON_MS - now };
    this.feeders.set(key, now);
    for (const [k, at] of this.feeders) if (now - at >= FEED_PERSON_MS) this.feeders.delete(k);
    fed.fedAt = now;
    fed.by = who.name;
    fed.seed = Math.floor(Math.random() * 0x7fffffff);
    fed.at = alongTank(who.x, who.z);
    if (dir) this.save(dir, fed);
    return { ok: true, state: this.state(floorId, dir) };
  }

  private fed(floorId: string, dir?: string): Fed {
    let fed = this.floors.get(floorId);
    if (!fed) {
      fed = (dir && this.load(dir)) || { fedAt: null, by: null, seed: 1, at: 0 };
      this.floors.set(floorId, fed);
    }
    return fed;
  }

  private file(dir: string): string {
    return path.join(dir, '.agent-office', 'aquarium.json');
  }

  private load(dir: string): Fed | null {
    try {
      const file = this.file(dir);
      if (!existsSync(file)) return null;
      const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Fed>;
      const fedAt = typeof raw.fedAt === 'number' && Number.isFinite(raw.fedAt) ? Math.min(raw.fedAt, this.now()) : null;
      return { fedAt, by: fedAt !== null && typeof raw.by === 'string' ? raw.by.slice(0, 64) : null, seed: 1, at: 0 };
    } catch {
      return null;
    }
  }

  private save(dir: string, fed: Fed) {
    try {
      writeFileSync(this.file(dir), JSON.stringify({ fedAt: fed.fedAt, by: fed.by }) + '\n');
    } catch {
      // The fish will just be hungry again after a restart.
    }
  }
}
