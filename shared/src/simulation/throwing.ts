import { PLAYER_EYE_HEIGHT } from '../constants/player.js';
import type { Rectangle } from '../constants/buildings.js';
import { ROOF_THICKNESS, roofHeight } from '../constants/roofs.js';
import { THROW } from '../constants/throwing.js';
import type { Point } from '../constants/world.js';
import {
  directionFromAngles,
  distanceSquared,
  distanceToStructure,
  floorHeight,
  limitToWorld,
  raycastStructures,
  resolveCircle,
  roofUnder,
  type Vec3,
} from './collision.js';
import { TOWN, type Surroundings } from './StructureSet.js';

/** Something in the air. */
export interface Flight extends Vec3 {
  readonly velocityX: number;
  readonly velocityY: number;
  readonly velocityZ: number;
}

/** Room that what lands needs around its middle. */
const LANDING_ROOM = 0.3;
/** How finely to look for that room, in metres. */
const SEARCH_STEP = 0.1;
/** How far from the wall lies what slid down a roof, in metres. */
const OFF_ROOF = 0.6;

/** `player` is where their feet are. */
export function throwFrom({ x, y, z }: Vec3, yaw: number, pitch: number): Flight {
  const direction = directionFromAngles(yaw, pitch);
  return {
    x,
    y: y + PLAYER_EYE_HEIGHT,
    z,
    velocityX: direction.x * THROW.speed,
    velocityY: direction.y * THROW.speed,
    velocityZ: direction.z * THROW.speed,
  };
}

/**
 * Moves something thrown on. `hit` is where it ends on the floor, on something that stands there or at the edge of the
 * world. The server decides with this and clients draw the same way, so it uses no clock and no randomness.
 */
export function stepFlight(
  flight: Flight,
  seconds: number,
  structures: Surroundings = TOWN,
): { readonly flight: Flight; readonly hit: Vec3 | null } {
  const { x, y, z, velocityX, velocityY, velocityZ } = flight;
  const next: Flight = {
    x: x + velocityX * seconds,
    y: y + velocityY * seconds - (THROW.gravity * seconds ** 2) / 2,
    z: z + velocityZ * seconds,
    velocityX,
    velocityY: velocityY - THROW.gravity * seconds,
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
  const reached = reachOf(flight, direction, length, structures);
  if (reached < length) return { flight: next, hit: along(reached) };

  const roof = roofUnder(next, y, structures);
  if (roof && y > roof.base + ROOF_THICKNESS && distanceToStructure(next, roof.area) === 0) {
    const surface = roofHeight(roof, next);
    if (next.y <= surface) return { flight: next, hit: { x: next.x, y: surface, z: next.z } };
  }
  const floor = floorHeight(next);
  if (next.y <= floor) {
    const share = dy < 0 ? Math.min(1, Math.max(0, (floor - y) / dy)) : 1;
    return { flight: next, hit: { ...along(share * length), y: floor } };
  }
  const inside = limitToWorld(next, LANDING_ROOM);
  const beyond = inside.x !== next.x || inside.z !== next.z;
  return { flight: next, hit: beyond ? { x, y, z } : null };
}

/**
 * Where something thrown comes to lie, or the fire of a bottle burns. Everything has a place on the floor only, so from a roof or a wall
 * it comes down on the side of whoever threw it.
 */
export function landingSpot(from: Point, hit: Vec3, structures: Surroundings = TOWN): Point {
  const distance = Math.sqrt(distanceSquared(from, hit));
  for (let back = 0; back < distance; back += SEARCH_STEP) {
    const share = back / distance;
    const spot = { x: hit.x + (from.x - hit.x) * share, z: hit.z + (from.z - hit.z) * share };
    if (hasRoom(spot, hit.y, structures)) return spot;
  }
  const roof = roofUnder(hit, hit.y, structures);
  const isOnTop = roof !== null && hit.y > roof.base + ROOF_THICKNESS / 2;
  const beside = isOnTop ? besideHouse(roof.area, hit, structures) : null;
  return beside ?? resolveCircle(from, LANDING_ROOM, structures, floorHeight(from));
}

/** The nearest free place outside to something that slides down a roof. */
function besideHouse(area: Rectangle, from: Point, structures: Surroundings): Point | null {
  const reach = { x: area.width / 2 + OFF_ROOF, z: area.depth / 2 + OFF_ROOF };
  let best: Point | null = null;
  const consider = (spot: Point): void => {
    if (best && distanceSquared(spot, from) >= distanceSquared(best, from)) return;
    if (distanceSquared(resolveCircle(spot, LANDING_ROOM, structures), spot) < 1e-9) best = spot;
  };
  for (const side of [-1, 1]) {
    for (let x = -reach.x; x <= reach.x; x += SEARCH_STEP * 2) {
      consider({ x: area.x + x, z: area.z + side * reach.z });
    }
    for (let z = -reach.z; z <= reach.z; z += SEARCH_STEP * 2) {
      consider({ x: area.x + side * reach.x, z: area.z + z });
    }
  }
  return best;
}

/** Whether there is a free floor, and nothing in the way to it from the height at which it ended. */
function hasRoom(spot: Point, height: number, structures: Surroundings): boolean {
  const floor = floorHeight(spot);
  const settled = resolveCircle(spot, LANDING_ROOM, structures, floor);
  if (distanceSquared(settled, spot) > 1e-9) return false;
  const drop = Math.max(0, height - floor);
  const down = { x: 0, y: -1, z: 0 };
  const top = { x: spot.x, y: floor + drop, z: spot.z };
  return drop < 0.01 || reachOf(top, down, drop, structures) > drop - 0.01;
}

/** How far something thrown gets before it meets a wall, a roof or anything else that stands in town. */
function reachOf(from: Vec3, direction: Vec3, length: number, structures: Surroundings): number {
  return raycastStructures(from, direction, length, structures, () => false);
}
