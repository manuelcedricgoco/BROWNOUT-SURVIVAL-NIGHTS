import type { Rectangle } from '../buildings.js';
import { ITEM_SPAWNS, type ItemSpawn, type RegionId } from '../world.js';

/** A part of the island whose finds and residents appear together, when someone comes near for the first time that day. */
export interface Region {
  readonly id: RegionId;
  /** Around all of its spots. */
  readonly area: Rectangle;
  readonly spots: readonly ItemSpawn[];
}

function regions(): Region[] {
  const sorted = new Map<RegionId, ItemSpawn[]>();
  for (const spot of ITEM_SPAWNS) {
    const spots = sorted.get(spot.region) ?? [];
    spots.push(spot);
    sorted.set(spot.region, spots);
  }
  return [...sorted].map(([id, spots]) => {
    const [xs, zs] = [spots.map(({ x }) => x), spots.map(({ z }) => z)];
    const [west, east] = [Math.min(...xs), Math.max(...xs)];
    const [south, north] = [Math.min(...zs), Math.max(...zs)];
    const area = {
      x: (west + east) / 2,
      z: (south + north) / 2,
      width: east - west,
      depth: north - south,
    };
    return { id, area, spots };
  });
}

export const REGIONS: readonly Region[] = regions();

/** Land wakes up when someone is this close to it, in metres. Further than anyone can see an item. */
export const WAKE_DISTANCE = 130;
/** Zombies further than this from everyone stand still, in metres. */
export const SLEEP_DISTANCE = 150;
