import {
  AMMO_KINDS,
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
} from '@brownout/shared';

/** Something to put in one spot. */
export interface Supply {
  readonly kind: ItemKind;
  readonly quantity: number;
  /** The part of the map it belongs in. `town` is around the plaza, near the safehouse. */
  readonly place: PlaceId | 'town' | 'outskirts';
}

const CANS = ['sardines', 'cornedBeef', 'fruitCocktail'] as const;
/** Gear found by chance every day around the plaza. The rest is a walk away. */
const TOWN_FINDS = 3;
const GEAR = ITEM_KINDS.filter((kind) => ITEMS[kind].find);
/** How often things that are no gear turn up among a place's finds, compared to gear. */
const PLAIN_WEIGHT = 3;

/**
 * What to place for one day, most important first, because there are only so many spots. All that a
 * team needs for the night lies in town. `owned` are the guns the team already has, which keep getting
 * ammunition.
 */
export function planSupplies(
  night: NightDefinition,
  players: number,
  owned: ReadonlySet<ItemKind>,
  random: () => number,
): Supply[] {
  // Larger teams find bigger piles, because there are only so many places to look.
  const pile = players > 4 ? 2 : 1;
  const piles = (kind: ItemKind, count: number, size = pile): Supply[] =>
    Array.from({ length: Math.ceil(count / size) }, () => ({
      kind,
      quantity: size * ITEMS[kind].bundle,
      place: 'town',
    }));
  const cans = piles('sardines', 1.5 * players + 1).map((supply) => ({
    ...supply,
    kind: CANS[Math.floor(random() * CANS.length)] ?? 'sardines',
  }));

  const supplies = [
    // One spare of each, so a missed one does not fail the objective.
    ...piles('fuel', night.fuelRequired + 1, 1),
    ...piles('scrap', night.scrapRequired + 1, 1),
    ...piles('cure', 1 + Math.floor(players / 3)),
    ...piles('water', players + 1),
    ...cans,
    ...piles('firstAidKit', Math.ceil(players / 2)),
    ...piles('bandage', 1 + Math.ceil(players / 2)),
    ...piles('pistolAmmo', 2 + Math.floor(night.night / 3) + Math.floor(players * 0.8)),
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

  /** One find, with ammunition if it is a gun. */
  const find = (kinds: readonly ItemKind[], place: Supply['place']): void => {
    const kind = chooseFind(kinds, night.night, random);
    if (!kind) return;
    const ammo = ammoFor(kind);
    const isAmmo = (AMMO_KINDS as readonly string[]).includes(kind);
    supplies.push({ kind, quantity: (isAmmo ? pile : 1) * ITEMS[kind].bundle, place });
    if (ammo) supplies.push({ kind: ammo, quantity: pile * ITEMS[ammo].bundle, place });
  };
  const search = (loot: readonly Loot[], place: Supply['place'], extra = 0): void => {
    loot.forEach(({ kinds, count }, index) => {
      for (let left = count + (index === 0 ? extra : 0); left > 0; left -= 1) find(kinds, place);
    });
  };
  search([{ kinds: GEAR, count: TOWN_FINDS }], 'town');
  for (const id of PLACE_IDS) search(PLACES[id].loot, id, Math.floor(players / 3));
  search(OUTSKIRTS_LOOT, 'outskirts');
  // For vehicles, on top of what the generator needs.
  supplies.push({ kind: 'fuel', quantity: 1, place: 'outskirts' });

  // What crafting takes comes last, because it is the easiest to do without.
  const layMaterials = (materials: readonly Loot[], place: Supply['place']): void => {
    for (const { kinds, count } of materials) {
      for (let left = count; left > 0; left -= 1) {
        const kind = kinds[Math.floor(random() * kinds.length)];
        if (kind) supplies.push({ kind, quantity: pile * ITEMS[kind].bundle, place });
      }
    }
  };
  layMaterials(TOWN_MATERIALS, 'town');
  for (const id of PLACE_IDS) layMaterials(PLACES[id].materials, id);
  layMaterials(OUTSKIRTS_MATERIALS, 'outskirts');
  return supplies;
}

export function ammoFor(kind: ItemKind): AmmoKind | null {
  return isWeaponItem(kind) ? WEAPONS[kind].ammo : null;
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
function firstNight(kind: ItemKind): number {
  const guns = WEAPON_ITEMS.filter((gun) => WEAPONS[gun].ammo === kind);
  if (guns.length > 0) return Math.min(...guns.map(firstNight));
  return ITEMS[kind].find?.fromNight ?? 1;
}
