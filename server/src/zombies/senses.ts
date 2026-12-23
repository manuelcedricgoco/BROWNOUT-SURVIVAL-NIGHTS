import {
  DAY_SIGHT_FACTOR,
  distanceSquared,
  FLASHLIGHT_SIGHT_FACTOR,
  hasLineOfSight,
  isUnderground,
  ZOMBIE_SENSE_DISTANCE,
  ZOMBIE_VIEW_HALF_ANGLE,
  ZOMBIES,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';

const LOOK_HEIGHT = 1.4;
/** A hunter keeps to its target unless someone else is this much closer, in metres. */
const LOYALTY = 3;

/** The player a zombie can see and wants most, or null. */
export function findVisiblePlayer(
  world: World,
  zombie: ZombieEntity,
  candidates: readonly PlayerSession[],
): PlayerSession | null {
  let best: PlayerSession | null = null;
  let bestScore = Infinity;
  for (const session of candidates) {
    const distance = Math.sqrt(distanceSquared(zombie.state, session.state));
    const hunting = session.sessionId === zombie.target;
    const score = distance - (hunting ? LOYALTY : 0);
    if (score < bestScore && canSee(world, zombie, session, distance, hunting)) {
      best = session;
      bestScore = score;
    }
  }
  return best;
}

function canSee(
  world: World,
  { state }: ZombieEntity,
  { state: player }: PlayerSession,
  distance: number,
  hunting: boolean,
): boolean {
  const { phase } = world.state;
  // Two levels apart there is always something in between, so one of the two tells enough.
  const dark = phase === 'night' || phase === 'dusk' || isUnderground(player);
  const sight =
    ZOMBIES[state.kind].sight *
    (dark ? 1 : DAY_SIGHT_FACTOR) *
    (dark && player.flashlightOn ? FLASHLIGHT_SIGHT_FACTOR : 1);
  if (distance > sight) return false;

  if (!hunting && distance > ZOMBIE_SENSE_DISTANCE) {
    const facing = Math.sin(state.yaw) * (player.x - state.x);
    const facingZ = Math.cos(state.yaw) * (player.z - state.z);
    if (facing + facingZ < Math.cos(ZOMBIE_VIEW_HALF_ANGLE) * distance) return false;
  }
  return hasLineOfSight(state, player, LOOK_HEIGHT);
}
