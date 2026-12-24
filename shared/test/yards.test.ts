import { describe, expect, it } from 'vitest';
import {
  distanceSquared,
  distanceToStructure,
  PLAN_BUILDINGS,
  PLAYER_RADIUS,
  resolveCircle,
  ROADS,
  STRUCTURES,
  YARD,
  YARDS,
  ZOMBIES,
  type Rectangle,
} from '../src/index.js';

const touch = (a: Rectangle, b: Rectangle): boolean =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 1e-6 &&
  Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 1e-6;

describe('yards', () => {
  it('belong to about two of three homes, in every part of the island', () => {
    const homes = PLAN_BUILDINGS.filter(({ plan }) => /kubo|House/.test(plan)).length;
    expect(YARDS.length / homes).toBeGreaterThan(0.6);
    expect(YARDS.length / homes).toBeLessThan(0.7);
    expect(new Set(YARDS.map(({ home }) => home.plan)).size).toBe(3);
  });

  it('touch nothing but their house', () => {
    for (const yard of YARDS) {
      const own = new Set([...yard.home.structures, ...yard.fences]);
      expect(STRUCTURES.filter((box) => !own.has(box) && touch(yard, box))).toEqual([]);
      expect(ROADS.some((road) => touch(yard, road))).toBe(false);
    }
  });

  it('leave a gate that the widest of the dead fit through, and are closed elsewhere', () => {
    const widest = Math.max(...Object.values(ZOMBIES).map(({ radius }) => radius));
    expect(YARD.gate).toBeGreaterThan(2 * widest + 0.2);
    for (const { gate, fences, ...yard } of YARDS) {
      expect(distanceSquared(resolveCircle(gate, 1), gate)).toBeLessThan(1e-9);
      // All the way round, one is stopped or at the gate or at the house.
      const [halfX, halfZ] = [
        yard.width / 2 - YARD.thickness / 2,
        yard.depth / 2 - YARD.thickness / 2,
      ];
      for (let step = -1; step <= 1; step += 0.02) {
        for (const [dx, dz] of [
          [step, 1],
          [step, -1],
          [1, step],
          [-1, step],
        ] as const) {
          const at = { x: yard.x + dx * halfX, z: yard.z + dz * halfZ };
          const isShut = [...fences, yard.home].some(
            (box) => distanceToStructure(at, box) < PLAYER_RADIUS,
          );
          const isGate = Math.sqrt(distanceSquared(at, gate)) <= YARD.gate / 2;
          expect(isShut || isGate, `${at.x} ${at.z}`).toBe(true);
        }
      }
    }
  });
});
