import { MOLOTOV } from '../constants/fire.js';
import { PLAYER_EYE_HEIGHT } from '../constants/player.js';
import { WORLD_HALF_SIZE, type Point } from '../constants/world.js';
import {
  directionFromAngles,
  distanceSquared,
  floorHeight,
  raycastStructures,
  resolveCircle,
  type Vec3,
} from './collision.js';
import { TOWN } from './StructureSet.js';

/** A bottle in the air. */
export interface Flight extends Vec3 {
  readonly velocityX: number;
  readonly velocityY: number;
  readonly velocityZ: number;
}

/** Room a fire needs around its middle. */
const FIRE_ROOM = 0.3;
/** How finely to look for that room, in metres. */
const SEARCH_STEP = 0.1;

/** `player` is where their feet are. */
export function throwFrom({ x, y, z }: Vec3, yaw: number, pitch: number): Flight {
  const direction = directionFromAngles(yaw, pitch);
  return {
    x,
    y: y + PLAYER_EYE_HEIGHT,
    z,
    velocityX: direction.x * MOLOTOV.speed,
    velocityY: direction.y * MOLOTOV.speed,
    velocityZ: direction.z * MOLOTOV.speed,
  };
}

/**
 * Moves a bottle on. `hit` is where it broke on the floor, on something that stands there or at the edge of the
 * world. The server decides with this and clients draw the same way, so it uses no clock and no randomness.
 */
export function stepFlight(
  flight: Flight,
  seconds: number,
): { readonly flight: Flight; readonly hit: Vec3 | null } {
  const { x, y, z, velocityX, velocityY, velocityZ } = flight;
  const next: Flight = {
    x: x + velocityX * seconds,
    y: y + velocityY * seconds - (MOLOTOV.gravity * seconds ** 2) / 2,
    z: z + velocityZ * seconds,
    velocityX,
    velocityY: velocityY - MOLOTOV.gravity * seconds,
    velocityZ,
  };
  const [dx, dy, dz] = [next.x - x, next.y - y, next.z - z];
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-9) return { flight: next, hit: null };
  const along = (distance: number): Vec3 => ({
    x: x + (dx * distance) / length,
    y: y + (dy * distance) / length,
    z: z + (dz * distance) / length,
  });

  // Unlike bullets, it does not go through fences or over water.
  const direction = { x: dx / length, y: dy / length, z: dz / length };
  const reached = raycastStructures(flight, direction, length, TOWN, () => false);
  if (reached < length) return { flight: next, hit: along(reached) };

  const floor = floorHeight(next);
  if (next.y <= floor) {
    const share = dy < 0 ? Math.min(1, Math.max(0, (floor - y) / dy)) : 1;
    return { flight: next, hit: { ...along(share * length), y: floor } };
  }
  const beyond = Math.max(Math.abs(next.x), Math.abs(next.z)) > WORLD_HALF_SIZE - FIRE_ROOM;
  return { flight: next, hit: beyond ? { x, y, z } : null };
}

/**
 * Where the fire burns after a bottle broke. Everything has a place on the floor only, so from a roof or a wall
 * it comes down on the side of whoever threw it.
 */
export function landingSpot(from: Point, hit: Vec3): Point {
  const distance = Math.sqrt(distanceSquared(from, hit));
  for (let back = 0; back < distance; back += SEARCH_STEP) {
    const share = back / distance;
    const spot = { x: hit.x + (from.x - hit.x) * share, z: hit.z + (from.z - hit.z) * share };
    if (hasRoom(spot, hit.y)) return spot;
  }
  return resolveCircle(from, FIRE_ROOM, TOWN, floorHeight(from));
}

/** Whether there is a free floor, and nothing in the way to it from the height at which the bottle broke. */
function hasRoom(spot: Point, height: number): boolean {
  const floor = floorHeight(spot);
  const settled = resolveCircle(spot, FIRE_ROOM, TOWN, floor);
  if (distanceSquared(settled, spot) > 1e-9) return false;
  const drop = Math.max(0, height - floor);
  const down = { x: 0, y: -1, z: 0 };
  const top = { x: spot.x, y: floor + drop, z: spot.z };
  return drop < 0.01 || raycastStructures(top, down, drop, TOWN, () => false) > drop - 0.01;
}
