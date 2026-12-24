import '@babylonjs/core/Meshes/instancedMesh';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPONS, type WeaponId } from '@brownout/shared';
import { createPaintedMaterial } from '../environment/materials';
import { BONE_SIZE, looped, mixPose } from '../models/clips';
import { reshape, wholeOf, type Kit } from '../models/kits';
import type { Model, ModelLibrary } from '../models/ModelLibrary';
import { PoseTexture } from '../models/PoseTexture';
import { smoothing } from '../environment/interpolation';
import { SHIRTS, type Act, type SurvivorBody } from './survivorBody';

const CROWD = 16;
const SETTINGS = 'bakedVertexAnimationSettingsInstanced';
/** Apart from the colours of the model itself, which it multiplies. */
const TINT = 'instanceColor';
const PEOPLE = ['man-1', 'woman-1', 'man-2', 'woman-2'] as const;
/** Always drawn, whatever someone wears. */
const BODY = ['legs', 'shirt'] as const;
/** Metres of one round of a clip. */
const STRIDES: Readonly<Record<string, number>> = { walk: 1.7, run: 3 };
/** In m/s. */
const STANDING = 0.15;
const RUNNING = 4.2;
/** How each weapon is held, which is the name of a clip. */
const HOLDS: Readonly<Record<WeaponId, string>> = {
  fists: 'hold-fists',
  knife: 'hold-blade',
  bolo: 'hold-blade',
  machete: 'hold-blade',
  sword: 'hold-blade',
  spikedBat: 'hold-blade',
  crowbar: 'hold-blade',
  axe: 'hold-blade',
  molotov: 'hold-blade',
  pistol: 'hold-pistol',
  shotgun: 'hold-long',
  semiAuto: 'hold-long',
  machineGun: 'hold-long',
  sniper: 'hold-long',
};
/** Whoever climbs reaches up this far, in radians, and with one hand further than with the other. */
const REACH_UP = 1.35;
const ONE_HAND = 0.35;
/** Metres of climbing that look like one of walking. */
const CLIMB_STRIDE = 1.5;
/** Weapons in the hands of others are a little larger, to be told apart from a distance. */
const HELD_SCALE = 1.15;
/** The lens has to stand out in the dark. */
const LENS = 30;

/** Joints of the body as it was modelled, in metres. */
const SHOULDERS = new Vector3(0, 1.385, 0);
const NECK = new Vector3(0, 1.47, 0);
const HIPS = new Vector3(0, 0.905, 0);
/** The middle of what the right hand holds. The left one is its mirror image. */
const PALM = new Vector3(0.597, 0.912, 0.035);
/** Feet of seated riders are this high above the ground. */
const FOOTREST = 0.16;
/** From the hips to the feet in the seated clip: how far, and how steep downwards in radians. */
const LEG = { reach: 0.705, slope: 0.85 } as const;

/** All teammates: a draw call for each thing that any of them wears, however many they are. */
export class SurvivorCrowd {
  private readonly poses: PoseTexture;
  private readonly held = new Map<string, Mesh>();

  private constructor(
    scene: Scene,
    models: ModelLibrary,
    readonly model: Model,
    weapons: Kit,
  ) {
    this.poses = new PoseTexture(scene, model.bones.length, CROWD);
    for (const { mesh } of model.parts) {
      mesh.bakedVertexAnimationManager = this.poses.manager;
      mesh.registerInstancedBuffer(SETTINGS, 4);
      mesh.instancedBuffers[SETTINGS] = new Vector4(0, 0, 0, 0);
      mesh.registerInstancedBuffer(TINT, 4);
      mesh.instancedBuffers[TINT] = new Color4(1, 1, 1, 1);
      mesh.setBoundingInfo(
        new BoundingInfo(new Vector3(-1.2, -0.7, -1.4), new Vector3(1.2, 2, 1.4)),
      );
    }
    const material = createPaintedMaterial(scene, 'teammate-gear', '#0a0d12');
    models.cover(material);
    for (const name of [...Object.keys(HOLDS), 'flashlight']) {
      const data = wholeOf(weapons.get(name) ?? [], LENS);
      if (!data) continue;
      const mesh = new Mesh(`teammate-${name}`, scene);
      mesh.material = material;
      mesh.isVisible = false;
      reshape(mesh, data);
      this.held.set(name, mesh);
    }
  }

  /** Null when a model cannot be had. */
  static async load(scene: Scene, models: ModelLibrary): Promise<SurvivorCrowd | null> {
    const [model, weapons] = await Promise.all([models.load('survivor'), models.kit('weapons')]);
    if (!model || !weapons || scene.isDisposed) return null;
    return new SurvivorCrowd(scene, models, model, weapons);
  }

  join(root: TransformNode, index: number): SurvivorBody | null {
    const row = this.poses.take();
    return row === null ? null : new Survivor(this, this.poses, row, root, index);
  }

  /** Something to hold, or null for bare hands. */
  thing(name: string, root: TransformNode): InstancedMesh | null {
    const mesh = this.held.get(name)?.createInstance(`teammate-${name}-${root.name}`) ?? null;
    if (mesh) {
      mesh.parent = root;
      mesh.rotationQuaternion = new Quaternion();
    }
    return mesh;
  }

  /** Call after everybody has moved. */
  update(): void {
    this.poses.upload();
  }
}

/** Which bones belong together. */
function sortBones(names: readonly string[]) {
  const those = (test: RegExp): number[] =>
    names.flatMap((name, index) => (test.test(name) ? [index] : []));
  return {
    arms: those(/Arm|hand/),
    legs: those(/thigh|shin|foot/),
    hips: names.indexOf('hips'),
    chest: names.indexOf('chest'),
    head: names.indexOf('head'),
    hands: [names.indexOf('hand.R'), names.indexOf('hand.L')] as const,
  };
}

/** A turn around a joint instead of the origin. */
function around(joint: Vector3, pitch: number, yaw = 0): Matrix {
  return Matrix.Translation(-joint.x, -joint.y, -joint.z)
    .multiply(Matrix.RotationX(pitch))
    .multiply(Matrix.RotationY(yaw))
    .multiply(Matrix.Translation(joint.x, joint.y, joint.z));
}

class Survivor implements SurvivorBody {
  private readonly bones;
  /** Trunk and legs, and apart from them the arms on an upright trunk. */
  private readonly moving: Float32Array;
  private readonly holding: Float32Array;
  private readonly parts = new Map<string, InstancedMesh>();
  private worn: string | null = null;
  private weapon: { readonly id: WeaponId; readonly mesh: InstancedMesh | null } | null = null;
  private readonly flashlight: InstancedMesh | null;
  private clip = '';
  private share = 0;
  private legs = 0;
  private fresh = true;

  constructor(
    private readonly crowd: SurvivorCrowd,
    private readonly poses: PoseTexture,
    private readonly row: number,
    private readonly root: TransformNode,
    private readonly index: number,
  ) {
    const { bones } = crowd.model;
    this.bones = sortBones(bones);
    this.moving = new Float32Array(bones.length * BONE_SIZE);
    this.holding = new Float32Array(bones.length * BONE_SIZE);
    this.flashlight = crowd.thing('flashlight', root);
  }

  update(act: Act): void {
    const { player, weapon, driving } = act;
    const downed = player.status === 'downed';
    this.dress([player.clothing, player.vest, player.backpack]);
    if (this.weapon?.id !== weapon) {
      this.weapon?.mesh?.dispose();
      this.weapon = { id: weapon, mesh: this.crowd.thing(weapon, this.root) };
    }
    const free = !downed && !driving && act.climbed === null;
    this.weapon.mesh?.setEnabled(free);
    this.flashlight?.setEnabled(player.flashlightOn && free);

    this.walk(act, downed);
    this.hold(act, downed);
    this.fresh = false;
  }

  dispose(): void {
    for (const mesh of this.parts.values()) mesh.dispose();
    this.weapon?.mesh?.dispose();
    this.flashlight?.dispose();
    this.poses.release(this.row);
  }

  /** Trunk and legs. Whoever walks sideways turns their legs that way. */
  private walk(act: Act, downed: boolean): void {
    const { clips } = this.crowd.model;
    const { deltaSeconds, seat, climbed } = act;
    const [ahead, aside] = climbed === null ? [act.ahead, act.aside] : [climbed * CLIMB_STRIDE, 0];
    const moved = Math.hypot(ahead, aside);
    const speed = moved / Math.max(deltaSeconds, 1e-3);
    const moves = seat === null && !downed && speed > STANDING;
    let name = 'idle';
    if (downed) name = 'downed';
    else if (seat !== null) name = 'sit';
    else if (climbed !== null) name = 'walk';
    else if (moves) name = speed > RUNNING ? 'run' : 'walk';
    const clip = clips.get(name);
    if (!clip) return;

    let turned = seat === null ? 0 : act.legs;
    let direction = 1;
    if (moves) {
      turned = Math.atan2(aside, ahead);
      if (Math.abs(turned) > Math.PI / 2 + 0.1) {
        turned -= Math.sign(turned) * Math.PI;
        direction = -1;
      }
    }
    this.legs += (turned - this.legs) * (seat === null ? smoothing(10, deltaSeconds) : 1);

    const stride = STRIDES[name];
    // Both ways to walk have the same foot ahead at the same share, so changing between them is smooth.
    if (this.clip !== name && !(stride && STRIDES[this.clip])) this.share = 0;
    this.clip = name;
    const seconds = (clip.frames - 1) / clip.rate;
    this.share = looped(
      this.share + (stride ? (direction * moved) / stride : deltaSeconds / seconds),
    );
    const weight = this.fresh ? 1 : smoothing(12, deltaSeconds);
    mixPose(this.moving, 0, clip, this.share, weight);
  }

  /** The arms follow the trunk and point to where someone looks, and what they hold follows the hands. */
  private hold(act: Act, downed: boolean): void {
    const { player, weapon, driving, seat, climbed, kick, deltaSeconds } = act;
    const { model } = this.crowd;
    const { values, rowSize } = this.poses;
    const start = this.row * rowSize;
    values.set(this.moving, start);
    const { arms, legs, hips, chest, head, hands } = this.bones;
    const write = (matrix: Matrix, bone: number): void => {
      matrix.copyToArray(values, start + bone * BONE_SIZE);
    };
    const read = (from: Float32Array, bone: number): Matrix =>
      Matrix.FromArray(from, bone * BONE_SIZE);

    if (this.legs !== 0 || seat !== null) {
      const turn = Matrix.RotationY(this.legs);
      let raise = 0;
      if (seat !== null) {
        const room = Math.max(0, HIPS.y + seat - FOOTREST);
        raise = Math.max(0, Math.acos(Math.min(1, room / LEG.reach)) - LEG.slope);
      }
      const lower = around(HIPS, -raise).multiply(turn);
      for (const bone of legs) write(read(this.moving, bone).multiply(lower), bone);
      // The hips are between the legs and the trunk.
      write(read(this.moving, hips).multiply(Matrix.RotationY(this.legs / 2)), hips);
    }
    if (downed) return;

    const grip = model.clips.get(
      driving ? 'hold-wheel' : HOLDS[climbed === null ? weapon : 'fists'],
    );
    if (!grip) return;
    mixPose(this.holding, 0, grip, 0, this.fresh ? 1 : smoothing(14, deltaSeconds));
    const melee = WEAPONS[weapon].ammo === null;
    const pitch = driving ? 0 : player.pitch - kick * (melee ? -0.9 : 0.25);
    const follow = Matrix.Invert(read(this.holding, chest)).multiply(read(this.moving, chest));
    const aim = around(SHOULDERS, pitch, melee && !driving ? -kick : 0).multiply(follow);
    if (climbed === null) {
      for (const bone of arms) write(read(this.holding, bone).multiply(aim), bone);
    } else {
      // One hand after the other, in time with the feet.
      const swing = Math.sin(this.share * Math.PI * 2) * ONE_HAND;
      for (const bone of arms) {
        const side = model.bones[bone]?.endsWith('.L') ? -1 : 1;
        const up = around(SHOULDERS, side * swing - REACH_UP).multiply(follow);
        write(read(this.holding, bone).multiply(up), bone);
      }
    }
    if (!driving) {
      write(around(NECK, player.pitch * 0.6).multiply(read(this.moving, head)), head);
    }

    [this.weapon?.mesh, this.flashlight].forEach((mesh, side) => {
      if (!mesh?.isEnabled(false)) return;
      const palm = new Vector3(side === 0 ? PALM.x : -PALM.x, PALM.y, PALM.z);
      const at = Vector3.TransformCoordinates(palm, read(this.holding, hands[side === 0 ? 0 : 1]));
      const scale = side === 0 ? HELD_SCALE : 1.3;
      Matrix.Scaling(scale, scale, scale)
        .multiply(Matrix.Translation(at.x, at.y, at.z))
        .multiply(aim)
        .decompose(mesh.scaling, mesh.rotationQuaternion ?? undefined, mesh.position);
    });
  }

  private dress(gear: readonly string[]): void {
    const worn = gear.join(' ');
    if (worn === this.worn) return;
    this.worn = worn;
    const person = PEOPLE[this.index % PEOPLE.length] ?? PEOPLE[0];
    const wanted = new Set<string>([...BODY, person, ...gear]);
    for (const [name, mesh] of this.parts) {
      if (wanted.has(name)) continue;
      mesh.dispose();
      this.parts.delete(name);
    }
    const shirt = Color3.FromHexString(SHIRTS[this.index % SHIRTS.length] ?? SHIRTS[0]);
    for (const { mesh, name } of this.crowd.model.parts) {
      if (!wanted.has(name) || this.parts.has(name)) continue;
      const part = mesh.createInstance(`teammate-${name}-${this.root.name}`);
      part.parent = this.root;
      part.instancedBuffers[SETTINGS] = new Vector4(this.row, this.row, 0, 0);
      part.instancedBuffers[TINT] =
        name === 'shirt' ? Color4.FromColor3(shirt) : new Color4(1, 1, 1, 1);
      this.parts.set(name, part);
    }
  }
}
