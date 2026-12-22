import type { LootArea } from './world.js';

export const ITEM_KINDS = [
  'food',
  'water',
  'medkit',
  'battery',
  'wood',
  'scrap',
  'fuel',
  'pistolAmmo',
  'shotgunAmmo',
  'shotgun',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export interface ItemDefinition {
  readonly name: string;
  /** Carrying weight of one bundle. */
  readonly weight: number;
  /** Units per bundle. Ammunition is counted in rounds but handled by the box. */
  readonly bundle: number;
  /** Most a player can hold, whatever the weight. */
  readonly limit?: number;
  /** Where in town it turns up, most likely first. */
  readonly areas: readonly LootArea[];
}

export const ITEMS: Readonly<Record<ItemKind, ItemDefinition>> = {
  food: { name: 'Canned food', weight: 1, bundle: 1, areas: ['market', 'home', 'farm'] },
  water: { name: 'Water', weight: 1, bundle: 1, areas: ['market', 'church', 'school', 'home'] },
  medkit: { name: 'Medicine', weight: 2, bundle: 1, areas: ['clinic', 'church', 'school'] },
  battery: { name: 'Batteries', weight: 1, bundle: 1, areas: ['school', 'plaza', 'home'] },
  wood: { name: 'Wood', weight: 2, bundle: 1, areas: ['farm', 'home', 'church'] },
  scrap: { name: 'Scrap', weight: 1, bundle: 1, areas: ['garage', 'school', 'market'] },
  fuel: { name: 'Fuel can', weight: 5, bundle: 1, areas: ['garage', 'farm', 'market'] },
  pistolAmmo: { name: 'Pistol rounds', weight: 1, bundle: 12, areas: ['plaza', 'home', 'market'] },
  shotgunAmmo: { name: 'Shotgun shells', weight: 1, bundle: 5, areas: ['farm', 'home'] },
  shotgun: { name: 'Farm shotgun', weight: 4, bundle: 1, limit: 1, areas: ['farm', 'home'] },
};

/** Total weight a player can carry. */
export const CARRY_CAPACITY = 20;

export type ItemCounts = Record<ItemKind, number>;

export const STARTING_ITEMS: Readonly<ItemCounts> = {
  food: 1,
  water: 1,
  medkit: 1,
  battery: 1,
  wood: 0,
  scrap: 0,
  fuel: 0,
  pistolAmmo: 24,
  shotgunAmmo: 0,
  shotgun: 0,
};

/** Items a player can use directly from the inventory. */
export const USABLE_ITEMS = [
  'food',
  'water',
  'medkit',
  'battery',
] as const satisfies readonly ItemKind[];
export type UsableItem = (typeof USABLE_ITEMS)[number];

export const FOOD_RESTORE = 45;
export const WATER_RESTORE = 50;
export const MEDKIT_HEAL = 50;
export const BATTERY_CHARGE = 60;

function weightOf(kind: ItemKind, count: number): number {
  return Math.ceil(count / ITEMS[kind].bundle) * ITEMS[kind].weight;
}

export function carriedWeight(counts: Readonly<ItemCounts>): number {
  return ITEM_KINDS.reduce((total, kind) => total + weightOf(kind, counts[kind]), 0);
}

/** How many more units of an item fit. A started box of ammunition fills up for free. */
export function roomFor(counts: Readonly<ItemCounts>, kind: ItemKind): number {
  const { weight, bundle, limit = Infinity } = ITEMS[kind];
  const others = carriedWeight(counts) - weightOf(kind, counts[kind]);
  const bundles = Math.max(0, Math.floor((CARRY_CAPACITY - others) / weight));
  return Math.max(0, Math.min(bundles * bundle, limit) - counts[kind]);
}
