import { BUNKER_STRUCTURES } from './bunker.js';

/**
 * San Dalisay, a fictional rural town. Units are metres, the plaza is the origin, +x is east and
 * +z is north. Client and server build from this same data, so what a player sees is exactly what
 * the server collides against. shared/test/world.test.ts checks that nothing overlaps.
 */
export const TOWN_NAME = 'San Dalisay';
export const WORLD_HALF_SIZE = 120;

export type StructureKind =
  | 'church'
  | 'municipalHall'
  | 'market'
  | 'sariSari'
  | 'house'
  | 'bahayKubo'
  | 'school'
  | 'clinic'
  | 'garage'
  | 'safehouseWall'
  | 'stash'
  | 'generator'
  | 'jeepney'
  | 'car'
  | 'tricycle'
  | 'truck'
  | 'wall'
  | 'crate'
  | 'bunkerWall'
  | 'earth'
  | 'tree';

/** An axis-aligned box standing on the ground. x and z are its centre. */
export interface Structure {
  readonly kind: StructureKind;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** Height of its top above the ground. */
  readonly height: number;
  /** Height of its underside, when it does not stand on the ground. */
  readonly base?: number;
  /** Stops whoever walks, but neither sight nor bullets. */
  readonly seeThrough?: boolean;
  /** The other way round: earth to walk on, which only has to stop what flies into it. */
  readonly walkOver?: boolean;
}

export interface Point {
  readonly x: number;
  readonly z: number;
}

function box(
  kind: StructureKind,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
): Structure {
  return { kind, x, z, width, depth, height };
}

/* Safehouse: the barangay hall south of the plaza. It is the only building players can enter. */

export const SAFEHOUSE = { x: 0, z: -17, width: 12, depth: 10, height: 3.2 } as const;
const WALL = 0.4;
const OPENING = 2.4;

/** Gaps in the safehouse walls. Players can board them up; zombies have to break through. */
export const BARRICADE_IDS = ['front', 'back', 'side'] as const;
export type BarricadeId = (typeof BARRICADE_IDS)[number];

export const BARRICADES: Readonly<Record<BarricadeId, Structure & { readonly name: string }>> = {
  front: { ...box('safehouseWall', 0, -12, OPENING, WALL, 2.2), name: 'front door' },
  back: { ...box('safehouseWall', 3.5, -22, OPENING, WALL, 2.2), name: 'back door' },
  side: { ...box('safehouseWall', -6, -17, WALL, OPENING, 2.2), name: 'broken wall' },
};

const SAFEHOUSE_WALLS: readonly Structure[] = [
  // North wall, either side of the front door.
  box('safehouseWall', -3.7, -12, 5, WALL, SAFEHOUSE.height),
  box('safehouseWall', 3.7, -12, 5, WALL, SAFEHOUSE.height),
  // South wall, either side of the back door.
  box('safehouseWall', -1.95, -22, 8.5, WALL, SAFEHOUSE.height),
  box('safehouseWall', 5.45, -22, 1.5, WALL, SAFEHOUSE.height),
  // West wall, either side of the hole.
  box('safehouseWall', -6, -14, WALL, 3.6, SAFEHOUSE.height),
  box('safehouseWall', -6, -20, WALL, 3.6, SAFEHOUSE.height),
  // East wall.
  box('safehouseWall', 6, -17, WALL, 9.6, SAFEHOUSE.height),
];

/** Shared storage inside the safehouse. */
export const STASH: Structure = box('stash', -4.4, -20.8, 1.8, 0.8, 0.9);

export const GENERATOR: Structure = box('generator', 0, 6, 2.4, 1.6, 1.5);

const TREES: readonly Point[] = [
  { x: -18, z: 26 },
  { x: -40, z: 44 },
  { x: -50, z: 50 },
  { x: -53, z: 22 },
  { x: -40, z: -10 },
  { x: -53, z: -12 },
  { x: -20, z: -28 },
  { x: -22, z: -52 },
  { x: -44, z: -53 },
  { x: -52, z: -44 },
  { x: -4, z: -34 },
  { x: -3, z: -53 },
  { x: 14, z: -52 },
  { x: 16, z: -40 },
  { x: 13, z: -22 },
  { x: 24, z: -46 },
  { x: 34, z: -46 },
  { x: 47, z: -44 },
  { x: 54, z: -28 },
  { x: 54, z: 8 },
  { x: 46, z: 20 },
  { x: 38, z: 25 },
  { x: 36, z: 46 },
  { x: 23, z: 47 },
  { x: 10, z: 54 },
  { x: -11, z: 53 },
  { x: -20, z: 48 },
  { x: -14, z: 31 },
  { x: 20, z: 22 },
  { x: -20, z: -9 },
];

export const STRUCTURES: readonly Structure[] = [
  GENERATOR,
  STASH,
  ...SAFEHOUSE_WALLS,
  box('church', 0, 36, 16, 24, 9),
  box('municipalHall', -30, 8, 14, 18, 8),
  box('market', 30, 10, 18, 14, 5),
  box('school', 32, -30, 26, 10, 5),
  box('clinic', -30, -34, 9, 7, 4),
  box('garage', 30, -10, 10, 7, 4.5),
  box('sariSari', -16, -14, 5, 4, 3),
  box('sariSari', 15, -12, 5, 4, 3),
  box('house', -28, -20, 9, 8, 4),
  box('house', -44, -22, 8, 9, 4),
  box('house', -46, 14, 8, 8, 4),
  box('house', -46, 31, 8, 8, 4),
  box('house', 26, 34, 10, 8, 4),
  box('house', -28, 36, 9, 9, 4),
  box('house', 50, -14, 8, 8, 4),
  box('bahayKubo', -18, -40, 6, 6, 3.6),
  box('bahayKubo', 4, -44, 6, 6, 3.6),
  box('bahayKubo', -34, -45, 6, 6, 3.6),
  box('bahayKubo', 46, 30, 6, 6, 3.6),
  box('jeepney', 9, 2, 2.2, 6, 2.4),
  box('jeepney', -14, 20, 6, 2.2, 2.4),
  box('truck', -44, -4, 7, 2.6, 2.9),
  box('car', -10, -29, 2, 4.2, 1.5),
  box('car', 38, -4, 4.2, 2, 1.5),
  box('car', 14, 40, 2, 4.2, 1.5),
  box('tricycle', 21, -6, 2, 2.4, 1.7),
  box('tricycle', -34, -8, 2.4, 2, 1.7),
  box('wall', -7, 21.5, 6, 0.5, 1.5),
  box('wall', 7, 21.5, 6, 0.5, 1.5),
  // Low enough to jump on, and small enough that zombies can still reach whoever does.
  box('crate', -4, 9.5, 1, 1, 0.8),
  box('crate', -5.2, 9.7, 1, 1, 0.8),
  box('crate', 4.5, -8.8, 1, 1, 0.8),
  box('crate', 19.5, 16, 1, 1, 0.8),
  box('crate', -21.5, 3, 1, 1, 0.8),
  box('crate', 23.5, -13, 1, 1, 0.8),
  ...BUNKER_STRUCTURES,
  ...TREES.map(({ x, z }) => box('tree', x, z, 0.6, 0.6, 7)),
];

/** Inside the safehouse. */
export const PLAYER_SPAWNS: readonly Point[] = [
  { x: -3, z: -15 },
  { x: -1, z: -15 },
  { x: 1, z: -15 },
  { x: 3, z: -15 },
  { x: -3, z: -18 },
  { x: -1, z: -18 },
  { x: 1, z: -18 },
  { x: 3, z: -18 },
];

/** Zombies walk in from the roads and rice fields at the edge of town. */
export const ZOMBIE_SPAWNS: readonly Point[] = [
  { x: 0, z: -57 },
  { x: -28, z: -56 },
  { x: 25, z: -56 },
  { x: 56, z: -40 },
  { x: 56, z: -4 },
  { x: 56, z: 45 },
  { x: 16, z: 57 },
  { x: -26, z: 55 },
  { x: -56, z: 40 },
  { x: -56, z: -4 },
  { x: -56, z: -35 },
];

/** Supplies are found where they make sense; see LOOT_AREAS in constants/items.ts. */
export type LootArea =
  'market' | 'clinic' | 'garage' | 'school' | 'home' | 'farm' | 'church' | 'plaza';

export interface ItemSpawn extends Point {
  readonly area: LootArea;
}

function area(name: LootArea, points: readonly (readonly [number, number])[]): ItemSpawn[] {
  return points.map(([x, z]) => ({ x, z, area: name }));
}

export const ITEM_SPAWNS: readonly ItemSpawn[] = [
  ...area('market', [
    [18, 6],
    [18, 12],
    [42, 5],
    [42, 14],
    [28, 19],
    [34, 1],
    [23.5, 19.5],
    [39.5, 19],
    [41, 10],
  ]),
  ...area('clinic', [
    [-30, -28],
    [-23, -34],
    [-37, -34],
    [-34, -28.5],
    [-26, -39.5],
    [-32, -39.5],
  ]),
  ...area('garage', [
    [22, -10],
    [37, -11],
    [30, -16],
    [27, -4],
    [37, -7],
    [25.5, -15.5],
  ]),
  ...area('school', [
    [32, -22],
    [48, -31],
    [16, -31],
    [30, -38],
    [42, -38],
    [24, -22.5],
    [40, -22.5],
    [24, -37.5],
    [48, -26],
  ]),
  ...area('home', [
    [-21, -21],
    [-37, -20],
    [-28, -14],
    [-51, -24],
    [19, 34],
    [33, 36],
    [-21, 37],
    [-29, 43],
    [-39, 12],
    [-47, 21],
    [-39, 32],
    [50, -7],
    [43, -15],
    [27, 28],
    [-46, 8.5],
    [-44, -28.5],
    [50, -20],
  ]),
  ...area('farm', [
    [-18, -46],
    [4, -38],
    [10, -45],
    [-28, -47],
    [-42, -42],
    [46, 36],
    [52, 27],
    [41.8, 28],
    [-39, -48.5],
    [-13, -42],
  ]),
  ...area('church', [
    [10.5, 28],
    [-11, 38],
    [10.5, 47],
    [-3, 51],
    [-10.5, 30],
    [-10.5, 45],
  ]),
  ...area('plaza', [
    [-21, 12],
    [-16, -10],
    [11, -9],
    [-30, 20],
    [5, 10],
    [-12, 4],
    [-21, 7],
  ]),
];

/** Street lamps that really light the ground. Kept few, because each one costs every pixel. */
export const PLAZA_LAMPS: readonly Point[] = [
  { x: -8, z: 11 },
  { x: 8, z: -6 },
];

/** Street lamps whose bulbs glow but cast no light. */
export const STREET_LAMPS: readonly Point[] = [
  { x: -8, z: -8 },
  { x: 11.5, z: 12 },
  { x: -25, z: -7.8 },
  { x: -48, z: -7.8 },
  { x: 25, z: -0.2 },
  { x: 47, z: -0.2 },
  { x: 11, z: 33 },
  { x: 18, z: 50 },
  { x: -13.4, z: -33 },
  { x: -13.4, z: -50 },
];

/** While the generator runs, this area is lit and slows the dead. */
export const LIT_AREA = { x: 0, z: -5, radius: 20 } as const;

/** Seconds of power bought by one fuel can. */
export const FUEL_SECONDS_PER_CAN = 45;
