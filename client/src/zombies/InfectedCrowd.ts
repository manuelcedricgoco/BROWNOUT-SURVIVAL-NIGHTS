import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { ZOMBIES, type ZombieKind, type ZombieMode } from '@brownout/shared';
import { smoothing } from '../environment/interpolation';
import type { ModelId } from '../models/catalog';
import { looped, mixPose, type Clip } from '../models/clips';
import type { Model } from '../models/ModelLibrary';
import { PoseTexture } from '../models/PoseTexture';
import type { InfectedBody, Motion } from './body';
import { BODIES } from './zombieShapes';

/** Kinds with a model. Every other kind keeps its simple shapes. */
export const MODELLED: readonly (ZombieKind & ModelId)[] = ['walker', 'runner', 'brute', 'crawler'];

/** More bodies of one kind than this get simple shapes. */
const CROWD = 96;
const DETAIL_DISTANCE = 14;
const SETTINGS = 'bakedVertexAnimationSettingsInstanced';
/** Metres covered by one round of a clip, for a body of 1.75 m. Feet slide when these are wrong. */
const STRIDES: Readonly<Record<string, number>> = { walk: 0.85, chase: 1.45, crawl: 0.75 };
/** Who runs takes longer steps than who lurches. */
const RUNNING_STRIDE = 2.6;
const MODEL_HEIGHT = 1.75;
/** Slower than this, in m/s, someone stands. */
const STANDING = 0.12;
/** The attack clip hits after this share of it. */
const STRIKE_AT = 0.4;

/** Which clip shows what a zombie is doing. Crawlers have fewer. */
export function clipFor(mode: ZombieMode, speed: number, has: (clip: string) => boolean): string {
  const first = (...names: string[]): string => names.find(has) ?? names[0] ?? '';
  switch (mode) {
    case 'dead':
      return 'death';
    case 'attack':
      return 'attack';
    case 'detect':
      return first('notice', 'crawl');
    case 'chase':
    case 'charge':
      return speed > STANDING ? first('chase', 'crawl') : first('idle', 'crawl');
    case 'idle':
    case 'patrol':
    case 'investigate':
    case 'search':
    case 'return':
    case 'aim':
    case 'recover':
      if (speed > STANDING) return first('walk', 'crawl');
      return mode === 'search' ? first('search', 'crawl') : first('idle', 'crawl');
  }
}

/** All zombies of one kind that has a model: one draw call for those close by, and one for the rest. */
export class InfectedCrowd {
  private readonly poses: PoseTexture;
  private detailDistance = DETAIL_DISTANCE;

  constructor(
    scene: Scene,
    private readonly kind: ZombieKind,
    private readonly model: Model,
  ) {
    this.poses = new PoseTexture(scene, model.bones, CROWD);
    for (const { mesh } of model.parts) {
      mesh.bakedVertexAnimationManager = this.poses.manager;
      mesh.registerInstancedBuffer(SETTINGS, 4);
      mesh.instancedBuffers[SETTINGS] = new Vector4(0, 0, 0, 0);
      mesh.registerInstancedBuffer('color', 4);
      mesh.instancedBuffers['color'] = new Color4(1, 1, 1, 1);
      // Wide enough for someone who reaches ahead or lies on their back.
      mesh.setBoundingInfo(
        new BoundingInfo(new Vector3(-0.9, -0.1, -1.9), new Vector3(0.9, 1.9, 1.2)),
      );
    }
  }

  /** A body that hangs from this node, or null when the crowd is full. */
  join(root: TransformNode, offset: number): InfectedBody | null {
    const row = this.poses.take();
    if (row === null) return null;
    return new ModelBody(
      this.model,
      this.poses,
      row,
      this.kind,
      root,
      offset,
      () => this.detailDistance,
    );
  }

  /** Call after every body has moved. */
  update(detailDistance = DETAIL_DISTANCE): void {
    this.detailDistance = detailDistance;
    this.poses.upload();
  }
}

class ModelBody implements InfectedBody {
  private readonly parts: readonly { readonly name: string; readonly mesh: InstancedMesh }[];
  private readonly scale: number;
  private clip = '';
  private share: number;
  private fresh = true;

  constructor(
    private readonly model: Model,
    private readonly poses: PoseTexture,
    private readonly row: number,
    private readonly kind: ZombieKind,
    private readonly root: TransformNode,
    offset: number,
    private readonly detailDistance: () => number,
  ) {
    this.share = looped(offset * 0.37);
    // No two people are quite as tall, or wear quite the same shade.
    const variety = looped(offset * 0.713);
    const { height } = ZOMBIES[kind];
    // Who crawls is as long as others are tall.
    const size = BODIES[kind].stance === 'lying' ? 1 : height / MODEL_HEIGHT;
    this.scale = size * (0.96 + variety * 0.08);
    const shade = 0.9 + looped(offset * 0.291) * 0.3;
    const tint = new Color4(
      shade,
      shade * (0.94 + variety * 0.08),
      shade * (1.02 - variety * 0.1),
      1,
    );
    root.rotation.set(0, root.rotation.y, 0);
    root.scaling.setAll(this.scale);
    this.parts = model.parts.map(({ mesh, name, material }) => {
      const part = mesh.createInstance(`zombie-model-${kind}-${name}`);
      part.parent = root;
      part.instancedBuffers[SETTINGS] = new Vector4(row, row, 0, 0);
      part.instancedBuffers['color'] = material.startsWith('glow-') ? new Color4(1, 1, 1, 1) : tint;
      return { name, mesh: part };
    });
  }

  animate({ mode, moved, speed, deltaSeconds, distance }: Motion): number {
    const close = distance < this.detailDistance();
    for (const { name, mesh } of this.parts) {
      if (name === 'near') mesh.setEnabled(close);
      else if (name === 'far') mesh.setEnabled(!close);
    }

    const { clips } = this.model;
    const name = clipFor(mode, speed, (wanted) => clips.has(wanted));
    const clip = clips.get(name);
    if (!clip) return 0;
    const stride = this.kind === 'runner' && name === 'chase' ? RUNNING_STRIDE : STRIDES[name];
    if (name !== this.clip) {
      this.clip = name;
      if (stride === undefined && !isLoop(name)) this.share = 0;
    }
    // Steps follow the distance really covered, so feet do not slide.
    if (stride !== undefined) {
      this.share = looped(this.share + moved / (stride * this.scale));
    } else {
      const next = this.share + deltaSeconds / this.secondsOf(name, clip);
      this.share = isLoop(name) ? looped(next) : Math.min(1, next);
    }
    const pace = mode === 'attack' || mode === 'dead' ? 16 : 9;
    const weight = this.fresh ? 1 : smoothing(pace, deltaSeconds);
    this.fresh = false;
    mixPose(this.poses.values, this.row * this.poses.rowSize, clip, this.share, weight);
    return 0;
  }

  dispose(): void {
    for (const { mesh } of this.parts) mesh.dispose();
    this.root.scaling.setAll(1);
    this.poses.release(this.row);
  }

  private secondsOf(name: string, { frames, rate }: Clip): number {
    const { windupMs, reactionMs } = ZOMBIES[this.kind];
    // The arms come down when the server lets the hit land.
    if (name === 'attack') return windupMs / 1000 / STRIKE_AT;
    if (name === 'notice') return Math.max(0.5, reactionMs / 1000);
    return (frames - 1) / rate;
  }
}

function isLoop(name: string): boolean {
  return name === 'idle' || name === 'search' || name in STRIDES;
}
