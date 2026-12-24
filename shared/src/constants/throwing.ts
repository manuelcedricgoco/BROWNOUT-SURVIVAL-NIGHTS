import type { Slot } from '../simulation/slots.js';
import { isClothing, isKey, isWeaponItem, ITEM_KINDS, type ItemKind } from './items.js';

/** How everything flies that leaves a hand. */
export const THROW = {
  /** In metres per second, which carries it about 14 metres on level ground. */
  speed: 11,
  gravity: 9.8,
  cooldownMs: 700,
} as const;

/** How far away it is heard when it lands, in metres. */
export const THROWN_NOISE = { soft: 5, hard: 14, glass: 20 } as const;
export type ThrownSound = keyof typeof THROWN_NOISE;

const GLASS: ReadonlySet<ItemKind> = new Set(['water', 'emptyBottle']);
const SOFT: ReadonlySet<ItemKind> = new Set([
  ...['bandage', 'cloth', 'tape', 'pills'],
  ...['lightVest', 'policeVest', 'militaryVest'],
  ...['smallBackpack', 'hikingBackpack', 'militaryBackpack'],
  ...ITEM_KINDS.filter(isClothing),
] as ItemKind[]);

/** Whatever is glass breaks. The rest can be picked up again. */
export function thrownSound(kind: ItemKind): ThrownSound {
  if (GLASS.has(kind)) return 'glass';
  return SOFT.has(kind) ? 'soft' : 'hard';
}

/** Nobody loses a key that way, and a molotov cocktail is thrown as the weapon it is. */
export function canThrow(kind: ItemKind | ''): kind is ItemKind {
  return kind !== '' && kind !== 'molotov' && !isKey(kind);
}

/** Good for a noise and for little else. */
const FIRST_CHOICES: readonly ItemKind[] = [
  'emptyBottle',
  'sardines',
  'cornedBeef',
  'fruitCocktail',
];

/** The slot of what a player means who only wants to throw something, or null. */
export function slotToThrow(slots: ArrayLike<Readonly<Slot>>): number | null {
  const kinds = Array.from(slots, ({ kind }) => kind);
  for (const choice of FIRST_CHOICES) {
    if (kinds.includes(choice)) return kinds.indexOf(choice);
  }
  const other = kinds.findIndex((kind) => canThrow(kind) && !isWeaponItem(kind));
  return other < 0 ? null : other;
}
