import {
  CONTAINERS,
  fromVehicle,
  ITEM_KINDS,
  ITEMS,
  MAX_SLOTS,
  STASH,
  VEHICLES,
  type ItemKind,
  type Outfit,
  type Slot,
} from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { untouched } from '../../shared/test/untouched';
import { storageFor } from '../src/inventory/storage';
import {
  ammoOf,
  describeSlot,
  healingSlot,
  nextWeaponSlot,
  slotActionLabel,
  slotWith,
} from '../src/inventory/weapons';

type Contents = Readonly<Record<number, readonly [ItemKind, quantity?: number, loaded?: number]>>;

function outfit(contents: Contents, activeSlot = 0): Outfit {
  const slots = Array.from({ length: MAX_SLOTS }, (_, index): Slot => {
    const [kind = '' as const, quantity = 1, loaded = 0] = contents[index] ?? [];
    return { kind, quantity: kind === '' ? 0 : quantity, loaded };
  });
  return { slots, backpack: 'smallBackpack', vest: '', clothing: '', activeSlot };
}

describe('next weapon', () => {
  const contents: Contents = { 0: ['bolo'], 1: ['water'], 4: ['pistol'], 7: ['shotgun'] };

  it('goes through the weapons in quick slots and skips everything else', () => {
    expect(nextWeaponSlot(outfit(contents, 0))).toBe(4);
    expect(nextWeaponSlot(outfit(contents, 4))).toBe(0);
  });

  it('finds a weapon for whoever has bare fists', () => {
    expect(nextWeaponSlot(outfit(contents, 2))).toBe(4);
    expect(nextWeaponSlot(outfit({ 3: ['knife'] }, 3))).toBeNull();
    expect(nextWeaponSlot(outfit({ 1: ['water'] }))).toBeNull();
  });
});

describe('ammunition', () => {
  it('counts rounds in the gun and in the bag', () => {
    const bag = outfit({ 1: ['pistol', 1, 12], 6: ['pistolAmmo', 20], 9: ['pistolAmmo', 4] }, 1);
    expect(ammoOf(bag)).toEqual({ magazine: 12, reserve: 24 });
  });

  it('means nothing to a blade or bare fists', () => {
    expect(ammoOf(outfit({ 0: ['bolo'], 6: ['pistolAmmo', 20] }))).toBeNull();
    expect(ammoOf(outfit({ 6: ['pistolAmmo', 20] }))).toBeNull();
  });
});

describe('healing', () => {
  const all: Contents = { 2: ['firstAidKit'], 3: ['bandage'], 8: ['pills'] };
  const at = (health: number, contents: Contents) => healingSlot({ ...outfit(contents), health });

  it('heals with what wastes least', () => {
    expect(at(90, all)).toBe(3);
    expect(at(90, { 2: ['firstAidKit'], 8: ['pills'] })).toBe(8);
    expect(at(70, all)).toBe(8);
    expect(at(30, all)).toBe(2);
  });

  it('has nothing to offer the healthy or those without medicine', () => {
    expect(at(100, all)).toBeNull();
    expect(at(30, { 0: ['sardines'], 1: ['cure'] })).toBeNull();
  });
});

it('finds the slot with an item', () => {
  const bag = outfit({ 2: ['water'], 7: ['battery', 2] });
  expect(slotWith(bag, 'battery')).toBe(7);
  expect(slotWith(bag, 'cure')).toBeNull();
});

describe('slots in words', () => {
  it('names what a slot does', () => {
    const labels = (['sardines', 'water', 'cure', 'policeVest', 'sword', 'wood'] as const).map(
      slotActionLabel,
    );
    expect(labels).toEqual(['Eat', 'Drink', 'Use', 'Wear', 'Hold', null]);
    expect(slotActionLabel('energyDrink')).toBe('Drink');
    expect(slotActionLabel('hikingBackpack')).toBe('Wear');
    expect(slotActionLabel('pistolAmmo')).toBeNull();
  });

  it('says what is in it, how many, and what is loaded', () => {
    expect(describeSlot({ kind: '', quantity: 0, loaded: 0 })).toBe('Empty');
    expect(describeSlot({ kind: 'sardines', quantity: 2, loaded: 0 })).toBe('Canned sardines x2');
    expect(describeSlot({ kind: 'bolo', quantity: 1, loaded: 0 })).toBe('Bolo');
    expect(describeSlot({ kind: 'pistol', quantity: 1, loaded: 0 })).toBe(
      'Service pistol, 0 loaded',
    );
    for (const kind of ITEM_KINDS) {
      expect(describeSlot({ kind, quantity: 1, loaded: 0 })).not.toContain('undefined');
    }
  });
});

describe('shared storage', () => {
  const { parked, length } = VEHICLES.tricycle;
  const behind = fromVehicle(parked, { x: 0, z: -length / 2 - 0.8 });
  const state = (locked: boolean, contents: [string, number][] = []) => ({
    town: 'dalisay' as const,
    ...untouched(),
    openings: new Map(),
    roofs: new Map(),
    ladders: new Map(),
    containers: new Map<string, { items: Map<string, number> }>(),
    stash: new Map([['wood', 7]]),
    vehicles: new Map([
      [
        'tricycle',
        {
          ...parked,
          kind: 'tricycle' as const,
          speed: 0,
          health: 250,
          fuel: 9,
          locked,
          trunk: new Map(contents),
        },
      ],
    ]),
  });
  const at = (point: { x: number; z: number }) => ({ ...point, yaw: 0, vehicle: '' as const });

  it('is the stash in the safehouse, without a limit', () => {
    const storage = storageFor(state(false), at({ x: STASH.x, z: STASH.z + 1 }));
    expect(storage?.title).toBe('Stash. Everyone can take from it.');
    expect(storage?.items.get('wood')).toBe(7);
    expect(storage?.roomFor('fuel')).toBe(Infinity);
  });

  it('is the trunk behind an unlocked vehicle, with the room that is left', () => {
    const storage = storageFor(
      state(false, [
        ['wood', 11],
        ['fuel', 5],
      ]),
      at(behind),
    );
    expect(storage?.title).toBe(
      'Trunk of the tricycle, 7 of 8 slots used. Everyone can take from it.',
    );
    expect(storage?.items.get('fuel')).toBe(5);
    expect(storage?.roomFor('fuel')).toBe(1);
    expect(storage?.roomFor('wood')).toBe(19);
    expect(storageFor(state(true), at(behind))).toBeNull();
    expect(storageFor(state(false), { ...at(behind), vehicle: 'tricycle' })).toBeNull();
    expect(storageFor(state(false), at({ x: 0, z: 0 }))).toBeNull();
    expect(storage?.takeAll).toBe(true);
  });

  it('is an open container that one stands in front of', () => {
    // A cabinet that looks to the north, with someone looking back at it.
    const [id, { box }] = [...CONTAINERS].find(([, { kind, facing }]) => {
      return kind === 'cabinet' && facing === 0;
    })!;
    const player = { x: box.x, z: box.z + box.depth / 2 + 0.6, yaw: Math.PI, vehicle: '' as const };
    const closed = state(false);
    expect(storageFor(closed, player)).toBeNull();
    closed.containers.set(id, { items: new Map([['cloth', 3]]) });
    const storage = storageFor(closed, player);
    expect(storage?.title).toBe('In the cabinet, 1 of 8 slots used. Everyone can take from it.');
    expect(storage?.takeAll).toBe(true);
    expect(storage?.roomFor('scrap')).toBe(ITEMS.scrap.stack * 7);
    closed.containers.set(id, { items: new Map() });
    expect(storageFor(closed, player)?.title).toBe('The cabinet is empty.');
  });
});
