import type { Rectangle } from '../buildings.js';

/**
 * Where everything on the island lies, in metres from the plaza of San Dalisay. +x is east and +z is north. The coast and the
 * mountains in shape.ts leave room for what is listed here, so moving something here moves the land as well.
 */

/** The outer edge of the world, all of it sea. */
export const WORLD = { minX: -240, maxX: 640, minZ: -608, maxZ: 640 } as const;

/** Towns in which a match can begin. */
export const START_TOWN_IDS = [
  'dalisay',
  'habagat',
  'ulap',
  'hiraya',
  'tanglaw',
  'abuhan',
] as const;
export type StartTownId = (typeof START_TOWN_IDS)[number];
/** Kalawang is the red zone, where nobody would want to begin. */
export const TOWN_IDS = [...START_TOWN_IDS, 'kalawang'] as const;
export type TownId = (typeof TOWN_IDS)[number];

/** The plaza of a start town is around the middle of its site. */
export const TOWN_SITES: Readonly<Record<TownId, Rectangle>> = {
  dalisay: { x: 0, z: 0, width: 240, depth: 240 },
  habagat: { x: -36, z: 452, width: 104, depth: 104 },
  ulap: { x: 50, z: 242, width: 104, depth: 100 },
  hiraya: { x: 192, z: 382, width: 112, depth: 104 },
  tanglaw: { x: 4, z: -332, width: 112, depth: 88 },
  abuhan: { x: 436, z: -388, width: 104, depth: 96 },
  kalawang: { x: 82, z: -206, width: 144, depth: 104 },
};

/** Special places outside San Dalisay. Those of Kalawang are blocks of the city. */
export const OUTSIDE_IDS = [
  'lighthouse',
  'pier',
  'radio',
  'mill',
  'dam',
  'airfield',
  'navalBase',
  'gate',
  'refinery',
  'fishPort',
  'jungleCamp',
  'volcano',
  'ferry',
] as const;
export type OutsideId = (typeof OUTSIDE_IDS)[number];

export const OUTSIDE_SITES: Readonly<Record<OutsideId, Rectangle>> = {
  lighthouse: { x: 278, z: 528, width: 24, depth: 20 },
  pier: { x: -76, z: 338, width: 30, depth: 22 },
  radio: { x: 130, z: 268, width: 26, depth: 22 },
  mill: { x: 180, z: 282, width: 30, depth: 22 },
  dam: { x: 104, z: 166, width: 34, depth: 22 },
  airfield: { x: 172, z: 110, width: 64, depth: 38 },
  navalBase: { x: -162, z: 66, width: 46, depth: 40 },
  gate: { x: 28, z: -130, width: 26, depth: 14 },
  refinery: { x: 130, z: -306, width: 48, depth: 32 },
  fishPort: { x: 92, z: -364, width: 34, depth: 22 },
  jungleCamp: { x: 284, z: -320, width: 30, depth: 24 },
  volcano: { x: 530, z: -406, width: 28, depth: 20 },
  ferry: { x: 572, z: -520, width: 32, depth: 24 },
};

/** The wall across the island. Its gaps are the only ways between north and south. */
export const BULWARK = {
  z: -141,
  thickness: 2,
  height: 5,
  /** Middle and width of each gap. The first is on the main road. */
  gaps: [
    { at: 9.5, width: 8 },
    { at: -100, width: 5 },
    { at: 130, width: 5 },
  ],
} as const;

/** The cone in the southeast. */
export const VOLCANO = { x: 540, z: -344, radius: 42 } as const;

const ROAD_WIDTH = 5;

/** Streets of a start town: one past the safehouse and one across the plaza, both to the edge of its site. */
function townStreets(id: StartTownId): Rectangle[] {
  const { x, z, width, depth } = TOWN_SITES[id];
  return [
    { x: x + 9.5, z, width: ROAD_WIDTH, depth },
    { x, z: z - 2, width, depth: ROAD_WIDTH },
  ];
}

/** A road along an axis, long enough at its ends to meet another one squarely. */
function road(fromX: number, fromZ: number, toX: number, toZ: number): Rectangle {
  return {
    x: (fromX + toX) / 2,
    z: (fromZ + toZ) / 2,
    width: Math.abs(toX - fromX) + ROAD_WIDTH,
    depth: Math.abs(toZ - fromZ) + ROAD_WIDTH,
  };
}

export const CITY_STREETS = { x: [46, 82, 118], z: [-180, -206, -232] } as const;

/** Everything outside the streets of San Dalisay, which are in world.ts. */
export const ISLAND_ROADS: readonly Rectangle[] = [
  ...START_TOWN_IDS.filter((id) => id !== 'dalisay').flatMap(townStreets),
  ...CITY_STREETS.x.map((x) => road(x, -152, x, -256)),
  ...CITY_STREETS.z.map((z) => road(12, z, 152, z)),
  // The north: around the highlands
  road(16, 450, 201.5, 450),
  road(201.5, 434, 201.5, 450),
  road(-26.5, 400, -26.5, 136),
  road(-26.5, 240, 0, 240),
  road(102, 240, 201.5, 240),
  road(201.5, 330, 201.5, 136),
  road(59.5, 192, 59.5, 136),
  road(-26.5, 136, 201.5, 136),
  road(13, 90, 13, 136),
  // To the places of the north
  road(201.5, 450, 278, 450),
  road(278, 450, 278, 516),
  road(-26.5, 338, -60, 338),
  road(130, 240, 130, 256),
  road(196, 266, 201.5, 266),
  road(104, 136, 104, 153),
  road(-88, -5, -162, -5),
  road(-162, -5, -162, 44),
  // Through the Bulwark into the red zone, and on to the south coast
  road(9.5, -90, 9.5, -152),
  road(9.5, -152, 118, -152),
  road(82, -256, 82, -284),
  road(13.5, -284, 170, -284),
  road(13.5, -284, 13.5, -290),
  road(60, -334, 92, -334),
  road(92, -334, 92, -352),
  // Along the peninsula
  road(170, -284, 170, -302),
  road(170, -302, 350, -302),
  road(350, -302, 350, -390),
  road(350, -390, 384, -390),
  road(488, -390, 530, -390),
  road(500, -390, 500, -440),
  road(500, -440, 572, -440),
  road(572, -440, 572, -507),
];
