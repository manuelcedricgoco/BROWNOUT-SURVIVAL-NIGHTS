import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { GLTFLoaderAnimationStartMode } from '@babylonjs/loaders/glTF/glTFFileLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterial } from '../environment/materials';
import { MODEL_URLS, type ModelId } from './catalog';
import { BONE_SIZE, type Clip } from './clips';
import { readMaterials, type GlbMaterial } from './glb';

/** A hidden mesh to make instances of. */
export interface ModelPart {
  readonly mesh: Mesh;
  /** The name of its object in Blender, such as "near" and "far" for the two levels of detail. */
  readonly name: string;
  readonly material: string;
}

export interface Model {
  readonly parts: readonly ModelPart[];
  /** 0 for models without a skeleton. */
  readonly bones: number;
  readonly clips: ReadonlyMap<string, Clip>;
}

const FRAME_RATE = 30;
/** Materials with such a name shine by themselves. */
const GLOWS = 'glow-';
/** The loader turns models around and mirrors them, because Babylon.js counts z the other way. */
const MIRROR = [-1, 1, 1, 1] as const;

/**
 * Downloads models once and keeps them. Each comes with materials like those of the rest of the town,
 * ready to make instances of, facing +z and standing on the ground.
 */
export class ModelLibrary {
  private readonly models = new Map<ModelId, Promise<Model | null>>();
  private relief = true;
  private readonly bumpy: { readonly material: StandardMaterial; readonly texture: Texture }[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly download: (url: string) => Promise<ArrayBuffer> = fetchFile,
  ) {}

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

  /** Fine relief costs a second texture on every pixel. */
  setRelief(on: boolean): void {
    this.relief = on;
    for (const { material, texture } of this.bumpy) material.bumpTexture = on ? texture : null;
  }

  private async read(id: ModelId): Promise<Model> {
    const file = await this.download(MODEL_URLS[id]);
    const looks = readMaterials(file);
    const container = await loadContainer(file, this.scene);
    if (this.scene.isDisposed) throw new Error('The match is over');
    const materials = await Promise.all(
      looks.materials.map((look) => this.dress(`${id}-${look.name}`, look)),
    );
    const [skeleton] = container.skeletons;
    const clips = new Map<string, Clip>();
    if (skeleton) {
      const [skinned] = container.meshes.filter((mesh) => mesh.skeleton);
      for (const group of container.animationGroups) {
        if (skinned) clips.set(group.name, bakeClip(group, skeleton));
      }
    }
    const parts: ModelPart[] = [];
    for (const mesh of container.meshes) {
      if (!(mesh instanceof Mesh) || mesh.getTotalVertices() === 0) continue;
      const { name, index } = partOf(mesh, looks.parts);
      const look = looks.parts.get(name)?.[index] ?? 0;
      settle(mesh, Boolean(skeleton));
      mesh.name = `${id}-${name}`;
      mesh.material = materials[look] ?? null;
      // Shades are opaque, although the file has room for more.
      mesh.hasVertexAlpha = false;
      mesh.isPickable = false;
      mesh.isVisible = false;
      parts.push({ mesh, name, material: looks.materials[look]?.name ?? '' });
    }
    container.addAllToScene();
    for (const group of container.animationGroups) group.dispose();
    // Only the meshes stay. Their places and movements are part of them now.
    for (const bone of skeleton?.bones ?? []) bone.linkTransformNode(null);
    for (const node of container.transformNodes) node.dispose(true);
    for (const mesh of container.meshes) if (mesh.getTotalVertices() === 0) mesh.dispose(true);
    return { parts, bones: skeleton?.bones.length ?? 0, clips };
  }

  private async dress(name: string, look: GlbMaterial): Promise<StandardMaterial> {
    const material = createMaterial(this.scene, name, '#ffffff');
    material.diffuseColor = new Color3(...look.tint);
    if (look.name.startsWith(GLOWS)) {
      material.emissiveColor = material.diffuseColor;
      material.disableLighting = true;
      return material;
    }
    material.backFaceCulling = !look.doubleSided;
    material.twoSidedLighting = look.doubleSided;
    if (look.color) material.diffuseTexture = await this.texture(`${name}-color`, look.color);
    // Smooth things catch the flashlight, and metal more so.
    const shine = (1 - look.roughness) * (0.25 + 0.75 * look.metallic);
    material.specularColor = new Color3(shine, shine, shine);
    material.specularPower = 8 + (1 - look.roughness) ** 2 * 120;
    if (look.normal) {
      const texture = await this.texture(`${name}-normal`, look.normal);
      // glTF counts green upwards.
      material.invertNormalMapY = true;
      this.bumpy.push({ material, texture });
      if (this.relief) material.bumpTexture = texture;
    }
    return material;
  }

  /** Waits for the picture: a mesh with an unfinished material is not drawn at all. */
  private texture(name: string, picture: Blob): Promise<Texture> {
    return new Promise((resolve, reject) => {
      const texture: Texture = new Texture(`data:${name}`, this.scene, {
        invertY: false,
        buffer: picture,
        onLoad: () => resolve(texture),
        onError: (message) => reject(new Error(message ?? `No picture for ${name}`)),
      });
      texture.anisotropicFilteringLevel = 4;
    });
  }
}

async function fetchFile(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.arrayBuffer();
}

async function loadContainer(file: ArrayBuffer, scene: Scene): Promise<AssetContainer> {
  return LoadAssetContainerAsync(new Uint8Array(file), scene, {
    pluginExtension: '.glb',
    pluginOptions: {
      gltf: {
        skipMaterials: true,
        targetFps: FRAME_RATE,
        animationStartMode: GLTFLoaderAnimationStartMode.NONE,
      },
    },
  });
}

/** Objects with several materials arrive as "house_primitive2". */
function partOf(
  mesh: Mesh,
  parts: ReadonlyMap<string, readonly number[]>,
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
function bakeClip(group: AnimationGroup, skeleton: Skeleton): Clip {
  const frames = Math.round(group.to - group.from) + 1;
  const size = skeleton.bones.length * BONE_SIZE;
  const matrices = new Float32Array(frames * size);
  group.start(false, 1, group.from, group.to);
  group.pause();
  for (let frame = 0; frame < frames; frame += 1) {
    group.goToFrame(group.from + frame);
    for (const bone of skeleton.bones) bone.getTransformNode()?.computeWorldMatrix(true);
    skeleton.prepare(true);
    const pose = skeleton.getTransformMatrices(null as never);
    for (let index = 0; index < size; index += 1) {
      const mirrored = (MIRROR[index % 4] ?? 1) * (MIRROR[Math.floor(index / 4) % 4] ?? 1);
      matrices[frame * size + index] = (pose[index] ?? 0) * mirrored;
    }
  }
  group.stop();
  return { name: group.name, frames, rate: FRAME_RATE, matrices };
}
