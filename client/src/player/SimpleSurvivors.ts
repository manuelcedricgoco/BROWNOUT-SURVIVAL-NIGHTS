import '@babylonjs/core/Meshes/instancedMesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPONS, type PlayerState, type WeaponId } from '@brownout/shared';
import { drawWeapon } from '../combat/weaponShapes';
import { createMaterial, createPaintedMaterial } from '../environment/materials';
import { MeshSketch } from '../environment/MeshSketch';
import { SHIRTS, type Act, type SurvivorBody } from './survivorBody';
import { WORN_SHAPES } from './wornShapes';

const HIP = 0.85;
const HIP_WIDTH = 0.11;
const SHOULDER = 1.38;
/** Feet of seated riders are this high above the ground. */
const FOOTREST = 0.12;
/** Weapons in the hands of others are a little larger, to be told apart from a distance. */
const HELD_SCALE = 1.3;

/** Teammates of simple shapes, until their models are here. */
export class SimpleSurvivors {
  private readonly material: StandardMaterial;
  private readonly leg: Mesh;
  private readonly lamp: Mesh;

  constructor(private readonly scene: Scene) {
    this.material = createPaintedMaterial(scene, 'teammates', '#0a0d12');
    this.leg = new MeshSketch()
      .box('#2c3440', 0.16, HIP, 0.18, { y: -HIP / 2 })
      .box('#1b1b1b', 0.17, 0.1, 0.28, { y: -HIP + 0.05, z: 0.05 })
      .build('teammate-leg', scene, this.material);
    this.leg.isVisible = false;
    this.lamp = new MeshSketch()
      .blob('#ffffff', 0.13, 0.13)
      .build('teammate-lamp', scene, createMaterial(scene, 'teammate-lamp', '#fff1d0', '#ffe6b0'));
    this.lamp.isVisible = false;
  }

  join(root: TransformNode, index: number): SurvivorBody {
    return new SimpleSurvivor(this.scene, this.material, this, root, index);
  }

  limbs(root: TransformNode): { legs: InstancedMesh[]; lamp: InstancedMesh } {
    const legs = [-HIP_WIDTH, HIP_WIDTH].map((x, side) => {
      const leg = this.leg.createInstance(`teammate-leg-${side}-${root.name}`);
      leg.parent = root;
      leg.position.set(x, HIP, 0);
      return leg;
    });
    return { legs, lamp: this.lamp.createInstance(`teammate-lamp-${root.name}`) };
  }
}

class SimpleSurvivor implements SurvivorBody {
  private readonly color: string;
  private readonly legs: readonly InstancedMesh[];
  private readonly lamp: InstancedMesh;
  private readonly arms: TransformNode;
  /** The body with everything worn on it, for `worn`. */
  private torso: Mesh | null = null;
  private worn = '';
  /** Both sleeves and what they hold, for `held`. */
  private sleeves: Mesh | null = null;
  private held: WeaponId | null = null;
  private stride = 0;

  constructor(
    private readonly scene: Scene,
    private readonly material: StandardMaterial,
    templates: SimpleSurvivors,
    private readonly root: TransformNode,
    index: number,
  ) {
    this.color = SHIRTS[index % SHIRTS.length] ?? SHIRTS[0];
    this.arms = new TransformNode(`teammate-arms-${root.name}`, scene);
    this.arms.parent = root;
    this.arms.position.y = SHOULDER;
    const { legs, lamp } = templates.limbs(root);
    this.legs = legs;
    this.lamp = lamp;
    lamp.parent = this.arms;
    lamp.position.set(-0.2, -0.03, 0.42);
  }

  update(act: Act): void {
    const { player, weapon, driving, seat, climbed, kick, deltaSeconds } = act;
    const { root, arms } = this;
    const lean = player.status === 'downed' ? Math.PI / 2.1 : 0;
    root.rotation.x += (lean - root.rotation.x) * Math.min(1, deltaSeconds * 12);
    if (seat === null) {
      const moved = climbed === null ? Math.hypot(act.ahead, act.aside) : Math.abs(climbed) * 1.5;
      this.stride += moved * 2.4;
      const swing = Math.min(1, moved / Math.max(deltaSeconds, 1e-3) / 3) * 0.7;
      const stride = Math.sin(this.stride) * swing;
      this.placeLegs(0, stride, -stride);
    } else {
      const bend = Math.acos(Math.min(1, Math.max(0, (HIP + seat - FOOTREST) / HIP)));
      this.placeLegs(act.legs, -bend, -bend);
    }
    const melee = WEAPONS[weapon].ammo === null;
    arms.rotation.x = driving ? 0.35 : player.pitch - kick * (melee ? -0.9 : 0.25);
    arms.rotation.y = melee ? -kick : 0;
    if (climbed !== null) arms.rotation.x = -1.3 + Math.sin(this.stride) * 0.2;
    this.dress(player);
    this.arm(weapon);
    this.lamp.isVisible = player.flashlightOn && !driving;
  }

  dispose(): void {
    this.root.rotation.x = 0;
    for (const mesh of [...this.legs, this.lamp, this.torso, this.sleeves]) mesh?.dispose();
    this.arms.dispose();
  }

  /**
   * What a teammate wears is part of their body, and what they hold part of their sleeves. So gear
   * costs no extra draw calls, and only has to be drawn again when it changes.
   */
  private dress({ backpack, vest, clothing }: PlayerState): void {
    const worn = [clothing, vest, backpack].join(' ');
    if (worn === this.worn) return;
    this.worn = worn;
    this.torso?.dispose();
    const sketch = new MeshSketch()
      .box(this.color, 0.44, 0.58, 0.25, { y: HIP + 0.29 })
      .blob('#a67c5a', 0.26, 0.3, { y: 1.62 })
      .box('#2a211b', 0.27, 0.1, 0.27, { y: 1.74 });
    for (const kind of [clothing, vest, backpack]) if (kind !== '') WORN_SHAPES[kind](sketch);
    this.torso = sketch.build('teammate-torso', this.scene, this.material);
    this.torso.parent = this.root;
  }

  private arm(weapon: WeaponId): void {
    if (weapon === this.held) return;
    this.held = weapon;
    this.sleeves?.dispose();
    this.sleeves = new MeshSketch()
      .box(this.color, 0.11, 0.11, 0.5, { x: 0.2, z: 0.22, y: -0.05 })
      .box(this.color, 0.11, 0.11, 0.42, { x: -0.2, z: 0.18, y: -0.05 })
      .include((sketch) => drawWeapon(weapon, sketch), {
        x: 0.2,
        y: -0.03,
        z: 0.42,
        scale: HELD_SCALE,
      })
      .build('teammate-sleeves', this.scene, this.material);
    this.sleeves.parent = this.arms;
  }

  /** Turned away from the body by `yaw`, and raised by an angle each. */
  private placeLegs(yaw: number, left: number, right: number): void {
    [left, right].forEach((raised, index) => {
      const leg = this.legs[index];
      const side = index === 0 ? -HIP_WIDTH : HIP_WIDTH;
      leg?.position.set(side * Math.cos(yaw), HIP, -side * Math.sin(yaw));
      leg?.rotation.set(raised, yaw, 0);
    });
  }
}
