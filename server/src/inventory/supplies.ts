import {
  isWeaponItem,
  ITEM_KINDS,
  ITEMS,
  WEAPONS,
  type AmmoKind,
  type ItemKind,
  type NightDefinition,
} from '@brownout/shared';

/** Something to put in one place in town. */
export interface Supply {
  readonly kind: ItemKind;
  readonly quantity: number;
}

const CANS = ['sardines', 'cornedBeef', 'fruitCocktail'] as const;
/** Gear found by chance every day, for one player. */
const FINDS = 6;

/**
 * What to place for one day, most important first, because there are only so many places. `owned` are
 * the guns the team already has, which keep getting ammunition.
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
    }));
  const cans = piles('sardines', players + 1).map(({ quantity }) => ({
    kind: CANS[Math.floor(random() * CANS.length)] ?? 'sardines',
    quantity,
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

  for (let find = 0; find < FINDS + Math.floor(players / 2); find += 1) {
    const kind = chooseFind(night.night, random);
    const ammo = ammoFor(kind);
    supplies.push({ kind, quantity: 1 });
    if (ammo) supplies.push(...piles(ammo, pile));
  }
  return supplies;
}

export function ammoFor(kind: ItemKind): AmmoKind | null {
  return isWeaponItem(kind) ? WEAPONS[kind].ammo : null;
}

function chooseFind(night: number, random: () => number): ItemKind {
  const choices = ITEM_KINDS.flatMap((kind) => {
    const { find } = ITEMS[kind];
    return find && find.fromNight <= night ? [{ kind, weight: find.weight }] : [];
  });
  let roll = random() * choices.reduce((sum, { weight }) => sum + weight, 0);
  for (const { kind, weight } of choices) {
    roll -= weight;
    if (roll < 0) return kind;
  }
  return 'energyDrink';
}
