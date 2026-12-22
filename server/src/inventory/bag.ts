import {
  isConsumable,
  isWeaponItem,
  ITEMS,
  QUICK_SLOTS,
  roomFor,
  slotCount,
  type BackpackKind,
  type ItemKind,
  type Slot,
} from '@brownout/shared';

/**
 * The only code that changes slots. Everything a player gains, loses or rearranges goes through
 * here, so nothing can disappear or exist twice.
 */
export interface MutableBag {
  readonly slots: { readonly length: number; readonly [index: number]: Slot };
  readonly backpack: BackpackKind;
}

export function clearSlot(slot: Slot): void {
  slot.kind = '';
  slot.quantity = 0;
  slot.loaded = 0;
}

/** A slot the player can use, or null when their backpack is not that big. */
export function usableSlot(bag: MutableBag, index: number): Slot | null {
  return index < slotCount(bag) ? (bag.slots[index] ?? null) : null;
}

/** Adds as much as fits and returns how much that was. */
export function addItem(bag: MutableBag, kind: ItemKind, quantity: number, loaded = 0): number {
  const { stack } = ITEMS[kind];
  const added = Math.min(quantity, roomFor(bag, kind));
  let left = added;
  for (const onlyStarted of [true, false]) {
    for (const index of fillOrder(bag, kind)) {
      const slot = bag.slots[index];
      if (left === 0 || !slot || slot.kind !== (onlyStarted ? kind : '')) continue;
      const moved = Math.min(left, stack - slot.quantity);
      if (moved < 1) continue;
      slot.kind = kind;
      slot.quantity += moved;
      if (!onlyStarted) slot.loaded = loaded;
      left -= moved;
    }
  }
  return added;
}

/** Takes from the last slots first, so what lies at hand is used up last. */
export function removeItem(bag: MutableBag, kind: ItemKind, quantity: number): number {
  let left = quantity;
  for (let index = bag.slots.length - 1; index >= 0 && left > 0; index -= 1) {
    const slot = bag.slots[index];
    if (slot?.kind === kind) left -= takeFromSlot(slot, left);
  }
  return quantity - left;
}

export function takeFromSlot(slot: Slot, quantity: number): number {
  const taken = Math.min(quantity, slot.quantity);
  slot.quantity -= taken;
  if (slot.quantity === 0) clearSlot(slot);
  return taken;
}

/** Stacks onto the same item while there is room, and trades places otherwise. */
export function moveSlot(bag: MutableBag, from: number, to: number): boolean {
  const source = usableSlot(bag, from);
  const target = usableSlot(bag, to);
  if (!source || !target || source === target || source.kind === '') return false;
  const { stack } = ITEMS[source.kind];
  if (target.kind === source.kind && target.quantity < stack) {
    target.quantity += takeFromSlot(source, stack - target.quantity);
    return true;
  }
  const { kind, quantity, loaded } = source;
  source.kind = target.kind;
  source.quantity = target.quantity;
  source.loaded = target.loaded;
  target.kind = kind;
  target.quantity = quantity;
  target.loaded = loaded;
  return true;
}

/** Things to use belong at hand; ammunition, materials and spare clothes in the backpack. */
function fillOrder(bag: MutableBag, kind: ItemKind): number[] {
  const order = Array.from({ length: slotCount(bag) }, (_, index) => index);
  if (isWeaponItem(kind) || isConsumable(kind)) return order;
  return [...order.slice(QUICK_SLOTS), ...order.slice(0, QUICK_SLOTS)];
}
