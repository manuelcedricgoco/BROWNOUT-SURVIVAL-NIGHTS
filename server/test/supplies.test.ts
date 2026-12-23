import { describe, expect, it } from 'vitest';
import {
  AMMO_KINDS,
  isWeaponItem,
  ITEMS,
  NIGHTS,
  OUTSKIRTS_LOOT,
  PLACE_IDS,
  placeAt,
  PLACES,
  WEAPON_ITEMS,
  WEAPONS,
  type ItemKind,
  type Loot,
} from '@brownout/shared';
import { planSupplies, type Supply } from '../src/inventory/supplies.js';
import { Simulation } from '../src/rooms/Simulation.js';

const EVERY_GUN = new Set<ItemKind>(WEAPON_ITEMS.filter((kind) => WEAPONS[kind].ammo));
const TEAMS = [1, 4, 8];

/** Always the same numbers, from 0 to 1. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** A match on its first day, with the supplies of another night and team laid out. */
function laidOut(night: number, players: number, seed: number): Simulation {
  const simulation = new Simulation({ random: seeded(seed) });
  for (let index = 0; index < players; index += 1) {
    simulation.addPlayer({ sessionId: `${index}`, uid: `uid-${index}`, displayName: 'Player' });
  }
  simulation.director.start(night);
  return simulation;
}

describe('supplies', () => {
  it.each(TEAMS)('puts what the night needs in the present town for %i players', (players) => {
    const essentials: ItemKind[] = ['fuel', 'scrap', 'wood'];
    for (let day = 1; day <= 50; day += 1) {
      const night = NIGHTS[day % NIGHTS.length]!;
      const { items } = laidOut(night.night, players, day).world.state;
      const counted: Partial<Record<ItemKind, number>> = {};
      for (const { kind, quantity, x, z } of items.values()) {
        if (Math.hypot(x, z) > 65 || placeAt({ x, z })) {
          // One can for the vehicles is meant to be there.
          const spare = kind === 'fuel' && !placeAt({ x, z });
          if (essentials.includes(kind) && !spare) throw new Error(`${kind} at ${x}, ${z}`);
          continue;
        }
        counted[kind] = (counted[kind] ?? 0) + quantity;
      }
      const amount = (...kinds: ItemKind[]): number =>
        kinds.reduce((sum, kind) => sum + (counted[kind] ?? 0), 0);
      expect(amount('fuel')).toBeGreaterThan(night.fuelRequired);
      expect(amount('scrap')).toBeGreaterThan(night.scrapRequired);
      expect(amount('wood')).toBeGreaterThan(2);
      expect(amount('water')).toBeGreaterThan(players);
      expect(amount('sardines', 'cornedBeef', 'fruitCocktail')).toBeGreaterThanOrEqual(
        1.5 * players + 1,
      );
      expect(amount('cure')).toBeGreaterThan(0);
      expect(amount('firstAidKit')).toBeGreaterThanOrEqual(players / 2);
      expect(amount('pistolAmmo')).toBeGreaterThanOrEqual(2 * ITEMS.pistolAmmo.bundle);
    }
  });

  it.each(TEAMS)('fills each place with its own finds for %i players', (players) => {
    /** Everything but the ammunition that comes with a gun. */
    const check = (supplies: Supply[], loot: readonly Loot[], extra: number, name: string) => {
      const total = loot.reduce((sum, { count }) => sum + count, extra);
      const guns = supplies.filter(({ kind }) => EVERY_GUN.has(kind)).length;
      expect(supplies, name).toHaveLength(total + guns);
      const kinds = new Set(loot.flatMap((entry) => entry.kinds));
      for (const { kind } of supplies) {
        const comesWithGun = (AMMO_KINDS as readonly string[]).includes(kind) && guns > 0;
        expect(kinds.has(kind) || comesWithGun, `${kind} in ${name}`).toBe(true);
      }
    };
    const random = seeded(players);
    for (let day = 0; day < 50; day += 1) {
      const night = NIGHTS[day % NIGHTS.length]!;
      const supplies = planSupplies(night, players, new Set(), random);
      const from = (place: Supply['place']) => supplies.filter((supply) => supply.place === place);
      for (const id of PLACE_IDS) check(from(id), PLACES[id].loot, Math.floor(players / 3), id);
      const outskirts = from('outskirts');
      check(
        outskirts.filter(({ kind }) => kind !== 'fuel'),
        OUTSKIRTS_LOOT,
        0,
        'the outskirts',
      );
      expect(outskirts.filter(({ kind }) => kind === 'fuel')).toHaveLength(1);
      for (const { kind } of supplies) {
        expect(kind).not.toBe('emptyBottle');
        expect(ITEMS[kind].find?.fromNight ?? 0, kind).toBeLessThanOrEqual(night.night);
        if (isWeaponItem(kind) || !(AMMO_KINDS as readonly string[]).includes(kind)) continue;
        // Nor ammunition that fits nothing yet.
        const usable = [...EVERY_GUN].some((gun) => {
          const { ammo } = WEAPONS[gun as keyof typeof WEAPONS];
          return ammo === kind && (ITEMS[gun].find?.fromNight ?? 0) <= night.night;
        });
        expect(usable, `${kind} on night ${night.night}`).toBe(true);
      }
    }
  });

  it('lie in the place they were meant for', () => {
    const { world } = laidOut(7, 8, 3);
    const found = new Map<string, number>();
    for (const item of world.state.items.values()) {
      const place = placeAt(item) ?? (Math.hypot(item.x, item.z) > 65 ? 'outskirts' : 'town');
      found.set(place, (found.get(place) ?? 0) + 1);
    }
    for (const id of PLACE_IDS) {
      const expected = PLACES[id].loot.reduce((sum, { count }) => sum + count, 2);
      expect(found.get(id), id).toBeGreaterThanOrEqual(expected);
    }
    // Six finds and a can of fuel.
    expect(found.get('outskirts')).toBe(7);
  });

  it('drops nothing for lack of room', () => {
    const night = NIGHTS[6]!;
    for (let players = 1; players <= 8; players += 1) {
      const { inventory, world } = laidOut(1, players, players);
      const random = seeded(players);
      for (let day = 0; day < 50; day += 1) {
        const supplies = planSupplies(night, players, EVERY_GUN, random);
        world.state.items.clear();
        inventory.layOut(supplies);
        expect(world.state.items.size, `${players} players`).toBe(supplies.length);
      }
    }
  });
});
