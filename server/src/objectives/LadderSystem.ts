import {
  distanceSquared,
  findLadderSpot,
  LADDER,
  ladderAt,
  LadderState,
  NOISE,
  roomFor,
  type Point,
} from '@brownout/shared';
import { addItem, removeItem } from '../inventory/bag.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

/** Ladders that lean against houses. Climbing them is a part of `stepMovement`. */
export class LadderSystem {
  constructor(private readonly world: World) {}

  /** Puts up the one in the bag, at the wall or the edge in front of a player. */
  raise(session: PlayerSession): void {
    const { state } = session;
    const spot = findLadderSpot(state, this.world.surroundings);
    if (!spot || spot === 'tooHigh' || removeItem(state, 'ladder', 1) < 1) return;
    const { ladders } = this.world.state;
    if (ladders.size >= LADDER.most) this.removeOldest();
    ladders.set(this.world.createId(), new LadderState({ ...spot, health: LADDER.health }));
  }

  /** Nobody pulls it away from under someone else. */
  take({ state }: PlayerSession, id: string): void {
    if (!this.world.state.ladders.has(id) || this.isInUse(id) || roomFor(state, 'ladder') < 1) {
      return;
    }
    this.world.state.ladders.delete(id);
    addItem(state, 'ladder', 1);
  }

  damage(id: string, amount: number): void {
    const ladder = this.world.state.ladders.get(id);
    if (!ladder) return;
    ladder.health = Math.max(0, ladder.health - amount);
    if (ladder.health > 0) return;
    this.world.state.ladders.delete(id);
    this.world.makeNoise(ladder, NOISE.work);
  }

  /** The nearest one to a zombie that leads onto a roof, no further away than this. */
  leadingTo(roof: string, from: Point, reach: number): string | null {
    let best: string | null = null;
    let bestDistance = reach ** 2;
    this.world.state.ladders.forEach((ladder, id) => {
      const distance = distanceSquared(ladder, from);
      if (ladder.roof !== roof || distance > bestDistance) return;
      best = id;
      bestDistance = distance;
    });
    return best;
  }

  /** Everything that leaned against a roof goes with it. */
  fallWith(roof: string): void {
    const { ladders } = this.world.state;
    for (const [id, ladder] of [...ladders.entries()]) if (ladder.roof === roof) ladders.delete(id);
  }

  private removeOldest(): void {
    const { ladders } = this.world.state;
    const oldest = [...ladders.keys()].find((id) => !this.isInUse(id));
    if (oldest !== undefined) ladders.delete(oldest);
  }

  private isInUse(id: string): boolean {
    const ladder = this.world.state.ladders.get(id);
    return [...this.world.sessions.values()].some(({ state }) => {
      return state.climbing && ladderAt(state, this.world.surroundings) === ladder;
    });
  }
}
