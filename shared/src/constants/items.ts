import { AMMO_KINDS, WEAPON_IDS, WEAPONS, type WeaponId } from './weapons.js';
import type { TownArea } from './world.js';

/** Every weapon that can lie around or be carried. */
export const WEAPON_ITEMS = WEAPON_IDS.filter(
  (id): id is Exclude<WeaponId, 'fists'> => id !== 'fists',
);
export type WeaponItem = (typeof WEAPON_ITEMS)[number];

/** Used up directly from a slot. */
export const CONSUMABLE_KINDS = [
  'sardines',
  'cornedBeef',
  'fruitCocktail',
  'mre',
  'water',
  'canteen',
  'energyDrink',
  'cure',
  'bandage',
  'firstAidKit',
  'pills',
  'battery',
] as const;
export type ConsumableKind = (typeof CONSUMABLE_KINDS)[number];

export const CLOTHING_KINDS = ['hoodie', 'denimJacket', 'ridingJacket'] as const;
export type ClothingKind = (typeof CLOTHING_KINDS)[number];

export const VEST_KINDS = ['lightVest', 'policeVest', 'militaryVest'] as const;
export type VestKind = (typeof VEST_KINDS)[number];

/** Smallest first. */
export const BACKPACK_KINDS = ['smallBackpack', 'hikingBackpack', 'militaryBackpack'] as const;
export type BackpackKind = (typeof BACKPACK_KINDS)[number];

/** One for each vehicle; see VEHICLES. */
export const KEY_KINDS = ['tricycleKey', 'motorcycleKey', 'policeKey', 'sportsKey'] as const;
export type KeyKind = (typeof KEY_KINDS)[number];

/** Only good for making something else; see RECIPES. */
export const MATERIAL_KINDS = ['cloth', 'tape', 'nails', 'gunpowder'] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const ITEM_KINDS = [
  ...WEAPON_ITEMS,
  ...AMMO_KINDS,
  ...CONSUMABLE_KINDS,
  ...CLOTHING_KINDS,
  ...VEST_KINDS,
  ...BACKPACK_KINDS,
  ...KEY_KINDS,
  /** What drinking leaves. Filled again at a water source; see WATER_POINTS. */
  'emptyBottle',
  'emptyCanteen',
  'wood',
  'scrap',
  'fuel',
  ...MATERIAL_KINDS,
  /** Bolted over a barricade's boards. */
  'steelPlate',
  'ladder',
  /** Hung where a door is gone; see HUNG_HEALTH. */
  'woodenDoor',
  'metalDoor',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export interface ItemDefinition {
  readonly name: string;
  /** Most units in one slot. */
  readonly stack: number;
  /** Units found, dropped or taken together. Ammunition is handled by the box. */
  readonly bundle: number;
  /** Most a player can hold, however many slots are free. */
  readonly limit?: number;
  /** Where in town it turns up, most likely first. Nothing for what is never placed. */
  readonly areas: readonly TownArea[];
  /** Gear that turns up by chance: how often compared to other gear, and from which night. */
  readonly find?: { readonly weight: number; readonly fromNight: number };
}

const FOOD_AREAS = ['home', 'farm', 'church'] as const;
const MEDICINE_AREAS = ['clinic', 'church', 'home'] as const;
const BLADE_AREAS = ['farm', 'garage', 'home'] as const;
const GUN_AREAS = ['plaza', 'garage', 'farm'] as const;
const CLOTHING_AREAS = ['home'] as const;
const BACKPACK_AREAS = ['home'] as const;

function find(weight: number, fromNight: number): Pick<ItemDefinition, 'find'> {
  return { find: { weight, fromNight } };
}

/** Weapons and things to wear take a slot each. */
function single(
  name: string,
  areas: readonly TownArea[],
  extra: Pick<ItemDefinition, 'find' | 'limit'> = {},
): ItemDefinition {
  return { name, stack: 1, bundle: 1, areas, ...extra };
}

export const ITEMS: Readonly<Record<ItemKind, ItemDefinition>> = {
  knife: single(WEAPONS.knife.name, BLADE_AREAS, find(3, 1)),
  bolo: single(WEAPONS.bolo.name, BLADE_AREAS),
  machete: single(WEAPONS.machete.name, BLADE_AREAS, find(3, 1)),
  sword: single(WEAPONS.sword.name, BLADE_AREAS, find(1, 2)),
  // In workshops and warehouses, and one in the start town; see CONTAINER_LOOT and supplies.ts.
  crowbar: single(WEAPONS.crowbar.name, ['garage', 'farm']),
  axe: single(WEAPONS.axe.name, ['farm', 'garage']),
  // These two are only ever made; see RECIPES.
  spikedBat: single(WEAPONS.spikedBat.name, []),
  molotov: { name: WEAPONS.molotov.name, stack: 3, bundle: 1, areas: [] },
  pistol: single(WEAPONS.pistol.name, GUN_AREAS, find(1, 1)),
  shotgun: single(WEAPONS.shotgun.name, ['farm', 'home'], find(2, 2)),
  semiAuto: single(WEAPONS.semiAuto.name, GUN_AREAS, find(2, 3)),
  machineGun: single(WEAPONS.machineGun.name, GUN_AREAS, find(1, 5)),
  sniper: single(WEAPONS.sniper.name, GUN_AREAS, find(1, 4)),

  pistolAmmo: { name: '.45 ACP rounds', stack: 60, bundle: 12, areas: ['plaza', 'home', 'garage'] },
  shotgunAmmo: { name: '12-gauge shells', stack: 25, bundle: 5, areas: ['farm', 'home'] },
  semiAutoAmmo: { name: '5.56 mm rounds', stack: 60, bundle: 20, areas: GUN_AREAS },
  machineGunAmmo: { name: '7.62 mm rounds', stack: 120, bundle: 60, areas: GUN_AREAS },
  sniperAmmo: { name: '.308 rounds', stack: 20, bundle: 5, areas: GUN_AREAS },

  sardines: { name: 'Canned sardines', stack: 5, bundle: 1, areas: FOOD_AREAS },
  cornedBeef: { name: 'Canned corned beef', stack: 5, bundle: 1, areas: FOOD_AREAS },
  fruitCocktail: { name: 'Canned fruit cocktail', stack: 5, bundle: 1, areas: FOOD_AREAS },
  mre: { name: 'MRE ration', stack: 3, bundle: 1, areas: ['plaza', 'home'], ...find(2, 1) },
  water: {
    name: 'Water bottle',
    stack: 5,
    bundle: 1,
    areas: ['church', 'home'],
  },
  /** `loaded` counts the drinks that are gone, so whatever is found is full. */
  canteen: single('Military canteen', ['plaza']),
  energyDrink: {
    name: 'Energy drink',
    stack: 5,
    bundle: 1,
    areas: ['home'],
    ...find(4, 1),
  },
  cure: { name: 'Cure injection', stack: 3, bundle: 1, areas: MEDICINE_AREAS },
  bandage: { name: 'Bandage', stack: 5, bundle: 1, areas: MEDICINE_AREAS },
  firstAidKit: { name: 'First aid kit', stack: 3, bundle: 1, areas: MEDICINE_AREAS },
  pills: { name: 'Pills', stack: 5, bundle: 1, areas: MEDICINE_AREAS },
  battery: { name: 'Batteries', stack: 5, bundle: 1, areas: ['plaza', 'home', 'garage'] },

  hoodie: single('Hoodie', CLOTHING_AREAS, find(3, 1)),
  denimJacket: single('Denim jacket', CLOTHING_AREAS, find(2, 1)),
  ridingJacket: single('Riding jacket', CLOTHING_AREAS, find(1, 3)),
  lightVest: single('Light vest', GUN_AREAS, find(2, 2)),
  policeVest: single('Police vest', GUN_AREAS, find(2, 3)),
  militaryVest: single('Military vest', GUN_AREAS, find(1, 5)),
  smallBackpack: single('Small Backpack', BACKPACK_AREAS),
  hikingBackpack: single('Hiking Backpack', BACKPACK_AREAS, find(2, 1)),
  militaryBackpack: single('Military Backpack', BACKPACK_AREAS, find(1, 4)),

  // Placed only while its vehicle is locked and there is none; see `keyPlaces`.
  tricycleKey: single('Tricycle key', ['plaza']),
  motorcycleKey: single('Motorcycle key', []),
  policeKey: single('Police car key', []),
  sportsKey: single('Sports car key', []),

  emptyBottle: { name: 'Empty bottle', stack: 5, bundle: 1, areas: [] },
  emptyCanteen: single('Empty canteen', []),
  wood: { name: 'Wood', stack: 10, bundle: 1, areas: ['farm', 'home', 'church'] },
  scrap: { name: 'Scrap', stack: 20, bundle: 1, areas: ['garage', 'plaza', 'home'] },
  // One can to a slot and three to a player, so that fetching fuel stays work for the team.
  fuel: single('Fuel can', ['garage', 'farm', 'plaza'], { limit: 3 }),

  cloth: { name: 'Cloth', stack: 10, bundle: 2, areas: ['home'] },
  tape: { name: 'Tape', stack: 10, bundle: 1, areas: ['garage'] },
  nails: { name: 'Nails', stack: 10, bundle: 2, areas: ['garage'] },
  gunpowder: { name: 'Gunpowder', stack: 10, bundle: 1, areas: ['plaza'] },
  steelPlate: { name: 'Steel plate', stack: 3, bundle: 1, areas: [] },
  ladder: single('Ladder', ['garage'], { limit: 1 }),
  woodenDoor: single('Wooden door', []),
  metalDoor: single('Metal door', []),
};

/** What one unit does to whoever uses it. */
export interface ConsumableEffect {
  readonly hunger?: number;
  readonly thirst?: number;
  readonly health?: number;
  readonly battery?: number;
  readonly cures?: true;
  /** Slows an infection for this long. */
  readonly bandageSeconds?: number;
  /** Makes the player faster for this long. */
  readonly boostSeconds?: number;
}

export const CONSUMABLES: Readonly<Record<ConsumableKind, ConsumableEffect>> = {
  sardines: { hunger: 40 },
  cornedBeef: { hunger: 50 },
  fruitCocktail: { hunger: 25, thirst: 15 },
  mre: { hunger: 90 },
  water: { thirst: 50 },
  canteen: { thirst: 100 },
  energyDrink: { boostSeconds: 45 },
  cure: { cures: true },
  bandage: { health: 15, bandageSeconds: 120 },
  firstAidKit: { health: 60 },
  pills: { health: 25 },
  battery: { battery: 60 },
};

/** Drinks in a full canteen. */
export const CANTEEN_DRINKS = 3;

/** `protection` is the share of a hit that does no harm. */
export const CLOTHING: Readonly<
  Record<ClothingKind, { readonly protection: number; readonly infectionFactor: number }>
> = {
  hoodie: { protection: 0, infectionFactor: 0.8 },
  denimJacket: { protection: 0.05, infectionFactor: 0.65 },
  ridingJacket: { protection: 0.1, infectionFactor: 0.5 },
};

export const VESTS: Readonly<Record<VestKind, { readonly protection: number }>> = {
  lightVest: { protection: 0.15 },
  policeVest: { protection: 0.3 },
  militaryVest: { protection: 0.45 },
};

/** Slots on top of the quick slots. */
export const BACKPACKS: Readonly<Record<BackpackKind, { readonly slots: number }>> = {
  smallBackpack: { slots: 12 },
  hikingBackpack: { slots: 24 },
  militaryBackpack: { slots: 36 },
};

export interface StartingSlot {
  readonly slot: number;
  readonly kind: ItemKind;
  readonly quantity: number;
  readonly loaded?: number;
}

/** Slots 0 to 5 are the quick slots. */
export const STARTING_SLOTS: readonly StartingSlot[] = [
  { slot: 0, kind: 'bolo', quantity: 1 },
  { slot: 1, kind: 'pistol', quantity: 1, loaded: WEAPONS.pistol.magazineSize },
  { slot: 2, kind: 'firstAidKit', quantity: 1 },
  { slot: 3, kind: 'bandage', quantity: 1 },
  { slot: 4, kind: 'sardines', quantity: 1 },
  { slot: 5, kind: 'water', quantity: 1 },
  { slot: 6, kind: 'pistolAmmo', quantity: 24 },
  { slot: 7, kind: 'battery', quantity: 1 },
];

function isOneOf<Kind extends string>(kinds: readonly Kind[]): (kind: string) => kind is Kind {
  const known = new Set<string>(kinds);
  return (kind): kind is Kind => known.has(kind);
}

export const isWeaponItem = isOneOf(WEAPON_ITEMS);
export const isConsumable = isOneOf(CONSUMABLE_KINDS);
export const isClothing = isOneOf(CLOTHING_KINDS);
export const isVest = isOneOf(VEST_KINDS);
export const isKey = isOneOf(KEY_KINDS);
export const isBackpack = isOneOf(BACKPACK_KINDS);
export const isMaterial = isOneOf(MATERIAL_KINDS);
