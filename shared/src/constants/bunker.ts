import type { Structure } from './world.js';

/**
 * The only place below the ground. Nothing can be walked on above it, so every position in town still
 * has exactly one height; see floorHeight. x and z are its centre.
 */
export const BUNKER = {
  x: -88,
  z: -86,
  width: 22,
  depth: 18,
  floor: -3,
  ceiling: -0.2,
} as const;

/** The way down, open to the sky. It starts level with the ground and ends in the bunker. */
export const RAMP = { fromX: -67, toX: -77, z: -86, width: 3 } as const;

const WALL = 0.4;
/** Too high to climb, even from a run. */
const EARTH = 1.6;

function wall(x: number, z: number, width: number, depth: number, height: number): Structure {
  return { kind: 'bunkerWall', x, z, width, depth, height, base: BUNKER.floor };
}

const { x, z, width, depth, ceiling } = BUNKER;
const [north, south] = [z + depth / 2, z - depth / 2];
const [east, west] = [x + width / 2, x - width / 2];
/** Length of the wall on either side of the ramp's end. */
const beside = (depth - RAMP.width) / 2;

export const BUNKER_STRUCTURES: readonly Structure[] = [
  {
    kind: 'earth',
    x,
    z,
    width: width + WALL * 2,
    depth: depth + WALL * 2,
    height: EARTH,
    base: ceiling,
  },
  wall(x, north + WALL / 2, width + WALL * 2, WALL, ceiling),
  wall(x, south - WALL / 2, width + WALL * 2, WALL, ceiling),
  wall(west - WALL / 2, z, WALL, depth, ceiling),
  wall(east + WALL / 2, north - beside / 2, WALL, beside, ceiling),
  wall(east + WALL / 2, south + beside / 2, WALL, beside, ceiling),
  // Both sides of the ramp.
  ...[-1, 1].map((side) =>
    wall(
      (RAMP.fromX + RAMP.toX + WALL) / 2,
      RAMP.z + side * (RAMP.width / 2 + WALL / 2),
      RAMP.fromX - RAMP.toX - WALL,
      WALL,
      EARTH,
    ),
  ),
  // The ground in front of the ramp, or one could shoot down into the bunker through it.
  {
    kind: 'earth',
    x: RAMP.fromX + 1,
    z: RAMP.z,
    width: 2,
    depth: RAMP.width + WALL * 2,
    height: 0,
    base: BUNKER.floor,
    walkOver: true,
  },
  // A hall in front, and two rooms behind it with an opening each.
  wall(x, north - 1.65, WALL, 3.3, ceiling),
  wall(x, z, WALL, 6.6, ceiling),
  wall(x, south + 1.65, WALL, 3.3, ceiling),
  wall((west + x) / 2, z, width / 2, WALL, ceiling),
];
