import { wallsAround, type Rectangle } from '../buildings.js';
import type { Point, Structure, StructureKind } from '../world.js';
import { OUTSIDE_IDS, OUTSIDE_SITES, type OutsideId } from './layout.js';
import { putUp, type PlacedBuilding, type PlanId, type Turn } from './plans.js';
import { CITY_BLOCK_SIZE, CITY_BLOCKS } from './towns.js';

/** What stands at the special places outside the towns. Their finds and residents are in places.ts. */

type Lot = readonly [plan: PlanId, x: number, z: number, front: Turn, lock?: 'strong'];
type Thing = readonly [
  kind: StructureKind,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
];

interface OutsidePlan {
  readonly lots: readonly Lot[];
  readonly things: readonly Thing[];
  /** In the open. The buildings have their own. */
  readonly spots: readonly (readonly [x: number, z: number])[];
}

/** Everything from the middle of its site. */
const PLANS_OUTSIDE: Readonly<Record<OutsideId, OutsidePlan>> = {
  lighthouse: {
    lots: [['smallHouse', 5, 0, 3]],
    things: [
      ['lighthouse', -7, 3, 5, 5, 22],
      ['crate', -2.6, -6, 1, 1, 0.8],
    ],
    spots: [
      [-7, -2],
      [-9, 8],
    ],
  },
  pier: {
    lots: [['warehouse', 3, -3, 0]],
    things: [
      ['boat', -11.5, 4, 3, 8, 2.4],
      ['crate', 9, 6.5, 1, 1, 0.8],
      ['crate', 10.2, 6.8, 1, 1, 0.8],
    ],
    spots: [
      [-3, 7],
      [6, 7],
    ],
  },
  radio: {
    lots: [['workshop', -4, 3, 2, 'strong']],
    things: [
      ['mast', 8, 2, 1.4, 1.4, 26],
      ['crate', 8, -5, 1, 1, 0.8],
      ['car', -9, -7, 4.2, 2, 1.5],
    ],
    spots: [
      [4, -7],
      [9, 7],
      [-1, -8],
    ],
  },
  mill: {
    lots: [['barn', -4, 1, 0]],
    things: [
      ['silo', 9, 5, 4.5, 4.5, 10],
      ['silo', 9, -4, 4.5, 4.5, 10],
      ['truck', -9, -8, 7, 2.6, 2.9],
    ],
    spots: [
      [5, 9],
      [-1, -8],
      [-12, 8],
    ],
  },
  dam: {
    lots: [['workshop', 9, -4, 3]],
    things: [
      // Right against the water, with no gap behind it.
      ['bulwark', -7, 3, 14, 2, 5],
      ['crate', 1, -7, 1, 1, 0.8],
    ],
    spots: [
      [-6, -4],
      [2, 4],
      [-13, -5],
      [1, -3],
    ],
  },
  airfield: {
    lots: [
      ['warehouse', -18, 9, 2],
      ['smallHouse', 24, 11, 2],
    ],
    things: [
      ['plane', 6, 9, 12, 9, 3.2],
      ['tank', 25, -8, 5, 5, 4],
      ['crate', -5, 12, 1, 1, 0.8],
    ],
    spots: [
      [0, 1],
      [14, 1],
      [19, -10],
    ],
  },
  navalBase: {
    lots: [
      ['warehouse', -10, 11, 2, 'strong'],
      ['apartments', 13, 11, 2],
    ],
    things: [
      ['boat', -14, -8, 5, 14, 5],
      ['tent', 8, -8, 5, 4, 2.4],
      ['tent', 16, -8, 5, 4, 2.4],
      ['crate', -5, -3, 1, 1, 0.8],
    ],
    spots: [
      [-7, -8],
      [3.6, -8],
      [12, -12],
    ],
  },
  gate: {
    lots: [],
    things: [
      ['tent', -7, 2, 5, 4, 2.4],
      ['tent', 6, 2, 5, 4, 2.4],
      ['wall', -9, -4.5, 4, 0.8, 1.5],
      ['wall', 5, -4.5, 4, 0.8, 1.5],
      ['crate', 0, 4, 1, 1, 0.8],
    ],
    spots: [
      [-11, 2],
      [-3, 0],
      [2, -1],
      [10.5, 1],
      [-9, -2],
      [6, -2],
      [0, -5],
    ],
  },
  refinery: {
    lots: [['warehouse', -10, -7, 0, 'strong']],
    things: [
      ['tank', -18, 9, 8, 8, 8],
      ['tank', -6, 9, 8, 8, 8],
      ['tank', 6, 9, 8, 8, 8],
      ['tank', 17, -8, 6, 6, 6],
      ['truck', 18, 8, 2.6, 7, 2.9],
    ],
    spots: [
      [12, 2],
      [8, -8],
      [20, 1],
    ],
  },
  fishPort: {
    lots: [['shop', 6, 1, 0]],
    things: [
      ['boat', -12, -3, 3, 8, 2.4],
      ['boat', -5, -6, 3, 8, 2.4],
      ['crate', -8, 7, 1, 1, 0.8],
    ],
    spots: [
      [-8.5, -1],
      [-4, 5],
      [13, 4],
    ],
  },
  jungleCamp: {
    lots: [['kubo', -9, 5, 1]],
    things: [
      ['tent', 2, 7, 5, 4, 2.4],
      ['tent', 10, 7, 5, 4, 2.4],
      ['tent', 4, -7, 5, 4, 2.4],
      ['crate', -4, -5, 1, 1, 0.8],
    ],
    spots: [
      [2, 2],
      [10, 2],
      [-9, -6],
      [9, -4],
    ],
  },
  volcano: {
    lots: [['smallHouse', -8, 3, 2]],
    things: [
      ['tent', 5, 5, 5, 4, 2.4],
      ['mast', 11, -4, 1.4, 1.4, 14],
      ['crate', 1, -4, 1, 1, 0.8],
    ],
    spots: [
      [5, 1],
      [8, -7],
      [-4, -6],
      [10, 5],
    ],
  },
  ferry: {
    lots: [['shop', -8, 2, 1]],
    things: [
      ['boat', 9, -3, 6, 14, 6],
      ['jeepney', -4, -9, 6, 2.2, 2.4],
      ['car', 1, 9, 4.2, 2, 1.5],
    ],
    spots: [
      [2, 0],
      [3, 5],
      [-12, -6],
      [2, -6],
    ],
  },
};

export const OUTSIDE_BUILDINGS: Readonly<Record<OutsideId, readonly PlacedBuilding[]>> =
  Object.fromEntries(
    OUTSIDE_IDS.map((id): [OutsideId, readonly PlacedBuilding[]] => [
      id,
      PLANS_OUTSIDE[id].lots.map(([plan, x, z, front, lock]) =>
        putUp(
          plan,
          { x: OUTSIDE_SITES[id].x + x, z: OUTSIDE_SITES[id].z + z },
          front,
          lock === 'strong',
        ),
      ),
    ]),
  ) as Record<OutsideId, readonly PlacedBuilding[]>;

export const OUTSIDE_SPOTS: Readonly<Record<OutsideId, readonly Point[]>> = Object.fromEntries(
  OUTSIDE_IDS.map((id): [OutsideId, readonly Point[]] => [
    id,
    [
      ...OUTSIDE_BUILDINGS[id].flatMap(({ spots }) => spots),
      ...PLANS_OUTSIDE[id].spots.map(([x, z]) => ({
        x: OUTSIDE_SITES[id].x + x,
        z: OUTSIDE_SITES[id].z + z,
      })),
    ],
  ]),
) as Record<OutsideId, readonly Point[]>;

const { navalBase } = OUTSIDE_SITES;

/** Everything there but the buildings and their insides. */
export const OUTSIDE_STRUCTURES: readonly Structure[] = [
  ...OUTSIDE_IDS.flatMap((id) =>
    PLANS_OUTSIDE[id].things.map(([kind, x, z, width, depth, height]) => ({
      ...{ kind, width, depth, height },
      x: OUTSIDE_SITES[id].x + x,
      z: OUTSIDE_SITES[id].z + z,
    })),
  ),
  ...wallsAround(
    navalBase,
    { kind: 'fence', height: 2.6, thickness: 0.2 },
    {
      south: [{ at: navalBase.x, width: 5 }],
      east: [{ at: navalBase.z - 1, width: 4 }],
    },
  ),
];

/** Blocks of Kalawang with finds of their own. */
export const BLOCK_IDS = ['cityHall', 'tradeCenter', 'terminal', 'cityHospital'] as const;
export type BlockId = (typeof BLOCK_IDS)[number];

const block = (column: 0 | 1 | 2 | 3, row: 0 | 1 | 2 | 3): Rectangle => ({
  x: CITY_BLOCKS.x[column],
  z: CITY_BLOCKS.z[row],
  ...CITY_BLOCK_SIZE,
});

export const BLOCK_SITES: Readonly<Record<BlockId, Rectangle>> = {
  cityHall: block(2, 0),
  tradeCenter: block(1, 1),
  terminal: block(3, 1),
  cityHospital: block(2, 1),
};
