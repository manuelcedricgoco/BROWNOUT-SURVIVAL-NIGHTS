import { ITEM_KINDS, MAX_SLOTS, type ItemKind, type Outfit, type Slot } from '@brownout/shared';
import { describe, expect, it } from 'vitest';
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
