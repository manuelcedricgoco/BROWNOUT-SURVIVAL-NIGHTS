import type { Point } from '../world.js';
import { CITY_STREETS, TOWN_SITES, type StartTownId, type TownId } from './layout.js';
import { putUp, type PlacedBuilding, type PlanId, type Turn } from './plans.js';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface TownInfo {
  readonly name: string;
  /** One line for the lobby. */
  readonly character: string;
  readonly difficulty: Difficulty;
}

export const TOWNS: Readonly<Record<TownId, TownInfo>> = {
  dalisay: {
    name: 'San Dalisay',
    character: 'Farming town with a hospital, a school and an army camp',
    difficulty: 'easy',
  },
  habagat: {
    name: 'Puerto Habagat',
    character: 'Port in the northwest, full of warehouses',
    difficulty: 'easy',
  },
  ulap: {
    name: 'Baryo Ulap',
    character: 'Highland village between the rocks',
    difficulty: 'medium',
  },
  hiraya: {
    name: 'Santa Hiraya',
    character: 'Barns and open fields, seen from afar',
    difficulty: 'medium',
  },
  tanglaw: {
    name: 'Tanglaw',
    character: 'Fishing town right below the red zone',
    difficulty: 'hard',
  },
  abuhan: {
    name: 'Abuhan',
    character: 'Gray with ash, under the volcano and far from everything',
    difficulty: 'hard',
  },
  kalawang: {
    name: 'Kalawang City',
    character: 'The red zone',
    difficulty: 'hard',
  },
};

/** The town whose ground a point is on, if any. */
export function townAt({ x, z }: Point): TownId | null {
  for (const [id, site] of Object.entries(TOWN_SITES)) {
    if (Math.abs(x - site.x) <= site.width / 2 && Math.abs(z - site.z) <= site.depth / 2) {
      return id as TownId;
    }
  }
  return null;
}

type Lot = readonly [plan: PlanId, x: number, z: number, front: Turn];

/** Fronts, as in plans.ts. */
const [NORTH, EAST, SOUTH, WEST] = [0, 1, 2, 3] as const;

/**
 * What stands around the heart of each start town, from its middle. Free of the plaza, of the street past the safehouse
 * (x from 7 to 12) and of the one across the plaza (z from -4.5 to 0.5), with gaps no narrower than 2.4 m.
 * San Dalisay has stood for longer; its own list is where its solid homes used to be.
 */
const LOTS: Readonly<Record<StartTownId, readonly Lot[]>> = {
  dalisay: [
    ['smallHouse', -28, -20, NORTH],
    ['smallHouse', -44, -22, NORTH],
    ['smallHouse', -46, 14, EAST],
    ['smallHouse', -46, 31, EAST],
    ['smallHouse', 26, 34, SOUTH],
    ['smallHouse', -28, 36, EAST],
    ['smallHouse', 50, -14, NORTH],
    ['kubo', -18, -40, EAST],
    ['kubo', 4, -44, EAST],
    ['kubo', -34, -45, NORTH],
    ['kubo', 46, 30, SOUTH],
    ['clinic', -30, -34, EAST],
    ['workshop', 30, -10, NORTH],
    // Outside the old town: north, west, south and east.
    ['smallHouse', -4, 80, EAST],
    ['smallHouse', -22, 92, SOUTH],
    ['smallHouse', 32, 98, WEST],
    ['smallHouse', -42, 82, SOUTH],
    ['smallHouse', 3, 104, EAST],
    ['kubo', -54, 99, SOUTH],
    ['kubo', 46, 74, SOUTH],
    ['smallHouse', -82, 14, SOUTH],
    ['smallHouse', -104, -14, EAST],
    ['smallHouse', -78, 42, SOUTH],
    ['kubo', -100, 24, SOUTH],
    ['kubo', -80, -18, NORTH],
    ['kubo', -106, 50, SOUTH],
    ['kubo', -84, -50, EAST],
    ['smallHouse', 0, -102, EAST],
    ['smallHouse', -40, -76, EAST],
    ['smallHouse', 28, -94, WEST],
    ['kubo', -5, -82, EAST],
    ['kubo', 24, -78, WEST],
    ['kubo', -34, -100, EAST],
    ['kubo', 50, -82, NORTH],
    ['smallHouse', 108, 28, WEST],
    ['smallHouse', 70, 12, SOUTH],
    ['smallHouse', 70, -30, EAST],
    ['kubo', 106, -46, WEST],
    ['kubo', 66, 38, EAST],
  ],
  // Warehouses along the sea in the west, homes in the east.
  habagat: [
    ['warehouse', -38, 12, SOUTH],
    ['shop', -20, 9.5, EAST],
    ['warehouse', -40, 30, NORTH],
    ['apartments', -20, 28, SOUTH],
    ['smallHouse', -44, 45, SOUTH],
    ['smallHouse', -30, 45, SOUTH],
    ['kubo', -18, 43, SOUTH],
    ['chapel', -1, 29, SOUTH],
    ['smallHouse', -2, 46, EAST],
    ['shop', 21, 8, WEST],
    ['clinic', 36, 8, SOUTH],
    ['workshop', 22, 24, WEST],
    ['largeHouse', 40, 24, SOUTH],
    ['smallHouse', 22, 42, WEST],
    ['barn', 42, 42, SOUTH],
    ['shop', -21, -12, NORTH],
    ['workshop', -38, -11, NORTH],
    ['largeHouse', -24, -30, NORTH],
    ['smallHouse', -43, -27, NORTH],
    ['warehouse', -36, -45, NORTH],
    ['smallHouse', -3, -35, EAST],
    ['largeHouse', 23, -15, WEST],
    ['smallHouse', 40, -14, NORTH],
    ['apartments', 25, -33, WEST],
    ['smallHouse', 42, -32, WEST],
    ['kubo', 20, -47, WEST],
  ],
  // Small and close together, with many ways through.
  ulap: [
    ['chapel', -1, 29, SOUTH],
    ['shop', -20, 8, EAST],
    ['largeHouse', -36, 9, SOUTH],
    ['smallHouse', -20, 24, EAST],
    ['smallHouse', -34, 25, EAST],
    ['kubo', -46, 25, EAST],
    ['kubo', -20, 38, EAST],
    ['smallHouse', -34, 41, SOUTH],
    ['smallHouse', -4, 44, EAST],
    ['clinic', 21, 7, SOUTH],
    ['smallHouse', 36, 8, SOUTH],
    ['workshop', 21, 22, WEST],
    ['smallHouse', 34, 24, WEST],
    ['kubo', 46, 24, WEST],
    ['smallHouse', 20, 38, WEST],
    ['largeHouse', 37, 40, SOUTH],
    ['shop', 21, -12, NORTH],
    ['smallHouse', 36, -13, NORTH],
    ['kubo', 47, -13, NORTH],
    ['smallHouse', 20, -28, WEST],
    ['kubo', 33, -28, NORTH],
    ['smallHouse', 45, -29, NORTH],
    ['kubo', 19, -42, WEST],
    ['barn', 37, -42, NORTH],
    ['workshop', -20, -12, NORTH],
    ['smallHouse', -35, -13, NORTH],
    ['kubo', -47, -13, NORTH],
    ['smallHouse', -20, -28, NORTH],
    ['kubo', -33, -28, NORTH],
    ['smallHouse', -3, -34, EAST],
    ['largeHouse', -26, -43, NORTH],
    ['kubo', -45, -40, EAST],
  ],
  // Few buildings, large and far apart. The rest is fields.
  hiraya: [
    ['chapel', -2, 30, SOUTH],
    ['barn', -26, 10, SOUTH],
    ['smallHouse', -46, 10, SOUTH],
    ['barn', -34, 34, EAST],
    ['kubo', -16, 44, SOUTH],
    ['kubo', -50, 27, EAST],
    ['smallHouse', -47, 44, SOUTH],
    ['kubo', 51, -46, NORTH],
    ['warehouse', 30, 11, SOUTH],
    ['kubo', 48, 12, WEST],
    ['smallHouse', 22, 32, WEST],
    ['barn', 42, 36, WEST],
    ['shop', 21, -12, NORTH],
    ['clinic', 38, -11, NORTH],
    ['largeHouse', 24, -32, WEST],
    ['kubo', 46, -30, NORTH],
    ['barn', 36, -46, NORTH],
    ['workshop', -21, -11, NORTH],
    ['largeHouse', -40, -12, NORTH],
    ['kubo', -4, -36, EAST],
    ['barn', -26, -32, EAST],
    ['smallHouse', -46, -36, EAST],
    ['kubo', -18, -46, NORTH],
  ],
  // Rows of small homes above the harbour.
  tanglaw: [
    ['chapel', -1, 28, SOUTH],
    ['shop', -20, 8, EAST],
    ['smallHouse', -34, 8, SOUTH],
    ['smallHouse', -48, 8, SOUTH],
    ['largeHouse', -23, 25, SOUTH],
    ['kubo', -38, 25, SOUTH],
    ['kubo', -49, 25, SOUTH],
    ['kubo', -16, 39, SOUTH],
    ['smallHouse', -30, 38, SOUTH],
    ['kubo', -44, 38, SOUTH],
    ['workshop', 21, 7, SOUTH],
    ['clinic', 37, 7, SOUTH],
    ['smallHouse', 21, 24, WEST],
    ['largeHouse', 38, 24, SOUTH],
    ['kubo', 20, 38, WEST],
    ['smallHouse', 34, 38, SOUTH],
    ['kubo', 48, 38, SOUTH],
    ['warehouse', 28, -14, NORTH],
    ['kubo', 46, -12, NORTH],
    ['smallHouse', 21, -32, WEST],
    ['shop', 36, -33, NORTH],
    ['smallHouse', 50, -30, WEST],
    ['shop', -20, -12, NORTH],
    ['workshop', -36, -11, NORTH],
    ['smallHouse', -50, -13, NORTH],
    ['smallHouse', -20, -29, NORTH],
    ['kubo', -34, -26, NORTH],
    ['warehouse', -42, -38, NORTH],
    ['kubo', -3, -34, EAST],
  ],
  // Houses in the middle, and barracks of the people who watched the volcano.
  abuhan: [
    ['chapel', -1, 28, SOUTH],
    ['shop', -20, 8, EAST],
    ['apartments', -37, 9, SOUTH],
    ['smallHouse', -20, 25, EAST],
    ['largeHouse', -36, 26, SOUTH],
    ['kubo', -18, 39, SOUTH],
    ['barn', -36, 41, SOUTH],
    ['clinic', 21, 7, SOUTH],
    ['smallHouse', 37, 8, SOUTH],
    ['largeHouse', 23, 25, WEST],
    ['smallHouse', 40, 26, SOUTH],
    ['kubo', 21, 41, WEST],
    ['smallHouse', 40, 41, SOUTH],
    ['workshop', 21, -11, NORTH],
    ['largeHouse', 38, -13, NORTH],
    ['smallHouse', 21, -27, WEST],
    ['kubo', 34, -28, NORTH],
    ['warehouse', 32, -41, NORTH],
    ['shop', -21, -12, NORTH],
    ['smallHouse', -36, -13, NORTH],
    ['kubo', -47, -13, NORTH],
    ['apartments', -26, -31, EAST],
    ['smallHouse', -43, -30, NORTH],
    ['smallHouse', -4, -35, EAST],
  ],
};

/** Buildings of the red zone, seen from the middle of a block between two streets each way. */
const BLOCKS: readonly (readonly Lot[])[] = [
  [
    ['tower', -7, 0, SOUTH],
    ['apartments', 9.5, 0, EAST],
  ],
  [
    ['warehouse', -5.5, 0, NORTH],
    ['workshop', 12, 0, EAST],
  ],
  [
    ['apartments', -8, 0, SOUTH],
    ['shop', 9, 0, EAST],
  ],
  [
    ['apartments', -9.5, 0, WEST],
    ['office', 7, 0, NORTH],
  ],
  [
    ['clinic', -9, 0, SOUTH],
    ['office', 7, 0, SOUTH],
  ],
];
/** Which of these stands in each block, from the west and row by row from the north. */
const CITY_PLAN = [
  [1, 3, 0, 2],
  [2, 0, 4, 3],
  [3, 1, 3, 0],
  [2, 0, 2, 1],
] as const;

/** Strongrooms, by row and column of their block. */
const CITY_STRONGROOMS: ReadonlyMap<string, PlanId> = new Map([
  ['0 2', 'tower'],
  ['1 2', 'office'],
  ['2 1', 'warehouse'],
]);

/** Middles of the blocks of Kalawang, by column from the west and by row from the north. */
export const CITY_BLOCKS = { x: [27, 64, 100, 136.5], z: [-166.5, -193, -219, -246] } as const;
/** Streets around a block are this far from its middle at least. */
export const CITY_BLOCK_SIZE = { width: 31, depth: 20 } as const;

function city(): PlacedBuilding[] {
  return CITY_BLOCKS.z.flatMap((z, row) =>
    CITY_BLOCKS.x.flatMap((x, column) => {
      const lots = BLOCKS[CITY_PLAN[row]?.[column] ?? 0] ?? [];
      const strong = CITY_STRONGROOMS.get(`${row} ${column}`);
      return lots.map(([plan, dx, dz, front]) =>
        putUp(plan, { x: x + dx, z: z + dz }, front, plan === strong),
      );
    }),
  );
}

function around(id: StartTownId): PlacedBuilding[] {
  const { x, z } = TOWN_SITES[id];
  return LOTS[id].map(([plan, dx, dz, front]) => putUp(plan, { x: x + dx, z: z + dz }, front));
}

export const TOWN_BUILDINGS: Readonly<Record<TownId, readonly PlacedBuilding[]>> = {
  dalisay: around('dalisay'),
  habagat: around('habagat'),
  ulap: around('ulap'),
  hiraya: around('hiraya'),
  tanglaw: around('tanglaw'),
  abuhan: around('abuhan'),
  kalawang: city(),
};

/** Corners where a wreck blocks half of the street. */
export const CITY_CORNERS: readonly Point[] = CITY_STREETS.x.flatMap((x) =>
  CITY_STREETS.z.map((z) => ({ x, z })),
);
