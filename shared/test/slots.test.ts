import { describe, expect, it } from 'vitest';
import {
  AMMO_KINDS,
  BACKPACK_KINDS,
  canPickUp,
  countOf,
  dropSlotSchema,
  fitsBackpack,
  heldWeapon,
  isKey,
  ITEM_KINDS,
  ITEMS,
  MAX_SLOTS,
  moveSlotSchema,
  roomFor,
  roomInTrunk,
  stacksIn,
  slotCount,
  STARTING_SLOTS,
  storeSlotSchema,
  useSlotSchema,
  wearsOnPickUp,
  WEAPON_IDS,
  WEAPONS,
  type ItemKind,
  type Outfit,
  type Slot,
} from '../src/index';

type Entry = readonly [slot: number, kind: ItemKind, quantity: number];

function bag(entries: readonly Entry[], outfit: Partial<Outfit> = {}): Outfit {
  const slots: Slot[] = Array.from({ length: MAX_SLOTS }, () => ({
    kind: '',
    quantity: 0,
    loaded: 0,
  }));
  for (const [slot, kind, quantity] of entries) slots[slot] = { kind, quantity, loaded: 0 };
  return { slots, backpack: 'smallBackpack', vest: '', clothing: '', activeSlot: 0, ...outfit };
}

/** A small backpack and quick slots with a knife in every slot. */
const crammed = Array.from({ length: 18 }, (_, slot): Entry => [slot, 'knife', 1]);

describe('slots', () => {
  it('offers 18, 30 and 42 slots', () => {
    const counts = BACKPACK_KINDS.map((backpack) => slotCount(bag([], { backpack })));
    expect(counts).toEqual([18, 30, 42]);
  });

  it('counts an item over all its stacks', () => {
    const player = bag([
      [0, 'water', 5],
      [9, 'water', 2],
      [10, 'wood', 1],
    ]);
    expect(countOf(player, 'water')).toBe(7);
    expect(countOf(player, 'scrap')).toBe(0);
  });

  it('counts room in started stacks and free slots', () => {
    expect(roomFor(bag([]), 'water')).toBe(18 * 5);
    expect(roomFor(bag([[0, 'water', 4]]), 'water')).toBe(1 + 17 * 5);
    expect(roomFor(bag(crammed), 'water')).toBe(0);
  });

  it('stops at the limit of what a player can hold, however much room there is', () => {
    expect(roomFor(bag([]), 'fuel')).toBe(3);
    const carrying = bag([
      [0, 'fuel', 1],
      [1, 'fuel', 1],
    ]);
    expect(roomFor(carrying, 'fuel')).toBe(1);
  });

  it('holds only a weapon in the active quick slot', () => {
    expect(heldWeapon(bag([[1, 'pistol', 1]], { activeSlot: 1 }))).toBe('pistol');
    expect(heldWeapon(bag([[1, 'water', 1]], { activeSlot: 1 }))).toBe('fists');
    expect(heldWeapon(bag([]))).toBe('fists');
  });

  it('refuses a smaller backpack while the slots it lacks are used', () => {
    const full = bag([[29, 'wood', 1]], { backpack: 'hikingBackpack' });
    expect(fitsBackpack(full, 'smallBackpack')).toBe(false);
    expect(fitsBackpack(full, 'militaryBackpack')).toBe(true);
  });

  it('puts on what is missing, and only a bigger backpack', () => {
    expect(wearsOnPickUp(bag([]), 'lightVest')).toBe(true);
    expect(wearsOnPickUp(bag([], { vest: 'lightVest' }), 'militaryVest')).toBe(false);
    expect(wearsOnPickUp(bag([]), 'hoodie')).toBe(true);
    expect(wearsOnPickUp(bag([]), 'hikingBackpack')).toBe(true);
    expect(wearsOnPickUp(bag([]), 'smallBackpack')).toBe(false);
    expect(wearsOnPickUp(bag([]), 'water')).toBe(false);
  });

  it('can pick up what goes on at once, even with a full bag', () => {
    expect(canPickUp(bag(crammed), 'hikingBackpack')).toBe(true);
    expect(canPickUp(bag(crammed), 'lightVest')).toBe(true);
    expect(canPickUp(bag(crammed), 'water')).toBe(false);
  });
});

describe('items', () => {
  it('gives every gun its own ammunition, and none to blades', () => {
    const ammo = WEAPON_IDS.flatMap((id) => WEAPONS[id].ammo ?? []);
    expect([...ammo].sort()).toEqual([...AMMO_KINDS].sort());
    for (const id of WEAPON_IDS) {
      expect(WEAPONS[id].magazineSize > 0, id).toBe(WEAPONS[id].ammo !== null);
    }
  });

  it('never hands out more at once than fits in one slot', () => {
    for (const kind of ITEM_KINDS) {
      expect(ITEMS[kind].bundle, kind).toBeLessThanOrEqual(ITEMS[kind].stack);
      // Keys have places of their own.
      if (isKey(kind)) continue;
      const onlyMade = [
        ...['emptyBottle', 'emptyCanteen', 'spikedBat', 'molotov', 'steelPlate'],
        ...['woodenDoor', 'metalDoor'],
      ].includes(kind);
      if (onlyMade) expect(ITEMS[kind].areas, kind).toEqual([]);
      else expect(ITEMS[kind].areas.length, kind).toBeGreaterThan(0);
    }
  });

  it('fits every starting item in a small backpack', () => {
    const used = new Set(STARTING_SLOTS.map(({ slot }) => slot));
    expect(used.size).toBe(STARTING_SLOTS.length);
    for (const { slot, kind, quantity } of STARTING_SLOTS) {
      expect(slot).toBeLessThan(18);
      expect(quantity).toBeLessThanOrEqual(ITEMS[kind].stack);
    }
  });
});

describe('slot messages', () => {
  it.each([
    ['useSlot', useSlotSchema],
    ['dropSlot', dropSlotSchema],
    ['storeSlot', storeSlotSchema],
  ])('%s accepts only slots that can exist', (_name, schema) => {
    expect(schema.safeParse({ slot: 0 }).success).toBe(true);
    expect(schema.safeParse({ slot: 41 }).success).toBe(true);
    for (const slot of [-1, 42, 1.5, '1', Number.NaN]) {
      expect(schema.safeParse({ slot }).success).toBe(false);
    }
  });

  it('moveSlot needs both ends', () => {
    expect(moveSlotSchema.safeParse({ from: 3, to: 41 }).success).toBe(true);
    for (const bad of [{ from: 3 }, { from: 3, to: 42 }, { from: -1, to: 2 }]) {
      expect(moveSlotSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('trunks', () => {
  it('count started stacks', () => {
    expect(stacksIn(new Map())).toBe(0);
    // Wood stacks to 10, fuel does not stack.
    expect(
      stacksIn(
        new Map([
          ['wood', 11],
          ['fuel', 2],
        ]),
      ),
    ).toBe(4);
  });

  it('have room in started stacks and in free ones', () => {
    expect(roomInTrunk('motorcycle', new Map(), 'wood')).toBe(20);
    expect(roomInTrunk('motorcycle', new Map([['wood', 3]]), 'wood')).toBe(17);
    expect(roomInTrunk('motorcycle', new Map([['wood', 3]]), 'fuel')).toBe(1);
    const full = new Map([
      ['wood', 3],
      ['fuel', 1],
    ]);
    expect(roomInTrunk('motorcycle', full, 'wood')).toBe(7);
    expect(roomInTrunk('motorcycle', full, 'scrap')).toBe(0);
  });
});
