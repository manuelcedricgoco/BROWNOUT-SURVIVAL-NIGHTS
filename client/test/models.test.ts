import { readFile, stat } from 'node:fs/promises';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import {
  BACKPACK_KINDS,
  CLOTHING_KINDS,
  ITEM_KINDS,
  PLAN_IDS,
  VEST_KINDS,
  WEAPON_IDS,
  ZOMBIE_MODES,
  ZOMBIES,
  type SurvivalState,
  type ZombieKind,
} from '@brownout/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { SoftShadows } from '../src/environment/SoftShadows';
import { buildTown } from '../src/environment/Town';
import { loadTownKit } from '../src/environment/townModels';
import { townPieces } from '../src/environment/townPieces';
import { KIT_URLS, MODEL_URLS, type KitId, type ModelId } from '../src/models/catalog';
import { BONE_SIZE, looped, mixPose, type Clip } from '../src/models/clips';
import { readMaterials } from '../src/models/glb';
import { wholeOf, type Kit } from '../src/models/kits';
import { ModelLibrary, type Model } from '../src/models/ModelLibrary';
import { clipFor, MODELLED } from '../src/zombies/InfectedCrowd';
import { BODIES } from '../src/zombies/zombieShapes';
import { ZombieRenderer } from '../src/zombies/ZombieRenderer';
import { fromDisk, pathOf } from './assets';

const IDS = Object.keys(MODEL_URLS) as ModelId[];
const engine = new NullEngine();
const scene = new Scene(engine);
afterAll(() => engine.dispose());

const library = new ModelLibrary(scene, fromDisk);

async function load(id: ModelId): Promise<Model> {
  const model = await library.load(id);
  if (!model) throw new Error(`${id} cannot be read`);
  return model;
}

const flat = (value: number, frames = 1): number[] =>
  Array.from({ length: frames * BONE_SIZE }, () => value);
const clip = (...values: number[]): Clip => ({
  name: 'test',
  frames: values.length,
  rate: 30,
  matrices: new Float32Array(values.flatMap((value) => flat(value))),
});

describe('clips', () => {
  it('are read between two frames', () => {
    const pose = new Float32Array(BONE_SIZE * 2);
    mixPose(pose, BONE_SIZE, clip(0, 10, 20), 0.75, 1);
    expect([...pose]).toEqual([...flat(0), ...flat(15)]);
  });

  it('flow into each other, and stop at their ends', () => {
    const pose = new Float32Array(flat(4));
    mixPose(pose, 0, clip(0, 8), 3, 0.5);
    expect([...pose]).toEqual(flat(6));
  });

  it('start over when they repeat', () => {
    expect(looped(2.25)).toBeCloseTo(0.25);
    expect(looped(-0.25)).toBeCloseTo(0.75);
  });
});

describe('every model', () => {
  it.each(IDS)('%s can be downloaded quickly and is ready to draw', async (id) => {
    expect((await stat(pathOf(MODEL_URLS[id]))).size).toBeLessThan(900 * 1024);
    const { parts } = await load(id);
    expect(parts.length).toBeGreaterThan(0);
    for (const { mesh } of parts) {
      expect(mesh.isVisible).toBe(false);
      expect(mesh.parent).toBeNull();
      expect(mesh.getTotalIndices() / 3).toBeLessThanOrEqual(5000);
      expect(mesh.material).toBeInstanceOf(StandardMaterial);
    }
  });

  it('is downloaded once', async () => {
    const download = vi.fn(fromDisk);
    const fresh = new ModelLibrary(scene, download);
    const [first, second] = await Promise.all([fresh.load('walker'), fresh.load('walker')]);
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('says what each part is made of', async () => {
    const materials = readMaterials(await fromDisk(MODEL_URLS.walker));
    expect(Object.fromEntries(materials)).toEqual({
      near: ['blocks'],
      far: ['blocks'],
      eyes: ['glow-eyes'],
    });
    expect(() => readMaterials(new ArrayBuffer(64))).toThrow('Not a GLB');
  });
});

const KITS = Object.keys(KIT_URLS) as KitId[];
async function loadKit(id: KitId): Promise<Kit> {
  const kit = await library.kit(id);
  if (!kit) throw new Error(`${id} cannot be read`);
  return kit;
}

describe('every kit', () => {
  it.each(KITS)('%s can be downloaded quickly, and nothing in it is heavy', async (id) => {
    expect((await stat(pathOf(KIT_URLS[id]))).size).toBeLessThan(900 * 1024);
    const kit = await loadKit(id);
    expect(kit.size).toBeGreaterThan(0);
    for (const [name, parts] of kit) {
      const corners = parts.reduce((sum, { indices }) => sum + indices.length, 0);
      expect(corners, name).toBeGreaterThan(0);
      expect(corners / 3, name).toBeLessThanOrEqual(5000);
      for (const { material } of parts) {
        expect(['blocks', 'glow', 'glow-status', 'power-light'], name).toContain(material);
      }
    }
  });

  it('has everything that can be found, held or worn', async () => {
    const [supplies, tools, weapons] = await Promise.all(
      (['supplies', 'tools', 'weapons'] as const).map(loadKit),
    );
    for (const kind of ITEM_KINDS) {
      expect(
        [supplies, tools, weapons].some((kit) => kit?.has(kind)),
        kind,
      ).toBe(true);
    }
    for (const id of WEAPON_IDS) if (id !== 'fists') expect(weapons?.has(id), id).toBe(true);
    for (const extra of ['muzzleFlash', 'flames', 'flashlight']) {
      expect(weapons?.has(extra), extra).toBe(true);
    }
    const worn = (await load('survivor')).parts.map(({ name }) => name);
    expect(worn).toEqual(
      expect.arrayContaining([...CLOTHING_KINDS, ...VEST_KINDS, ...BACKPACK_KINDS]),
    );
  });
});

/** Highest, lowest, furthest ahead and behind of a mesh in one pose. */
function extent({ parts }: Model, clip: Clip, frame: number): Record<'bottom' | 'top', number> {
  const mesh = parts.find(({ name }) => name === 'far')?.mesh;
  const positions = mesh?.getVerticesData('position') ?? [];
  const bones = mesh?.getVerticesData('matricesIndices') ?? [];
  const weights = mesh?.getVerticesData('matricesWeights') ?? [];
  const start = frame * (clip.matrices.length / clip.frames);
  let [bottom, top] = [Infinity, -Infinity];
  for (let vertex = 0; vertex * 3 < positions.length; vertex += 1) {
    const [x = 0, y = 0, z = 0] = [0, 1, 2].map((axis) => positions[vertex * 3 + axis]);
    let height = 0;
    for (let slot = 0; slot < 4; slot += 1) {
      const at = start + (bones[vertex * 4 + slot] ?? 0) * BONE_SIZE;
      const value = (index: number): number => clip.matrices[at + index] ?? 0;
      const turned = x * value(1) + y * value(5) + z * value(9) + value(13);
      height += turned * (weights[vertex * 4 + slot] ?? 0);
    }
    bottom = Math.min(bottom, height);
    top = Math.max(top, height);
  }
  return { bottom, top };
}

describe('infected models', () => {
  it.each(MODELLED)('%s has a clip for everything it can do', async (kind) => {
    const { clips, bones } = await load(kind);
    for (const mode of ZOMBIE_MODES) {
      for (const speed of [0, 2]) {
        const name = clipFor(mode, speed, (wanted) => clips.has(wanted));
        expect(clips.has(name), `${mode} at ${speed}: ${name}`).toBe(true);
      }
    }
    for (const { frames, matrices } of clips.values()) {
      expect(frames).toBeGreaterThan(10);
      expect(matrices).toHaveLength(frames * bones.length * BONE_SIZE);
      expect(matrices.every(Number.isFinite)).toBe(true);
    }
  });

  it.each(MODELLED)('%s stays on the ground, whatever it does', async (kind) => {
    const model = await load(kind);
    for (const clip of model.clips.values()) {
      for (let frame = 0; frame < clip.frames; frame += 3) {
        const { bottom, top } = extent(model, clip, frame);
        const name = `${clip.name}, frame ${frame}`;
        // Hats and growths of the fallen press into the soil.
        expect(bottom, name).toBeGreaterThan(clip.name === 'death' ? -0.15 : -0.09);
        // Runners leave the ground, and nobody else does.
        expect(bottom, name).toBeLessThan(clip.name === 'death' ? 0.2 : 0.14);
        // Arms may go up, for bodies that stand.
        if (BODIES[kind].stance === 'lying') {
          expect(top, name).toBeLessThan(ZOMBIES[kind].height + 0.15);
        }
      }
    }
  });

  it('move from one clip to the next, and lie still in the end', async () => {
    const renderer = new ZombieRenderer(scene, library);
    await Promise.all(MODELLED.map((kind) => library.load(kind)));
    await Promise.resolve();
    const zombies = new Map<string, { kind: ZombieKind; mode: string; [key: string]: unknown }>();
    for (const kind of MODELLED) {
      zombies.set(`m-${kind}`, { kind, x: 0, z: 0, yaw: 0, mode: 'idle' });
    }
    const pass = (seconds: number): void => {
      for (let time = 0; time < seconds; time += 0.05) {
        renderer.update({
          state: { zombies } as unknown as SurvivalState,
          time,
          deltaSeconds: 0.05,
          camera: { x: 0, z: 3 },
          visibility: 50,
          animationDistance: 50,
          detailDistance: 10,
          shadows: { place: () => undefined } as unknown as SoftShadows,
        });
      }
    };
    pass(0.5);
    const partsOf = (id: string): AbstractMesh[] =>
      scene.getTransformNodeByName(`zombie-${id}`)?.getChildMeshes() ?? [];
    for (const kind of MODELLED) {
      const near = partsOf(`m-${kind}`).filter((mesh) => mesh.isEnabled());
      expect(near.map(({ name }) => name).sort(), kind).toEqual([
        `zombie-model-${kind}-eyes`,
        `zombie-model-${kind}-near`,
      ]);
    }
    zombies.forEach((zombie) => (zombie.z = -20));
    pass(1);
    for (const kind of MODELLED) {
      const names = partsOf(`m-${kind}`).filter((mesh) => mesh.isEnabled());
      expect(
        names.some(({ name }) => name.endsWith('-far')),
        kind,
      ).toBe(true);
      expect(
        names.some(({ name }) => name.endsWith('-near')),
        kind,
      ).toBe(false);
    }
    zombies.clear();
    pass(0.05);
    expect(partsOf('m-walker')).toHaveLength(0);
  });
});

/** Walls that stop players, wherever they are drawn. */
const WALLED: readonly string[] = [
  ...PLAN_IDS.map((id) => `${id}Plan`),
  ...['sariSari', 'church', 'municipalHall', 'boulder', 'bulwarkPanel', 'silo', 'tank'],
  ...['fillingStation', 'buildingWall', 'safehouseWall', 'bunkerWall', 'wall', 'crate'],
];

describe('the town', () => {
  it('has a model for everything in it, made for the town as it is now', async () => {
    const kit = await loadTownKit(library);
    const pieces = new Map(townPieces().map(({ piece }) => [piece.name, piece]));
    expect([...pieces.keys()].filter((name) => !kit?.has(name))).toEqual([]);
    // Otherwise run npm run assets.
    const { pieces: made } = JSON.parse(await readFile('assets-src/blender/town.json', 'utf8')) as {
      pieces: unknown;
    };
    expect(made).toEqual(JSON.parse(JSON.stringify([...pieces.values()])));
  });

  it('is drawn where players collide with it', async () => {
    const kit = await loadTownKit(library);
    const pieces = new Map(townPieces().map(({ piece }) => [piece.name, piece]));
    let compared = 0;
    for (const { name, kind, size } of pieces.values()) {
      if (!WALLED.includes(kind)) continue;
      const positions = wholeOf(kit?.get(name) ?? [])?.positions ?? [];
      const [width, height, depth] = size;
      let [wide, deep, bottom] = [0, 0, Infinity];
      for (let index = 0; index < positions.length; index += 3) {
        const [x = 0, y = 0, z = 0] = [0, 1, 2].map((axis) => positions[index + axis]);
        bottom = Math.min(bottom, y);
        // Eaves are above everybody's head.
        if (y > Math.min(1.9, height)) continue;
        wide = Math.max(wide, Math.abs(x));
        deep = Math.max(deep, Math.abs(z));
      }
      compared += 1;
      for (const [drawn, half] of [
        [wide, width / 2],
        [deep, depth / 2],
      ] as const) {
        expect(drawn - half, name).toBeGreaterThan(-0.06);
        expect(drawn - half, name).toBeLessThan(0.75);
      }
      expect(Math.abs(bottom), name).toBeLessThan(0.1);
    }
    expect(compared).toBeGreaterThan(30);
  });

  it('gets its models in place of the simple shapes', async () => {
    const own = new Scene(engine);
    const ready = new ModelLibrary(own, fromDisk);
    const picture = new Texture(null, own);
    vi.spyOn(ready, 'picture').mockResolvedValue(picture);
    const town = buildTown(own, ready);
    const look = (x: number): void => {
      for (let frame = 0; frame < 5; frame += 1) town.show({ x, z: 0 }, 50, 0);
    };
    look(0);
    const plaza = own.getMeshByName('district-0,0');
    const simple = plaza?.getTotalVertices() ?? 0;
    expect(simple).toBeGreaterThan(0);
    const ground = own.getMeshByName('ground-0,0');
    expect((ground?.material as StandardMaterial).diffuseTexture).not.toBeNull();
    await vi.waitFor(
      () => {
        look(0);
        expect((ground?.material as StandardMaterial).ambientTexture).toBe(picture);
        expect(own.getMeshByName('district-0,0')?.isVerticesDataPresent('uv')).toBe(true);
      },
      { timeout: 10_000, interval: 50 },
    );
    const model = own.getMeshByName('district-0,0');
    expect(model?.getTotalVertices()).not.toBe(simple);
    expect(plaza?.isDisposed()).toBe(true);
    // It disappears in the distance, and is gone further away.
    expect(model?.isEnabled()).toBe(true);
    look(-100);
    expect(model?.isEnabled()).toBe(false);
    look(-300);
    expect(model?.isDisposed()).toBe(true);
  }, 20_000);
});

describe('without models', () => {
  it('everything keeps its simple shapes', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    const own = new Scene(engine);
    const missing = new ModelLibrary(own, () => Promise.reject(new Error('404')));
    const town = buildTown(own, missing);
    town.show({ x: 0, z: 0 }, 50, 0);
    const simple = own.getMeshByName('district-0,0')?.getTotalVertices();
    const renderer = new ZombieRenderer(own, missing);
    expect(await missing.load('walker')).toBeNull();
    expect(await missing.kit('homes')).toBeNull();
    await Promise.resolve();
    town.show({ x: 0, z: 0 }, 50, 0);
    renderer.update({
      state: {
        zombies: new Map([['a', { kind: 'walker', x: 0, z: 0, yaw: 0, mode: 'idle' }]]),
      } as unknown as SurvivalState,
      time: 0,
      deltaSeconds: 0.05,
      camera: { x: 0, z: 3 },
      visibility: 50,
      animationDistance: 50,
      shadows: { place: () => undefined } as unknown as SoftShadows,
    });
    expect(own.getTransformNodeByName('zombie-a')?.getChildMeshes().length).toBeGreaterThan(3);
    expect(simple).toBeGreaterThan(0);
    expect(own.getMeshByName('district-0,0')?.getTotalVertices()).toBe(simple);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
