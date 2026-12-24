import { ingredients, type Ingredient } from './recipes.js';

/**
 * What players put up themselves. Everything stands on squares of the ground, so walls always meet, and the ID of a part says where it
 * is; see simulation/construction.ts.
 */
export const BUILD = {
  /** Length of a wall and of a square, in metres. */
  square: 3,
  height: 2.6,
  thickness: 0.2,
  /** Low enough to climb and to shoot over, and too high to bite over. */
  barricade: 1.1,
  /** Parts that stand at once in a match. */
  most: 80,
  /** So near the middle of the safehouse the stash helps out, in metres. */
  stashWithin: 30,
  /** One plank or scrap makes up for this much of the health of a wall. */
  mend: 60,
  takeDownSeconds: 4,
  /** While someone hammers, it is heard this often, in seconds. */
  noiseSeconds: 2,
  /** Parts are taken down from this far away, in metres: also from where one has just built them. */
  reach: 4.6,
} as const;

export type PartShape = 'wall' | 'window' | 'door' | 'roof' | 'barricade';
export type BuildMaterial = 'wood' | 'sheet';

export const PART_IDS = [
  'woodWall',
  'woodWindow',
  'woodDoor',
  'woodRoof',
  'barricade',
  'sheetWall',
  'sheetWindow',
  'sheetDoor',
  'sheetRoof',
] as const;
export type PartId = (typeof PART_IDS)[number];

export interface Part {
  readonly name: string;
  readonly shape: PartShape;
  readonly material: BuildMaterial;
  readonly needs: readonly Ingredient[];
  readonly seconds: number;
  /** Of the wall, or of the door in it. A window is as weak as every other. */
  readonly health: number;
}

export const PART_HEALTH = { wood: 240, sheet: 480, window: 30, barricade: 140 } as const;

const WOOD = { shape: 'wall', material: 'wood', seconds: 2, health: PART_HEALTH.wood } as const;
const SHEET = { ...WOOD, material: 'sheet', health: PART_HEALTH.sheet } as const;

export const PARTS: Readonly<Record<PartId, Part>> = {
  woodWall: { ...WOOD, name: 'Wooden wall', needs: ingredients({ wood: 3, nails: 1 }) },
  woodWindow: {
    ...{ ...WOOD, name: 'Wooden wall with a window', shape: 'window', health: PART_HEALTH.window },
    needs: ingredients({ wood: 3, nails: 1 }),
  },
  woodDoor: {
    ...{ ...WOOD, name: 'Wooden wall with a door', shape: 'door' },
    needs: ingredients({ wood: 4, nails: 2 }),
  },
  woodRoof: {
    ...{ ...WOOD, name: 'Wooden roof', shape: 'roof', health: 0 },
    needs: ingredients({ wood: 2, nails: 1 }),
  },
  barricade: {
    ...{ ...WOOD, name: 'Barricade', shape: 'barricade', health: PART_HEALTH.barricade },
    ...{ seconds: 1.5, needs: ingredients({ wood: 2, nails: 1 }) },
  },
  sheetWall: { ...SHEET, name: 'Metal wall', needs: ingredients({ scrap: 4, wood: 1, nails: 1 }) },
  sheetWindow: {
    ...{ ...SHEET, name: 'Metal wall with a window', shape: 'window', health: PART_HEALTH.window },
    needs: ingredients({ scrap: 4, wood: 1, nails: 1 }),
  },
  sheetDoor: {
    ...{ ...SHEET, name: 'Metal wall with a door', shape: 'door' },
    needs: ingredients({ scrap: 5, wood: 1, nails: 2 }),
  },
  sheetRoof: {
    ...{ ...SHEET, name: 'Metal roof', shape: 'roof', health: 0 },
    needs: ingredients({ scrap: 3, nails: 1 }),
  },
};

export const HOUSE_IDS = ['hut', 'cabin', 'ironHouse'] as const;
export type HouseId = (typeof HOUSE_IDS)[number];

type WallShape = Extract<PartShape, 'wall' | 'window' | 'door'>;

export interface House {
  readonly name: string;
  readonly material: BuildMaterial;
  /** What its sides are made of, clockwise from the front as seen from above, each from left to right as seen from outside. */
  readonly sides: readonly [
    front: readonly WallShape[],
    left: readonly WallShape[],
    back: readonly WallShape[],
    right: readonly WallShape[],
  ];
}

export const HOUSES: Readonly<Record<HouseId, House>> = {
  hut: { name: 'Hut', material: 'wood', sides: [['door'], ['window'], ['wall'], ['wall']] },
  cabin: {
    name: 'Cabin',
    material: 'wood',
    sides: [
      ['door', 'window'],
      ['wall', 'wall'],
      ['wall', 'wall'],
      ['window', 'wall'],
    ],
  },
  ironHouse: {
    name: 'Iron house',
    material: 'sheet',
    sides: [
      ['door', 'wall'],
      ['wall', 'window', 'wall'],
      ['window', 'wall'],
      ['wall', 'window', 'wall'],
    ],
  },
};

const OF: Readonly<Record<BuildMaterial, Readonly<Record<WallShape | 'roof', PartId>>>> = {
  wood: { wall: 'woodWall', window: 'woodWindow', door: 'woodDoor', roof: 'woodRoof' },
  sheet: { wall: 'sheetWall', window: 'sheetWindow', door: 'sheetDoor', roof: 'sheetRoof' },
};

export function partFor(material: BuildMaterial, shape: WallShape | 'roof'): PartId {
  return OF[material][shape];
}

export const BUILD_IDS = [...HOUSE_IDS, ...PART_IDS] as const;
export type BuildId = (typeof BUILD_IDS)[number];

export function isHouse(id: BuildId): id is HouseId {
  return (HOUSE_IDS as readonly string[]).includes(id);
}

/** Every part of a house, or the one part. */
export function partsOf(id: BuildId): readonly PartId[] {
  if (!isHouse(id)) return [id];
  const { sides, material } = HOUSES[id];
  const squares = sides[0].length * sides[1].length;
  return [
    ...sides.flat().map((shape) => partFor(material, shape)),
    ...Array.from({ length: squares }, () => partFor(material, 'roof')),
  ];
}

function sum(parts: readonly PartId[]): Ingredient[] {
  const total = new Map<Ingredient['kind'], number>();
  for (const part of parts) {
    for (const { kind, quantity } of PARTS[part].needs) {
      total.set(kind, (total.get(kind) ?? 0) + quantity);
    }
  }
  return [...total].map(([kind, quantity]) => ({ kind, quantity }));
}

export const BUILD_NEEDS = Object.fromEntries(
  BUILD_IDS.map((id) => [id, sum(partsOf(id))]),
) as unknown as Readonly<Record<BuildId, readonly Ingredient[]>>;

/** A house as a whole takes half as long as its parts one by one. */
export const BUILD_SECONDS = Object.fromEntries(
  BUILD_IDS.map((id) => {
    const seconds = partsOf(id).reduce((total, part) => total + PARTS[part].seconds, 0);
    return [id, isHouse(id) ? seconds / 2 : seconds];
  }),
) as unknown as Readonly<Record<BuildId, number>>;

export function buildName(id: BuildId): string {
  return isHouse(id) ? HOUSES[id].name : PARTS[id].name;
}

/** Half of what a part took, rounded up. */
export function salvageOf(part: PartId): Ingredient[] {
  return PARTS[part].needs.map(({ kind, quantity }) => ({
    kind,
    quantity: Math.ceil(quantity / 2),
  }));
}
