import { WEAPON_IDS, WEAPONS, type PlayerState, type WeaponId } from '@brownout/shared';

export function ownsWeapon(player: PlayerState, weapon: WeaponId): boolean {
  return weapon !== 'shotgun' || player.inventory.shotgun > 0;
}

export function nextWeapon(player: PlayerState): WeaponId {
  const owned = WEAPON_IDS.filter((weapon) => ownsWeapon(player, weapon));
  return owned[(owned.indexOf(player.weapon) + 1) % owned.length] ?? player.weapon;
}

/** Rounds in the weapon and in reserve, or null for weapons that need none. */
export function ammoOf(player: PlayerState): { magazine: number; reserve: number } | null {
  switch (player.weapon) {
    case 'bolo':
      return null;
    case 'pistol':
      return { magazine: player.pistolMagazine, reserve: player.inventory.pistolAmmo };
    case 'shotgun':
      return { magazine: player.shotgunMagazine, reserve: player.inventory.shotgunAmmo };
  }
}

export function weaponName(weapon: WeaponId): string {
  return WEAPONS[weapon].name;
}
