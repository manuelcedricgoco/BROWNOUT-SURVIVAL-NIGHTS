import { DOORWAY, WIDE_DOORWAY, type Rectangle } from './buildings.js';
import { BARRICADE_IDS, HEARTS, type BarricadeId } from './heart.js';
import { START_TOWN_IDS, type StartTownId } from './island/layout.js';
import { SILL_HEIGHT, type Material, type PlanId } from './island/plans.js';
import { TOWNS } from './island/towns.js';
import { PLACE_DOORS, PLACES, type PlaceId } from './places.js';
import { SITED_BUILDINGS, type RegionId, type Structure } from './world.js';

/**
 * Every door on the island and every window that is large enough to climb through. The room state only holds those that
 * are no longer closed and whole; see `openingAt`.
 */

/** Hits a zombie needs depend on its `barricadeDamage`: a walker does 9 every 1.3 seconds. */
export const OPENING_HEALTH: Readonly<Record<Material, number>> = {
  glass: 30,
  bamboo: 120,
  wood: 240,
  /** Only what players make. */
  sheet: 480,
  steel: 720,
};
/** The doors of the safehouse are old. */
const SAFEHOUSE_DOOR_HEALTH = 120;
/** Doors, windows and containers are in reach from this far away, in metres. */
export const OPENING_REACH = 2;
/** Upper edge of a window, in metres. */
export const WINDOW_TOP = 2.2;

export interface Opening {
  readonly id: string;
  /** A gap never had a door, such as the hole in the wall of the safehouse. The last two are built by players and never open. */
  readonly kind: 'door' | 'window' | 'gap' | 'wall' | 'barricade';
  readonly material: Material;
  /** When whole. */
  readonly health: number;
  /** What stops people and bullets while it is closed. */
  readonly box: Structure;
  /** The whole way through, from the floor on. This is what zombies have to break. */
  readonly passage: Structure;
  readonly building: string;
  readonly name: string;
}

/** Something with doors. Locks belong to a building, not to a door. */
export interface KnownBuilding {
  readonly id: string;
  readonly name: string;
  readonly region: RegionId;
  readonly area: Rectangle;
  readonly openings: readonly Opening[];
  /** Steel all around, and only a code opens it. */
  readonly strong: boolean;
  /** The town whose safehouse this is. */
  readonly safehouse?: StartTownId;
}

const PLAN_NAMES: Readonly<Record<PlanId, string>> = {
  kubo: 'bahay kubo',
  smallHouse: 'small house',
  largeHouse: 'large house',
  shop: 'shop',
  clinic: 'clinic',
  workshop: 'workshop',
  apartments: 'apartments',
  warehouse: 'warehouse',
  barn: 'barn',
  office: 'office',
  tower: 'tower',
  chapel: 'chapel',
};

function open(
  building: string,
  key: string | number,
  { kind, material, gap }: { kind: Opening['kind']; material: Material; gap: Rectangle },
  { name, health }: { name?: string; health?: number } = {},
): Opening {
  const id = `${building}.${key}`;
  const { x, z, width, depth } = gap;
  const top = Math.max(width, depth) > 3.5 ? WIDE_DOORWAY : DOORWAY;
  const shape = { x, z, width, depth, opening: id };
  const isWindow = kind === 'window';
  return {
    ...{ id, kind, material, building },
    health: kind === 'gap' ? 0 : (health ?? OPENING_HEALTH[material]),
    box: isWindow
      ? { ...shape, kind: 'window', base: SILL_HEIGHT, height: WINDOW_TOP, seeThrough: true }
      : { ...shape, kind: 'door', height: top },
    passage: { ...shape, kind: 'door', height: top },
    name: name ?? (isWindow ? 'window' : 'door'),
  };
}

function* known(): Generator<KnownBuilding> {
  for (const [index, { building, region }] of SITED_BUILDINGS.entries()) {
    const id = `p${index}`;
    yield {
      ...{ id, region, name: PLAN_NAMES[building.plan], area: building, strong: building.strong },
      openings: building.openings.map(({ kind, material, ...gap }, key) =>
        open(id, key, { kind, material, gap }),
      ),
    };
  }
  for (const { building, name, place, material, gaps, area, strong = false } of PLACE_DOORS) {
    yield {
      ...{ id: building, region: place, name, area, strong },
      openings: gaps.map((gap, key) => open(building, key, { kind: 'door', material, gap })),
    };
  }
  for (const town of START_TOWN_IDS) {
    const { barricades, safehouse } = HEARTS[town];
    yield {
      ...{ id: town, region: town, name: 'safehouse', area: safehouse, strong: false },
      safehouse: town,
      openings: BARRICADE_IDS.map((side) => {
        const { name, ...gap } = barricades[side];
        const kind = side === 'side' ? 'gap' : 'door';
        const options = { name, health: SAFEHOUSE_DOOR_HEALTH };
        return open(town, side, { kind, material: 'wood', gap }, options);
      }),
    };
  }
}

export const KNOWN_BUILDINGS: ReadonlyMap<string, KnownBuilding> = new Map(
  [...known()].map((building) => [building.id, building]),
);

export const OPENINGS: ReadonlyMap<string, Opening> = new Map(
  [...KNOWN_BUILDINGS.values()].flatMap(({ openings }) =>
    openings.map((opening) => [opening.id, opening] as const),
  ),
);

/** An opening of the safehouse, by its side. */
export function safehouseOpening(town: StartTownId, side: BarricadeId): string {
  return `${town}.${side}`;
}

/** What to call a part of the island, or nothing for the countryside. */
export function regionName(region: RegionId): string | null {
  const names: Partial<Record<RegionId, { readonly name: string }>> = { ...TOWNS, ...PLACES };
  return names[region as PlaceId]?.name ?? null;
}
