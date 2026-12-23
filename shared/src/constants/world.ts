import type { Rectangle } from './buildings.js';
import { BUNKER_STRUCTURES } from './bunker.js';
import { PLACE_IDS, PLACE_SPOTS, PLACE_STRUCTURES, WATER_SOURCES, type PlaceId } from './places.js';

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
  | 'sariSari'
  | 'house'
  | 'bahayKubo'
  | 'clinic'
  | 'garage'
  | 'safehouseWall'
  | 'stash'
  | 'craftingTable'
  | 'generator'
  | 'jeepney'
  | 'car'
  | 'tricycle'
  | 'truck'
  | 'wall'
  | 'crate'
  | 'bunkerWall'
  | 'earth'
  | 'buildingWall'
  | 'fence'
  | 'shelf'
  | 'counter'
  | 'desk'
  | 'bed'
  | 'faucet'
  | 'fountain'
  | 'pump'
  | 'water'
  | 'waterTower'
  | 'mast'
  | 'tent'
  | 'fillingStation'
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

/* Safehouse: the barangay hall south of the plaza, and the only building that can be boarded up. */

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
/** Where things are made, inside the safehouse opposite the broken wall. */
export const TABLE: Structure = box('craftingTable', 5.3, -17, 0.9, 2, 0.9);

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
  // Outside the present town, thickest along the roads.
  { x: 8, z: 70 },
  { x: 22, z: 68 },
  { x: 7, z: 80 },
  { x: -84, z: 60 },
  { x: -85, z: 71 },
  { x: -70, z: 57 },
  { x: -68, z: 71 },
  { x: -58, z: 74 },
  { x: -45, z: 74 },
  { x: -30, z: 72 },
  { x: -17, z: 71 },
  { x: -7, z: 72 },
  { x: 34, z: 64 },
  { x: 49, z: 64 },
  { x: 59, z: 64 },
  { x: 74, z: 48 },
  { x: -85, z: -11 },
  { x: -82, z: 2 },
  { x: -69, z: -14 },
  { x: -73, z: 1 },
  { x: -69, z: -80 },
  { x: -55, z: -83 },
  { x: -68, z: -71 },
  { x: -57, z: -70 },
  { x: -71, z: -54 },
  { x: -72, z: -41 },
  { x: -69, z: -31 },
  { x: 2, z: -87 },
  { x: 18, z: -88 },
  { x: 1, z: -74 },
  { x: 16, z: -75 },
  { x: 21, z: -71 },
  { x: 34, z: -73 },
  { x: 43, z: -75 },
  { x: 58, z: -71 },
  { x: 71, z: -71 },
  { x: 72, z: -61 },
  { x: 65, z: -8 },
  { x: 64, z: 7 },
  { x: 80, z: -10 },
  { x: 79, z: 3 },
  { x: 76, z: -56 },
  { x: 93, z: -57 },
  { x: 76, z: -42 },
  { x: 89, z: -45 },
  { x: 79, z: -33 },
  { x: 92, z: -29 },
  { x: 77, z: -16 },
  { x: 76, z: 18 },
  { x: 92, z: 22 },
  { x: 76, z: 32 },
  { x: 92, z: 31 },
  { x: 91, z: 44 },
  { x: -47, z: -76 },
  { x: -110, z: 83 },
  { x: -117, z: -25 },
  { x: -22, z: -96 },
  { x: -88, z: -34 },
  { x: 42, z: 106 },
  { x: -27, z: -113 },
  { x: -9, z: 96 },
  { x: -108, z: -110 },
  { x: -117, z: -86 },
  { x: -91, z: 111 },
  { x: 105, z: -16 },
  { x: 114, z: -23 },
  { x: -54, z: -93 },
  { x: -25, z: -71 },
  { x: -117, z: -62 },
  { x: -108, z: -55 },
  { x: 38, z: 83 },
  { x: 105, z: 2 },
  { x: -86, z: 97 },
  { x: 110, z: -64 },
  { x: -11, z: -74 },
  { x: 74, z: 113 },
  { x: 85, z: 114 },
  { x: 56, z: 117 },
  { x: -74, z: 109 },
  { x: -87, z: -44 },
  { x: -109, z: 97 },
  { x: 116, z: -50 },
  { x: 92, z: -67 },
  { x: 113, z: 37 },
  { x: 104, z: 16 },
  { x: -9, z: -102 },
  { x: -17, z: -63 },
  { x: 92, z: 56 },
  { x: -99, z: -44 },
  { x: 62, z: -96 },
  { x: 111, z: -38 },
  { x: 10, z: -114 },
  { x: -109, z: 69 },
  { x: 117, z: 108 },
  { x: -1, z: 117 },
  { x: -107, z: 1 },
  { x: -92, z: -58 },
  { x: 40, z: -98 },
  { x: -66, z: 11 },
  { x: 115, z: 94 },
  { x: -66, z: 45 },
  { x: -40, z: -95 },
  { x: -73, z: -99 },
  { x: 15, z: -103 },
  { x: -34, z: 115 },
  { x: 10, z: 112 },
  { x: 66, z: 27 },
  { x: -96, z: -24 },
  { x: -106, z: -93 },
  { x: -44, z: -111 },
  { x: 91, z: -115 },
  { x: -30, z: -86 },
  { x: 111, z: 59 },
  { x: -117, z: 105 },
  { x: -18, z: 109 },
  { x: -46, z: 109 },
  { x: 53, z: -91 },
  { x: -60, z: 89 },
  { x: 101, z: -112 },
  { x: -3, z: -113 },
  { x: 43, z: 93 },
  { x: -59, z: -103 },
  { x: 56, z: 97 },
  { x: -75, z: -113 },
  { x: 5, z: -64 },
  { x: -72, z: 33 },
  { x: -47, z: 90 },
  { x: -85, z: 48 },
  { x: 111, z: -103 },
  { x: -98, z: 13 },
  { x: 57, z: -110 },
  { x: -117, z: 32 },
  { x: 63, z: -54 },
  { x: -107, z: 36 },
  { x: -99, z: 54 },
  { x: -107, z: -76 },
  { x: -78, z: -74 },
  { x: 97, z: 114 },
  { x: -96, z: -98 },
  { x: -94, z: -71 },
  { x: -117, z: -5 },
  { x: 53, z: 78 },
  { x: -70, z: 84 },
  { x: 40, z: -112 },
  { x: 22, z: -112 },
  { x: -81, z: 25 },
  { x: -93, z: -4 },
  { x: -37, z: -64 },
  { x: 115, z: -73 },
  { x: 63, z: 48 },
];

/** What stands between the present town and the places around it. */
const OUTSKIRTS: readonly Structure[] = [
  box('waterTower', -70, 90, 3, 3, 13),
  // North
  box('fillingStation', 24, 82, 9, 6, 3.6),
  box('house', -4, 80, 9, 8, 4),
  box('house', -22, 92, 8, 8, 4),
  box('house', 32, 98, 9, 8, 4),
  box('house', -42, 82, 8, 8, 4),
  box('house', 3, 104, 8, 8, 4),
  box('bahayKubo', -54, 99, 6, 6, 3.6),
  box('bahayKubo', 46, 74, 6, 6, 3.6),
  // West
  box('house', -82, 14, 8, 8, 4),
  box('house', -104, -14, 8, 9, 4),
  box('house', -78, 42, 9, 8, 4),
  box('bahayKubo', -100, 24, 6, 6, 3.6),
  box('bahayKubo', -80, -18, 6, 6, 3.6),
  box('bahayKubo', -106, 50, 6, 6, 3.6),
  box('bahayKubo', -84, -50, 6, 6, 3.6),
  // South
  box('house', 0, -102, 9, 8, 4),
  box('house', -40, -76, 8, 8, 4),
  box('house', 28, -94, 8, 8, 4),
  box('bahayKubo', -5, -82, 6, 6, 3.6),
  box('bahayKubo', 24, -78, 6, 6, 3.6),
  box('bahayKubo', -34, -100, 6, 6, 3.6),
  box('bahayKubo', 50, -82, 6, 6, 3.6),
  // East
  box('house', 108, 28, 8, 8, 4),
  box('house', 70, 12, 8, 8, 4),
  box('house', 70, -30, 8, 9, 4),
  box('bahayKubo', 106, -46, 6, 6, 3.6),
  box('bahayKubo', 66, 38, 6, 6, 3.6),
  // Left where they stopped
  box('jeepney', -73, -9.5, 6, 2.2, 2.4),
  box('jeepney', 79, 26, 2.2, 6, 2.4),
  box('truck', 44, -70.6, 7, 2.6, 2.9),
  box('car', 66, 2.4, 4.2, 2, 1.5),
  box('car', -52, 70.4, 4.2, 2, 1.5),
  box('car', -58.6, -58, 2, 4.2, 1.5),
  box('car', 88.6, -40, 2, 4.2, 1.5),
  box('car', 54, 52.6, 4.2, 2, 1.5),
  box('tricycle', 17.6, 72, 2, 2.4, 1.7),
  box('tricycle', 5.4, -70, 2, 2.4, 1.7),
];

export const STRUCTURES: readonly Structure[] = [
  GENERATOR,
  STASH,
  TABLE,
  ...SAFEHOUSE_WALLS,
  box('church', 0, 36, 16, 24, 9),
  box('municipalHall', -30, 8, 14, 18, 8),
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
  ...PLACE_STRUCTURES,
  ...WATER_SOURCES,
  ...BUNKER_STRUCTURES,
  ...OUTSKIRTS,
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
  // Further out, for players who spend the night there.
  { x: 0, z: -116 },
  { x: -50, z: -112 },
  { x: -70, z: -66 },
  { x: -48, z: -94 },
  { x: -114, z: -112 },
  { x: -114, z: -60 },
  { x: -114, z: -6 },
  { x: -92, z: 34 },
  { x: -114, z: 60 },
  { x: -114, z: 112 },
  { x: -64, z: 112 },
  { x: -58, z: 62 },
  { x: -10, z: 114 },
  { x: 48, z: 112 },
  { x: 52, z: 84 },
  { x: 116, z: 114 },
  { x: 116, z: 54 },
  { x: 84, z: 40 },
  { x: 114, z: 6 },
  { x: 114, z: -30 },
  { x: 114, z: -114 },
  { x: 60, z: -114 },
  { x: 62, z: -58 },
];

/** Parts of the present town. Supplies are found where they make sense; see `areas` in items.ts. */
export const TOWN_AREAS = ['clinic', 'garage', 'home', 'farm', 'church', 'plaza'] as const;
export type TownArea = (typeof TOWN_AREAS)[number];
/** The places hold their own finds, and so do the farms and houses around them. */
export type LootArea = TownArea | PlaceId | 'outskirts';

export function isTownArea(area: LootArea): area is TownArea {
  return (TOWN_AREAS as readonly string[]).includes(area);
}

export interface ItemSpawn extends Point {
  readonly area: LootArea;
}

function area(name: LootArea, points: readonly (readonly [number, number])[]): ItemSpawn[] {
  return points.map(([x, z]) => ({ x, z, area: name }));
}

export const ITEM_SPAWNS: readonly ItemSpawn[] = [
  ...PLACE_IDS.flatMap((id) => area(id, PLACE_SPOTS[id])),
  ...area('outskirts', [
    [-4, 86],
    [2.5, 80],
    [-22, 86],
    [-16, 92],
    [32, 92],
    [-42, 88],
    [-48, 82],
    [3, 98],
    [-54, 94],
    [46, 69],
    [24, 77],
    [30.5, 83],
    [-82, 8],
    [-104, -7],
    [-78, 36],
    [-94.5, 24],
    [-80, -12.8],
    [-106, 45],
    [-84, -44.5],
    [0, -96],
    [-40, -70],
    [28, -88],
    [-5, -87.5],
    [24, -84],
    [-34, -95],
    [50, -87],
    [102, 28],
    [70, 6],
    [70, -24],
    [106, -41],
    [66, 43],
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
    [-51, 14.5],
    [-51, 28],
    [-23, 31],
    [-33, -15],
    [21, 39],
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
    [0, -47.8],
  ]),
  ...area('church', [
    [10.5, 28],
    [-11, 38],
    [10.5, 47],
    [-3, 51],
    [-10.5, 30],
    [-10.5, 45],
    [12, 40],
  ]),
  ...area('plaza', [
    [-21, 12],
    [-16, -10],
    [11, -9],
    [-30, 20],
    [5, 10],
    [-12, 4],
    [-21, 7],
    [-22.5, -2],
    [-48, -6],
    [-36, -10],
    [-12, -27],
    [-15, -17],
    [12, -15],
    [40, -2],
    [-12, 18],
  ]),
];

/** The paved square in the middle of town. */
export const PLAZA: Rectangle = { x: 0, z: 4, width: 26, depth: 26 };

/** Roads run where nothing stands. */
export const ROADS: readonly Rectangle[] = [
  { x: 9.5, z: -40, width: 5, depth: 40 },
  { x: 9.5, z: -14, width: 5, depth: 14 },
  { x: 30, z: -2, width: 60, depth: 5 },
  { x: -30, z: -5, width: 60, depth: 5 },
  { x: 13, z: 40, width: 5, depth: 44 },
  { x: -11, z: -33, width: 4, depth: 54 },
  // To the hospital and the northern homes
  { x: 13, z: 77, width: 5, depth: 30 },
  { x: -39.5, z: 66, width: 100, depth: 5 },
  // To the base
  { x: 50, z: 57, width: 69, depth: 5 },
  // To the western farms and the bunker
  { x: -75, z: -5, width: 30, depth: 5 },
  { x: -63, z: -48, width: 5, depth: 81 },
  // To the southern farm and the lake
  { x: 9.5, z: -76, width: 5, depth: 32 },
  { x: 49, z: -66, width: 74, depth: 5 },
  // To the stores, and from there to the lake and the base
  { x: 73.5, z: -2, width: 27, depth: 5 },
  { x: 84, z: -34, width: 5, depth: 59 },
  { x: 84, z: 27.5, width: 5, depth: 54 },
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
