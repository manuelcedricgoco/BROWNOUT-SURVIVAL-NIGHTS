import { isLand, mountainHeight, TOWN_SITES, VOLCANO } from '@brownout/shared';

/** What the land looks like: green plains, the dark highlands, the burnt city, and ash around the volcano. */
export type Biome = 'plains' | 'highland' | 'city' | 'ash';

const { ulap, kalawang, abuhan } = TOWN_SITES;
/** Around the volcano and the town under it. */
const ASH = { x: (VOLCANO.x + abuhan.x) / 2, z: (VOLCANO.z + abuhan.z) / 2 - 12, radius: 122 };
const CITY_EDGE = 8;

export function biomeAt(x: number, z: number): Biome {
  if (
    Math.abs(x - kalawang.x) < kalawang.width / 2 + CITY_EDGE &&
    Math.abs(z - kalawang.z) < kalawang.depth / 2 + CITY_EDGE
  ) {
    return 'city';
  }
  if ((x - ASH.x) ** 2 + (z - ASH.z) ** 2 < ASH.radius ** 2) return 'ash';
  const [across, along] = [(x - ulap.x - 15) / 125, (z - ulap.z - 5) / 98];
  return across ** 2 + along ** 2 < 1 ? 'highland' : 'plains';
}

/** Whether the sea is within so many metres. */
export function isShore(x: number, z: number, metres: number): boolean {
  return (
    !isLand(x - metres, z) ||
    !isLand(x + metres, z) ||
    !isLand(x, z - metres) ||
    !isLand(x, z + metres)
  );
}

/** Land one can walk on. */
export function isOpenLand(x: number, z: number): boolean {
  return isLand(x, z) && mountainHeight(x, z) === 0;
}
