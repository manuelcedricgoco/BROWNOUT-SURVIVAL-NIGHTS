import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import { ITEM_KINDS, TABLE, WEAPON_IDS, WEAPONS } from '@brownout/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { weaponSound } from '../src/audio/SoundBoard';
import { iconPixels, ItemIcons } from '../src/environment/ItemIcons';
import { ITEM_SHAPES } from '../src/environment/itemShapes';
import { MeshSketch } from '../src/environment/MeshSketch';
import { PAINTERS } from '../src/environment/structures';

const engine = new NullEngine();
const scene = new Scene(engine);
const material = new StandardMaterial('test', scene);
afterAll(() => engine.dispose());

function build(kind: (typeof ITEM_KINDS)[number]) {
  const sketch = new MeshSketch();
  ITEM_SHAPES[kind](sketch);
  return sketch.build(kind, scene, material);
}

describe('item shapes', () => {
  it.each(ITEM_KINDS)('%s has a size that can be seen and carried', (kind) => {
    const { minimum, maximum } = build(kind).getBoundingInfo().boundingBox;
    const size = maximum.subtract(minimum);
    const longest = Math.max(size.x, size.y, size.z);
    expect(longest).toBeGreaterThan(0.15);
    expect(longest).toBeLessThan(1.5);
  });

  it('look different from each other', () => {
    const looks = ITEM_KINDS.map((kind) => {
      const mesh = build(kind);
      return JSON.stringify([
        mesh.getVerticesData('position'),
        [...(mesh.getVerticesData('color') ?? [])],
      ]);
    });
    expect(new Set(looks).size).toBe(ITEM_KINDS.length);
  });
});

describe('the crafting table', () => {
  it('stands within its box, so nobody bumps into nothing', () => {
    const sketch = new MeshSketch();
    PAINTERS.craftingTable(sketch, sketch, TABLE, 0);
    const { minimum, maximum } = sketch
      .build('table', scene, material)
      .getBoundingInfo().boundingBox;
    expect(minimum.x).toBeGreaterThanOrEqual(TABLE.x - TABLE.width / 2 - 0.01);
    expect(maximum.x).toBeLessThanOrEqual(TABLE.x + TABLE.width / 2 + 0.01);
    expect(minimum.z).toBeGreaterThanOrEqual(TABLE.z - TABLE.depth / 2 - 0.01);
    expect(maximum.z).toBeLessThanOrEqual(TABLE.z + TABLE.depth / 2 + 0.01);
    expect(minimum.y).toBeCloseTo(0);
    // With tools on it.
    expect(maximum.y).toBeGreaterThan(TABLE.height);
    expect(maximum.y).toBeLessThan(TABLE.height + 0.4);
  });
});

describe('sketches', () => {
  it('take in another drawing, moved and scaled', () => {
    const mesh = new MeshSketch()
      .box('#ffffff', 1, 1, 1)
      .include((sketch) => sketch.box('#ff0000', 1, 1, 1, { z: 1 }), { x: 5, scale: 2 })
      .build('both', scene, material);
    const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
    expect(minimum.asArray()).toEqual([-0.5, -1, -0.5]);
    expect(maximum.asArray()).toEqual([6, 1, 3]);
  });
});

describe('item icons', () => {
  const SIZE = 64;

  it.each(ITEM_KINDS)('%s fills its icon without being cut off', (kind) => {
    const pixels = iconPixels(build(kind), kind, SIZE);
    const columns: number[] = [];
    const rows: number[] = [];
    for (let index = 0; index < SIZE * SIZE; index++) {
      if (pixels[index * 4 + 3] === 0) continue;
      columns.push(index % SIZE);
      rows.push(Math.floor(index / SIZE));
    }
    const width = Math.max(...columns) - Math.min(...columns);
    const height = Math.max(...rows) - Math.min(...rows);
    expect(Math.max(width, height)).toBeGreaterThan(SIZE * 0.8);
    expect(Math.min(...columns, ...rows)).toBeGreaterThan(0);
    expect(Math.max(...columns, ...rows)).toBeLessThan(SIZE - 1);
  });

  it('show a label in front of the can it is on', () => {
    const pixels = iconPixels(build('sardines'), 'sardines', SIZE);
    const row = SIZE / 2;
    const seen: boolean[] = [];
    for (let column = 0; column < SIZE; column++) {
      const at = (row * SIZE + column) * 4;
      // The label is yellow and the can is red.
      if (pixels[at + 3] !== 0) seen.push((pixels[at + 1] ?? 0) > (pixels[at] ?? 0) * 0.6);
    }
    expect(seen.length).toBeGreaterThan(10);
    expect(seen).not.toContain(false);
  });
});

describe('icons painted ahead', () => {
  it('are painted one at a time, and never again', () => {
    const painted: string[] = [];
    const icons = new ItemIcons((kind) => {
      painted.push(kind);
      return {} as HTMLCanvasElement;
    });
    const slot = { getContext: () => ({ drawImage: () => undefined }) };
    icons.draw(slot as unknown as HTMLCanvasElement, 'pistol');
    expect(painted).toEqual(['pistol']);
    let steps = 0;
    while (icons.prepareNext()) steps += 1;
    expect(steps).toBe(ITEM_KINDS.length - 1);
    for (const kind of ITEM_KINDS) icons.draw(slot as unknown as HTMLCanvasElement, kind);
    expect([...painted].sort()).toEqual([...ITEM_KINDS].sort());
  });
});

describe('weapon sounds', () => {
  it('bang for guns and swish for the rest', () => {
    for (const id of WEAPON_IDS) {
      expect(weaponSound(id) === 'bolo', id).toBe(WEAPONS[id].ammo === null);
    }
    expect(weaponSound('machineGun')).toBe('rifle');
  });
});
