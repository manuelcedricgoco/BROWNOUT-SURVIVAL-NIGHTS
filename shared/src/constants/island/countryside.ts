import type { Rectangle } from '../buildings.js';
import type { Point, Structure } from '../world.js';
import { BULWARK, ISLAND_ROADS, OUTSIDE_SITES, TOWN_SITES, WORLD } from './layout.js';
import { putUp, type PlacedBuilding, type PlanId, type Turn } from './plans.js';
import { isLand, mountainHeight, noise } from './shape.js';

/**
 * Lone houses, trees, rocks and wrecks between the towns and places. They come from a fixed pattern instead of random
 * numbers, so the island is the same for everybody, every time.
 */

const SITES: readonly Rectangle[] = [...Object.values(TOWN_SITES), ...Object.values(OUTSIDE_SITES)];

function gapTo({ x, z }: Point, area: Rectangle, half: number): number {
  return (
    Math.max(Math.abs(x - area.x) - area.width / 2, Math.abs(z - area.z) - area.depth / 2) - half
  );
}

/** Open land on all sides, away from roads and from everything in layout.ts. */
function isOpen(at: Point, half: number, room: { road: number; site: number }): boolean {
  if (Math.abs(at.z - BULWARK.z) < half + 6) return false;
  if (ISLAND_ROADS.some((road) => gapTo(at, road, half) < room.road)) return false;
  if (SITES.some((site) => gapTo(at, site, half) < room.site)) return false;
  // Wide enough for every zombie to walk between this and a mountain or the sea.
  const reach = half + 3;
  return [-1, 0, 1].every((x) =>
    [-1, 0, 1].every((z) => {
      const point = [at.x + x * reach, at.z + z * reach] as const;
      return isLand(...point) && mountainHeight(...point) === 0;
    }),
  );
}

/** One point in every square of so many metres, somewhere in its middle. */
function* scatter(step: number, seed: number): Generator<Point & { readonly roll: number }> {
  for (let x = WORLD.minX; x < WORLD.maxX; x += step) {
    for (let z = WORLD.minZ; z < WORLD.maxZ; z += step) {
      const shift = (salt: number): number => 0.2 + 0.6 * noise(x + seed, z + salt);
      // Halves of a metre, which are easy to read in a failing test.
      const at = (value: number): number => Math.round(value * 2) / 2;
      yield {
        x: at(x + shift(3) * step),
        z: at(z + shift(11) * step),
        roll: noise(x + seed + 7, z + seed),
      };
    }
  }
}

const HOMES: readonly PlanId[] = ['kubo', 'smallHouse', 'kubo', 'barn', 'smallHouse', 'largeHouse'];
const HOME_STEP = 40;

function homes(): PlacedBuilding[] {
  const found: PlacedBuilding[] = [];
  for (const { x, z, roll } of scatter(HOME_STEP, 5)) {
    // The largest is 12 m long.
    if (!isOpen({ x, z }, 6, { road: 3, site: 4 })) continue;
    const plan = HOMES[Math.floor(roll * HOMES.length)] ?? 'kubo';
    const front = Math.floor(roll * 97) % 4;
    found.push(putUp(plan, { x, z }, front as Turn));
  }
  return found;
}

export const LONE_HOMES: readonly PlacedBuilding[] = homes();

function isClearOf(at: Point, half: number, others: readonly Rectangle[], room: number): boolean {
  return others.every((other) => gapTo(at, other, half) >= room);
}

function scenery(): Structure[] {
  const found: Structure[] = [];
  for (const { x, z, roll } of scatter(44, 23)) {
    // Beside the road, where someone left it.
    const road = ISLAND_ROADS.find((other) => {
      const gap = gapTo({ x, z }, other, 0);
      return gap > 0 && gap < 12 && Math.min(other.width, other.depth) === 5;
    });
    if (!road) continue;
    const kind = roll < 0.5 ? 'car' : roll < 0.75 ? 'jeepney' : 'truck';
    const [length, across, height] = {
      car: [4.2, 2, 1.5],
      jeepney: [6, 2.2, 2.4],
      truck: [7, 2.6, 2.9],
    }[kind] as [number, number, number];
    const alongX = road.width > road.depth;
    const box = { width: alongX ? length : across, depth: alongX ? across : length };
    if (!isOpen({ x, z }, length / 2, { road: 0.5, site: 3 })) continue;
    if (!isClearOf({ x, z }, length / 2, LONE_HOMES, 3)) continue;
    found.push({ kind, x, z, ...box, height });
  }
  for (const { x, z, roll } of scatter(36, 41)) {
    const size = 2 + Math.floor(roll * 5) / 2;
    if (!isOpen({ x, z }, size / 2, { road: 3, site: 3 })) continue;
    if (!isClearOf({ x, z }, size / 2, [...LONE_HOMES, ...found], 3)) continue;
    found.push({ kind: 'rock', x, z, width: size, depth: size, height: 1.8 + size / 2 });
  }
  // Trees everywhere, and more between them in the woods.
  for (const [seed, least, more] of [
    [61, 0.5, 0.5],
    [97, 0.1, 0.9],
  ] as const) {
    for (const { x, z, roll } of scatter(13, seed)) {
      const wood = noise(Math.floor(x / 60), Math.floor(z / 60));
      if (roll > least + wood * more) continue;
      if (!isOpen({ x, z }, 0.3, { road: 1.5, site: 1.5 })) continue;
      if (!isClearOf({ x, z }, 0.3, [...LONE_HOMES, ...found], 2.6)) continue;
      found.push({ kind: 'tree', x, z, width: 0.6, depth: 0.6, height: 7 });
    }
  }
  return found;
}

export const SCENERY: readonly Structure[] = scenery();

/** Where the horde comes from between the towns. */
export const COUNTRY_SPAWNS: readonly Point[] = [...scatter(34, 83)]
  .filter((at) => isOpen(at, 1, { road: -10, site: 2 }))
  .filter((at) => isClearOf(at, 1, [...LONE_HOMES, ...SCENERY], 1))
  .map(({ x, z }) => ({ x, z }));
