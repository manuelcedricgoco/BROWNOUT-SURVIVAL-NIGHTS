import type { ItemKind } from '../constants/items.js';
import { INTERACT_RANGE } from '../constants/player.js';
import { WATER_SOURCES } from '../constants/places.js';
import { BARRICADE_MAX_HEALTH } from '../constants/safehouse.js';
import {
  BARRICADE_IDS,
  BARRICADES,
  GENERATOR,
  STASH,
  type BarricadeId,
  type Point,
  type Structure,
} from '../constants/world.js';
import type { PlayerStatus } from '../types/game.js';
import {
  distanceSquared,
  distanceToStructure,
  hasLineOfSight,
  type Standing,
} from './collision.js';
import { canPickUp, countOf, type Outfit } from './slots.js';

/** Hands reach over anything lower than this, but not through walls. In metres above the floor. */
const REACH_HEIGHT = 1.2;

/** What the interact button does for a player right now. */
export type Interaction =
  | { type: 'revive'; id: string }
  | { type: 'repair' }
  | { type: 'refuel' }
  | { type: 'pickUp'; id: string }
  | { type: 'refill' }
  | { type: 'barricade'; id: BarricadeId }
  | { type: 'stash' }
  /** Something is in reach, but the player lacks what it needs. Only used for prompts. */
  | {
      type: 'unavailable';
      reason: 'needsScrap' | 'needsFuel' | 'needsWood' | 'noRoom' | 'needsBottle';
    };

/** The parts of the room state this needs, so both the server and the client can pass theirs. */
interface InteractionState {
  readonly scrapDelivered: number;
  readonly scrapRequired: number;
  readonly generatorFuel: number;
  readonly players: ReadableMap<Standing & { readonly status: PlayerStatus }>;
  readonly items: ReadableMap<Point & { readonly kind: ItemKind }>;
  readonly barricades: ReadableMap<number>;
}

interface ReadableMap<T> {
  forEach(callback: (value: T, key: string) => void): void;
  get(key: string): T | undefined;
}

/**
 * Finds the most important thing in reach. The server acts on the result and the client shows it as
 * a prompt, so the two always agree.
 */
export function findInteraction(
  state: InteractionState,
  player: Standing & Outfit,
  sessionId: string,
): Interaction | null {
  const range = INTERACT_RANGE ** 2;
  let unavailable: Interaction | null = null;

  const reachable = (at: Standing): boolean => hasLineOfSight(player, at, REACH_HEIGHT);

  const downed = nearest(state.players, player, range, (other, id) => {
    return id !== sessionId && other.status === 'downed' && reachable(other);
  });
  if (downed !== null) return { type: 'revive', id: downed };

  if (distanceToStructure(player, GENERATOR) <= INTERACT_RANGE) {
    const broken = state.scrapDelivered < state.scrapRequired;
    if (broken && countOf(player, 'scrap') > 0) return { type: 'repair' };
    if (countOf(player, 'fuel') > 0) return { type: 'refuel' };
    unavailable = { type: 'unavailable', reason: broken ? 'needsScrap' : 'needsFuel' };
  }

  const item = nearest(state.items, player, range, (on) => {
    return canPickUp(player, on.kind) && reachable(on);
  });
  if (item !== null) return { type: 'pickUp', id: item };

  const atWater = WATER_SOURCES.some((source) => {
    return (
      distanceToStructure(player, source) <= INTERACT_RANGE && reachable(edgeOf(source, player))
    );
  });
  if (atWater && countOf(player, 'emptyBottle') > 0) return { type: 'refill' };

  if (distanceToStructure(player, STASH) <= INTERACT_RANGE) return { type: 'stash' };

  for (const id of BARRICADE_IDS) {
    if (distanceToStructure(player, BARRICADES[id]) > INTERACT_RANGE) continue;
    if ((state.barricades.get(id) ?? 0) >= BARRICADE_MAX_HEALTH) continue;
    if (countOf(player, 'wood') > 0) return { type: 'barricade', id };
    unavailable ??= { type: 'unavailable', reason: 'needsWood' };
  }

  if (nearest(state.items, player, range, reachable) !== null) {
    unavailable ??= { type: 'unavailable', reason: 'noRoom' };
  }
  if (atWater) unavailable ??= { type: 'unavailable', reason: 'needsBottle' };
  return unavailable;
}

/** Whether the generator is powering the plaza and safehouse. The grid only fails at night. */
export function isGeneratorRunning(state: {
  readonly phase: string;
  readonly generatorFuel: number;
  readonly scrapDelivered: number;
  readonly scrapRequired: number;
}): boolean {
  return (
    state.phase === 'night' &&
    state.generatorFuel > 0 &&
    state.scrapDelivered >= state.scrapRequired
  );
}

/** The point of a structure closest to someone, just outside it, so it is not in its own way. */
function edgeOf(box: Structure, from: Point): Point {
  const clamp = (value: number, middle: number, size: number): number => {
    const reach = size / 2 + 0.01;
    return Math.min(middle + reach, Math.max(middle - reach, value));
  };
  return { x: clamp(from.x, box.x, box.width), z: clamp(from.z, box.z, box.depth) };
}

function nearest<T extends Point>(
  entries: ReadableMap<T>,
  from: Point,
  range: number,
  accept: (value: T, key: string) => boolean,
): string | null {
  let best: string | null = null;
  let bestDistance = range;
  entries.forEach((value, key) => {
    const distance = distanceSquared(from, value);
    if (distance > bestDistance || !accept(value, key)) return;
    bestDistance = distance;
    best = key;
  });
  return best;
}
