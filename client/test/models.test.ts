import { readFile, stat } from 'node:fs/promises';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import {
  STRUCTURES,
  ZOMBIE_MODES,
  ZOMBIES,
  type SurvivalState,
  type ZombieKind,
} from '@brownout/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { SoftShadows } from '../src/environment/SoftShadows';
import { buildTown } from '../src/environment/Town';
import { standModels, TOWN_MODELS } from '../src/environment/townModels';
import { MODEL_URLS, type ModelId } from '../src/models/catalog';
import { BONE_SIZE, looped, mixPose, type Clip } from '../src/models/clips';
import { readMaterials } from '../src/models/glb';
import { ModelLibrary, type Model } from '../src/models/ModelLibrary';
import { clipFor, MODELLED } from '../src/zombies/InfectedCrowd';
import { BODIES } from '../src/zombies/zombieShapes';
import { ZombieRenderer } from '../src/zombies/ZombieRenderer';

const IDS = Object.keys(MODEL_URLS) as ModelId[];
const engine = new NullEngine();
const scene = new Scene(engine);
afterAll(() => engine.dispose());

const pathOf = (url: string): string => `client${url.replace(/^\/client/, '').split('?')[0] ?? ''}`;
async function fromDisk(url: string): Promise<ArrayBuffer> {
  const { buffer, byteOffset, byteLength } = await readFile(pathOf(url));
  return buffer.slice(byteOffset, byteOffset + byteLength);
}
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
    const [first, second] = await Promise.all([fresh.load('bolo'), fresh.load('bolo')]);
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('says what it looks like', async () => {
    const { materials, parts } = readMaterials(await fromDisk(MODEL_URLS.walker));
    expect([...parts.keys()].sort()).toEqual(['eyes', 'far', 'near']);
    const skin = materials[parts.get('near')?.[0] ?? -1];
    expect(skin?.color?.type).toBe('image/webp');
    expect(skin?.normal?.type).toBe('image/webp');
    expect(materials[parts.get('eyes')?.[0] ?? -1]?.name).toBe('glow-eyes');
    expect(() => readMaterials(new ArrayBuffer(64))).toThrow('Not a GLB');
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
      expect(matrices).toHaveLength(frames * bones * BONE_SIZE);
      expect(matrices.every(Number.isFinite)).toBe(true);
    }
  });

  it.each(MODELLED)('%s stays on the ground, whatever it does', async (kind) => {
    const model = await load(kind);
    for (const clip of model.clips.values()) {
      for (let frame = 0; frame < clip.frames; frame += 3) {
        const { bottom, top } = extent(model, clip, frame);
        const name = `${clip.name}, frame ${frame}`;
        expect(bottom, name).toBeGreaterThan(-0.09);
        // Runners leave the ground, and nobody else does.
        expect(bottom, name).toBeLessThan(clip.name === 'death' ? 0.2 : 0.14);
        // Arms may go up, for bodies that stand.
        if (BODIES[kind].stance === 'lying') {
          expect(top, name).toBeLessThan(ZOMBIES[kind].height + 0.1);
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

describe('buildings with a model', () => {
  it('fill the box that players collide with', async () => {
    const [glow, placed] = [new StandardMaterial('glow', scene), [] as AbstractMesh[]];
    const standing = await standModels(library, glow, (_source, places) => placed.push(...places));
    expect(standing).not.toBeNull();
    for (const [kind, model] of Object.entries(TOWN_MODELS)) {
      const boxes = STRUCTURES.filter((structure) => structure.kind === kind);
      expect(boxes.length).toBeGreaterThan(0);
      boxes.forEach((box, index) => {
        const [walls] = (standing ?? []).filter(
          ({ name, sourceMesh }: AbstractMesh & { sourceMesh?: AbstractMesh }) =>
            name === `district-${kind}-${index}` && sourceMesh?.material?.name.endsWith('walls'),
        );
        if (!walls) throw new Error(`No walls for ${kind} ${index} of ${model.model}`);
        const { minimumWorld, maximumWorld } = walls.getBoundingInfo().boundingBox;
        // Posts and beams stand out a little, and nothing falls short.
        for (const [low, high, middle, size] of [
          [minimumWorld.x, maximumWorld.x, box.x, box.width],
          [minimumWorld.z, maximumWorld.z, box.z, box.depth],
        ] as const) {
          expect(middle - size / 2 - low).toBeGreaterThan(-0.01);
          expect(middle - size / 2 - low).toBeLessThan(0.12);
          expect(high - middle - size / 2).toBeGreaterThan(-0.01);
          expect(high - middle - size / 2).toBeLessThan(0.12);
        }
        expect(minimumWorld.y).toBeCloseTo(box.base ?? 0, 1);
      });
    }
  });

  it('replace the simple ones when they arrive', async () => {
    const own = new Scene(engine);
    const town = buildTown(own, new ModelLibrary(own, fromDisk));
    const simple = own.meshes.filter(({ name }) => name.includes('stand-in'));
    expect(simple.length).toBeGreaterThan(0);
    await vi.waitFor(() => {
      expect(own.meshes.some(({ name }) => name === 'district-house-0')).toBe(true);
    });
    expect(simple.every((mesh) => mesh.isDisposed())).toBe(true);
    // They disappear in the distance like everything else.
    const house = own.getMeshByName('district-house-0');
    const { x = 0, z = 0 } = house?.position ?? {};
    town.show({ x, z }, 50, 0);
    expect(house?.isEnabled()).toBe(true);
    town.show({ x: x - 150, z }, 50, 0);
    expect(house?.isEnabled()).toBe(false);
  });
});

describe('without models', () => {
  it('everything keeps its simple shapes', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    const own = new Scene(engine);
    const missing = new ModelLibrary(own, () => Promise.reject(new Error('404')));
    buildTown(own, missing);
    const renderer = new ZombieRenderer(own, missing);
    expect(await missing.load('walker')).toBeNull();
    expect(await missing.load('house')).toBeNull();
    await Promise.resolve();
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
    expect(own.meshes.some(({ name }) => name.includes('stand-in'))).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
