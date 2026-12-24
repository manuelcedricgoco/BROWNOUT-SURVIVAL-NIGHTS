export const WEAPON_IDS = [
  'fists',
  'knife',
  'bolo',
  'machete',
  'sword',
  'spikedBat',
  'crowbar',
  'axe',
  'molotov',
  'pistol',
  'shotgun',
  'semiAuto',
  'machineGun',
  'sniper',
] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

/** One kind for each gun. */
export const AMMO_KINDS = [
  'pistolAmmo',
  'shotgunAmmo',
  'semiAutoAmmo',
  'machineGunAmmo',
  'sniperAmmo',
] as const;
export type AmmoKind = (typeof AMMO_KINDS)[number];

export interface WeaponDefinition {
  readonly name: string;
  readonly damage: number;
  readonly range: number;
  readonly cooldownMs: number;
  /** Rays per attack. */
  readonly pellets: number;
  /** Maximum random deviation in radians, applied by the server. */
  readonly spread: number;
  /** Extra hit radius. Melee swings are forgiving; bullets are not. */
  readonly hitPadding: number;
  /** Null for melee weapons, which then have no magazine either. */
  readonly ammo: AmmoKind | null;
  readonly magazineSize: number;
  readonly reloadMs: number;
  /** How far away an attack can be heard, in metres. */
  readonly noise: number;
  /** Leaves the hand and is used up. What it does then is in constants/fire.ts. */
  readonly thrown?: true;
}

function melee(
  name: string,
  numbers: Pick<WeaponDefinition, 'damage' | 'range' | 'cooldownMs' | 'noise'>,
): WeaponDefinition {
  return {
    name,
    ...numbers,
    pellets: 1,
    spread: 0,
    hitPadding: 0.45,
    ammo: null,
    magazineSize: 0,
    reloadMs: 0,
  };
}

export const WEAPONS: Readonly<Record<WeaponId, WeaponDefinition>> = {
  /** What is left when no weapon is in hand. Not an item. */
  fists: melee('Fists', { damage: 15, range: 1.7, cooldownMs: 500, noise: 5 }),
  knife: melee('Knife', { damage: 30, range: 1.9, cooldownMs: 350, noise: 4 }),
  bolo: melee('Bolo', { damage: 45, range: 2.4, cooldownMs: 600, noise: 7 }),
  machete: melee('Machete', { damage: 55, range: 2.4, cooldownMs: 600, noise: 7 }),
  sword: melee('Sword', { damage: 70, range: 2.8, cooldownMs: 750, noise: 7 }),
  spikedBat: melee('Spiked bat', { damage: 62, range: 2.5, cooldownMs: 700, noise: 7 }),
  /** Slower than a bolo, but it opens doors. */
  crowbar: melee('Crowbar', { damage: 40, range: 2.2, cooldownMs: 650, noise: 7 }),
  /** Heavy, but it fells a tree in three strokes; see CHOP. */
  axe: melee('Axe', { damage: 60, range: 2.3, cooldownMs: 900, noise: 8 }),
  molotov: {
    ...melee('Molotov cocktail', { damage: 0, range: 0, cooldownMs: 1000, noise: 4 }),
    thrown: true,
  },
  pistol: {
    name: 'Service pistol',
    damage: 34,
    range: 60,
    cooldownMs: 250,
    pellets: 1,
    spread: 0.008,
    hitPadding: 0.1,
    ammo: 'pistolAmmo',
    magazineSize: 12,
    reloadMs: 1500,
    noise: 38,
  },
  shotgun: {
    name: 'Farm shotgun',
    damage: 20,
    range: 22,
    cooldownMs: 900,
    pellets: 8,
    spread: 0.07,
    hitPadding: 0.05,
    ammo: 'shotgunAmmo',
    magazineSize: 5,
    reloadMs: 2600,
    noise: 52,
  },
  semiAuto: {
    name: 'Semi-automatic rifle',
    damage: 48,
    range: 80,
    cooldownMs: 300,
    pellets: 1,
    spread: 0.006,
    hitPadding: 0.08,
    ammo: 'semiAutoAmmo',
    magazineSize: 20,
    reloadMs: 2200,
    noise: 48,
  },
  machineGun: {
    name: 'Machine gun',
    damage: 30,
    range: 70,
    cooldownMs: 100,
    pellets: 1,
    spread: 0.03,
    hitPadding: 0.08,
    ammo: 'machineGunAmmo',
    magazineSize: 60,
    reloadMs: 4500,
    noise: 56,
  },
  sniper: {
    name: 'Sniper rifle',
    damage: 170,
    range: 120,
    cooldownMs: 1500,
    pellets: 1,
    spread: 0,
    hitPadding: 0.1,
    ammo: 'sniperAmmo',
    magazineSize: 5,
    reloadMs: 3000,
    noise: 60,
  },
};

export const HEADSHOT_MULTIPLIER = 2;
