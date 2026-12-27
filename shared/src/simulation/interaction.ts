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
import { BITE_HEIGHT } from '../constants/climbing.js';
import { INTERACT_RANGE, PLAYER_RADIUS } from '../constants/player.js';
import { SALVAGE } from '../constants/gathering.js';
import { PARTS, type PartId } from '../constants/building.js';
import { heartOf } from '../constants/heart.js';
import type { StartTownId } from '../constants/island/layout.js';
import { OPENING_REACH, type Opening } from '../constants/openings.js';
import type { Container } from '../constants/containers.js';
import { WATER_POINTS, type Point, type Structure } from '../constants/world.js';
import type { GamePhase, PlayerStatus } from '../types/game.js';
import {
  canReach,
  directionFromAngles,
  distanceSquared,
  distanceToStructure,
  heightAbove,
  nearestEdge,
  rayBox,
  type Standing,
} from './collision.js';
import { mendsWith, type HungDoor } from './construction.js';
import { atTable } from './crafting.js';
import { bodyOf, toVehicle } from './driving.js';
import { findLadderSpot, ladderInReach, type LadderView } from './ladders.js';
import { canPickUp, countOf, type Outfit } from './slots.js';
import type { Surroundings } from './StructureSet.js';
import {
  boardsWanted,
  containersNear,
  openingAt,
  openingsNear,
  surroundings,
  type Changes,
  type OpeningView,
} from './surroundings.js';
import { freeSeat, type ReadableMap, type Rider, type VehicleView } from './vehicles.js';

/** Doors and containers are used by whoever looks at them, up to this far beside, in radians. */
const FACING = (50 * Math.PI) / 180;

/** What goes over a door: planks, and a plate on top of all three. */
export type Board = 'wood' | 'steelPlate';
/** What the interact button does for a player right now. */
export type Interaction =
  | { type: 'revive'; id: string }
  | { type: 'repair' }
  | { type: 'refuel' }
  | { type: 'pickUp'; id: string }
  | { type: 'refill' }
  /** Taking a heap of metal or a wreck apart. */
  | { type: 'salvage'; id: string }
  /** Putting a door where one is gone. */
  | { type: 'hang'; id: string; door: HungDoor }
  /** A wall that players built. */
  | { type: 'fix'; id: string; with: 'wood' | 'scrap' }
  /** Holding the button. */
  | { type: 'board'; id: string; board: Board }
  /** A tap. Holding boards it up, if the player has what that takes. */
  | { type: 'door'; id: string; open: boolean; board: Board | null }
  /** The ID of a lock: that of a building or a weapon case. */
  | { type: 'openLock' | 'pry' | 'keypad'; id: string }
  /** Opening a container takes a while the first time. After that it is a menu. */
  | { type: 'search' | 'container'; id: string }
  | { type: 'stash' }
  | { type: 'table' }
  | { type: 'unlock' | 'enter' | 'mend' | 'trunk'; id: VehicleKind }
  | { type: 'exit' }
  /** Holding the button. */
  | { type: 'raiseLadder' }
  | { type: 'takeLadder'; id: string }
  /** Something is in reach, but the player lacks what it needs. Only used for prompts. */
  | {
      type: 'unavailable';
      reason:
        | 'needsScrap'
        | 'needsFuel'
        | 'needsWood'
        | 'mendWood'
        | 'mendScrap'
        | 'noRoom'
        | 'needsBottle'
        | 'tooFast'
        | 'tooHigh';
    }
  | { type: 'unavailable'; reason: 'locked'; id: string }
  | { type: 'unavailable'; reason: 'needsKey' | 'noSeat' | 'wrecked'; id: VehicleKind };

export const TARGET_KINDS = [
  ...(['player', 'item', 'opening', 'container', 'vehicle', 'salvage'] as const),
  ...(['generator', 'water', 'stash', 'table'] as const),
] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];
/** What a player tapped or clicked on. It says what they mean, and not that they may. */
export interface Target {
  readonly kind: TargetKind;
  /** Empty for the last four kinds, of which only one can be in reach. */
  readonly id: string;
}

/** The parts of the room state this needs, so both the server and the client can pass theirs. */
interface InteractionState {
  /** Where the match began. Only the safehouse and the generator there are of any use. */
  readonly town: StartTownId;
  readonly scrapDelivered: number;
  readonly scrapRequired: number;
  readonly generatorFuel: number;
  readonly players: ReadableMap<Standing & Rider & { readonly status: PlayerStatus }>;
  readonly items: ReadableMap<Point & { readonly kind: ItemKind }>;
  readonly openings: Pick<ReadableMap<OpeningView>, 'get'>;
  readonly roofs: Changes['roofs'];
  readonly ladders: ReadableMap<LadderView>;
  readonly containers: Pick<ReadableMap<unknown>, 'get'>;
  readonly locks: Pick<ReadableMap<string>, 'get'>;
  readonly clues: Pick<ReadableMap<string>, 'get'>;
  readonly vehicles: ReadableMap<VehicleView>;
  readonly built: Changes['built'];
  readonly builtVersion: number;
  readonly felled: Changes['felled'];
  readonly stripped: Pick<ReadableMap<boolean>, 'get'>;
}

/** Someone on foot who looks somewhere. */
export type Looking = Standing & { readonly yaw: number; readonly climbing?: boolean };

/**
 * Finds the most important thing in reach. The server acts on the result and the client shows it as
 * a prompt, so the two always agree. With a target it finds what can be done with that, wherever the
 * player looks, and nothing else.
 */
export function findInteraction(
  state: InteractionState,
  player: Looking & Outfit & Rider,
  sessionId: string,
  target?: Target,
): Interaction | null {
  const means = (kind: TargetKind, id = ''): boolean =>
    !target || (target.kind === kind && target.id === id);
  if (player.vehicle !== '') {
    if (target) return null;
    // From a seat nothing else is in reach.
    const speed = Math.abs(state.vehicles.get(player.vehicle)?.speed ?? 0);
    return speed > EXIT_SPEED ? { type: 'unavailable', reason: 'tooFast' } : { type: 'exit' };
  }
  // Hands that hold on do nothing else.
  if (player.climbing) return null;
  const { generator, stash } = heartOf(state.town);
  const range = INTERACT_RANGE ** 2;
  const around = surroundings(state);
  let unavailable: Interaction | null = null;

  const reachable = (at: Standing): boolean => canReach(player, at, around);

  const downed = nearest(state.players, player, range, (other, id) => {
    return id !== sessionId && other.status === 'downed' && means('player', id) && reachable(other);
  });
  if (downed !== null) return { type: 'revive', id: downed };
  // Nothing else is ever up there.
  if (heightAbove(player) > BITE_HEIGHT) return target ? null : useLadder(state, player, around);

  if (means('generator') && distanceToStructure(player, generator) <= INTERACT_RANGE) {
    const broken = state.scrapDelivered < state.scrapRequired;
    if (broken && countOf(player, 'scrap') > 0) return { type: 'repair' };
    if (countOf(player, 'fuel') > 0) return { type: 'refuel' };
    unavailable = { type: 'unavailable', reason: broken ? 'needsScrap' : 'needsFuel' };
  }

  const item = nearest(state.items, player, range, (on, id) => {
    return means('item', id) && canPickUp(player, on.kind) && reachable(on);
  });
  if (item !== null) return { type: 'pickUp', id: item };

  const atWater = WATER_POINTS.some((source) => {
    return (
      means('water') &&
      distanceToStructure(player, source) <= INTERACT_RANGE &&
      reachable(nearestEdge(source, player))
    );
  });
  if (atWater && hasEmpty(player)) return { type: 'refill' };

  const faced = facedThing(state, player, around, target);
  if (faced?.ahead) {
    const use = useFaced(state, player, faced);
    if (use && use.type !== 'unavailable') return use;
    unavailable ??= use;
  }

  const vehicle = nearestVehicle(state.vehicles, player, around, ({ kind }) => {
    return means('vehicle', kind);
  });
  if (vehicle) {
    const use = useVehicle(vehicle, player, state.players);
    if (use.type !== 'unavailable') return use;
    unavailable ??= use;
  }

  if (means('stash') && distanceToStructure(player, stash) <= INTERACT_RANGE) {
    return { type: 'stash' };
  }

  if (faced && !faced.ahead) {
    const use = useFaced(state, player, faced);
    if (use && use.type !== 'unavailable') return use;
    unavailable ??= use;
  }

  if (means('table') && atTable(state.town, player)) return { type: 'table' };

  for (const { id, box } of SALVAGE.values()) {
    if (!means('salvage', id) || distanceToStructure(player, box) > INTERACT_RANGE) continue;
    if (state.stripped.get(id) !== undefined || !reachable(nearestEdge(box, player))) continue;
    return { type: 'salvage', id };
  }

  // A wall and a ladder are for the button alone, or a tap would take away what one wants to climb.
  const ladder = target ? null : useLadder(state, player, around);
  if (ladder && ladder.type !== 'unavailable') return ladder;
  unavailable ??= ladder;

  const isThere = (on: Point, id: string): boolean => means('item', id) && reachable(on);
  if (nearest(state.items, player, range, isThere) !== null) {
    unavailable ??= { type: 'unavailable', reason: 'noRoom' };
  }
  if (atWater) unavailable ??= { type: 'unavailable', reason: 'needsBottle' };
  return unavailable;
}

/** Whether something in the bag can be filled at a tap. */
export function hasEmpty({ slots }: Pick<Outfit, 'slots'>): boolean {
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    if (slot?.kind === 'emptyBottle' || slot?.kind === 'emptyCanteen') return true;
    if (slot?.kind === 'canteen' && slot.loaded > 0) return true;
  }
  return false;
}

/** Taking a ladder away, or putting up the one in the bag. */
function useLadder(
  { ladders }: Pick<InteractionState, 'ladders'>,
  player: Looking & Outfit,
  around: Surroundings,
): Interaction | null {
  const id = ladderInReach(player, ladders);
  if (countOf(player, 'ladder') === 0) {
    if (id === null) return null;
    if (canPickUp(player, 'ladder')) return { type: 'takeLadder', id };
    return { type: 'unavailable', reason: 'noRoom' };
  }
  const spot = id === null ? findLadderSpot(player, around) : null;
  if (spot === 'tooHigh') return { type: 'unavailable', reason: 'tooHigh' };
  return spot ? { type: 'raiseLadder' } : null;
}

/** A door, window or container that someone looks at. */
type Faced = (
  | { readonly type: 'opening'; readonly opening: Opening }
  | { readonly type: 'container'; readonly container: Container }
) & {
  /** Right in front, and not only somewhere there. */
  readonly ahead: boolean;
};

/**
 * What a player means who looks somewhere: the first thing in that direction, or else the least far beside it.
 * Whoever has a target may look anywhere.
 */
function facedThing(
  state: Pick<InteractionState, 'built' | 'builtVersion'>,
  player: Looking,
  around: Surroundings,
  target?: Target,
): Faced | null {
  const direction = directionFromAngles(player.yaw, 0);
  let best: Faced | null = null;
  let bestScore = Infinity;
  const consider = (box: Structure, faced: (ahead: boolean) => Faced): void => {
    const distance = distanceToStructure(player, box);
    if (distance > OPENING_REACH) return;
    if (target) {
      if (canReach(player, nearestEdge(box, player), around)) best = faced(true);
      return;
    }
    const height = ((box.base ?? 0) + box.height) / 2;
    const hit = rayBox({ x: player.x, y: height, z: player.z }, direction, box);
    const [dx, dz] = [box.x - player.x, box.z - player.z];
    const cosine = (dx * direction.x + dz * direction.z) / (Math.hypot(dx, dz) || 1);
    if (hit === null && cosine < Math.cos(FACING)) return;
    // What is straight ahead always comes before what is beside it.
    const score = hit ?? 2 * OPENING_REACH - cosine;
    if (score >= bestScore || !canReach(player, nearestEdge(box, player), around)) return;
    bestScore = score;
    best = faced(hit !== null);
  };
  const means = (kind: TargetKind, id: string): boolean =>
    !target || (target.kind === kind && target.id === id);
  for (const opening of openingsNear(player, state)) {
    if (!means('opening', opening.id)) continue;
    consider(opening.passage, (ahead) => ({ type: 'opening', opening, ahead }));
  }
  for (const container of containersNear(player)) {
    if (!means('container', container.id)) continue;
    consider(container.box, (ahead) => ({ type: 'container', container, ahead }));
  }
  return best;
}

function useFaced(
  state: Pick<InteractionState, 'openings' | 'containers' | 'locks' | 'clues' | 'built'>,
  player: Looking & Outfit,
  faced: Faced,
): Interaction | null {
  if (faced.type === 'container') {
    const { id } = faced.container;
    if (state.containers.get(id) !== undefined) return { type: 'container', id };
    return useLock(state, player, id) ?? { type: 'search', id };
  }
  const { opening } = faced;
  const { id } = opening;
  const view = openingAt(state.openings, id);
  if (opening.kind === 'wall' || opening.kind === 'barricade') {
    if (view.health >= opening.health) return null;
    const material = mendsWith(PARTS[state.built.get(id) as PartId].material);
    return countOf(player, material) > 0
      ? { type: 'fix', id, with: material }
      : { type: 'unavailable', reason: material === 'wood' ? 'mendWood' : 'mendScrap' };
  }
  if (opening.kind === 'door' && view.health <= 0) {
    const door = (['metalDoor', 'woodenDoor'] as const).find((kind) => countOf(player, kind) > 0);
    if (door) return { type: 'hang', id, door };
  }
  const wanted = boardsWanted(view);
  const board = wanted && countOf(player, wanted) > 0 ? wanted : null;
  const isDoor = opening.kind === 'door' && view.health > 0;
  if (!isDoor) {
    if (board) return { type: 'board', id, board };
    return wanted === 'wood' ? { type: 'unavailable', reason: 'needsWood' } : null;
  }
  const lock = view.open ? null : useLock(state, player, opening.building);
  if (lock) return lock;
  // Nobody can close a door on themselves.
  const isInside = distanceToStructure(player, opening.passage) < PLAYER_RADIUS;
  if (view.open && isInside) return board ? { type: 'board', id, board } : null;
  return { type: 'door', id, open: view.open, board };
}

/** How to deal with a lock, or null when there is none. */
function useLock(
  { locks, clues }: Pick<InteractionState, 'locks' | 'clues'>,
  player: Outfit,
  id: string,
): Interaction | null {
  const kind = locks.get(id);
  if (kind === undefined) return null;
  if (kind === 'pin') return { type: 'keypad', id };
  if (clues.get(id) !== undefined) return { type: 'openLock', id };
  if (countOf(player, 'crowbar') > 0) return { type: 'pry', id };
  return { type: 'unavailable', reason: 'locked', id };
}

/** The stash, trunk or open container that a player stands at, to move things into and out of. */
export function storageAt(
  state: Pick<InteractionState, 'town' | 'vehicles' | 'containers' | keyof Changes>,
  player: Looking & Pick<Rider, 'vehicle'>,
):
  | { type: 'stash' }
  | { type: 'trunk'; id: VehicleKind }
  | { type: 'container'; id: string }
  | null {
  const { town, vehicles, containers } = state;
  if (player.vehicle !== '' || player.climbing || heightAbove(player) > BITE_HEIGHT) return null;
  if (distanceToStructure(player, heartOf(town).stash) <= INTERACT_RANGE) return { type: 'stash' };
  const around = surroundings(state);
  const faced = facedThing(state, player, around);
  if (faced?.type === 'container' && containers.get(faced.container.id) !== undefined) {
    return { type: 'container', id: faced.container.id };
  }
  const vehicle = nearestVehicle(vehicles, player, around);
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

/** Where someone stands along a vehicle, from -0.5 at its back to 0.5 at its front. */
function placeAlong(vehicle: VehicleView, at: Point): number {
  return toVehicle(vehicle, at).z / VEHICLES[vehicle.kind].length;
}

function isBehind(vehicle: VehicleView, at: Point): boolean {
  return placeAlong(vehicle, at) < -1 / 3;
}

/** The nearest vehicle in reach, but not through a wall. */
function nearestVehicle(
  vehicles: ReadableMap<VehicleView>,
  from: Standing,
  around: Surroundings,
  accept: (vehicle: VehicleView) => boolean = () => true,
): VehicleView | null {
  let best: VehicleView | null = null;
  let bestDistance: number = VEHICLE_REACH;
  vehicles.forEach((vehicle) => {
    if (!accept(vehicle)) return;
    for (const { x, z, radius } of bodyOf(vehicle.kind, vehicle)) {
      const distance = Math.sqrt(distanceSquared(from, { x, z })) - radius;
      if (distance > bestDistance || !canReach(from, vehicle, around)) continue;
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
