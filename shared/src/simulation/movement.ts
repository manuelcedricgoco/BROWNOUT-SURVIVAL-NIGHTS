import { BUNKER } from '../constants/bunker.js';
import { TICK_SECONDS } from '../constants/game.js';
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
import type { PlayerInput } from '../schemas/messages.js';
import {
  floorHeight,
  groundHeight,
  isUnderground,
  pushOut,
  resolveCircle,
  type Obstacle,
} from './collision.js';

/** The ground may drop this much in a tick, as on the ramp, before a player loses touch with it. */
const STEP_DOWN = 0.3;
/** Highest the feet get below the bunker's ceiling, so nobody looks through it. */
const HIGHEST_UNDERGROUND = BUNKER.ceiling - 1.75;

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
}

type MovementInput = Pick<PlayerInput, 'moveX' | 'moveZ' | 'yaw' | 'sprint' | 'jump'>;

/**
 * Advances a player by exactly one tick. Client prediction and server authority both call this,
 * so it must stay deterministic: no clocks, no randomness. `obstacles` are the parked vehicles.
 */
export function stepMovement(
  state: MovementState,
  input: MovementInput,
  obstacles: readonly Obstacle[] = [],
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

  const wanted = {
    x: state.x + (right * cos + forward * sin) * speed * TICK_SECONDS,
    z: state.z + (forward * cos - right * sin) * speed * TICK_SECONDS,
  };
  // Walls last, so nobody is ever pushed into one.
  const position = resolveCircle(
    pushOut(pushOut(wanted, PLAYER_RADIUS, obstacles), PLAYER_RADIUS, obstacles),
    PLAYER_RADIUS,
    undefined,
    state.y,
  );

  const ground = groundHeight(position, PLAYER_RADIUS, state.y);
  // Walking down the ramp is not falling.
  const follows =
    state.y <= floorHeight(state) + 1e-6 && state.y - ground <= STEP_DOWN && state.velocityY <= 0;
  const feet = follows ? Math.min(state.y, ground) : state.y;
  const grounded = feet <= ground + 1e-6 && state.velocityY <= 0;
  const jumping = grounded && input.jump && !state.exhausted && state.stamina >= JUMP_STAMINA;
  let velocityY = jumping ? JUMP_SPEED : grounded ? 0 : state.velocityY - GRAVITY * TICK_SECONDS;
  let y = feet + velocityY * TICK_SECONDS;
  if (y > HIGHEST_UNDERGROUND && isUnderground(position)) {
    y = HIGHEST_UNDERGROUND;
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
  return { ...position, y, velocityY, stamina, exhausted, weakened, boosted, slowed };
}
