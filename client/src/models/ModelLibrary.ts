import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createPaintedMaterial } from '../environment/materials';
import blocksUrl from '../assets/textures/blocks.webp?url';
import groundUrl from '../assets/textures/ground.webp?url';
import grainUrl from '../assets/textures/ground-grain.webp?url';
import { KIT_URLS, MODEL_URLS, type KitId, type ModelId } from './catalog';
import { BONE_SIZE, type Clip } from './clips';
import { readMaterials } from './glb';
import { readKit, type Kit } from './kits';

/** A hidden mesh to make instances of. */
export interface ModelPart {
  readonly mesh: Mesh;
  /** The name of its object in Blender, such as "near" and "far" for the two levels of detail. */
  readonly name: string;
  readonly material: string;
}

export interface Model {
  readonly parts: readonly ModelPart[];
  /** Names, in the order of their matrices. */
  readonly bones: readonly string[];
  readonly clips: ReadonlyMap<string, Clip>;
}

const PICTURE_URLS = { ground: groundUrl, 'ground-grain': grainUrl } as const;

/** Materials with such a name shine by themselves. */
const GLOWS = 'glow-';
/** What little light finds its way to a body at night. */
const BODY = '#080a0a';
/** The loader turns models around and mirrors them, because Babylon.js counts z the other way. */
const MIRROR = [-1, 1, 1, 1] as const;

/**
 * Downloads models once and keeps them. Each comes with materials like those of the rest of the town,
 * ready to make instances of, facing +z and standing on the ground.
 */
export class ModelLibrary {
  private readonly models = new Map<ModelId, Promise<Model | null>>();
  private readonly kits = new Map<KitId, Promise<Kit | null>>();
  private readonly blocks: Texture;

  constructor(
    private readonly scene: Scene,
    private readonly download: (url: string) => Promise<ArrayBuffer> = fetchFile,
  ) {
    // Pixels stay sharp up close, and melt together far away.
    this.blocks = new Texture(blocksUrl, scene, {
      invertY: false,
      samplingMode: Texture.NEAREST_LINEAR_MIPLINEAR,
    });
    this.blocks.wrapU = this.blocks.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.blocks.anisotropicFilteringLevel = 4;
  }

  /** Null when the model cannot be had. The game goes on with simple shapes then. */
  load(id: ModelId): Promise<Model | null> {
    let model = this.models.get(id);
    if (!model) {
      model = this.read(id).catch((error: unknown) => {
        if (!this.scene.isDisposed) console.warn(`Model ${id} is not available`, error);
        return null;
      });
      this.models.set(id, model);
    }
    return model;
  }

  /** Things that do not move by themselves, or null when they cannot be had. */
  kit(id: KitId): Promise<Kit | null> {
    let kit = this.kits.get(id);
    if (!kit) {
      kit = this.download(KIT_URLS[id])
        .then(readKit)
        .catch((error: unknown) => {
          if (!this.scene.isDisposed) console.warn(`Models of ${id} are not available`, error);
          return null;
        });
      this.kits.set(id, kit);
    }
    return kit;
  }

  /**
   * Lays the picture that everything is made of over a painted material. Shapes without places in the
   * picture get its first pixel, which is white, so they keep their colours.
   */
  cover(material: StandardMaterial): void {
    const cover = (): void => {
      material.diffuseTexture = this.blocks;
    };
    // A mesh with an unfinished material is not drawn at all.
    if (this.blocks.isReady()) cover();
    else this.blocks.onLoadObservable.addOnce(cover);
  }

  /** A picture of pixels that stay sharp, ready to be used, or null when it cannot be had. */
  picture(name: keyof typeof PICTURE_URLS): Promise<Texture | null> {
    return new Promise((resolve) => {
      const picture: Texture = new Texture(PICTURE_URLS[name], this.scene, {
        invertY: false,
        samplingMode: Texture.NEAREST_LINEAR_MIPLINEAR,
        onLoad: () => resolve(picture),
        onError: () => resolve(null),
      });
      picture.anisotropicFilteringLevel = 4;
    });
  }

  private async read(id: ModelId): Promise<Model> {
    // The loader is large, and a match can start without it.
    const [file, { FRAME_RATE, loadContainer }] = await Promise.all([
      this.download(MODEL_URLS[id]),
      import('./gltf'),
    ]);
    const looks = readMaterials(file);
    const container = await loadContainer(file, this.scene);
    if (this.scene.isDisposed) throw new Error('The match is over');
    const materials = new Map(
      [...new Set([...looks.values()].flat())].map((name) => [
        name,
        this.dress(`${id}-${name}`, name),
      ]),
    );
    const [skeleton] = container.skeletons;
    const clips = new Map<string, Clip>();
    if (skeleton) {
      const [skinned] = container.meshes.filter((mesh) => mesh.skeleton);
      for (const group of container.animationGroups) {
        if (skinned) clips.set(group.name, bakeClip(group, skeleton, FRAME_RATE));
      }
    }
    const parts: ModelPart[] = [];
    for (const mesh of container.meshes) {
      if (!(mesh instanceof Mesh) || mesh.getTotalVertices() === 0) continue;
      const { name, index } = partOf(mesh, looks);
      const material = looks.get(name)?.[index] ?? '';
      settle(mesh, Boolean(skeleton));
      mesh.name = `${id}-${name}`;
      mesh.material = materials.get(material) ?? null;
      // Shades are opaque, although the file has room for more.
      mesh.hasVertexAlpha = false;
      mesh.isPickable = false;
      mesh.isVisible = false;
      parts.push({ mesh, name, material });
    }
    container.addAllToScene();
    for (const group of container.animationGroups) group.dispose();
    // Only the meshes stay. Their places and movements are part of them now.
    for (const bone of skeleton?.bones ?? []) bone.linkTransformNode(null);
    for (const node of container.transformNodes) node.dispose(true);
    for (const mesh of container.meshes) if (mesh.getTotalVertices() === 0) mesh.dispose(true);
    return { parts, bones: skeleton?.bones.map(({ name }) => name) ?? [], clips };
  }

  private dress(name: string, look: string): StandardMaterial {
    const material = createPaintedMaterial(
      this.scene,
      name,
      look.startsWith(GLOWS) ? '#ffffff' : BODY,
    );
    if (look.startsWith(GLOWS)) material.disableLighting = true;
    else this.cover(material);
    return material;
  }
}

async function fetchFile(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.arrayBuffer();
}

/** Objects with several materials arrive as "house_primitive2". */
function partOf(
  mesh: Mesh,
  parts: ReadonlyMap<string, readonly string[]>,
): { name: string; index: number } {
  if (parts.has(mesh.name)) return { name: mesh.name, index: 0 };
  const [, name = mesh.name, index = '0'] = /^(.*)_primitive(\d+)$/.exec(mesh.name) ?? [];
  return { name, index: Number(index) };
}

/** Frees a mesh from the nodes above it, so an instance only needs its own place. */
function settle(mesh: Mesh, skinned: boolean): void {
  const world = skinned
    ? Matrix.FromArray([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    : mesh.computeWorldMatrix(true).clone();
  mesh.parent = null;
  mesh.position.setAll(0);
  mesh.rotationQuaternion = null;
  mesh.rotation.setAll(0);
  mesh.scaling.setAll(1);
  mesh.bakeTransformIntoVertices(world);
  mesh.computeWorldMatrix(true);
  mesh.refreshBoundingInfo({});
}

/** Plays a clip once and writes down where it puts every bone. */
function bakeClip(group: AnimationGroup, skeleton: Skeleton, rate: number): Clip {
  const frames = Math.round(group.to - group.from) + 1;
  const size = skeleton.bones.length * BONE_SIZE;
  const matrices = new Float32Array(frames * size);
  group.start(false, 1, group.from, group.to);
  group.pause();
  for (let frame = 0; frame < frames; frame += 1) {
    group.goToFrame(group.from + frame);
    for (const bone of skeleton.bones) bone.getTransformNode()?.computeWorldMatrix(true);
    skeleton.prepare(true);
    const pose = skeleton.getTransformMatrices(null);
    for (let index = 0; index < size; index += 1) {
      const mirrored = (MIRROR[index % 4] ?? 1) * (MIRROR[Math.floor(index / 4) % 4] ?? 1);
      matrices[frame * size + index] = (pose[index] ?? 0) * mirrored;
    }
  }
  group.stop();
  return { name: group.name, frames, rate, matrices };
}
