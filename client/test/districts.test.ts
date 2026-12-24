import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { distanceToStructure, isLand, mountainHeight, ROADS, STRUCTURES } from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { Districts, wantedDistricts, type Tiles } from '../src/environment/Districts';
import { districts, fields, LAMPS, townPieces, WAY_SIGNS } from '../src/environment/townPieces';

const SIZE = 40;
const NOTHING: ReadonlySet<string> = new Set();

describe('which squares are wanted', () => {
  it('are those in sight and a little more, the nearest first', () => {
    const { build, drop } = wantedDistricts({ x: 10, z: 0 }, 60, NOTHING, SIZE);
    expect(build[0]).toBe('0,0');
    expect(build[1]).toBe('1,0');
    expect(build).toContain('3,0');
    // Its edge is 100 metres away, exactly as far as is built; the next one is further.
    expect(build).toContain('-2,0');
    expect(build).not.toContain('4,0');
    expect(new Set(build).size).toBe(build.length);
    expect(drop).toEqual([]);
  });

  it('are not built twice, and dropped only well out of sight', () => {
    const built = new Set(['0,0', '4,0', '5,0']);
    const { build, drop } = wantedDistricts({ x: 0, z: 0 }, 60, built, SIZE);
    expect(build).not.toContain('0,0');
    // 140 and 180 metres away.
    expect(drop).toEqual(['5,0']);
    expect(wantedDistricts({ x: 0, z: 0 }, 0, built, SIZE)).toEqual({
      build: [],
      drop: [...built],
    });
  });
});

describe('building squares', () => {
  function setUp(cost: number, steps = 1) {
    let time = 0;
    const log: string[] = [];
    const mesh = (key: string) =>
      ({
        name: key,
        setEnabled: () => undefined,
        getBoundingInfo: () => ({
          boundingBox: { minimumWorld: { x: 0, z: 0 }, maximumWorld: { x: 0, z: 0 } },
        }),
      }) as unknown as AbstractMesh;
    const tiles: Tiles = {
      size: SIZE,
      *build(key) {
        for (let step = 0; step < steps; step += 1) {
          time += cost;
          if (step < steps - 1) yield;
        }
        log.push(`+${key}`);
        return [mesh(key)];
      },
      drop: (meshes) => meshes.forEach(({ name }) => log.push(`-${name}`)),
    };
    return { all: new Districts(tiles, () => time), log };
  }

  it('takes no more time than there is, except for what is right here', () => {
    const { all, log } = setUp(3);
    all.update({ x: 0, z: 0 }, 60, 4);
    // Within 40 metres there are nine districts and four more beyond the sides.
    const first = log.length;
    expect(first).toBeGreaterThanOrEqual(9);
    all.update({ x: 0, z: 0 }, 60, 4);
    expect(log.length - first).toBe(2);
    all.update({ x: 0, z: 0 }, 60, 0);
    expect(log.length - first).toBe(2);
  });

  it('is there at once around someone who jumped across the island', () => {
    const { all, log } = setUp(3, 4);
    all.update({ x: 0, z: 0 }, 60, 4);
    all.update({ x: 400, z: -400 }, 60, 0);
    expect(log).toContain('+10,-10');
    expect(log).toContain('+11,-10');
    // Everything of before is out of sight.
    expect(log).toContain('-0,0');
  });

  it('keeps the old look of a square until the new one is ready', () => {
    const { all, log } = setUp(1);
    for (let frame = 0; frame < 60; frame += 1) all.update({ x: 0, z: 0 }, 60, 4);
    const count = log.length;
    all.renew();
    expect(log.length).toBe(count);
    all.update({ x: 0, z: 0 }, 60, 1);
    expect(log.slice(count)).toEqual(['+0,0', '-0,0']);
    for (let frame = 0; frame < 60; frame += 1) all.update({ x: 0, z: 0 }, 60, 4);
    expect([...all.meshes()]).toHaveLength(count);
  });
});

describe('what the island is made of', () => {
  it('stands on land, each thing once', () => {
    const pieces = townPieces();
    expect(pieces.length).toBeGreaterThan(8000);
    const wet = pieces.filter(({ x, z, piece }) => !isLand(x, z) && piece.kind !== 'cliffFace');
    expect(wet.map(({ piece, x, z }) => `${piece.name} at ${x}, ${z}`)).toEqual([]);
    const placed = [...districts().values()].flatMap(({ structures }) => structures);
    expect(placed).toHaveLength(STRUCTURES.filter(({ kind }) => kind !== 'sea').length);
  });

  it('has lamps, signs and fields where nothing else is', () => {
    const solid = STRUCTURES.filter(({ kind }) => kind !== 'sea');
    const wrong: string[] = [];
    for (const { x, z } of [...LAMPS, ...WAY_SIGNS]) {
      const box = solid.find((other) => distanceToStructure({ x, z }, other) < 0.2);
      if (box) wrong.push(`${x}, ${z} in ${box.kind}`);
      if (mountainHeight(x, z) > 0 || !isLand(x, z)) wrong.push(`${x}, ${z}`);
    }
    for (const { x, z } of WAY_SIGNS) {
      const road = ROADS.find(
        (other) =>
          Math.abs(x - other.x) < other.width / 2 && Math.abs(z - other.z) < other.depth / 2,
      );
      if (road) wrong.push(`${x}, ${z} on the road`);
    }
    expect(wrong).toEqual([]);
    expect(fields().length).toBeGreaterThan(35);
  });
});
