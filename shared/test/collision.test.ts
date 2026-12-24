import { describe, expect, it } from 'vitest';
import {
  directionFromAngles,
  distanceToStructure,
  hasLineOfSight,
  isWayClear,
  PLAYER_RADIUS,
  raycastStructures,
  rayCylinder,
  resolveCircle,
  STRUCTURES,
  StructureSet,
  TOWN,
  TOWN_HALF_SIZE,
  WORLD,
  type Structure,
} from '../src/index';

describe('collision', () => {
  const box: Structure = { kind: 'church', x: 10, z: 10, width: 4, depth: 4, height: 3 };

  it('pushes a circle out of a box, even from its centre', () => {
    expect(resolveCircle({ x: 7.9, z: 10 }, PLAYER_RADIUS, new StructureSet([box])).x).toBeCloseTo(
      7.6,
    );
    const escaped = resolveCircle({ x: 10, z: 10 }, PLAYER_RADIUS, new StructureSet([box]));
    expect(distanceToStructure(escaped, box)).toBeCloseTo(PLAYER_RADIUS);
  });

  it('keeps everyone inside the world', () => {
    const edge = resolveCircle({ x: 900, z: -900 }, PLAYER_RADIUS, new StructureSet([]));
    expect(edge).toEqual({
      x: WORLD.maxX - PLAYER_RADIUS,
      z: WORLD.minZ + PLAYER_RADIUS,
    });
  });

  it('stops rays at structures and lets them pass over low ones', () => {
    const origin = { x: 0, y: 1.65, z: 10 };
    const east = directionFromAngles(Math.PI / 2, 0);
    expect(raycastStructures(origin, east, 60, new StructureSet([box]))).toBeCloseTo(8);
    expect(raycastStructures(origin, east, 60, new StructureSet([{ ...box, height: 1 }]))).toBe(60);
  });

  it('hits upright cylinders at the right height', () => {
    const origin = { x: 0, y: 1.65, z: 0 };
    const hit = rayCylinder(origin, directionFromAngles(0, 0), { x: 0, z: 5 }, 0.5, 1.8);
    expect(hit?.distance).toBeCloseTo(4.5);
    expect(hit?.height).toBeCloseTo(1.65);
    const behind = rayCylinder(origin, directionFromAngles(Math.PI, 0), { x: 0, z: 5 }, 0.5, 1.8);
    expect(behind).toBeNull();
  });

  it('hits low bodies from above, through their top', () => {
    const origin = { x: 0, y: 1.65, z: 0 };
    const low = { x: 0, z: 1.5 };
    /** Aims at a height on the middle of the body. */
    const shoot = (aim: number, z = low.z) => {
      const length = Math.hypot(aim - origin.y, z);
      const direction = { x: 0, y: (aim - origin.y) / length, z: z / length };
      return rayCylinder(origin, direction, low, 0.6, 0.75);
    };
    const hit = shoot(0.4);
    // Down to the top of the body, not to the side it passed over.
    expect(hit?.distance).toBeCloseTo((0.9 / 1.25) * Math.hypot(1.25, 1.5));
    // Where it goes through the middle, so a shot at the body is no headshot.
    expect(hit?.height).toBeCloseTo(0.4);
    expect(shoot(0.7)).not.toBeNull();
    // Over the back and behind it, and into the ground in front.
    expect(shoot(0.75, 2.2)).toBeNull();
    expect(shoot(0, 0.8)).toBeNull();
  });
});

describe('line of sight', () => {
  it('is blocked by the church and clear across the plaza', () => {
    expect(hasLineOfSight({ x: 0, z: 22 }, { x: 0, z: 50 }, 1.4)).toBe(false);
    expect(hasLineOfSight({ x: -8, z: -5 }, { x: 8, z: -5 }, 1.4)).toBe(true);
  });
});

describe('structure grid', () => {
  /** Always the same numbers, from 0 to 1. */
  const numbers = (seed: number) => (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  it('finds the same as looking at every structure', () => {
    const next = numbers(7);
    // San Dalisay and what can be seen from it.
    const around = STRUCTURES.filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < 220);
    const each = around.map((box) => ({ box, single: new StructureSet([box]) }));
    const anywhere = (): number => (next() * 2 - 1) * (TOWN_HALF_SIZE - 1);
    for (let index = 0; index < 1000; index += 1) {
      const point = { x: anywhere(), z: anywhere() };
      // Every ray ends here, and nobody is pushed further than 8 metres.
      const seen = each.filter(({ box }) => distanceToStructure(point, box) <= 60);
      const inside = seen.some(({ box }) => distanceToStructure(point, box) === 0);
      if (!inside) {
        for (const feet of [0, 0.8]) {
          let plain = { ...point };
          const close = seen.filter(({ box }) => distanceToStructure(point, box) < 8);
          for (const { single } of [...close, ...close]) {
            plain = resolveCircle(plain, 0.7, single, feet);
          }
          const found = resolveCircle(point, 0.7, TOWN, feet);
          expect(Math.hypot(found.x - plain.x, found.z - plain.z)).toBeLessThan(1e-6);
        }
      }
      const direction = directionFromAngles(next() * 7, next() - 0.5);
      const origin = { x: point.x, y: 1.65, z: point.z };
      const nearest = Math.min(
        ...seen.map(({ single }) => raycastStructures(origin, direction, 60, single)),
      );
      expect(raycastStructures(origin, direction, 60)).toBeCloseTo(nearest, 6);
    }
  });

  const board: Structure = { kind: 'safehouseWall', x: 0, z: 0, width: 4, depth: 0.4, height: 2 };
  const [south, north] = [
    { x: 0, z: -3 },
    { x: 0, z: 3 },
  ];

  it('adds boards without changing the town', () => {
    const boarded = TOWN.with([board]);
    expect(hasLineOfSight(south, north, 1, boarded)).toBe(false);
    expect(hasLineOfSight(south, north, 1)).toBe(true);
    expect(resolveCircle({ x: 0, z: 0.3 }, 0.4, boarded).z).toBeCloseTo(0.6);
    expect(boarded.all).toHaveLength(STRUCTURES.length + 1);
  });

  it('lets rays through a fence, but nobody walking', () => {
    const fence = new StructureSet([{ ...board, seeThrough: true }]);
    expect(hasLineOfSight(south, north, 1, fence)).toBe(true);
    expect(resolveCircle({ x: 0, z: 0.3 }, 0.4, fence).z).toBeCloseTo(0.6);
  });

  it('ignores what is overhead', () => {
    const roof = new StructureSet([{ ...board, base: -0.3 }]);
    expect(resolveCircle({ x: 0, z: 0.3 }, 0.4, roof, -3)).toEqual({ x: 0, z: 0.3 });
    expect(resolveCircle({ x: 0, z: 0.3 }, 0.4, roof, 0).z).toBeCloseTo(0.6);
    const below = { x: 0, y: -1.35, z: -3 };
    expect(raycastStructures(below, { x: 0, y: 0, z: 1 }, 6, roof)).toBe(6);
  });

  it('sees and reaches whoever stands on something, but not whoever is behind it', () => {
    const crate = new StructureSet([{ ...board, depth: 2 }]);
    const onTop = { x: 0, y: 2, z: 0 };
    expect(hasLineOfSight(south, onTop, 1, crate)).toBe(true);
    expect(hasLineOfSight(onTop, north, 1, crate)).toBe(true);
    expect(hasLineOfSight(south, { ...onTop, y: 0 }, 1, crate)).toBe(false);
    expect(hasLineOfSight(south, { ...north, y: 2 }, 1, crate)).toBe(false);
  });

  it('finds no way straight through a fence', () => {
    const fence = new StructureSet([{ ...board, seeThrough: true }]);
    expect(isWayClear(south, north, fence)).toBe(false);
    expect(isWayClear(south, { x: 5, z: -3 }, fence)).toBe(true);
  });
});
