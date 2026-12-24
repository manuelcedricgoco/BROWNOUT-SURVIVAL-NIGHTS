import {
  BACKPACKS,
  isBackpack,
  isClothing,
  isVest,
  isWeaponItem,
  ITEMS,
  type BackpackKind,
  type ClothingKind,
  type ItemKind,
  type VestKind,
} from '../constants/items.js';
import { VEHICLES, type VehicleKind } from '../constants/vehicles.js';
import type { WeaponId } from '../constants/weapons.js';
import type { ReadableMap } from './vehicles.js';

/** Always on screen, and the only place a weapon can be used from. */
export const QUICK_SLOTS = 6;
/** Every player has this many, but can only use as many as their backpack offers. */
export const MAX_SLOTS = QUICK_SLOTS + BACKPACKS.militaryBackpack.slots;

/** An empty slot has no kind, and zero for the rest. */
export interface Slot {
  kind: ItemKind | '';
  quantity: number;
  /** Rounds inside a gun. */
  loaded: number;
}

/**
 * Questions about slots, asked by the server to decide and by the client to show the same answer.
 * Only the server changes slots; see server/src/inventory/bag.ts.
 */
export interface Bag {
  readonly slots: ArrayLike<Readonly<Slot>>;
  readonly backpack: BackpackKind;
}

/** A bag with what its owner wears and holds. */
export interface Outfit extends Bag {
  readonly vest: VestKind | '';
  readonly clothing: ClothingKind | '';
  /** Quick slot of the weapon in hand. */
  readonly activeSlot: number;
}

export function slotCount({ backpack }: Pick<Bag, 'backpack'>): number {
  return QUICK_SLOTS + BACKPACKS[backpack].slots;
}

export function countOf({ slots }: Pick<Bag, 'slots'>, kind: ItemKind): number {
  let count = 0;
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    if (slot?.kind === kind) count += slot.quantity;
  }
  return count;
}

/** How many more units of an item fit. */
export function roomFor(bag: Bag, kind: ItemKind): number {
  const { stack, limit = Infinity } = ITEMS[kind];
  let room = 0;
  for (let index = 0; index < slotCount(bag); index += 1) {
    const slot = bag.slots[index];
    if (slot?.kind === '') room += stack;
    else if (slot?.kind === kind) room += Math.max(0, stack - slot.quantity);
  }
  return Math.max(0, Math.min(room, limit - countOf(bag, kind)));
}

/** How many stacks things take up in a trunk. */
export function stacksIn(stored: ReadableMap<number>): number {
  let stacks = 0;
  stored.forEach((quantity, kind) => {
    stacks += Math.ceil(quantity / ITEMS[kind as ItemKind].stack);
  });
  return stacks;
}

/** How many more units of an item fit where there is room for so many stacks. */
export function roomAmong(stacks: number, stored: ReadableMap<number>, kind: ItemKind): number {
  const { stack } = ITEMS[kind];
  const quantity = stored.get(kind) ?? 0;
  const started = Math.ceil(quantity / stack) * stack - quantity;
  return started + Math.max(0, stacks - stacksIn(stored)) * stack;
}

/** How many more units of an item fit into a vehicle's trunk. */
export function roomInTrunk(
  vehicle: VehicleKind,
  stored: ReadableMap<number>,
  kind: ItemKind,
): number {
  return roomAmong(VEHICLES[vehicle].trunkStacks, stored, kind);
}

/** Whether everything still has a place after changing to this backpack. */
export function fitsBackpack(bag: Bag, kind: BackpackKind): boolean {
  for (let index = slotCount({ backpack: kind }); index < bag.slots.length; index += 1) {
    if (bag.slots[index]?.kind) return false;
  }
  return true;
}

/** Things to wear go on at once when nothing is worn there. Backpacks do when they are bigger. */
export function wearsOnPickUp(outfit: Outfit, kind: ItemKind): boolean {
  if (isBackpack(kind)) return BACKPACKS[kind].slots > BACKPACKS[outfit.backpack].slots;
  if (isVest(kind)) return outfit.vest === '';
  if (isClothing(kind)) return outfit.clothing === '';
  return false;
}

export function canPickUp(outfit: Outfit, kind: ItemKind): boolean {
  return wearsOnPickUp(outfit, kind) || roomFor(outfit, kind) > 0;
}

/** The weapon in hand is whatever lies in the active quick slot, so the two cannot disagree. */
export function heldWeapon({ slots, activeSlot }: Pick<Outfit, 'slots' | 'activeSlot'>): WeaponId {
  const kind = slots[activeSlot]?.kind ?? '';
  return isWeaponItem(kind) ? kind : 'fists';
}
