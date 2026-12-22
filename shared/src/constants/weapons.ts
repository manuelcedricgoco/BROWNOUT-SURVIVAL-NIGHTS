export const WEAPON_IDS = ['bolo', 'pistol', 'shotgun'] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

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
  /** Zero means the weapon does not use ammunition. */
  readonly magazineSize: number;
  readonly reloadMs: number;
}

export const WEAPONS: Readonly<Record<WeaponId, WeaponDefinition>> = {
  bolo: {
    name: 'Bolo',
    damage: 45,
    range: 2.4,
    cooldownMs: 600,
    pellets: 1,
    spread: 0,
    hitPadding: 0.45,
    magazineSize: 0,
    reloadMs: 0,
  },
  pistol: {
    name: 'Service Pistol',
    damage: 34,
    range: 60,
    cooldownMs: 250,
    pellets: 1,
    spread: 0.008,
    hitPadding: 0.1,
    magazineSize: 12,
    reloadMs: 1500,
  },
  shotgun: {
    name: 'Farm Shotgun',
    damage: 20,
    range: 22,
    cooldownMs: 900,
    pellets: 8,
    spread: 0.07,
    hitPadding: 0.05,
    magazineSize: 5,
    reloadMs: 2600,
  },
};

export const HEADSHOT_MULTIPLIER = 2;
