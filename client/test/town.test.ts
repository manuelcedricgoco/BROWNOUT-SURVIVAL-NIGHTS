import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  BUNKER,
  floorHeight,
  isUnderground,
  RAMP,
  STRUCTURES,
  WORLD_HALF_SIZE,
  type GamePhase,
  type Point,
  type StructureKind,
  type SurvivalState,
} from '@brownout/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ItemRenderer } from '../src/environment/ItemRenderer';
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
}, 30_000);
afterAll(() => engine.dispose());

const HALL = { x: BUNKER.x + 5, z: BUNKER.z };

/** Eaves, signs and leaves may reach over the edge, out of the way of whoever walks there. */
const OVERHANGING: ReadonlySet<StructureKind> = new Set([
  'church',
  'municipalHall',
  'clinic',
  'garage',
  'sariSari',
  'house',
  'bahayKubo',
  'fillingStation',
  'generator',
  'tree',
]);

describe('structures', () => {
  it('are drawn within the box players collide with', () => {
    const seen = new Set<StructureKind>();
    for (const box of STRUCTURES) {
      if (OVERHANGING.has(box.kind) || box.walkOver) continue;
      // Every one of the first few, as looks may alternate, and all that differ in size.
      const key = `${box.kind}`;
      const index = seen.has(key as StructureKind) ? 1 : 0;
      seen.add(box.kind);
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
    expect(seen.size).toBeGreaterThan(20);
  });
});

/** Heights at which the ground is drawn at a point. */
function groundAt({ x, z }: Point): number[] {
  const heights: number[] = [];
  for (const mesh of town.districts) {
    if (!mesh.name.startsWith('ground')) continue;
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
      heights.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
  }
  return heights;
}

const cache = new Map<Mesh, { positions: ArrayLike<number>; indices: ArrayLike<number> }>();
function geometry(mesh: Mesh): { positions: ArrayLike<number>; indices: ArrayLike<number> } {
  let found = cache.get(mesh);
  if (!found) {
    found = { positions: mesh.getVerticesData('position') ?? [], indices: mesh.getIndices() ?? [] };
    cache.set(mesh, found);
  }
  return found;
}

describe('the ground', () => {
  it('leaves the ramp and the bunker open, and has a floor there', () => {
    const inside: Point[] = [];
    for (let x = BUNKER.x - 10.7; x < BUNKER.x + 11; x += 2.3) {
      for (let z = BUNKER.z - 8.7; z < BUNKER.z + 9; z += 2.3) inside.push({ x, z });
    }
    for (let x = RAMP.toX + 0.1; x < RAMP.fromX; x += 0.7) {
      for (const z of [-1.4, 0, 1.4]) inside.push({ x, z: RAMP.z + z });
    }
    for (const point of inside) {
      const top = Math.max(...groundAt(point));
      expect(Math.abs(top - floorHeight(point)), JSON.stringify(point)).toBeLessThan(0.06);
    }
  });

  it('has no holes anywhere else', () => {
    for (let x = 0.4 - WORLD_HALF_SIZE; x < WORLD_HALF_SIZE; x += 7.3) {
      for (let z = 0.7 - WORLD_HALF_SIZE; z < WORLD_HALF_SIZE; z += 7.3) {
        if (floorHeight({ x, z }) < 0) continue;
        // Within the walls and the earth around the bunker there is nothing to stand on.
        if (Math.abs(x - BUNKER.x) < 11.5 && Math.abs(z - BUNKER.z) < 9.5) continue;
        if (x > RAMP.toX && x < RAMP.fromX && Math.abs(z - RAMP.z) < 2) continue;
        const top = Math.max(...groundAt({ x, z }));
        expect(top, `${x}, ${z}`).toBeGreaterThanOrEqual(-1e-6);
        expect(top, `${x}, ${z}`).toBeLessThan(0.3);
      }
    }
  });
});

describe('what is far away', () => {
  it('is not drawn', () => {
    const from = { x: 0, z: 0 };
    town.show(from, 75, 30);
    const distance = (mesh: Mesh): number => {
      const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
      const nearest = Vector3.Clamp(new Vector3(from.x, 0, from.z), minimumWorld, maximumWorld);
      return Math.hypot(nearest.x - from.x, nearest.z - from.z);
    };
    for (const mesh of town.districts) expect(mesh.isEnabled()).toBe(distance(mesh) <= 75);
    for (const mesh of town.undergrowth) expect(mesh.isEnabled()).toBe(distance(mesh) <= 30);
    expect(town.districts.some((mesh) => !mesh.isEnabled())).toBe(true);
    expect(town.undergrowth.some((mesh) => mesh.isEnabled())).toBe(true);
    town.show(from, 75, 0);
    expect(town.undergrowth.some((mesh) => mesh.isEnabled())).toBe(false);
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
    const view = new Spectator().view({ ...HALL, y: BUNKER.floor }, 0, -0.9);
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
    lighting.configure({ lamps: true, viewDistance: 180, shadowMap: 256, phone: false });
    pass(60, { x: 0, z: 0 });
    const list = scene.getLightByName('sun')?.getShadowGenerator()?.getShadowMap()?.renderList;
    const districts = (list ?? []).filter(({ name }) => name.startsWith('district-'));
    expect(districts.length).toBeGreaterThan(3);
    expect(districts.length).toBeLessThan(
      town.districts.filter(({ name }) => name.startsWith('district-')).length / 2,
    );
  });
});
