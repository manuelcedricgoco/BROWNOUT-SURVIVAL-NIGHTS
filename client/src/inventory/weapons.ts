import {
  CANTEEN_DRINKS,
  CONSUMABLES,
  countOf,
  heldWeapon,
  isBackpack,
  isClothing,
  isConsumable,
  isVest,
  isWeaponItem,
  ITEMS,
  PLAYER_MAX_HEALTH,
  QUICK_SLOTS,
  WEAPONS,
  type Bag,
  type ItemKind,
  type Outfit,
  type Slot,
} from '@brownout/shared';

/** The next quick slot with a weapon, or null when there is no other one. */
export function nextWeaponSlot({ slots, activeSlot }: Outfit): number | null {
  for (let step = 1; step < QUICK_SLOTS; step += 1) {
    const index = (activeSlot + step) % QUICK_SLOTS;
    if (isWeaponItem(slots[index]?.kind ?? '')) return index;
  }
  return null;
}

/** Rounds in the gun and in the bag, or null for weapons that need none. */
export function ammoOf(player: Outfit): { magazine: number; reserve: number } | null {
  const { ammo } = WEAPONS[heldWeapon(player)];
  if (ammo === null) return null;
  return {
    magazine: player.slots[player.activeSlot]?.loaded ?? 0,
    reserve: countOf(player, ammo),
  };
}

/** The medicine that heals most without wasting any, or else the one that wastes least. */
export function healingSlot({ slots, health }: Bag & { readonly health: number }): number | null {
  const missing = PLAYER_MAX_HEALTH - health;
  if (missing <= 0) return null;
  let best: number | null = null;
  let bestHeals = 0;
  for (let index = 0; index < slots.length; index += 1) {
    const kind = slots[index]?.kind ?? '';
    const heals = isConsumable(kind) ? (CONSUMABLES[kind].health ?? 0) : 0;
    if (heals === 0) continue;
    const better = heals <= missing ? heals > bestHeals || bestHeals > missing : heals < bestHeals;
    if (best === null || better) {
      best = index;
      bestHeals = heals;
    }
  }
  return best;
}

export function slotWith({ slots }: Pick<Bag, 'slots'>, kind: ItemKind): number | null {
  for (let index = 0; index < slots.length; index += 1) {
    if (slots[index]?.kind === kind) return index;
  }
  return null;
}

/** What using an item does to it, or null when it cannot be used by itself. */
export function slotActionLabel(kind: ItemKind): 'Hold' | 'Eat' | 'Drink' | 'Use' | 'Wear' | null {
  if (isWeaponItem(kind)) return 'Hold';
  if (isClothing(kind) || isVest(kind) || isBackpack(kind)) return 'Wear';
  if (!isConsumable(kind)) return null;
  if (['water', 'canteen', 'energyDrink'].includes(kind)) return 'Drink';
  return CONSUMABLES[kind].hunger === undefined ? 'Use' : 'Eat';
}

export function describeSlot({ kind, quantity, loaded }: Readonly<Slot>): string {
  if (kind === '') return 'Empty';
  const count = quantity > 1 ? ` x${quantity}` : '';
  if (kind === 'canteen') {
    const left = CANTEEN_DRINKS - loaded;
    return `${ITEMS[kind].name}, ${left} ${left === 1 ? 'drink' : 'drinks'} left`;
  }
  return ITEMS[kind].name + count + (isGun(kind) ? `, ${loaded} loaded` : '');
}

export function isGun(kind: ItemKind | ''): boolean {
  return isWeaponItem(kind) && WEAPONS[kind].ammo !== null;
}
