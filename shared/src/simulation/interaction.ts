import type { ItemKind } from '../constants/items.js';
import {
  EXIT_SPEED,
  LEAST_ROOM,
  STANDING,
  TANK_SECONDS,
  VEHICLE_REACH,
  VEHICLES,
  type VehicleKind,
} from '../constants/vehicles.js';
import { INTERACT_RANGE } from '../constants/player.js';
import { WATER_SOURCES } from '../constants/places.js';
import {
  BARRICADE_MAX_HEALTH,
  PLATE_HEALTH,
  REINFORCED_MAX_HEALTH,
} from '../constants/safehouse.js';
import {
  BARRICADE_IDS,
  BARRICADES,
  GENERATOR,
  STASH,
  type BarricadeId,
  type Point,
} from '../constants/world.js';
import type { GamePhase, PlayerStatus } from '../types/game.js';
import {
  distanceSquared,
  distanceToStructure,
  hasLineOfSight,
  nearestEdge,
  type Standing,
} from './collision.js';
import { atTable } from './crafting.js';
import { bodyOf, toVehicle } from './driving.js';
import { canPickUp, countOf, type Outfit } from './slots.js';
import { freeSeat, type ReadableMap, type Rider, type VehicleView } from './vehicles.js';

/** Hands reach over anything lower than this, but not through walls. In metres above the floor. */
const REACH_HEIGHT = 1.2;

/** What the interact button does for a player right now. */
export type Interaction =
  | { type: 'revive'; id: string }
  | { type: 'repair' }
  | { type: 'refuel' }
  | { type: 'pickUp'; id: string }
  | { type: 'refill' }
  | { type: 'barricade' | 'plate'; id: BarricadeId }
  | { type: 'stash' }
  | { type: 'table' }
  | { type: 'unlock' | 'enter' | 'mend' | 'trunk'; id: VehicleKind }
  | { type: 'exit' }
  /** Something is in reach, but the player lacks what it needs. Only used for prompts. */
  | {
      type: 'unavailable';
      reason: 'needsScrap' | 'needsFuel' | 'needsWood' | 'noRoom' | 'needsBottle' | 'tooFast';
    }
  | { type: 'unavailable'; reason: 'needsKey' | 'noSeat' | 'wrecked'; id: VehicleKind };

/** The parts of the room state this needs, so both the server and the client can pass theirs. */
interface InteractionState {
  readonly scrapDelivered: number;
  readonly scrapRequired: number;
  readonly generatorFuel: number;
  readonly players: ReadableMap<Standing & Rider & { readonly status: PlayerStatus }>;
  readonly items: ReadableMap<Point & { readonly kind: ItemKind }>;
  readonly barricades: ReadableMap<number>;
  readonly vehicles: ReadableMap<VehicleView>;
}

/**
 * Finds the most important thing in reach. The server acts on the result and the client shows it as
 * a prompt, so the two always agree.
 */
export function findInteraction(
  state: InteractionState,
  player: Standing & Outfit & Rider,
  sessionId: string,
): Interaction | null {
  if (player.vehicle !== '') {
    // From a seat nothing else is in reach.
    const speed = Math.abs(state.vehicles.get(player.vehicle)?.speed ?? 0);
    return speed > EXIT_SPEED ? { type: 'unavailable', reason: 'tooFast' } : { type: 'exit' };
  }
  const range = INTERACT_RANGE ** 2;
  let unavailable: Interaction | null = null;

  const reachable = (at: Standing): boolean => canReach(player, at);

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
      distanceToStructure(player, source) <= INTERACT_RANGE &&
      reachable(nearestEdge(source, player))
    );
  });
  if (atWater && countOf(player, 'emptyBottle') > 0) return { type: 'refill' };

  const vehicle = nearestVehicle(state.vehicles, player);
  if (vehicle) {
    const use = useVehicle(vehicle, player, state.players);
    if (use.type !== 'unavailable') return use;
    unavailable ??= use;
  }

  if (distanceToStructure(player, STASH) <= INTERACT_RANGE) return { type: 'stash' };

  for (const id of BARRICADE_IDS) {
    if (distanceToStructure(player, BARRICADES[id]) > INTERACT_RANGE) continue;
    const health = state.barricades.get(id) ?? 0;
    if (health >= BARRICADE_MAX_HEALTH) {
      // A new plate would mostly be wasted while more than half of the old one is left.
      const fits = health <= REINFORCED_MAX_HEALTH - PLATE_HEALTH / 2;
      if (fits && countOf(player, 'steelPlate') > 0) return { type: 'plate', id };
      continue;
    }
    if (countOf(player, 'wood') > 0) return { type: 'barricade', id };
    unavailable ??= { type: 'unavailable', reason: 'needsWood' };
  }

  if (atTable(player)) return { type: 'table' };

  if (nearest(state.items, player, range, reachable) !== null) {
    unavailable ??= { type: 'unavailable', reason: 'noRoom' };
  }
  if (atWater) unavailable ??= { type: 'unavailable', reason: 'needsBottle' };
  return unavailable;
}

/** The stash or the trunk that a player stands at, to move things into and out of. */
export function storageAt(
  { vehicles }: Pick<InteractionState, 'vehicles'>,
  player: Standing & Pick<Rider, 'vehicle'>,
): { type: 'stash' } | { type: 'trunk'; id: VehicleKind } | null {
  if (player.vehicle !== '') return null;
  if (distanceToStructure(player, STASH) <= INTERACT_RANGE) return { type: 'stash' };
  const vehicle = nearestVehicle(vehicles, player);
  if (!vehicle || vehicle.locked || !isBehind(vehicle, player)) return null;
  return { type: 'trunk', id: vehicle.kind };
}

/** Why a driver cannot pour in a can right now, or null when they can. */
export type RefuelProblem = 'dark' | 'moving' | 'full' | 'noFuel';

export function refuelProblem(
  {
    phase,
    vehicles,
  }: {
    readonly phase: GamePhase;
    readonly vehicles: ReadableMap<VehicleView & { readonly trunk: ReadableMap<number> }>;
  },
  driver: Pick<Outfit, 'slots'> & Rider,
): RefuelProblem | null {
  const vehicle = vehicles.get(driver.vehicle);
  // Or a team could drive in circles until morning.
  if (phase === 'night') return 'dark';
  if (countOf(driver, 'fuel') + (vehicle?.trunk.get('fuel') ?? 0) < 1) return 'noFuel';
  if (!vehicle || Math.abs(vehicle.speed) >= STANDING) return 'moving';
  return vehicle.fuel > TANK_SECONDS - LEAST_ROOM ? 'full' : null;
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

function canReach(from: Standing, at: Standing): boolean {
  return hasLineOfSight(from, at, REACH_HEIGHT);
}

/** Where someone stands along a vehicle, from -0.5 at its back to 0.5 at its front. */
function placeAlong(vehicle: VehicleView, at: Point): number {
  return toVehicle(vehicle, at).z / VEHICLES[vehicle.kind].length;
}

function isBehind(vehicle: VehicleView, at: Point): boolean {
  return placeAlong(vehicle, at) < -1 / 3;
}

/** The nearest vehicle in reach, but not through a wall. */
function nearestVehicle(vehicles: ReadableMap<VehicleView>, from: Standing): VehicleView | null {
  let best: VehicleView | null = null;
  let bestDistance: number = VEHICLE_REACH;
  vehicles.forEach((vehicle) => {
    for (const { x, z, radius } of bodyOf(vehicle.kind, vehicle)) {
      const distance = Math.sqrt(distanceSquared(from, { x, z })) - radius;
      if (distance > bestDistance || !canReach(from, vehicle)) continue;
      bestDistance = distance;
      best = vehicle;
    }
  });
  return best;
}

/** Its trunk is at the back and its engine at the front. Anywhere else one gets in. */
function useVehicle(
  vehicle: VehicleView,
  player: Point & Outfit,
  players: ReadableMap<Rider>,
): Interaction {
  const { kind: id, health, locked } = vehicle;
  const { key, health: fullHealth } = VEHICLES[id];
  if (locked) {
    if (countOf(player, key) > 0) return { type: 'unlock', id };
    return { type: 'unavailable', reason: 'needsKey', id };
  }
  if (isBehind(vehicle, player)) return { type: 'trunk', id };
  const wreck = health <= 0;
  if (
    health < fullHealth &&
    (wreck || placeAlong(vehicle, player) > 1 / 3) &&
    countOf(player, 'scrap') > 0
  ) {
    return { type: 'mend', id };
  }
  if (wreck) return { type: 'unavailable', reason: 'wrecked', id };
  if (freeSeat(players, id) === null) return { type: 'unavailable', reason: 'noSeat', id };
  return { type: 'enter', id };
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
