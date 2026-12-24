import type { Rectangle } from './buildings.js';
import { BUNKER_STRUCTURES } from './bunker.js';
import type { ContainerKind } from './furniture.js';
import { HEARTS } from './heart.js';
import { COUNTRY_SPAWNS, LONE_HOMES, SCENERY } from './island/countryside.js';
import {
  ISLAND_ROADS,
  OUTSIDE_IDS,
  START_TOWN_IDS,
  TOWN_IDS,
  TOWN_SITES,
  WORLD,
  type TownId,
} from './island/layout.js';
import { OUTSIDE_BUILDINGS, OUTSIDE_STRUCTURES } from './island/outside.js';
import { PLANS, type PlacedBuilding } from './island/plans.js';
import { SHAPE_STRUCTURES } from './island/shape.js';
import { TOWN_BUILDINGS } from './island/towns.js';
import { plant } from './island/planted.js';
import { layYards, type Yard } from './island/yards.js';
import {
  BUILDINGS,
  PLACE_IDS,
  PLACE_SPOTS,
  PLACE_STRUCTURES,
  placeAt,
  WATER_SOURCES,
  type PlaceId,
} from './places.js';
import { parkedAt, VEHICLE_KINDS } from './vehicles.js';

/**
 * Everything that stands on the island. Units are metres, the plaza of San Dalisay is the origin, +x is east and
 * +z is north. Client and server build from this same data, so what a player sees is exactly what
 * the server collides against. shared/test/world.test.ts checks that nothing overlaps.
 */

/** Half the width of San Dalisay with its farms. The rest of this file is about that town; the others are in island/. */
export const TOWN_HALF_SIZE = 120;

export type StructureKind =
  | 'church'
  | 'municipalHall'
  | 'sariSari'
  | 'safehouseWall'
  | 'stash'
  | 'craftingTable'
  | 'generator'
  | 'jeepney'
  | 'car'
  | 'tricycle'
  | 'truck'
  | 'wall'
  | ContainerKind
  | 'bunkerWall'
  | 'earth'
  | 'buildingWall'
  | 'fence'
  /** Around the yards of homes. */
  | 'bambooFence'
  | 'boardFence'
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
  | 'tree'
  /** What is left of a tree that was felled. Only the dead have to go around it. */
  | 'stump'
  /** Sheet metal and parts, to be carried away once a day; see gathering.ts. */
  | 'scrapHeap'
  // Outside San Dalisay
  | 'sea'
  | 'mountain'
  | 'bulwark'
  | 'planWall'
  /** The wall below a window that one can climb through. */
  | 'sill'
  | 'door'
  | 'window'
  | 'silo'
  | 'lighthouse'
  | 'boat'
  | 'plane'
  | 'tank'
  | 'rock'
  | 'roof'
  // Built by players
  | 'builtWall'
  | 'builtRoof'
  | 'barricade';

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
  /** The door or window this is, when it can open or break; see openings.ts. */
  readonly opening?: string;
  /** The roof this is, when people can stand on it; see roofs.ts. */
  readonly roof?: string;
  /** The tree this is. It can be felled; see gathering.ts. */
  readonly tree?: string;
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

/* The heart of San Dalisay, where a match begins unless the host chooses another town. */

export const {
  safehouse: SAFEHOUSE,
  barricades: BARRICADES,
  stash: STASH,
  table: TABLE,
  generator: GENERATOR,
  playerSpawns: PLAYER_SPAWNS,
  plaza: PLAZA,
  lamps: PLAZA_LAMPS,
  litArea: LIT_AREA,
} = HEARTS.dalisay;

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
  { x: 53, z: 78 },
  { x: -70, z: 84 },
  { x: 40, z: -112 },
  { x: 22, z: -112 },
  { x: -81, z: 25 },
  { x: -37, z: -64 },
  { x: 115, z: -73 },
  { x: 63, z: 48 },
];

/** What stands between the present town and the places around it. */
const OUTSKIRTS: readonly Structure[] = [
  box('waterTower', -70, 90, 3, 3, 13),
  // North
  box('fillingStation', 24, 82, 9, 6, 3.6),
  // West
  // South
  // East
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

/** The countryside is divided into squares of this many metres. */
const COUNTRY_SIZE = 110;
/** San Dalisay ends this far from its plaza; then come its farms. */
export const TOWN_CORE = 60;

/** A building that comes from a plan, and the part of the island it belongs to. */
export interface SitedBuilding {
  readonly building: PlacedBuilding;
  readonly region: RegionId;
}

function* sited(): Generator<SitedBuilding> {
  for (const town of TOWN_IDS) {
    for (const building of TOWN_BUILDINGS[town]) {
      const { x, z } = building;
      const isFarm = town === 'dalisay' && Math.max(Math.abs(x), Math.abs(z)) > TOWN_CORE;
      yield { building, region: placeAt(building) ?? (isFarm ? 'outskirts' : town) };
    }
  }
  for (const id of OUTSIDE_IDS) {
    for (const building of OUTSIDE_BUILDINGS[id]) yield { building, region: id };
  }
  for (const building of LONE_HOMES) {
    const column = Math.floor((building.x - WORLD.minX) / COUNTRY_SIZE);
    const row = Math.floor((building.z - WORLD.minZ) / COUNTRY_SIZE);
    yield { building, region: `country${row * 10 + column}` };
  }
}

export const SITED_BUILDINGS: readonly SitedBuilding[] = [...sited()];
export const PLAN_BUILDINGS: readonly PlacedBuilding[] = SITED_BUILDINGS.map(
  ({ building }) => building,
);

/** Everything but the yards, which take whatever room is left. */
const BUILT: readonly Structure[] = [
  ...SHAPE_STRUCTURES,
  ...START_TOWN_IDS.flatMap((id) => HEARTS[id].structures),
  ...PLAN_BUILDINGS.flatMap(({ structures }) => structures),
  box('church', 0, 36, 16, 24, 9),
  box('municipalHall', -30, 8, 14, 18, 8),
  box('sariSari', -16, -14, 5, 4, 3),
  box('sariSari', 15, -12, 5, 4, 3),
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
  // Far enough from the hall that a tricycle can turn round in between.
  box('crate', 4.5, -7.4, 1, 1, 0.8),
  box('crate', 19.5, 16, 1, 1, 0.8),
  box('crate', -21.5, 3, 1, 1, 0.8),
  box('crate', 23.5, -13, 1, 1, 0.8),
  ...PLACE_STRUCTURES,
  ...WATER_SOURCES,
  ...BUNKER_STRUCTURES,
  ...OUTSKIRTS,
  ...OUTSIDE_STRUCTURES,
  ...SCENERY,
  ...TREES.map(({ x, z }) => box('tree', x, z, 0.6, 0.6, 7)),
];

/** Zombies walk in from the roads and rice fields at the edge of town. */
const DALISAY_SPAWNS: readonly Point[] = [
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

/** Around the other towns, from the middle. Between buildings, at the edges of the site and on its streets. */
const TOWN_EDGE: readonly (readonly [number, number])[] = [
  [9.5, 1],
  [9.5, -1],
  [1, 0],
  [-1, 0],
];

/** Where the horde comes from, all over the island. */
export const ZOMBIE_SPAWNS: readonly Point[] = [
  ...DALISAY_SPAWNS,
  ...COUNTRY_SPAWNS,
  ...TOWN_IDS.filter((id) => id !== 'dalisay').flatMap((id) => {
    const { x, z, width, depth } = TOWN_SITES[id];
    return TOWN_EDGE.map(([dx, dz]) =>
      Math.abs(dz) === 1
        ? { x: x + (id === 'kalawang' ? 0 : dx), z: z + dz * (depth / 2 - 1) }
        : { x: x + dx * (width / 2 - 2), z: z + (id === 'kalawang' ? 0 : -2) },
    );
  }),
];

/** Parts of the present town. Supplies are found where they make sense; see `areas` in items.ts. */
export const TOWN_AREAS = ['clinic', 'garage', 'home', 'farm', 'church', 'plaza'] as const;
export type TownArea = (typeof TOWN_AREAS)[number];
/** The places hold their own finds, and so do the farms and houses around them. */
export type LootArea = TownArea | PlaceId | 'outskirts';

export function isTownArea(area: LootArea): area is TownArea {
  return (TOWN_AREAS as readonly string[]).includes(area);
}

/** Parts of the island that get their finds and residents together, as soon as someone comes near. */
export type RegionId = TownId | PlaceId | 'outskirts' | `country${number}`;

export interface ItemSpawn extends Point {
  readonly area: LootArea;
  readonly region: RegionId;
}

/** Spots of San Dalisay. */
function area(name: LootArea, points: readonly (readonly [number, number])[]): ItemSpawn[] {
  const region = isTownArea(name) ? 'dalisay' : name;
  return points.map(([x, z]) => ({ x, z, area: name, region }));
}

/** Searching a town should not take longer because it has more rooms. */
const SPOTS_IN_TOWN = 4;
const SPOTS_OUTSIDE = 2;
function* buildingSpots(): Generator<ItemSpawn> {
  for (const { building, region } of SITED_BUILDINGS) {
    // Those of the special places are in PLACE_SPOTS.
    if ((PLACE_IDS as readonly string[]).includes(region)) continue;
    const inTown = (TOWN_IDS as readonly string[]).includes(region);
    const { plan, spots } = building;
    for (const spot of spots.slice(0, inTown ? SPOTS_IN_TOWN : SPOTS_OUTSIDE)) {
      yield { ...spot, area: inTown ? PLANS[plan].area : 'outskirts', region };
    }
  }
}

export const ITEM_SPAWNS: readonly ItemSpawn[] = [
  ...PLACE_IDS.flatMap((id) => area(id, PLACE_SPOTS[id])),
  ...buildingSpots(),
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

/** Roads run where nothing stands. */
export const ROADS: readonly Rectangle[] = [
  // San Dalisay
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
  ...ISLAND_ROADS,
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

/** Seconds of power bought by one fuel can. */
export const FUEL_SECONDS_PER_CAN = 45;

export const YARDS: readonly Yard[] = layYards(PLAN_BUILDINGS, BUILT, ROADS, [
  ...ZOMBIE_SPAWNS,
  ...ITEM_SPAWNS,
  ...START_TOWN_IDS.flatMap((id) => VEHICLE_KINDS.map((kind) => parkedAt(kind, id))),
]);

const WITH_YARDS: readonly Structure[] = [...BUILT, ...YARDS.flatMap(({ fences }) => fences)];

const PLANTED: readonly Structure[] = plant({
  structures: WITH_YARDS,
  yards: YARDS,
  roads: ROADS,
  openings: PLAN_BUILDINGS.flatMap(({ openings }) => openings),
  buildings: [...PLAN_BUILDINGS, ...BUILDINGS, ...START_TOWN_IDS.map((id) => HEARTS[id].safehouse)],
  points: [...ZOMBIE_SPAWNS, ...ITEM_SPAWNS, ...START_TOWN_IDS.flatMap((id) => HEARTS[id].lamps)],
  parked: START_TOWN_IDS.flatMap((id) => VEHICLE_KINDS.map((kind) => parkedAt(kind, id))),
  barns: PLAN_BUILDINGS.filter(({ plan }) => plan === 'barn'),
  plazas: START_TOWN_IDS.map((id) => HEARTS[id].plaza),
  homes: Object.fromEntries(START_TOWN_IDS.map((id) => [id, HEARTS[id].safehouse])),
});

/** Trees know which one they are. */
function named(boxes: readonly Structure[]): Structure[] {
  let count = 0;
  return boxes.map((box) => (box.kind === 'tree' ? { ...box, tree: `t${count++}` } : box));
}

export const STRUCTURES: readonly Structure[] = named([...WITH_YARDS, ...PLANTED]);

const WATER: ReadonlySet<StructureKind> = new Set<StructureKind>([
  ...(['faucet', 'pump', 'fountain', 'water'] as const),
]);
/** Bottles and canteens can be filled at any of these. */
export const WATER_POINTS: readonly Structure[] = STRUCTURES.filter(({ kind }) => WATER.has(kind));
