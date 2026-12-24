import {
  furnish,
  gapsAlong,
  gapsAround,
  wallAlong,
  wallsAround,
  type Box,
  type Gaps,
  type Rectangle,
} from './buildings.js';
import { BUNKER } from './bunker.js';
import { containerBox, type ContainerKind } from './furniture.js';
import {
  OUTSIDE_IDS,
  OUTSIDE_SITES,
  START_TOWN_IDS,
  TOWN_SITES,
  type OutsideId,
} from './island/layout.js';
import { BLOCK_IDS, BLOCK_SITES, OUTSIDE_SPOTS, type BlockId } from './island/outside.js';
import type { PlannedContainer, Turn } from './island/plans.js';
import { TOWN_BUILDINGS } from './island/towns.js';
import { MATERIAL_KINDS, type ItemKind } from './items.js';
import type { Point, Structure, StructureKind } from './world.js';

/** Places of San Dalisay, which are drawn by hand below. */
export const TOWN_PLACE_IDS = ['hospital', 'school', 'market', 'stores', 'base', 'bunker'] as const;
/** Places worth a walk. Players and zombies can enter all of them. */
export const PLACE_IDS = [...TOWN_PLACE_IDS, ...OUTSIDE_IDS, ...BLOCK_IDS] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

export interface Loot {
  readonly kinds: readonly ItemKind[];
  /** How many a single player finds every day. Teams find more of the first in the list. */
  readonly count: number;
}

export interface Place extends Rectangle {
  readonly name: string;
  /** Zombies waiting there by day, before night and team size add to them. */
  readonly residents: number;
  readonly loot: readonly Loot[];
  /** Piles for crafting, the same for teams of every size. */
  readonly materials: readonly Loot[];
}

const MEDICINE = ['cure', 'bandage', 'firstAidKit', 'pills'] as const;
const FOOD = ['sardines', 'cornedBeef', 'fruitCocktail', 'mre'] as const;
const DRINKS = ['water', 'energyDrink'] as const;
const CLOTHES = ['hoodie', 'denimJacket', 'ridingJacket'] as const;
const VESTS = ['lightVest', 'policeVest', 'militaryVest'] as const;
const BACKPACKS = ['hikingBackpack', 'militaryBackpack'] as const;
const BLADES = ['knife', 'machete', 'sword'] as const;
const GUNS = ['pistol', 'shotgun', 'semiAuto', 'machineGun', 'sniper'] as const;
const AMMUNITION = [
  'pistolAmmo',
  'shotgunAmmo',
  'semiAutoAmmo',
  'machineGunAmmo',
  'sniperAmmo',
] as const;
const ALL_BUT_GUNS = [
  ...MEDICINE,
  ...FOOD,
  ...DRINKS,
  ...CLOTHES,
  ...BACKPACKS,
  ...BLADES,
  'battery',
] as const;

/** What is worth a long way: found nowhere near a safehouse. */
const RARE = [
  'sword',
  'militaryBackpack',
  'militaryVest',
  'sniper',
  'machineGun',
  // In the first days too it was worth the way.
  'pistol',
  'hikingBackpack',
] as const;

function cityBlock(id: BlockId, name: string): Place {
  return {
    name,
    ...BLOCK_SITES[id],
    residents: 4,
    loot: [
      { kinds: [...GUNS, ...VESTS], count: 2 },
      { kinds: MEDICINE, count: 2 },
      { kinds: ALL_BUT_GUNS, count: 1 },
    ],
    materials: [],
  };
}

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  hospital: {
    name: 'San Dalisay Hospital',
    ...{ x: -88, z: 84, width: 28, depth: 20 },
    residents: 2,
    loot: [
      { kinds: MEDICINE, count: 3 },
      { kinds: [...FOOD, ...DRINKS], count: 1 },
    ],
    materials: [
      { kinds: ['cloth'], count: 1 },
      { kinds: ['tape'], count: 1 },
    ],
  },
  school: {
    name: 'San Dalisay Elementary School',
    ...{ x: 32, z: -30, width: 26, depth: 10 },
    residents: 2,
    loot: [
      { kinds: BACKPACKS, count: 1 },
      { kinds: [...CLOTHES, 'battery'], count: 2 },
    ],
    materials: [
      { kinds: ['cloth'], count: 1 },
      { kinds: ['tape'], count: 1 },
    ],
  },
  market: {
    name: 'Public Market',
    ...{ x: 30, z: 10, width: 18, depth: 14 },
    residents: 1,
    loot: [{ kinds: [...FOOD, ...DRINKS, ...CLOTHES], count: 2 }],
    materials: [
      { kinds: ['cloth'], count: 1 },
      { kinds: ['nails'], count: 1 },
    ],
  },
  stores: {
    name: 'Highway Stores',
    ...{ x: 96, z: -6, width: 9, depth: 27 },
    residents: 2,
    loot: [{ kinds: ALL_BUT_GUNS, count: 4 }],
    materials: [{ kinds: MATERIAL_KINDS, count: 2 }],
  },
  base: {
    name: 'Camp Dalisay',
    ...{ x: 86, z: 84, width: 48, depth: 44 },
    residents: 3,
    loot: [
      { kinds: [...GUNS, ...VESTS], count: 2 },
      { kinds: AMMUNITION, count: 2 },
      { kinds: ['canteen'], count: 1 },
    ],
    materials: [{ kinds: ['gunpowder'], count: 2 }],
  },
  bunker: {
    name: 'The Bunker',
    ...{ x: BUNKER.x, z: BUNKER.z, width: BUNKER.width, depth: BUNKER.depth },
    residents: 4,
    loot: [
      { kinds: [...ALL_BUT_GUNS, ...VESTS, ...GUNS], count: 4 },
      { kinds: ['mre'], count: 2 },
      { kinds: ['cure'], count: 1 },
      { kinds: [...GUNS, ...VESTS], count: 1 },
    ],
    materials: [{ kinds: ['gunpowder'], count: 1 }],
  },
  lighthouse: {
    name: 'Lighthouse',
    ...OUTSIDE_SITES.lighthouse,
    residents: 1,
    loot: [
      { kinds: RARE, count: 1 },
      { kinds: FOOD, count: 1 },
    ],
    materials: [],
  },
  pier: {
    name: "Smugglers' Pier",
    ...OUTSIDE_SITES.pier,
    residents: 1,
    loot: [
      { kinds: [...CLOTHES, ...DRINKS, ...BLADES], count: 2 },
      { kinds: AMMUNITION, count: 1 },
    ],
    materials: [],
  },
  radio: {
    name: 'Radio Station',
    ...OUTSIDE_SITES.radio,
    residents: 2,
    loot: [{ kinds: MEDICINE, count: 1 }],
    materials: [{ kinds: ['battery', 'tape'], count: 3 }],
  },
  mill: {
    name: 'Rice Mill',
    ...OUTSIDE_SITES.mill,
    residents: 1,
    loot: [{ kinds: FOOD, count: 3 }],
    materials: [{ kinds: ['cloth'], count: 2 }],
  },
  dam: {
    name: 'Ulap Dam',
    ...OUTSIDE_SITES.dam,
    residents: 2,
    loot: [],
    materials: [{ kinds: ['scrap', 'nails'], count: 3 }],
  },
  airfield: {
    name: 'Airfield',
    ...OUTSIDE_SITES.airfield,
    residents: 2,
    loot: [{ kinds: BACKPACKS, count: 1 }],
    materials: [
      { kinds: ['fuel'], count: 1 },
      { kinds: ['scrap'], count: 2 },
    ],
  },
  navalBase: {
    name: 'Angkla Bay Naval Base',
    ...OUTSIDE_SITES.navalBase,
    residents: 4,
    loot: [
      { kinds: [...GUNS, ...VESTS], count: 2 },
      { kinds: AMMUNITION, count: 2 },
      { kinds: ['canteen'], count: 1 },
    ],
    materials: [],
  },
  gate: {
    name: 'Bulwark Gate',
    ...OUTSIDE_SITES.gate,
    residents: 3,
    loot: [
      { kinds: AMMUNITION, count: 2 },
      { kinds: ['canteen'], count: 1 },
      { kinds: ['mre'], count: 2 },
    ],
    materials: [],
  },
  refinery: {
    name: 'Refinery',
    ...OUTSIDE_SITES.refinery,
    residents: 4,
    loot: [],
    materials: [
      { kinds: ['fuel'], count: 3 },
      { kinds: ['scrap'], count: 1 },
    ],
  },
  fishPort: {
    name: 'Fish Port',
    ...OUTSIDE_SITES.fishPort,
    residents: 2,
    loot: [{ kinds: [...FOOD, ...DRINKS], count: 3 }],
    materials: [],
  },
  jungleCamp: {
    name: 'Jungle Camp',
    ...OUTSIDE_SITES.jungleCamp,
    residents: 2,
    loot: [{ kinds: [...BLADES, ...MEDICINE], count: 2 }],
    materials: [{ kinds: ['wood'], count: 2 }],
  },
  volcano: {
    name: 'Mount Lagablab',
    ...OUTSIDE_SITES.volcano,
    residents: 3,
    loot: [{ kinds: RARE, count: 1 }],
    materials: [{ kinds: ['gunpowder'], count: 2 }],
  },
  ferry: {
    name: 'Ferry Landing',
    ...OUTSIDE_SITES.ferry,
    residents: 3,
    loot: [
      { kinds: ALL_BUT_GUNS, count: 2 },
      { kinds: [...GUNS, ...VESTS], count: 1 },
    ],
    materials: [],
  },
  cityHall: cityBlock('cityHall', 'City Hall'),
  tradeCenter: cityBlock('tradeCenter', 'Trade Center'),
  terminal: cityBlock('terminal', 'Bus Terminal'),
  cityHospital: cityBlock('cityHospital', 'City Hospital'),
};

/** Piles for crafting around the plaza. */
export const TOWN_MATERIALS: readonly Loot[] = [
  { kinds: ['cloth'], count: 1 },
  { kinds: ['tape'], count: 1 },
  { kinds: ['nails'], count: 1 },
  { kinds: ['gunpowder'], count: 1 },
];

/** In every other town than the one the match began in, on top of a can of fuel. */
export const FOREIGN_LOOT: readonly Loot[] = [
  { kinds: [...MEDICINE, ...FOOD, ...DRINKS, ...BLADES, ...CLOTHES, 'battery'], count: 8 },
];
export const FOREIGN_MATERIALS: readonly Loot[] = [
  { kinds: ['nails', 'cloth', 'tape', 'wood'], count: 4 },
];

/** In each part of the countryside. */
export const COUNTRY_LOOT: readonly Loot[] = [
  { kinds: [...BLADES, ...FOOD, ...CLOTHES, 'energyDrink', 'bandage'], count: 2 },
];
export const COUNTRY_MATERIALS: readonly Loot[] = [{ kinds: ['nails', 'scrap', 'wood'], count: 1 }];

/** Found on the farms and at the houses between the places. */
export const OUTSKIRTS_LOOT: readonly Loot[] = [
  { kinds: [...BLADES, ...FOOD, ...CLOTHES, 'energyDrink', 'bandage'], count: 6 },
];

/** With scrap and wood, so that crafting does not take what the night needs. */
export const OUTSKIRTS_MATERIALS: readonly Loot[] = [
  { kinds: ['nails'], count: 2 },
  { kinds: ['scrap'], count: 2 },
  { kinds: ['wood'], count: 2 },
];

/** The place a point lies in, if any. */
export function placeAt({ x, z }: Point): PlaceId | null {
  const inside = PLACE_IDS.find((id) => {
    const place = PLACES[id];
    return Math.abs(x - place.x) <= place.width / 2 && Math.abs(z - place.z) <= place.depth / 2;
  });
  return inside ?? null;
}

/** A building with walls all around and a roof. Furniture and inner walls are in STRUCTURES. */
export interface Building extends Rectangle {
  readonly place: (typeof TOWN_PLACE_IDS)[number];
  readonly height: number;
}

/** Middles of the three shops, wall to wall: zombies do not fit through narrow alleys. */
const SHOPS = [-15, -6, 3] as const;
const BARRACKS = { x: 100, z: 96, width: 14, depth: 10 };
const ARMORY = { x: 101, z: 73, width: 10, depth: 9 };

export const BUILDINGS: readonly Building[] = [
  { ...PLACES.hospital, place: 'hospital', height: 4.2 },
  { ...PLACES.school, place: 'school', height: 5 },
  { ...PLACES.market, place: 'market', height: 5 },
  ...SHOPS.map((z) => ({ x: 96, z, width: 9, depth: 9, place: 'stores', height: 3.8 }) as const),
  { ...BARRACKS, place: 'base', height: 3.6 },
  { ...ARMORY, place: 'base', height: 3.6 },
];

/** Doorways of the special places that are not built from a plan. */
const HOSPITAL_DOORS: Gaps = {
  south: [{ at: -84, width: 3 }],
  east: [{ at: 88 }],
  north: [{ at: -97 }],
};
const SCHOOL_DOORS: Gaps = {
  north: [{ at: 32, width: 3 }],
  west: [{ at: -27 }],
  east: [{ at: -27 }],
};
const MARKET_DOORS: Gaps = {
  west: [{ at: 10, width: 4 }],
  east: [{ at: 10, width: 4 }],
  south: [{ at: 30, width: 3 }],
  north: [{ at: 30, width: 3 }],
};
const shopDoors = (z: number): Gaps => ({ west: [{ at: z }], east: [{ at: z + 1.6 }] });
const BARRACKS_DOORS: Gaps = { west: [{ at: 96 }], south: [{ at: 101 }] };
const ARMORY_DOORS: Gaps = { west: [{ at: 73 }], north: [{ at: 101 }] };

export interface PlaceDoors {
  readonly building: string;
  readonly name: string;
  readonly place: PlaceId;
  readonly material: 'wood' | 'steel';
  readonly gaps: readonly Rectangle[];
  /** Only a code opens it. */
  readonly strong?: true;
  /** What counts as inside. */
  readonly area: Rectangle;
}

const shopAt = (z: number): Rectangle => ({ x: 96, z, width: 9, depth: 9 });

export const PLACE_DOORS: readonly PlaceDoors[] = [
  {
    ...{ building: 'hospital', name: 'hospital', place: 'hospital', material: 'wood' },
    gaps: gapsAround(PLACES.hospital, HOSPITAL_DOORS),
    area: PLACES.hospital,
  },
  {
    ...{ building: 'pharmacy', name: 'hospital pharmacy', place: 'hospital', material: 'steel' },
    strong: true,
    gaps: [
      ...gapsAlong('x', 84, [{ at: -86 }]),
      ...gapsAlong('z', -90.4, [{ at: 91 }]),
      ...gapsAlong('z', -82, [{ at: 88 }]),
    ],
    area: { x: -86.2, z: 88.9, width: 8, depth: 9.4 },
  },
  {
    ...{ building: 'school', name: 'school', place: 'school', material: 'wood' },
    gaps: gapsAround(PLACES.school, SCHOOL_DOORS),
    area: PLACES.school,
  },
  {
    ...{ building: 'market', name: 'market', place: 'market', material: 'steel' },
    gaps: gapsAround(PLACES.market, MARKET_DOORS),
    area: PLACES.market,
  },
  ...SHOPS.map((z, index): PlaceDoors => ({
    ...{ building: `store${index}`, name: 'highway store', place: 'stores', material: 'wood' },
    gaps: gapsAround(shopAt(z), shopDoors(z)),
    area: shopAt(z),
  })),
  {
    ...{ building: 'barracks', name: 'barracks', place: 'base', material: 'wood' },
    gaps: gapsAround(BARRACKS, BARRACKS_DOORS),
    area: BARRACKS,
  },
  {
    ...{ building: 'armory', name: 'armory', place: 'base', material: 'steel' },
    strong: true,
    gaps: gapsAround(ARMORY, ARMORY_DOORS),
    area: ARMORY,
  },
];

/** Containers of the special places that are not built from a plan. */
export interface PlaceContainer extends PlannedContainer {
  readonly place: PlaceId;
  /** The building it is in; see PLACE_DOORS. */
  readonly building: string;
  readonly floor?: number;
}

function inside(
  place: PlaceId,
  building: string,
  boxes: readonly (readonly [ContainerKind, number, number, Turn])[],
  floor?: number,
): PlaceContainer[] {
  return boxes.map(([kind, x, z, facing]) => {
    const container = { place, building, kind, x, z, facing };
    return floor === undefined ? container : { ...container, floor };
  });
}

/** Quarter turns: 0 looks north, 1 east, 2 south, 3 west. */
export const PLACE_CONTAINERS: readonly PlaceContainer[] = [
  ...inside('hospital', 'hospital', [
    ['drawers', -75, 78.6, 3],
    ['freezer', -80.3, 93.1, 2],
    ['medicineCabinet', -93.4, 75, 0],
  ]),
  ...inside('hospital', 'pharmacy', [
    ['medicineCabinet', -87.9, 93.2, 2],
    ['medicineCabinet', -84.1, 93.2, 2],
  ]),
  ...inside('school', 'school', [
    ['cabinet', 31.5, -31.5, 3],
    ['medicineCabinet', 32.5, -31.5, 1],
  ]),
  ...inside('market', 'market', [
    ['freezer', 23.7, 16.2, 2],
    ['freezer', 33.7, 3.8, 0],
  ]),
  ...SHOPS.flatMap((z, index) =>
    inside('stores', `store${index}`, [
      [(['weaponCase', 'freezer', 'drawers'] as const)[index] ?? 'crate', 94.2, z - 3.7, 0],
    ]),
  ),
  ...inside('base', 'barracks', [['drawers', 94.9, 100.3, 2]]),
  ...inside('base', 'armory', [
    ['weaponCase', 98.8, 69.3, 0],
    ['weaponCase', 103.2, 69.3, 0],
  ]),
  ...inside(
    'bunker',
    'bunker',
    [
      ['weaponCase', -93.3, -77.8, 2],
      ['cabinet', -84.3, -94.4, 0],
    ],
    BUNKER.floor,
  ),
];

const containersOf = (id: PlaceId): Structure[] =>
  PLACE_CONTAINERS.filter(({ place }) => place === id).map((container) =>
    containerBox(container, container.floor),
  );

function solid(kind: StructureKind, [x, z, width, depth]: Box, height: number): Structure {
  return { kind, x, z, width, depth, height };
}

const building = (height: number) => ({ kind: 'buildingWall', height }) as const;

function hospital(): Structure[] {
  const style = building(4.2);
  return [
    ...containersOf('hospital'),
    ...wallsAround(PLACES.hospital, style, HOSPITAL_DOORS),
    // Wards to the west; the lobby, the pharmacy and the kitchen to the east.
    ...wallAlong('x', 84, [-101.6, -74.4], style, [{ at: -97 }, { at: -86 }]),
    ...wallAlong('z', -92, [74.4, 83.8], style, [{ at: 79 }]),
    ...wallAlong('z', -90.4, [84.2, 93.6], style, [{ at: 91 }]),
    ...wallAlong('z', -82, [84.2, 93.6], style, [{ at: 88 }]),
    ...furnish('bed', [
      [-101.1, 75.6, 0.9, 2],
      [-101.1, 78.4, 0.9, 2],
      [-101.1, 81.2, 0.9, 2],
      [-101.1, 85.6, 0.9, 2],
      [-101.1, 88.4, 0.9, 2],
      [-101.1, 91.2, 0.9, 2],
      [-91.1, 86.4, 0.9, 2],
    ]),
    ...furnish('counter', [
      [-78.5, 80, 4, 0.8],
      [-78.7, 93.1, 1.6, 0.8],
    ]),
    ...furnish('shelf', [
      [-86, 93.2, 2.5, 0.6],
      [-75, 80.2, 0.6, 1.8],
    ]),
    ...furnish('desk', [[-78, 74.85, 1.6, 0.8]]),
  ];
}

function school(): Structure[] {
  const style = building(5);
  return [
    ...containersOf('school'),
    ...wallsAround(PLACES.school, style, SCHOOL_DOORS),
    ...wallAlong('x', -29, [19.4, 44.6], style, [{ at: 24 }, { at: 40 }]),
    ...wallAlong('z', 32, [-34.6, -29.2], style),
    ...furnish('desk', [
      [22, -33.9, 1.2, 0.8],
      [25.2, -33.9, 1.2, 0.8],
      [28.4, -33.9, 1.2, 0.8],
      [35.6, -33.9, 1.2, 0.8],
      [38.8, -33.9, 1.2, 0.8],
      [42, -33.9, 1.2, 0.8],
    ]),
  ];
}

function market(): Structure[] {
  return [
    ...containersOf('market'),
    ...wallsAround(PLACES.market, building(5), MARKET_DOORS),
    ...furnish('counter', [
      [25, 7.3, 3.4, 1],
      [35, 7.3, 3.4, 1],
      [25, 12.7, 3.4, 1],
      [35, 12.7, 3.4, 1],
    ]),
    ...furnish('shelf', [
      [25.8, 16.3, 2.4, 0.6],
      [35.8, 3.7, 2.4, 0.6],
    ]),
  ];
}

function stores(): Structure[] {
  return SHOPS.flatMap((z) => [
    ...wallsAround(shopAt(z), building(3.8), shopDoors(z)),
    ...furnish('shelf', [
      [96.9, z - 3.8, 3.2, 0.6],
      [97.4, z + 3.8, 3.2, 0.6],
      [96.4, z - 0.6, 2.4, 0.6],
    ]),
    ...furnish('counter', [[93.6, z + 3.6, 3.2, 0.9]]),
  ]);
}

function base(): Structure[] {
  return [
    ...containersOf('base'),
    ...wallsAround(
      PLACES.base,
      { kind: 'fence', height: 2.6, thickness: 0.2 },
      { south: [{ at: 80, width: 5 }], west: [{ at: 90, width: 4 }] },
    ),
    ...wallsAround(BARRACKS, building(3.6), BARRACKS_DOORS),
    ...wallsAround(ARMORY, building(3.6), ARMORY_DOORS),
    ...furnish('bed', [
      [97, 99.6, 0.9, 2],
      [100, 99.6, 0.9, 2],
      [103, 99.6, 0.9, 2],
      [105.8, 94, 0.9, 2],
    ]),
    ...furnish('shelf', [
      [101, 69.3, 2.8, 0.6],
      [105.2, 73.5, 0.6, 4],
    ]),
    solid('tent', [74, 100, 5, 4], 2.4),
    solid('tent', [83, 100, 5, 4], 2.4),
    solid('mast', [88, 86, 1.4, 1.4], 22),
    solid('truck', [70, 75, 2.6, 7], 2.9),
    solid('wall', [80, 66.5, 4, 0.8], 1.5),
    solid('wall', [67, 90, 0.8, 4], 1.5),
    solid('crate', [92, 71, 1, 1], 0.8),
    solid('crate', [92, 93.2, 1, 1], 0.8),
  ];
}

function bunker(): Structure[] {
  const { floor } = BUNKER;
  return [
    ...containersOf('bunker'),
    ...furnish(
      'shelf',
      [
        // The store room.
        [-97, -77.8, 3, 0.6],
        [-91.2, -77.8, 2.4, 0.6],
        [-94, -81.6, 4, 0.6],
        [-98.5, -82.5, 0.6, 3],
        // The hall.
        [-82.5, -77.6, 5, 0.6],
        [-81.7, -94.4, 3.4, 0.6],
      ],
      floor,
    ),
    ...furnish(
      'bed',
      [
        [-98.5, -87.4, 0.9, 2],
        [-98.5, -90.2, 0.9, 2],
        [-98.5, -93, 0.9, 2],
        [-92, -94.2, 2, 0.9],
      ],
      floor,
    ),
    ...furnish(
      'desk',
      [
        [-84, -83, 2, 0.9],
        [-84, -89, 2, 0.9],
      ],
      floor,
    ),
  ];
}

/** Bottles can be filled at any of these. The lake is made of three. */
export const WATER_SOURCES: readonly Structure[] = [
  ...furnish('faucet', [
    [-75.2, 92.4, 0.8, 1.2],
    [32, -28.55, 1.6, 0.5],
  ]),
  solid('fountain', [-8.5, -0.5, 2.4, 2.4], 0.9),
  solid('pump', [-92, 5, 0.6, 0.6], 1.3),
  ...(
    [
      [90, -88, 44, 20],
      [91, -74, 30, 8],
      [88, -103, 32, 10],
    ] as const
  ).map((box) => ({ ...solid('water', box, 3), seeThrough: true })),
  // Behind the dam
  { ...solid('water', [97, 173, 14, 6], 3), seeThrough: true },
  // On the plaza of every other town
  ...START_TOWN_IDS.filter((id) => id !== 'dalisay').map((id) =>
    solid('pump', [TOWN_SITES[id].x - 10, TOWN_SITES[id].z + 13, 0.6, 0.6], 1.3),
  ),
];

export const PLACE_STRUCTURES: readonly Structure[] = [
  ...hospital(),
  ...school(),
  ...market(),
  ...stores(),
  ...containersOf('stores'),
  ...base(),
  ...bunker(),
];

type Spots = readonly (readonly [x: number, z: number])[];

function spotsOf(points: readonly Point[]): Spots {
  return points.map(({ x, z }) => [x, z] as const);
}

/** Those of the buildings in a block of Kalawang. */
function blockSpots(id: BlockId): Spots {
  const { x, z, width, depth } = BLOCK_SITES[id];
  return spotsOf(
    TOWN_BUILDINGS.kalawang
      .filter((other) => Math.abs(other.x - x) < width / 2 && Math.abs(other.z - z) < depth / 2)
      .flatMap(({ spots }) => spots),
  );
}

/** Where supplies lie in each place. */
export const PLACE_SPOTS: Readonly<Record<PlaceId, Spots>> = {
  ...(Object.fromEntries(OUTSIDE_IDS.map((id) => [id, spotsOf(OUTSIDE_SPOTS[id])])) as Record<
    OutsideId,
    Spots
  >),
  ...(Object.fromEntries(BLOCK_IDS.map((id) => [id, blockSpots(id)])) as Record<BlockId, Spots>),
  hospital: [
    [-98, 76],
    [-98, 81],
    [-94, 82],
    [-88, 77],
    [-78.5, 78],
    [-78.5, 82],
    [-98, 88],
    [-93, 92],
    [-88, 91.5],
    [-84, 86],
    [-79, 86],
    [-79, 91],
  ],
  school: [
    [21, -31.5],
    [23.6, -31.8],
    [26.8, -31.8],
    [29.5, -31],
    [35, -31],
    [37.2, -31.8],
    [40.4, -31.8],
    [43, -31.5],
    [22, -26.8],
    [42, -26.8],
  ],
  market: [
    [22.4, 5],
    [27.5, 5],
    [32, 5.3],
    [25, 10],
    [30, 10],
    [35, 10],
    [28, 14.6],
    [32, 14.6],
    [37.6, 15],
  ],
  stores: SHOPS.flatMap((z): Spots => [
    [94.5, z - 2.4],
    [98.6, z - 2.2],
    [96.4, z + 1],
    [97.5, z + 2.4],
  ]),
  base: [
    [98, 71],
    [102, 71],
    [103.5, 75.5],
    [99, 75.5],
    [98.4, 97],
    [101.5, 97],
    [104.3, 97],
    [103, 93],
    [96, 93],
    [78.5, 100],
    [88, 82],
    [73, 70],
    [66, 100],
    [106, 86],
  ],
  bunker: [
    [-94.5, -79.4],
    [-97, -80],
    [-90, -79.4],
    [-96.5, -84],
    [-94, -83.6],
    [-90, -84],
    [-95.5, -88.5],
    [-95.5, -92],
    [-91, -88],
    [-91, -92.3],
    [-93.8, -90],
    [-86, -79],
    [-82.5, -79.2],
    [-82.5, -92.8],
    [-86, -93],
    [-81, -83],
    [-81, -89],
    [-86.5, -86],
  ],
};
