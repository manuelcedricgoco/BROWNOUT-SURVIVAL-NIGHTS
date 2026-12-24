import { containerBox, type ContainerKind } from './furniture.js';
import type { ItemKind } from './items.js';
import type { Turn } from './island/plans.js';
import { KNOWN_BUILDINGS } from './openings.js';
import { PLACE_CONTAINERS, placeAt } from './places.js';
import { SITED_BUILDINGS, STRUCTURES, TOWN_CORE, type RegionId, type Structure } from './world.js';

/** Everything that finds can lie in. What is inside is only known to the server until someone opens it. */
export interface Container {
  readonly id: string;
  readonly kind: ContainerKind;
  readonly box: Structure;
  /** Quarter turns: where its front looks. */
  readonly facing: Turn;
  readonly region: RegionId;
  /** See KNOWN_BUILDINGS. Null for a crate in the open. */
  readonly building: string | null;
}

/** Different things in one container at most, however many of each. */
export const CONTAINER_STACKS = 8;

/** Share of the containers that someone has emptied before the match. */
export const EMPTY_SHARE = 0.2;
/** Things in a container that is not empty. A bundle counts as one. */
export const THINGS_INSIDE = { from: 4, to: 10 } as const;

export interface ContainerLoot {
  /** Finds that are counted for each part of the island go here first. */
  readonly fits: readonly ItemKind[];
  /** Common things, and how often each compared to the others. They fill up what is left. */
  readonly common: Partial<Record<ItemKind, number>>;
}

const CANS = { sardines: 2, cornedBeef: 1, fruitCocktail: 1 } as const;

export const CONTAINER_LOOT: Readonly<Record<ContainerKind, ContainerLoot>> = {
  cabinet: {
    fits: [
      ...['hoodie', 'denimJacket', 'ridingJacket', 'lightVest', 'policeVest'],
      ...['hikingBackpack', 'militaryBackpack', 'mre', 'sardines', 'cornedBeef', 'fruitCocktail'],
      ...['shotgun', 'cloth'],
    ] as ItemKind[],
    common: { ...CANS, cloth: 6, emptyBottle: 2, hoodie: 1, tape: 1 },
  },
  drawers: {
    fits: [
      ...['battery', 'tape', 'pills', 'bandage', 'knife', 'cure'],
      ...['pistolAmmo', 'shotgunAmmo', 'sniperAmmo', 'pistol'],
    ] as ItemKind[],
    common: { battery: 2, tape: 4, cloth: 3, nails: 3, emptyBottle: 1 },
  },
  freezer: {
    fits: ['water', 'energyDrink', 'mre', 'sardines', 'cornedBeef', 'fruitCocktail'],
    common: { ...CANS, water: 1, emptyBottle: 3 },
  },
  medicineCabinet: {
    fits: ['cure', 'bandage', 'firstAidKit', 'pills'],
    common: { cloth: 4, emptyBottle: 2, bandage: 1 },
  },
  weaponCase: {
    fits: [
      ...['pistol', 'shotgun', 'semiAuto', 'machineGun', 'sniper', 'gunpowder'],
      ...['pistolAmmo', 'shotgunAmmo', 'semiAutoAmmo', 'machineGunAmmo', 'sniperAmmo'],
      ...['lightVest', 'policeVest', 'militaryVest', 'machete', 'sword', 'canteen'],
    ] as ItemKind[],
    common: { gunpowder: 3, battery: 1, cloth: 1 },
  },
  crate: {
    fits: [
      ...['nails', 'gunpowder', 'tape', 'machete', 'sword', 'knife'],
      ...['shotgunAmmo', 'semiAutoAmmo', 'machineGunAmmo', 'semiAuto', 'machineGun'],
    ] as ItemKind[],
    common: { nails: 5, scrap: 3, wood: 3, tape: 2, gunpowder: 1, cloth: 1, emptyBottle: 1 },
  },
};

function* placed(): Generator<Omit<Container, 'id'>> {
  for (const [index, { building, region }] of SITED_BUILDINGS.entries()) {
    for (const container of building.containers) {
      const { kind, facing } = container;
      yield { kind, facing, region, building: `p${index}`, box: containerBox(container) };
    }
  }
  for (const { place, building, floor, ...container } of PLACE_CONTAINERS) {
    const { kind, facing } = container;
    const box = containerBox(container, floor);
    // The bunker has no doors.
    const known = KNOWN_BUILDINGS.has(building) ? building : null;
    yield { kind, facing, region: place, building: known, box };
  }
}

/** Whether there is room to stand in front of a crate that faces this way. */
function isFree({ x, z, width, depth }: Structure, facing: Turn): boolean {
  const [dx, dz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[facing]; // prettier-ignore
  const at = { x: x + dx * (width / 2 + 0.5), z: z + dz * (depth / 2 + 0.5) };
  return !STRUCTURES.some((box) => {
    return (
      !box.walkOver &&
      Math.abs(box.x - at.x) < box.width / 2 + 0.4 &&
      Math.abs(box.z - at.z) < box.depth / 2 + 0.4
    );
  });
}

function* crates(taken: ReadonlySet<string>): Generator<Omit<Container, 'id'>> {
  for (const box of STRUCTURES) {
    if (box.kind !== 'crate' || taken.has(`${box.x} ${box.z}`)) continue;
    const inTown = Math.max(Math.abs(box.x), Math.abs(box.z)) <= TOWN_CORE;
    const region = placeAt(box) ?? (inTown ? 'dalisay' : 'outskirts');
    const first = Math.abs(Math.round(box.x + box.z));
    const turns = [0, 1, 2, 3].map((turn) => ((first + turn) % 4) as Turn);
    const facing = turns.find((turn) => isFree(box, turn)) ?? turns[0]!;
    yield { kind: 'crate', facing, region, building: null, box };
  }
}

function all(): Container[] {
  const inside = [...placed()];
  const outside = crates(new Set(inside.map(({ box }) => `${box.x} ${box.z}`)));
  return [...inside, ...outside].map((container, index) => ({ ...container, id: `c${index}` }));
}

export const CONTAINERS: ReadonlyMap<string, Container> = new Map(
  all().map((container) => [container.id, container]),
);
