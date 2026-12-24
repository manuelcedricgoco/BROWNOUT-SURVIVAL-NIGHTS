import { CLIMB, CLIMBABLE, LADDER } from '../constants/climbing.js';
import { TICK_SECONDS } from '../constants/game.js';
import { roofHeight } from '../constants/roofs.js';
import {
  BOOST_FACTOR,
  GRAVITY,
  JUMP_SPEED,
  JUMP_STAMINA,
  MAX_STAMINA,
  PLAYER_RADIUS,
  SLOW_FACTOR,
  SPRINT_SPEED,
  STAMINA_DRAIN_PER_SECOND,
  STAMINA_RECOVERED,
  STAMINA_REGEN_PER_SECOND,
  WALK_SPEED,
  WEAKENED_REGEN_FACTOR,
} from '../constants/player.js';
import type { Point, StructureKind } from '../constants/world.js';
import type { PlayerInput } from '../schemas/messages.js';
import {
  ceilingOver,
  distanceToStructure,
  floorHeight,
  groundHeight,
  nearestEdge,
  pushAside,
  resolveCircle,
  roofUnder,
  type Obstacle,
} from './collision.js';
import { ladderAt, TOWARDS } from './ladders.js';
import { TOWN, type Surroundings } from './StructureSet.js';

/** The ground may drop this much in a tick, as on the ramp, before a player loses touch with it. */
const STEP_DOWN = 0.3;
/** The same on a roof, which can be steeper. */
const ROOF_STEP_DOWN = 0.45;
/** Room that feet keep to a ceiling, so nobody looks through it. */
const HEADROOM = 1.75;
/** Hands get hold of what is no further than this from touching it, in metres. */
const HOLD_REACH = 0.1;
/** Someone walks against something, and not along it, from this share of their way on. */
const AGAINST = 0.3;
/** How fast someone comes to the middle of a ladder, in metres per second. */
const CENTRING = 3;

/** Everything player movement depends on. The server replicates it so clients can predict. */
export interface MovementState {
  x: number;
  /** Height of the feet above the ground. */
  y: number;
  z: number;
  velocityY: number;
  stamina: number;
  exhausted: boolean;
  /** Starving or parched. Set by the server; movement only reads it. */
  weakened: boolean;
  /** Faster after an energy drink. Set by the server as well. */
  boosted: boolean;
  /** Held back by roots. Set by the server as well. */
  slowed: boolean;
  /** Hangs on by the hands. */
  climbing: boolean;
  /** Has held the jump button since climbing, which is no jump. */
  gripping: boolean;
}

export type MovementInput = Pick<PlayerInput, 'moveX' | 'moveZ' | 'yaw' | 'sprint' | 'jump'>;

/**
 * Advances a player by exactly one tick. Client prediction and server authority both call this,
 * so it must stay deterministic: no clocks, no randomness. `obstacles` are the parked vehicles, `structures` the island with
 * the doors that are closed right now.
 */
export function stepMovement(
  state: MovementState,
  input: MovementInput,
  obstacles: readonly Obstacle[] = [],
  structures: Surroundings = TOWN,
): MovementState {
  // Diagonal input must not be faster than straight input.
  const length = Math.hypot(input.moveX, input.moveZ);
  const scale = length > 1 ? 1 / length : 1;
  const right = input.moveX * scale;
  const forward = input.moveZ * scale;

  const sprinting = input.sprint && !state.exhausted && state.stamina > 0 && forward > 0.1;
  const speed =
    (sprinting ? SPRINT_SPEED : WALK_SPEED) *
    (state.boosted ? BOOST_FACTOR : 1) *
    (state.slowed ? SLOW_FACTOR : 1);
  const sin = Math.sin(input.yaw);
  const cos = Math.cos(input.yaw);

  const wish = { x: right * cos + forward * sin, z: forward * cos - right * sin };
  const onLadder = stepLadder(state, wish, input.jump, structures);
  if (onLadder) return rested(state, onLadder, { gripping: false });

  const wanted = {
    x: state.x + wish.x * speed * TICK_SECONDS,
    z: state.z + wish.z * speed * TICK_SECONDS,
  };
  // Walls last, so nobody is ever pushed into one.
  const position = resolveCircle(
    pushAside(state, wanted, PLAYER_RADIUS, obstacles, structures),
    PLAYER_RADIUS,
    structures,
    state.y,
  );

  const climbed = input.jump ? climbByHand(state, wish, structures) : null;
  if (climbed !== null) {
    const stamina = Math.max(0, state.stamina - (climbed - state.y) * CLIMB.staminaPerMetre);
    return {
      ...state,
      ...position,
      ...{ y: climbed, velocityY: 0, stamina, exhausted: stamina <= 0 },
      ...{ climbing: true, gripping: true },
    };
  }

  const ground = groundHeight(position, PLAYER_RADIUS, state.y, structures);
  // Walking down the ramp or a roof is not falling.
  const follows = state.velocityY <= 0 && state.y - ground <= stepDown(state, structures);
  const feet = follows ? Math.min(state.y, ground) : state.y;
  const grounded = feet <= ground + 1e-6 && state.velocityY <= 0;
  const gripping = state.gripping && input.jump;
  const jumping =
    grounded && input.jump && !gripping && !state.exhausted && state.stamina >= JUMP_STAMINA;
  let velocityY = jumping ? JUMP_SPEED : grounded ? 0 : state.velocityY - GRAVITY * TICK_SECONDS;
  let y = feet + velocityY * TICK_SECONDS;
  const highest = ceilingOver(position, state.y, structures) - HEADROOM;
  if (y > highest) {
    y = highest;
    velocityY = Math.min(0, velocityY);
  }
  if (y <= ground) {
    y = ground;
    velocityY = 0;
  }

  const regeneration = STAMINA_REGEN_PER_SECOND * (state.weakened ? WEAKENED_REGEN_FACTOR : 1);
  const change = sprinting ? -STAMINA_DRAIN_PER_SECOND : regeneration;
  const stamina = Math.min(
    MAX_STAMINA,
    Math.max(0, state.stamina + change * TICK_SECONDS - (jumping ? JUMP_STAMINA : 0)),
  );
  const exhausted = stamina <= 0 || (state.exhausted && stamina < STAMINA_RECOVERED);

  const { weakened, boosted, slowed } = state;
  return {
    ...position,
    ...{ y, velocityY, stamina, exhausted, weakened, boosted, slowed },
    ...{ climbing: false, gripping },
  };
}

/** How far the ground may drop before someone who stands there loses touch with it. Nowhere but on slopes. */
function stepDown(state: MovementState, structures: Surroundings): number {
  if (state.y <= floorHeight(state) + 1e-6) return STEP_DOWN;
  const roof = roofUnder(state, state.y, structures);
  return roof && state.y <= roofHeight(roof, state) + 1e-6 ? ROOF_STEP_DOWN : 0;
}

/** On a ladder one gets one's breath back, as when standing. */
function rested(
  state: MovementState,
  moved: Pick<MovementState, 'x' | 'y' | 'z'>,
  { gripping }: Pick<MovementState, 'gripping'>,
): MovementState {
  const regeneration = STAMINA_REGEN_PER_SECOND * (state.weakened ? WEAKENED_REGEN_FACTOR : 1);
  const stamina = Math.min(MAX_STAMINA, state.stamina + regeneration * TICK_SECONDS);
  return {
    ...state,
    ...moved,
    ...{ velocityY: 0, stamina, climbing: true, gripping },
    exhausted: state.exhausted && stamina < STAMINA_RECOVERED,
  };
}

/** One tick on a ladder: up towards its wall, down away from it. Null for whoever is not on one, or steps off. */
function stepLadder(
  state: MovementState,
  wish: Point,
  letsGo: boolean,
  structures: Surroundings,
): { x: number; y: number; z: number } | null {
  if (letsGo) return null;
  const ladder = ladderAt(state, structures);
  if (!ladder) return null;
  const [towardsX, towardsZ] = TOWARDS[ladder.side] ?? [0, 0];
  const up = wish.x * towardsX + wish.z * towardsZ;
  const ground = groundHeight(state, PLAYER_RADIUS, 0, structures);
  const top = ladder.height;
  if (state.y >= top - 1e-6 && up >= 0 && (up > 0 || !state.climbing)) return null;
  if (state.y > top + ROOF_STEP_DOWN) return null;
  // Off the ladder and on the roof, also where that is a little lower beside it.
  if (!state.climbing && up > 0 && state.y >= top - ROOF_STEP_DOWN) return null;
  if (state.y <= ground + 1e-6 && up <= AGAINST) return null;
  // Whoever falls or stands beside it has to take hold of it first.
  if (!state.climbing && Math.abs(up) <= AGAINST) return null;

  const rise = up * LADDER.speed * TICK_SECONDS;
  const y = Math.min(top, Math.max(ground, state.y + rise));
  let [dx, dz] = [ladder.x - state.x, ladder.z - state.z];
  // Whoever steps over the edge of the roof is not pulled back from it.
  const back = -(dx * towardsX + dz * towardsZ);
  if (up > 0 && back > 0) [dx, dz] = [dx + towardsX * back, dz + towardsZ * back];
  const distance = Math.hypot(dx, dz);
  const share = Math.min(1, (CENTRING * TICK_SECONDS) / Math.max(distance, 1e-9));
  return { x: state.x + dx * share, y, z: state.z + dz * share };
}

/** How high someone gets in one tick who pulls themself up on what they walk against, or null. */
function climbByHand(state: MovementState, wish: Point, structures: Surroundings): number | null {
  const effort = Math.hypot(wish.x, wish.z);
  if (effort < 0.1 || state.exhausted || state.stamina <= 0) return null;
  if (state.velocityY > CLIMB.rising || state.velocityY < -CLIMB.falling) return null;
  const support = groundHeight(state, PLAYER_RADIUS, state.y, structures);
  // From the ground one jumps first.
  if (state.y <= support + 1e-6 && !state.gripping) return null;
  const top = holdAhead(state, wish, support, structures)?.top ?? -Infinity;
  if (top > ceilingOver(state, state.y, structures) - HEADROOM) return null;
  return top === -Infinity ? null : Math.min(top, state.y + CLIMB.speed * TICK_SECONDS);
}

/** What someone would climb who walks this way with the jump button held, and how high it is. */
function holdAhead(
  state: Pick<MovementState, 'x' | 'y' | 'z'>,
  wish: Point,
  support: number,
  structures: Surroundings,
): { readonly kind: StructureKind; readonly top: number } | null {
  const effort = Math.hypot(wish.x, wish.z);
  let found: { kind: StructureKind; top: number } | null = null;
  for (const box of structures.at(state.x, state.z)) {
    const top = found?.top ?? -Infinity;
    if (!CLIMBABLE.has(box.kind) || box.height <= Math.max(top, state.y + 0.01)) continue;
    if ((box.base ?? 0) > state.y || box.height - support > CLIMB.reach) continue;
    if (distanceToStructure(state, box) > PLAYER_RADIUS + HOLD_REACH) continue;
    const edge = nearestEdge(box, state);
    const [dx, dz] = [edge.x - state.x, edge.z - state.z];
    const towards = (dx * wish.x + dz * wish.z) / (Math.hypot(dx, dz) * effort || 1);
    if (towards > AGAINST) found = { kind: box.kind, top: box.height };
  }
  return found;
}

/** What is in front of someone that they could climb, for hints and sounds. */
export function climbableAhead(
  state: Pick<MovementState, 'x' | 'y' | 'z'>,
  yaw: number,
  structures: Surroundings,
): StructureKind | null {
  const support = groundHeight(state, PLAYER_RADIUS, state.y, structures);
  const ahead = { x: Math.sin(yaw), z: Math.cos(yaw) };
  return holdAhead(state, ahead, support, structures)?.kind ?? null;
}
