import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import {
  BUNKER,
  floorHeight,
  HEARTS,
  isLand,
  isUnderground,
  mountainHeight,
  RAMP,
  STRUCTURES,
  type GamePhase,
  type Point,
  type StructureKind,
  SurvivalState,
  surroundings,
} from '@brownout/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ItemRenderer } from '../src/environment/ItemRenderer';
import { paintGround, PICTURE_SIZE } from '../src/environment/groundPicture';
import { SEA_LEVEL } from '../src/environment/groundShape';
import { Lighting } from '../src/environment/Lighting';
import { MeshSketch } from '../src/environment/MeshSketch';
import { Particles } from '../src/environment/Particles';
import { SoftShadows } from '../src/environment/SoftShadows';
import { PAINTERS } from '../src/environment/structures';
import { buildTown, type Town } from '../src/environment/Town';
import { Spectator } from '../src/player/Spectator';
import { ZombieRenderer } from '../src/zombies/ZombieRenderer';

const engine = new NullEngine();
const scene = new Scene(engine);
const material = new StandardMaterial('test', scene);
let town: Town;
beforeAll(() => {
  town = buildTown(scene);
});
/** Looks around until everything in sight has been built. */
function look(from: Point, distance = 75, undergrowth = 0): void {
  let [count, idle] = [0, 0];
  while (idle < 60) {
    town.show(from, distance, undergrowth);
    const now = [...town.meshes()].length;
    idle = now === count ? idle + 1 : 0;
    count = now;
  }
}
afterAll(() => engine.dispose());

const HALL = { x: BUNKER.x + 5, z: BUNKER.z };

/** Eaves, signs and leaves may reach over the edge, out of the way of whoever walks there. */
const OVERHANGING: ReadonlySet<StructureKind> = new Set([
  'church',
  'municipalHall',
  'sariSari',
  'fillingStation',
  'generator',
  'tree',
  'boat',
  'plane',
]);

describe('structures', () => {
  it('are drawn within the box players collide with', () => {
    const seen = new Map<string, number>();
    for (const box of STRUCTURES) {
      if (OVERHANGING.has(box.kind) || box.walkOver || box.kind === 'sea') continue;
      // A few of every size, as looks may alternate.
      const key = [box.kind, box.width, box.depth, box.height].join(' ');
      const index = seen.get(key) ?? 0;
      seen.set(key, index + 1);
      if (index > 2) continue;
      const [sketch, glow] = [new MeshSketch(), new MeshSketch()];
      PAINTERS[box.kind](sketch, glow, box, index);
      for (const part of [sketch, glow]) {
        if (part.isEmpty) continue;
        const mesh = part.build(box.kind, scene, material);
        const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
        mesh.dispose();
        const name = `${box.kind} at ${box.x}, ${box.z}`;
        expect(minimum.x, name).toBeGreaterThan(box.x - box.width / 2 - 0.15);
        expect(maximum.x, name).toBeLessThan(box.x + box.width / 2 + 0.15);
        expect(minimum.z, name).toBeGreaterThan(box.z - box.depth / 2 - 0.15);
        expect(maximum.z, name).toBeLessThan(box.z + box.depth / 2 + 0.15);
        expect(minimum.y, name).toBeGreaterThan((box.base ?? 0) - 0.15);
        // The top of a vehicle or a tap may stick out a little.
        expect(maximum.y, name).toBeLessThan(box.height + 0.25);
      }
    }
    expect(seen.size).toBeGreaterThan(100);
  });
});

/** The highest of the ground at a point, or null where none is drawn. */
function groundAt({ x, z }: Point): number | null {
  let top: number | null = null;
  for (const mesh of town.meshes()) {
    if (!mesh.name.startsWith('ground') && !mesh.name.endsWith('bunker')) continue;
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    if (x < minimumWorld.x || x > maximumWorld.x) continue;
    if (z < minimumWorld.z || z > maximumWorld.z) continue;
    const { positions, indices } = geometry(mesh);
    for (let index = 0; index < indices.length; index += 3) {
      const [a, b, c] = [0, 1, 2].map((corner) => {
        const at = (indices[index + corner] ?? 0) * 3;
        return [positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0] as const;
      });
      if (!a || !b || !c) continue;
      const area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area;
      const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const height = u * a[1] + v * b[1] + (1 - u - v) * c[1];
      if (mesh.name.endsWith('bunker') && height > floorHeight({ x, z }) + 0.06) continue;
      top = Math.max(top ?? -Infinity, height);
    }
  }
  return top;
}

const cache = new Map<AbstractMesh, { positions: ArrayLike<number>; indices: ArrayLike<number> }>();
function geometry(mesh: AbstractMesh) {
  let found = cache.get(mesh);
  if (!found) {
    found = { positions: mesh.getVerticesData('position') ?? [], indices: mesh.getIndices() ?? [] };
    cache.set(mesh, found);
  }
  return found;
}

describe('the ground', () => {
  it('leaves the ramp and the bunker open, and has a floor there', () => {
    look(BUNKER);
    const inside: Point[] = [];
    for (let x = BUNKER.x - 10.7; x < BUNKER.x + 11; x += 2.3) {
      for (let z = BUNKER.z - 8.7; z < BUNKER.z + 9; z += 2.3) inside.push({ x, z });
    }
    for (let x = RAMP.toX + 0.1; x < RAMP.fromX; x += 0.7) {
      for (const z of [-1.4, 0, 1.4]) inside.push({ x, z: RAMP.z + z });
    }
    for (const point of inside) {
      const top = groundAt(point) ?? Infinity;
      expect(Math.abs(top - floorHeight(point)), JSON.stringify(point)).toBeLessThan(0.06);
    }
  });

  it('is flat wherever one can walk, and a little higher than the sea', () => {
    const wrong: string[] = [];
    for (const view of [
      { x: 0, z: 0 },
      { x: -36, z: 452 },
      { x: 540, z: -360 },
    ]) {
      look(view);
      for (let x = view.x - 60; x < view.x + 60; x += 7.3) {
        for (let z = view.z - 60; z < view.z + 60; z += 7.3) {
          const top = groundAt({ x, z });
          const fine = isLand(x, z) ? mountainHeight(x, z) > 0 || top === 0 : top === SEA_LEVEL;
          if (!fine) wrong.push(`${x}, ${z}: ${top}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 20_000);

  it('shows roads, grass and the sea in their colours', () => {
    const read = (at: Point): readonly number[] => {
      const [column, row] = [Math.floor(at.x / 80 + 0.5), Math.floor(at.z / 80 + 0.5)];
      const [fromX, fromZ] = [(column - 0.5) * 80, (row - 0.5) * 80];
      const steps = paintGround(fromX, fromZ, 80);
      let next = steps.next();
      while (!next.done) next = steps.next();
      const pixel = (value: number, from: number) =>
        Math.floor(((value - from) / 80) * PICTURE_SIZE);
      // The average of a few pixels, because each has a shade of its own.
      const sum = [0, 0, 0];
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          const index = (pixel(at.z, fromZ) + dz) * PICTURE_SIZE + pixel(at.x, fromX) + dx;
          [0, 1, 2].forEach(
            (part) => (sum[part] = (sum[part] ?? 0) + (next.value?.[index * 4 + part] ?? 0) / 25),
          );
        }
      }
      return sum;
    };
    const [red = 0, green = 0, blue = 0] = read({ x: 11, z: -78 });
    expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(30);
    const sea = read({ x: -236, z: 0 });
    expect(sea[2]).toBeGreaterThan(sea[0] ?? 0);
  });
});

describe('what is near', () => {
  const near = (mesh: AbstractMesh, from: Point): number => {
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    return Math.hypot(
      Math.max(minimumWorld.x - from.x, 0, from.x - maximumWorld.x),
      Math.max(minimumWorld.z - from.z, 0, from.z - maximumWorld.z),
    );
  };

  it('is shown, and the rest is hidden or gone', () => {
    const from = { x: 9, z: -20 };
    town.show(from, 75, 30);
    look(from, 75, 30);
    const all = [...town.meshes()];
    const plants = all.filter(({ name }) => name.startsWith('plants'));
    for (const mesh of all) {
      expect(near(mesh, from), mesh.name).toBeLessThan(75 + 80 + 40);
      if (near(mesh, from) > 75) expect(mesh.isEnabled(), mesh.name).toBe(false);
    }
    expect(plants.some((mesh) => mesh.isEnabled())).toBe(true);
    for (const mesh of plants) if (near(mesh, from) > 30) expect(mesh.isEnabled()).toBe(false);
    town.show(from, 75, 0);
    expect([...town.meshes()].some(({ name }) => name.startsWith('plants'))).toBe(false);
  });

  it('is there at once after a jump across the island', () => {
    town.show({ x: 0, z: 0 }, 75, 30);
    const there = HEARTS.abuhan.safehouse;
    town.show(there, 75, 30);
    const districts = [...town.meshes()].filter(({ name }) => name.startsWith('district'));
    expect(districts.some((mesh) => near(mesh, there) === 0 && mesh.isEnabled())).toBe(true);
    expect(
      [...town.meshes()].some((mesh) => mesh.name.startsWith('ground') && near(mesh, there) === 0),
    ).toBe(true);
  });
});

describe('underground', () => {
  it('zombies, their shadows and items are on the floor', () => {
    const state = {
      zombies: new Map([
        ['up', { kind: 'walker', x: 0, z: 0, yaw: 0, mode: 'idle' }],
        ['down', { kind: 'walker', ...HALL, yaw: 0, mode: 'idle' }],
        ['far', { kind: 'crawler', x: HALL.x, z: HALL.z + 5, yaw: 0, mode: 'idle' }],
      ]),
      items: new Map([['can', { kind: 'sardines', quantity: 1, ...HALL }]]),
    } as unknown as SurvivalState;
    const shadows = new SoftShadows(scene);
    const zombies = new ZombieRenderer(scene);
    shadows.begin();
    zombies.update({
      state,
      time: 0,
      deltaSeconds: 0.05,
      camera: HALL,
      visibility: 500,
      animationDistance: 4,
      shadows,
    });
    shadows.end();
    const heightOf = (name: string): number | undefined =>
      scene.getTransformNodeByName(name)?.position.y ?? scene.getMeshByName(name)?.position.y;
    expect(heightOf('zombie-up')).toBeCloseTo(0, 1);
    expect(heightOf('zombie-down')).toBeCloseTo(BUNKER.floor, 1);
    expect(heightOf('zombie-far')).toBeCloseTo(BUNKER.floor + 0.3, 1);
    expect(heightOf('soft-shadow-0')).toBeCloseTo(0.1, 1);
    expect(heightOf('soft-shadow-1')).toBeCloseTo(BUNKER.floor + 0.1, 1);

    new ItemRenderer(scene).update(state, 0, HALL, 50);
    expect(heightOf('item-can')).toBeCloseTo(BUNKER.floor + 0.5, 0);
  });

  it('a hit shows on the zombie in the same room, not on one overhead', () => {
    const zombies = new ZombieRenderer(scene);
    // On the grass north of the bunker, and further away in the rooms.
    const above = { x: HALL.x, z: BUNKER.z + BUNKER.depth / 2 + 1.5 };
    zombies.update({
      state: {
        zombies: new Map([['above', { kind: 'walker', ...above, yaw: 0, mode: 'idle' }]]),
      } as unknown as SurvivalState,
      time: 0,
      deltaSeconds: 0.05,
      camera: HALL,
      visibility: 500,
      animationDistance: 4,
      shadows: new SoftShadows(scene),
    });
    expect(zombies.inFrontOf(HALL, { x: 0, z: 1 })).toBeNull();
    expect(zombies.inFrontOf({ x: HALL.x, z: above.z + 5 }, { x: 0, z: -1 })).toBeCloseTo(5);
  });

  it('blood falls to the floor', () => {
    const particles = new Particles(scene, 'drops', { color: '#ffffff', emissive: '#000000' });
    particles.setLimit(1);
    // The slowest there are. Faster ones can disappear before they land.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    particles.burst(HALL.x, BUNKER.floor + 1, HALL.z, 1);
    random.mockRestore();
    let lowest = Infinity;
    for (let step = 0; step < 60; step += 1) {
      particles.update(0.01);
      lowest = Math.min(lowest, scene.getMeshByName('drops-0')?.position.y ?? Infinity);
    }
    expect(lowest).toBeCloseTo(BUNKER.floor + 0.05);
  });

  it('spectators stay in the room of whom they follow', () => {
    const view = new Spectator().view(new SurvivalState(), { ...HALL, y: BUNKER.floor }, 0, -0.9);
    expect(view.y).toBeGreaterThan(BUNKER.floor);
    expect(view.y).toBeLessThan(BUNKER.ceiling);
  });
});

describe('light', () => {
  const lighting = new Lighting(scene, new StandardMaterial('glow', scene));
  const camera = new FreeCamera('eye', new Vector3(0, 1.6, 0), scene);
  function pass(seconds: number, at: Point, phase: GamePhase = 'day'): void {
    camera.position.set(at.x, floorHeight(at) + 1.6, at.z);
    camera.computeWorldMatrix();
    for (let time = 0; time < seconds; time += 1 / 60) {
      lighting.update({
        around: surroundings(new SurvivalState()),
        phase,
        generatorOn: false,
        flashlightOn: false,
        underground: isUnderground(at),
        camera,
        deltaSeconds: 1 / 60,
      });
    }
  }
  const strength = (name: string): number => scene.getLightByName(name)?.intensity ?? 0;
  const brightness = (): number => scene.clearColor.r + scene.clearColor.g + scene.clearColor.b;

  it('goes out within half a second underground, and comes back outside', () => {
    const outside = { x: 0, z: 0 };
    pass(60, outside);
    const day = { ambient: strength('ambient'), sun: strength('sun'), sky: brightness() };
    pass(60, outside, 'night');
    const night = { ambient: strength('ambient'), sun: strength('sun'), sky: brightness() };
    expect(night.ambient).toBeLessThan(day.ambient / 4);

    pass(60, outside);
    pass(0.55, HALL);
    expect(strength('ambient')).toBeCloseTo(night.ambient, 2);
    expect(strength('sun')).toBeCloseTo(night.sun, 2);
    expect(brightness()).toBeCloseTo(night.sky, 1);
    pass(0.55, outside);
    expect(strength('ambient')).toBeCloseTo(day.ambient, 2);
    expect(strength('sun')).toBeCloseTo(day.sun, 2);
    expect(brightness()).toBeCloseTo(day.sky, 1);
  });

  it('casts shadows only from what is near enough', () => {
    look({ x: 0, z: 0 }, 110);
    lighting.configure({ lamps: true, viewDistance: 110, shadowMap: 256, phone: false });
    pass(60, { x: 0, z: 0 });
    const list = scene.getLightByName('sun')?.getShadowGenerator()?.getShadowMap()?.renderList;
    const districts = (list ?? []).filter(({ name }) => name.startsWith('district-'));
    expect(districts.length).toBeGreaterThan(3);
    expect(districts.length).toBeLessThan(
      [...town.meshes()].filter(({ name }) => name.startsWith('district-')).length / 2,
    );
  }, 20_000);
});
