import {
  ARMS_LENGTH,
  BITE_HEIGHT,
  distanceSquared,
  distanceToStructure,
  FLASHLIGHT_SIGHT_FACTOR,
  floorHeight,
  hasLineOfSight,
  heightAbove,
  isBlinding,
  PLAYER_RADIUS,
  raycastStructures,
  roofUnder,
  ZOMBIE_SENSE_DISTANCE,
  ZOMBIE_VIEW_HALF_ANGLE,
  ZOMBIES,
  type Point,
  type Structure,
  type Surroundings,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';

const LOOK_HEIGHT = 1.4;
/** Walls that stand this far out still belong to a house, in metres. */
const WALL = 0.3;
/** A hunter keeps to its target unless someone else is this much closer, in metres. */
const LOYALTY = 3;

/** The player a zombie can see, or feel while daylight blinds it, and wants most, or null. */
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
  const { sight, radius } = ZOMBIES[state.kind];
  // Two levels apart there is always something in between, so one of the two tells enough.
  const blind = isBlinding(world.state.phase, player);
  const reach = blind
    ? radius + PLAYER_RADIUS + ARMS_LENGTH
    : sight * (player.flashlightOn ? FLASHLIGHT_SIGHT_FACTOR : 1);
  if (distance > reach) return false;

  if (!blind && !hunting && distance > ZOMBIE_SENSE_DISTANCE) {
    const facing = Math.sin(state.yaw) * (player.x - state.x);
    const facingZ = Math.cos(state.yaw) * (player.z - state.z);
    if (facing + facingZ < Math.cos(ZOMBIE_VIEW_HALF_ANGLE) * distance) return false;
  }
  if (heightAbove(player) <= BITE_HEIGHT) {
    return hasLineOfSight(state, player, LOOK_HEIGHT, world.surroundings);
  }
  return canSeeAbove(state, player, world.surroundings);
}

/** Someone up there is seen over fences and cars. What they stand on hides nobody, or they would only have to step back. */
function canSeeAbove(from: Point, player: Point & { y: number }, around: Surroundings): boolean {
  const roof = roofUnder(player, player.y, around)?.area;
  const eye = { x: from.x, y: floorHeight(from) + LOOK_HEIGHT, z: from.z };
  const [dx, dy, dz] = [player.x - eye.x, player.y + LOOK_HEIGHT - eye.y, player.z - eye.z];
  const distance = Math.hypot(dx, dy, dz);
  const direction = { x: dx / distance, y: dy / distance, z: dz / distance };
  const isBelow = (box: Structure): boolean =>
    box.seeThrough === true || (roof !== undefined && distanceToStructure(box, roof) < WALL);
  return raycastStructures(eye, direction, distance, around, isBelow) >= distance;
}
