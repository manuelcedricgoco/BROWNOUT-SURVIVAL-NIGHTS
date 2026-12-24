import { describe, expect, it } from 'vitest';
import {
  BLOCK_IDS,
  BULWARK,
  CELL,
  distanceToStructure,
  ISLAND_ROADS,
  isLand,
  ITEM_SPAWNS,
  mountainHeight,
  OUTSIDE_IDS,
  PLACES,
  PLAN_BUILDINGS,
  PLAN_IDS,
  PLANS,
  putUp,
  REGIONS,
  resolveCircle,
  ROADS,
  SHAPE_STRUCTURES,
  START_TOWN_IDS,
  STRUCTURES,
  TOWN_AREAS,
  TOWN_BUILDINGS,
  TOWN_IDS,
  TOWN_SITES,
  townAt,
  WORLD,
  type Point,
  type Rectangle,
} from '../src/index';

const isOpen = ({ x, z }: Point): boolean => isLand(x, z) && mountainHeight(x, z) === 0;

function* cells(): Generator<Point> {
  for (let x = WORLD.minX + CELL / 2; x < WORLD.maxX; x += CELL) {
    for (let z = WORLD.minZ + CELL / 2; z < WORLD.maxZ; z += CELL) yield { x, z };
  }
}

const touches = (a: Rectangle, b: Rectangle): boolean =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 1e-6 &&
  Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 1e-6;

describe('the shape of the island', () => {
  it('is about six times the old town, with sea all around', () => {
    const open = [...cells()].filter(isOpen).length * CELL ** 2;
    expect(open).toBeGreaterThan(300_000);
    expect(open).toBeLessThan(360_000);
    for (const at of cells()) {
      const isEdge =
        at.x < WORLD.minX + CELL ||
        at.x > WORLD.maxX - CELL ||
        at.z < WORLD.minZ + CELL ||
        at.z > WORLD.maxZ - CELL;
      if (isEdge) expect(isLand(at.x, at.z), JSON.stringify(at)).toBe(false);
    }
  });

  it('is one piece without its mountains', () => {
    const key = ({ x, z }: Point): string => `${x} ${z}`;
    const open = new Map([...cells()].filter(isOpen).map((at) => [key(at), at]));
    const queue = [open.get('4 4')];
    open.delete('4 4');
    for (const at of queue) {
      if (!at) throw new Error('The plaza is not on land');
      for (const [dx, dz] of [
        [CELL, 0],
        [-CELL, 0],
        [0, CELL],
        [0, -CELL],
      ] as const) {
        const next = open.get(key({ x: at.x + dx, z: at.z + dz }));
        if (next) queue.push(next);
        if (next) open.delete(key(next));
      }
    }
    // Pockets between a mountain and the sea, which nothing leads to and where nothing lies.
    for (const at of open.values()) {
      const near = ITEM_SPAWNS.find((spot) => Math.hypot(spot.x - at.x, spot.z - at.z) < CELL);
      expect(near, key(at)).toBeUndefined();
    }
    expect(open.size).toBeLessThan(60);
  });

  it('stops whoever walks into the sea or a mountain', () => {
    const coast = SHAPE_STRUCTURES.filter(({ kind }) => kind !== 'bulwark');
    expect(coast.length).toBeGreaterThan(200);
    for (const box of coast) {
      const { x, z } = resolveCircle({ x: box.x + box.width / 2 - 0.1, z: box.z }, 0.35);
      const inside = distanceToStructure({ x, z }, box) < 0.34;
      // In the middle of a mountain one is only pushed on, but nobody gets there.
      const alone = isOpen({ x: box.x + box.width / 2 + 1, z: box.z });
      if (alone) expect(inside, JSON.stringify(box)).toBe(false);
    }
  });

  it('has a wall across it with gaps wide enough for a car', () => {
    const wall = STRUCTURES.filter(({ kind, z }) => kind === 'bulwark' && z === BULWARK.z);
    const isFree = (x: number): boolean =>
      isOpen({ x, z: BULWARK.z }) && wall.every((box) => Math.abs(box.x - x) > box.width / 2);
    const gaps: number[] = [];
    let width = 0;
    for (let x = WORLD.minX + 0.25; x < WORLD.maxX; x += 0.5) {
      if (isFree(x)) width += 0.5;
      else if (width > 0) {
        gaps.push(width);
        width = 0;
      }
    }
    expect(gaps).toEqual([5, 8, 5]);
  });
});

describe('building plans', () => {
  it.each(PLAN_IDS)('%s has its spots inside and turns around its middle', (id) => {
    const plan = PLANS[id];
    for (const turn of [0, 1, 2, 3] as const) {
      const built = putUp(id, { x: 100, z: -50 }, turn);
      expect([built.width, built.depth]).toEqual(
        turn % 2 ? [plan.depth, plan.width] : [plan.width, plan.depth],
      );
      for (const box of [
        ...built.structures,
        ...built.spots.map((at) => ({ ...at, width: 0, depth: 0 })),
      ]) {
        expect(Math.abs(box.x - 100) + box.width / 2).toBeLessThanOrEqual(built.width / 2 + 1e-9);
        expect(Math.abs(box.z + 50) + box.depth / 2).toBeLessThanOrEqual(built.depth / 2 + 1e-9);
      }
    }
    expect(plan.spots.length).toBeGreaterThanOrEqual(3);
  });
});

describe('towns', () => {
  it.each(START_TOWN_IDS)('%s has room for all supplies near its plaza', (id) => {
    const { x, z } = TOWN_SITES[id];
    const near = ITEM_SPAWNS.filter(
      (spot) => spot.region === id && Math.hypot(spot.x - x, spot.z - z) < 65,
    );
    expect(near.length).toBeGreaterThanOrEqual(80);
    expect(new Set(near.map(({ area }) => area))).toEqual(new Set(TOWN_AREAS));
  });

  it('do not touch each other, and Kalawang is the largest', () => {
    const sites = TOWN_IDS.map((id) => TOWN_SITES[id]);
    sites.forEach((site, index) => {
      for (const other of sites.slice(index + 1)) expect(touches(site, other)).toBe(false);
      expect(townAt(site)).toBe(TOWN_IDS[index]);
    });
    expect(TOWN_BUILDINGS.kalawang.length).toBeGreaterThanOrEqual(25);
    const heights = TOWN_BUILDINGS.kalawang.map(({ height }) => height);
    expect(Math.max(...heights)).toBe(20);
  });

  it('and everything else stands on open land, off the roads', () => {
    for (const { plan, x, z, width, depth } of PLAN_BUILDINGS) {
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const corner = { x: x + (dx * width) / 2, z: z + (dz * depth) / 2 };
        expect(isOpen(corner), `${plan} at ${x}, ${z}`).toBe(true);
      }
    }
    // The older roads of San Dalisay are looked at in places.test.ts.
    const blocked = ISLAND_ROADS.flatMap((road) =>
      STRUCTURES.filter((box) => !box.walkOver && touches(road, box)).map(
        (box) => `${box.kind} at ${box.x}, ${box.z}`,
      ),
    );
    expect(blocked).toEqual([]);
    for (const road of ROADS) {
      for (let along = 0; along <= 1; along += 0.05) {
        const at =
          road.width > road.depth
            ? { x: road.x + (along - 0.5) * road.width, z: road.z }
            : { x: road.x, z: road.z + (along - 0.5) * road.depth };
        expect(isOpen(at), JSON.stringify(at)).toBe(true);
      }
    }
  });
});

describe('regions', () => {
  it('hold every spot once', () => {
    expect(REGIONS.flatMap(({ spots }) => spots)).toHaveLength(ITEM_SPAWNS.length);
    const seen = new Set(ITEM_SPAWNS.map(({ x, z }) => `${x} ${z}`));
    expect(seen.size).toBe(ITEM_SPAWNS.length);
  });

  it('are small enough to wake up as a whole', () => {
    for (const { id, area } of REGIONS) {
      if (id === 'outskirts') continue;
      expect(Math.max(area.width, area.depth), id).toBeLessThanOrEqual(150);
    }
  });

  it('include every place, with room for what is found there', () => {
    const ids = new Set(REGIONS.map(({ id }) => id));
    for (const id of [...OUTSIDE_IDS, ...BLOCK_IDS]) {
      expect(ids.has(id), id).toBe(true);
      expect(PLACES[id].residents).toBeGreaterThan(0);
    }
  });
});
