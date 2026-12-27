import type { Rectangle } from '../buildings.js';
import type { Point, Structure } from '../world.js';
import { OUTSIDE_IDS, OUTSIDE_SITES, START_TOWN_IDS, TOWN_SITES, WORLD } from './layout.js';
import { isLand, mountainHeight, noise } from './shape.js';
import type { Yard } from './yards.js';

/**
 * Trees near the safehouses, heaps of scrap and more water pumps. They take what room the towns left, so nothing else has to know
 * about them, and come from a fixed pattern, like the countryside.
 */

/** At least so many trees stand within `near` metres of every safehouse. */
export const GROVE = { trees: 46, near: 60 } as const;
/** In every other place, and in Kalawang, one tree is planted for so many square metres. */
const SQUARE_METRES_PER_TREE = 450;
/** Heaps in each start town, no further from its safehouse than this and so far apart, in metres. */
export const HEAPS = { inTown: 3, near: 75, apart: 22 } as const;
/** Pumps in each start town, counting those that are there. The first is close to the safehouse. */
export const PUMPS = { inTown: 2, close: 40, near: 60, apart: 25 } as const;

const TREE = { width: 0.6, depth: 0.6, height: 7 } as const;
const HEAP = { width: 1.7, depth: 1.7, height: 0.8 } as const;
const PUMP = { width: 0.6, depth: 0.6, height: 1.3 } as const;

/** Places with more than one heap. */
const LARGE: ReadonlySet<string> = new Set(['airfield', 'refinery', 'navalBase', 'dam']);

/** What is there already, and what has to stay free. */
export interface Taken {
  readonly structures: readonly Structure[];
  readonly yards: readonly Yard[];
  readonly roads: readonly Rectangle[];
  /** Every door and window. */
  readonly openings: readonly Rectangle[];
  readonly buildings: readonly Rectangle[];
  /** Where people, the dead and things appear. */
  readonly points: readonly Point[];
  readonly parked: readonly Point[];
  readonly plazas: readonly Rectangle[];
  /** Each gets a pump. */
  readonly barns: readonly Rectangle[];
  /** The middle of each safehouse. */
  readonly homes: Readonly<Record<string, Point>>;
}

/** Places to look at before giving up. */
const ATTEMPTS = 1500;

/** Room for the widest of the dead to walk past, and in front of doors and gates, in metres. */
const ROOM = { structure: 1.8, yard: 1.8, gate: 3.5, road: 0.8, opening: 3, point: 1.6, parked: 4 };

function gap(a: Rectangle, b: Rectangle): number {
  return Math.max(
    Math.abs(a.x - b.x) - (a.width + b.width) / 2,
    Math.abs(a.z - b.z) - (a.depth + b.depth) / 2,
  );
}

const asArea = ({ x, z }: Point): Rectangle => ({ x, z, width: 0, depth: 0 });
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

export function plant(taken: Taken): Structure[] {
  const placed: Structure[] = [];

  const isFree = (area: Rectangle, from: Taken): boolean =>
    isLand(area.x, area.z) &&
    mountainHeight(area.x, area.z) === 0 &&
    [...from.structures, ...placed].every(
      (box) => box.walkOver || gap(area, box) >= ROOM.structure,
    ) &&
    from.yards.every(
      (yard) => gap(area, yard) >= ROOM.yard && gap(area, asArea(yard.gate)) >= ROOM.gate,
    ) &&
    from.roads.every((road) => gap(area, road) >= ROOM.road) &&
    from.plazas.every((plaza) => gap(area, plaza) >= 0) &&
    from.buildings.every((building) => gap(area, building) >= ROOM.structure) &&
    from.openings.every((opening) => gap(area, opening) >= ROOM.opening) &&
    from.points.every((point) => gap(area, asArea(point)) >= ROOM.point) &&
    from.parked.every((point) => gap(area, asArea(point)) >= ROOM.parked);

  /** Free spots within a rectangle, in an order that looks like chance. */
  const spots = function* (
    within: Rectangle,
    size: Pick<Rectangle, 'width' | 'depth'>,
    seed: number,
  ): Generator<Point> {
    // Nothing further away can matter, which leaves far less to compare with.
    const near = (box: Rectangle): boolean => gap(within, box) < ROOM.parked + 3;
    const close: Taken = {
      ...taken,
      structures: taken.structures.filter(near),
      yards: taken.yards.filter(near),
      roads: taken.roads.filter(near),
      openings: taken.openings.filter(near),
      buildings: taken.buildings.filter(near),
      points: taken.points.filter((point) => near(asArea(point))),
      parked: taken.parked.filter((point) => near(asArea(point))),
    };
    const place = (middle: number, length: number, roll: number): number =>
      Math.round((middle + (roll - 0.5) * (length - 2)) * 2) / 2;
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const x = place(within.x, within.width, noise(attempt, seed));
      const z = place(within.z, within.depth, noise(attempt, seed + 7));
      if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) continue;
      if (isFree({ x, z, ...size }, close)) yield { x, z };
    }
  };
  const around = (home: Point, reach: number): Rectangle => ({
    ...{ x: home.x, z: home.z, width: 2 * reach, depth: 2 * reach },
  });

  START_TOWN_IDS.forEach((town, index) => {
    const home = taken.homes[town] ?? TOWN_SITES[town];
    const farFrom = (kind: Structure['kind'], at: Point, apart: number): boolean =>
      [...taken.structures, ...placed].every(
        (box) => box.kind !== kind || distance(box, at) >= apart,
      );
    const count = (kind: Structure['kind'], reach: number): number =>
      [...taken.structures, ...placed].filter(
        (box) => box.kind === kind && distance(box, home) < reach,
      ).length;

    let heaps = 0;
    for (const at of spots(around(home, HEAPS.near), HEAP, 100 + index)) {
      if (heaps >= HEAPS.inTown) break;
      if (distance(at, home) > HEAPS.near || !farFrom('scrapHeap', at, HEAPS.apart)) continue;
      placed.push({ kind: 'scrapHeap', ...at, ...HEAP });
      heaps += 1;
    }
    // The first of them close by.
    for (const reach of [PUMPS.close, PUMPS.near]) {
      const wanted = reach === PUMPS.close ? 1 : PUMPS.inTown;
      if (count('pump', reach) >= wanted) continue;
      for (const at of spots(around(home, reach), PUMP, 200 + index)) {
        if (distance(at, home) >= reach || !farFrom('pump', at, PUMPS.apart)) continue;
        placed.push({ kind: 'pump', ...at, ...PUMP });
        break;
      }
    }
  });
  const elsewhere = [
    ...OUTSIDE_IDS.map((id) => [id, OUTSIDE_SITES[id]] as const),
    ['kalawang', TOWN_SITES.kalawang] as const,
  ];
  elsewhere.forEach(([id, site], index) => {
    let left = id === 'kalawang' ? 3 : LARGE.has(id) ? 2 : 1;
    for (const at of spots(site, HEAP, 400 + index)) {
      if (left === 0) break;
      placed.push({ kind: 'scrapHeap', ...at, ...HEAP });
      left -= 1;
    }
  });
  for (const barn of taken.barns) {
    const around = { x: barn.x, z: barn.z, width: barn.width + 14, depth: barn.depth + 14 };
    if ([...taken.structures, ...placed].some((box) => box.kind === 'pump' && gap(around, box) < 0))
      continue;
    for (const at of spots(around, PUMP, 500)) {
      placed.push({ kind: 'pump', ...at, ...PUMP });
      break;
    }
  }
  // Trees come last, because they fit anywhere.
  const plantTrees = (within: Rectangle, seed: number, count: number, reach = Infinity): void => {
    let left = count;
    for (const at of spots(within, TREE, seed)) {
      if (left <= 0) break;
      if (distance(at, within) >= reach) continue;
      placed.push({ kind: 'tree', ...at, ...TREE });
      left -= 1;
    }
  };
  START_TOWN_IDS.forEach((town, index) => {
    const home = taken.homes[town] ?? TOWN_SITES[town];
    const there = taken.structures.filter(
      ({ kind, x, z }) => kind === 'tree' && distance({ x, z }, home) < GROVE.near,
    ).length;
    plantTrees(around(home, GROVE.near), 300 + index, GROVE.trees - there, GROVE.near);
  });
  elsewhere.forEach(([, site], index) => {
    plantTrees(site, 600 + index, (site.width * site.depth) / SQUARE_METRES_PER_TREE);
  });
  return placed;
}
