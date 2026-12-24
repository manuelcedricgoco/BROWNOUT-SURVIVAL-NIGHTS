import {
  AMMO_KINDS,
  COUNTRY_LOOT,
  COUNTRY_MATERIALS,
  FOREIGN_LOOT,
  FOREIGN_MATERIALS,
  isWeaponItem,
  ITEM_KINDS,
  ITEMS,
  OUTSKIRTS_LOOT,
  OUTSKIRTS_MATERIALS,
  PLACE_IDS,
  PLACES,
  TOWN_MATERIALS,
  WEAPON_ITEMS,
  WEAPONS,
  type AmmoKind,
  type ItemKind,
  type Loot,
  type NightDefinition,
  type PlaceId,
  type RegionId,
  type StartTownId,
} from '@brownout/shared';

/** Something to put in one spot. */
export interface Supply {
  readonly kind: ItemKind;
  readonly quantity: number;
  readonly region: RegionId;
}

const CANS = ['sardines', 'cornedBeef', 'fruitCocktail'] as const;
/** Gear found by chance every day around the plaza. The rest is a walk away. */
const TOWN_FINDS = 3;
const GEAR = ITEM_KINDS.filter((kind) => ITEMS[kind].find);
/** How often things that are no gear turn up among a place's finds, compared to gear. */
const PLAIN_WEIGHT = 3;

interface Team {
  readonly players: number;
  /** The guns the team already has, which keep getting ammunition. */
  readonly owned: ReadonlySet<ItemKind>;
  /** Where the safehouse is. */
  readonly home: StartTownId;
}

const isPlace = (region: RegionId): region is PlaceId =>
  (PLACE_IDS as readonly string[]).includes(region);
export const isCountry = (region: RegionId): boolean => region.startsWith('country');

/**
 * What to place in one part of the island for one day, most important first, because there are only so many spots.
 * All that a team needs for the night lies in the town with its safehouse.
 */
export function planSupplies(
  region: RegionId,
  night: NightDefinition,
  { players, owned, home }: Team,
  random: () => number,
): Supply[] {
  // Larger teams find bigger piles, because there are only so many places to look.
  const pile = players > 4 ? 2 : 1;
  const supplies = region === home ? planHome(region, night, { players, owned, pile }, random) : [];

  /** One find, with ammunition if it is a gun. */
  const find = (kinds: readonly ItemKind[]): void => {
    const kind = chooseFind(kinds, night.night, random);
    if (!kind) return;
    const ammo = ammoFor(kind);
    const isAmmo = (AMMO_KINDS as readonly string[]).includes(kind);
    supplies.push({ kind, quantity: (isAmmo ? pile : 1) * ITEMS[kind].bundle, region });
    if (ammo) supplies.push({ kind: ammo, quantity: pile * ITEMS[ammo].bundle, region });
  };
  const search = (loot: readonly Loot[], extra = 0): void => {
    loot.forEach(({ kinds, count }, index) => {
      for (let left = count + (index === 0 ? extra : 0); left > 0; left -= 1) find(kinds);
    });
  };
  // What crafting takes comes last, because it is the easiest to do without.
  const layMaterials = (materials: readonly Loot[]): void => {
    for (const { kinds, count } of materials) {
      for (let left = count; left > 0; left -= 1) {
        const kind = kinds[Math.floor(random() * kinds.length)];
        if (kind) supplies.push({ kind, quantity: pile * ITEMS[kind].bundle, region });
      }
    }
  };
  // For vehicles, on top of what the generator needs.
  const can: Supply = { kind: 'fuel', quantity: 1, region };

  if (region === home) {
    search([{ kinds: GEAR, count: TOWN_FINDS }]);
    layMaterials(TOWN_MATERIALS);
  } else if (isPlace(region)) {
    search(PLACES[region].loot, Math.floor(players / 3));
    layMaterials(PLACES[region].materials);
  } else if (region === 'outskirts') {
    search(OUTSKIRTS_LOOT);
    supplies.push(can);
    layMaterials(OUTSKIRTS_MATERIALS);
  } else if (isCountry(region)) {
    search(COUNTRY_LOOT);
    layMaterials(COUNTRY_MATERIALS);
  } else {
    supplies.push(can);
    search(FOREIGN_LOOT);
    layMaterials(FOREIGN_MATERIALS);
  }
  return supplies;
}

function planHome(
  region: RegionId,
  night: NightDefinition,
  { players, owned, pile }: Omit<Team, 'home'> & { readonly pile: number },
  random: () => number,
): Supply[] {
  const piles = (kind: ItemKind, count: number, size = pile): Supply[] =>
    Array.from({ length: Math.ceil(count / size) }, () => ({
      kind,
      quantity: size * ITEMS[kind].bundle,
      region,
    }));
  const cans = piles('sardines', 1.5 * players + 1).map((supply) => ({
    ...supply,
    kind: CANS[Math.floor(random() * CANS.length)] ?? 'sardines',
  }));

  const supplies = [
    // One to spare, so a missed one does not fail the objective. Scrap comes from heaps and wrecks; see gathering.ts.
    ...piles('fuel', night.fuelRequired + 1, 1),
    ...piles('cure', 1 + Math.floor(players / 3)),
    ...piles('water', players + 1),
    ...cans,
    ...piles('firstAidKit', Math.ceil(players / 2)),
    ...piles('bandage', 1 + Math.ceil(players / 2)),
    // One more than anyone needs, as some always stays in a drawer that nobody opened.
    ...piles('pistolAmmo', 3 + Math.floor(night.night / 3) + Math.floor(players * 0.8)),
    ...piles('wood', 3 + Math.floor(night.night / 2) + Math.floor(players / 2)),
    ...piles('battery', 1 + Math.ceil(players / 3)),
  ];
  // The simplest guns get their ammunition whether or not anyone has one yet.
  const supplied = new Set<AmmoKind>(['pistolAmmo']);
  if (night.night >= 2) {
    supplies.push(...piles('shotgun', 1, 1), ...piles('shotgunAmmo', 2 * pile));
    supplied.add('shotgunAmmo');
  }
  for (const kind of owned) {
    const ammo = ammoFor(kind);
    if (ammo && !supplied.has(ammo)) supplies.push(...piles(ammo, 2 * pile));
  }
  return supplies;
}

export function ammoFor(kind: ItemKind): AmmoKind | null {
  return isWeaponItem(kind) ? WEAPONS[kind].ammo : null;
}

/** A gun as it can be found from this night on. */
export function findGun(night: number, random: () => number): ItemKind {
  const guns = WEAPON_ITEMS.filter((kind) => WEAPONS[kind].ammo !== null);
  return chooseFind(guns, night, random) ?? 'pistol';
}

/** Too large for a cabinet, or needed at the generator, so one sees it lying there. */
const LARGE: ReadonlySet<ItemKind> = new Set([
  ...(['scrap', 'wood', 'fuel', 'crowbar', 'axe', 'ladder'] as const),
]);

export function isLarge({ kind }: Pick<Supply, 'kind'>): boolean {
  return LARGE.has(kind);
}

function chooseFind(
  kinds: readonly ItemKind[],
  night: number,
  random: () => number,
): ItemKind | undefined {
  const choices = kinds
    .filter((kind) => firstNight(kind) <= night)
    .map((kind) => ({ kind, weight: ITEMS[kind].find?.weight ?? PLAIN_WEIGHT }));
  let roll = random() * choices.reduce((sum, { weight }) => sum + weight, 0);
  for (const { kind, weight } of choices) {
    roll -= weight;
    if (roll < 0) return kind;
  }
  return choices[0]?.kind;
}

/** The night from which something can be found. Ammunition comes with the first gun that takes it. */
const firstNights = new Map<ItemKind, number>();
function firstNight(kind: ItemKind): number {
  const known = firstNights.get(kind) ?? findFirstNight(kind);
  firstNights.set(kind, known);
  return known;
}

function findFirstNight(kind: ItemKind): number {
  const guns = WEAPON_ITEMS.filter((gun) => WEAPONS[gun].ammo === kind);
  if (guns.length > 0) return Math.min(...guns.map(firstNight));
  return ITEMS[kind].find?.fromNight ?? 1;
}
