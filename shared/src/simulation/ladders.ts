import { LADDER } from '../constants/climbing.js';
import type { Rectangle } from '../constants/buildings.js';
import type { Turn } from '../constants/island/plans.js';
import { roofHeight, ROOFS } from '../constants/roofs.js';
import type { Point } from '../constants/world.js';
import {
  directionFromAngles,
  distanceSquared,
  distanceToStructure,
  resolveCircle,
  roofUnder,
  type Standing,
} from './collision.js';
import type { Surroundings } from './StructureSet.js';
import { knownOpeningsNear } from './surroundings.js';
import type { ReadableMap } from './vehicles.js';

/** A ladder as the room state has it. x and z are where one stands on it. */
export interface LadderView extends Point {
  /** The way to the wall it leans against. */
  readonly side: Turn;
  /** Where the roof begins, in metres. */
  readonly height: number;
  /** The building it leads onto. */
  readonly roof: string;
}

/** The way from a ladder to its wall, for each side: north, east, south, west. */
export const TOWARDS: readonly (readonly [x: number, z: number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/** So far to both sides and away from the wall hands get hold of it, in metres. */
const GRASP = 0.5;

/** The ladder that someone at this point has their hands on, if any. */
export function ladderAt(at: Point, structures: Surroundings): LadderView | null {
  let found: LadderView | null = null;
  structures.ladders?.forEach((ladder) => {
    if (Math.abs(at.x - ladder.x) <= GRASP && Math.abs(at.z - ladder.z) <= GRASP) found = ladder;
  });
  return found;
}

/** Someone on the ground puts it up at a wall this near, in metres... */
const WALL_REACH = 1.6;
/** ...and someone on a roof lets it down at an edge this near. */
const EDGE_REACH = 1.5;
/** From the end of a wall to the middle of a ladder. */
const CORNER = 0.6;
/** Between the middle of a ladder and a door, a window or another ladder. */
const BESIDE_OPENING = 0.65;
const APART = 1;
/** Someone who stands there needs this much room. */
const ROOM = 0.36;
/** Looking this far beside the wall still counts. The cosine of 50 degrees. */
const FACING = 0.64;

/** Where a ladder would go that a player puts up now, or why the wall in front of them will not do. */
export function findLadderSpot(
  player: Standing & { readonly yaw: number },
  structures: Surroundings,
): LadderView | 'tooHigh' | null {
  const { x: lookX, z: lookZ } = directionFromAngles(player.yaw, 0);
  const above = roofUnder(player, player.y ?? 0, structures);
  if (above) {
    // Down from the edge in front.
    const side = TOWARDS.findIndex(([x, z]) => -(x * lookX + z * lookZ) >= FACING);
    const spot = side < 0 ? null : spotAt(above.id, above.area, side as Turn, player);
    if (!spot || distanceSquared(spot, player) > (EDGE_REACH + LADDER.distance) ** 2) return null;
    return isFree(spot, structures) ? spot : null;
  }
  if ((player.y ?? 0) > 1) return null;
  let tooHigh = false;
  for (const box of structures.at(player.x, player.z)) {
    if (box.kind !== 'roof') continue;
    const distance = distanceToStructure(player, box);
    if (distance === 0 || distance > WALL_REACH) continue;
    const side = TOWARDS.findIndex(([x, z]) => {
      const inFront =
        x === 0 ? isBetween(player.x, box.x, box.width) : isBetween(player.z, box.z, box.depth);
      const outside = x === 0 ? (box.z - player.z) * z : (box.x - player.x) * x;
      return inFront && outside > 0 && x * lookX + z * lookZ >= FACING;
    });
    if (side < 0) continue;
    const spot = box.roof === undefined ? null : spotAt(box.roof, box, side as Turn, player);
    if (!spot) tooHigh = true;
    else if (isFree(spot, structures)) return spot;
  }
  return tooHigh ? 'tooHigh' : null;
}

const isBetween = (value: number, middle: number, size: number): boolean =>
  Math.abs(value - middle) <= size / 2;

/** In front of a wall, as near to someone as its ends allow. Null where the roof is too high. */
function spotAt(id: string, area: Rectangle, side: Turn, near: Point): LadderView | null {
  const roof = ROOFS.get(id);
  const [towardsX, towardsZ] = TOWARDS[side] ?? [0, 0];
  if (!roof) return null;
  const along = (value: number, middle: number, size: number): number => {
    const reach = size / 2 - CORNER;
    return Math.min(middle + reach, Math.max(middle - reach, value));
  };
  const edge = {
    x: towardsX === 0 ? along(near.x, area.x, area.width) : area.x - (towardsX * area.width) / 2,
    z: towardsZ === 0 ? along(near.z, area.z, area.depth) : area.z - (towardsZ * area.depth) / 2,
  };
  const height = roofHeight(roof, edge);
  if (height > LADDER.longest) return null;
  return {
    x: edge.x - towardsX * LADDER.distance,
    z: edge.z - towardsZ * LADDER.distance,
    ...{ side, height, roof: id },
  };
}

function isFree(spot: LadderView, structures: Surroundings): boolean {
  const settled = resolveCircle(spot, ROOM, structures);
  if (distanceSquared(settled, spot) > 1e-9) return false;
  if (
    knownOpeningsNear(spot).some(
      ({ passage }) => distanceToStructure(spot, passage) < BESIDE_OPENING,
    )
  )
    return false;
  let free = true;
  structures.ladders?.forEach((other) => {
    if (distanceSquared(other, spot) < APART ** 2) free = false;
  });
  return free;
}

/** Someone takes a ladder away from this near, in metres. */
const TAKE_REACH = 1.6;

/** The ladder that someone could take away: in front of them from the ground, or at their feet on its roof. */
export function ladderInReach(
  player: Standing & { readonly yaw: number },
  ladders: ReadableMap<LadderView>,
): string | null {
  const look = directionFromAngles(player.yaw, 0);
  const feet = player.y ?? 0;
  let best: string | null = null;
  let bestDistance = TAKE_REACH;
  ladders.forEach((ladder, id) => {
    const [dx, dz] = [ladder.x - player.x, ladder.z - player.z];
    const distance = Math.hypot(dx, dz);
    if (distance > bestDistance) return;
    const isAbove = Math.abs(feet - ladder.height) <= 1;
    if (!isAbove && feet > 1) return;
    // The wall is behind it, so whoever stands right in front looks that way.
    const [towardsX, towardsZ] = TOWARDS[ladder.side] ?? [0, 0];
    const facing = isAbove ? 1 : look.x * towardsX + look.z * towardsZ;
    if (facing < FACING) return;
    best = id;
    bestDistance = distance;
  });
  return best;
}
