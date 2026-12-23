import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  heldWeapon,
  WEAPONS,
  type PlayerState,
  type SurvivalState,
  type WeaponId,
} from '@brownout/shared';
import { drawWeapon } from '../combat/weaponShapes';
import { smoothing, turnTowards } from '../environment/interpolation';
import { MeshSketch } from '../environment/MeshSketch';
import type { SoftShadows } from '../environment/SoftShadows';
import { createMaterial, createPaintedMaterial } from '../environment/materials';
import { NameTag } from './NameTag';
import { WORN_SHAPES } from './wornShapes';

const SHIRTS = [
  '#4c78a8',
  '#b0702c',
  '#5b8a4f',
  '#8a5a9a',
  '#a84c4c',
  '#3f8f8a',
  '#a89a3f',
  '#777f8a',
];
const HIP = 0.85;
const SHOULDER = 1.38;
/** Weapons in the hands of others are a little larger, to be told apart from a distance. */
const HELD_SCALE = 1.3;

interface PlayerView {
  readonly root: TransformNode;
  readonly color: string;
  /** The body with everything worn on it, for `worn`. */
  torso: Mesh | null;
  worn: string;
  readonly legs: readonly InstancedMesh[];
  readonly arms: TransformNode;
  /** Both sleeves and what they hold, for `held`. */
  sleeves: Mesh | null;
  held: WeaponId | null;
  readonly lamp: InstancedMesh;
  readonly tag: NameTag;
  stride: number;
  /** 1 right after an attack, fading to 0. */
  kick: number;
}

/** Draws teammates. A lamp in their hand shows which way they face and stands out in the dark. */
export class RemotePlayers {
  private readonly material;
  private readonly leg: Mesh;
  private readonly lamp: Mesh;
  private readonly views = new Map<string, PlayerView>();

  constructor(
    private readonly scene: Scene,
    private readonly localSessionId: string,
  ) {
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

  /** Where a teammate is drawn right now, for spectating. */
  positionOf(sessionId: string): { x: number; y: number; z: number } | null {
    return this.views.get(sessionId)?.root.position ?? null;
  }

  playAttack(sessionId: string): void {
    const view = this.views.get(sessionId);
    if (view) view.kick = 1;
  }

  update(state: SurvivalState, deltaSeconds: number, shadows: SoftShadows): void {
    const blend = smoothing(12, deltaSeconds);
    let index = 0;
    state.players.forEach((player, sessionId) => {
      const color = SHIRTS[index++ % SHIRTS.length] ?? '#4c78a8';
      if (sessionId === this.localSessionId) return;
      let view = this.views.get(sessionId);
      if (!view) {
        view = this.createView(sessionId, color);
        view.root.position.set(player.x, player.y, player.z);
        this.views.set(sessionId, view);
      }
      const { root, legs, arms, lamp, tag } = view;
      const visible = player.status !== 'dead' && player.connected;
      root.setEnabled(visible);
      if (visible) shadows.place(root.position.x, root.position.y, root.position.z, 0.6);

      const dx = (player.x - root.position.x) * blend;
      const dz = (player.z - root.position.z) * blend;
      root.position.x += dx;
      root.position.y += (player.y - root.position.y) * blend;
      root.position.z += dz;
      root.rotation.y = turnTowards(root.rotation.y, player.yaw, blend);
      const lean = player.status === 'downed' ? Math.PI / 2.1 : 0;
      root.rotation.x += (lean - root.rotation.x) * blend;

      const moved = Math.hypot(dx, dz);
      view.stride += moved * 2.4;
      const swing = Math.min(1, moved / Math.max(deltaSeconds, 1e-3) / 3) * 0.7;
      const [left, right] = legs;
      if (left) left.rotation.x = Math.sin(view.stride) * swing;
      if (right) right.rotation.x = -Math.sin(view.stride) * swing;

      view.kick = Math.max(0, view.kick - deltaSeconds * 4.5);
      const weapon = heldWeapon(player);
      const melee = WEAPONS[weapon].ammo === null;
      arms.rotation.x = player.pitch - view.kick * (melee ? -0.9 : 0.25);
      arms.rotation.y = melee ? -view.kick : 0;
      this.dress(view, player);
      this.arm(view, weapon);
      lamp.isVisible = player.flashlightOn;

      const downed = player.status === 'downed';
      tag.set(
        downed ? `${player.displayName} is down` : player.displayName,
        downed ? '#ff7a5c' : '#e9e2cf',
      );
    });
    for (const [sessionId, { root, tag }] of this.views) {
      tag.update();
      if (state.players.has(sessionId)) continue;
      tag.dispose();
      root.dispose();
      this.views.delete(sessionId);
    }
  }

  /**
   * What a teammate wears is part of their body, and what they hold part of their sleeves. So gear
   * costs no extra draw calls, and only has to be drawn again when it changes.
   */
  private dress(view: PlayerView, { backpack, vest, clothing }: PlayerState): void {
    const worn = [clothing, vest, backpack].join(' ');
    if (worn === view.worn) return;
    view.worn = worn;
    view.torso?.dispose();
    const sketch = new MeshSketch()
      .box(view.color, 0.44, 0.58, 0.25, { y: HIP + 0.29 })
      .blob('#a67c5a', 0.26, 0.3, { y: 1.62 })
      .box('#2a211b', 0.27, 0.1, 0.27, { y: 1.74 });
    for (const kind of [clothing, vest, backpack]) if (kind !== '') WORN_SHAPES[kind](sketch);
    view.torso = sketch.build('teammate-torso', this.scene, this.material);
    view.torso.parent = view.root;
  }

  private arm(view: PlayerView, weapon: WeaponId): void {
    if (weapon === view.held) return;
    view.held = weapon;
    view.sleeves?.dispose();
    view.sleeves = new MeshSketch()
      .box(view.color, 0.11, 0.11, 0.5, { x: 0.2, z: 0.22, y: -0.05 })
      .box(view.color, 0.11, 0.11, 0.42, { x: -0.2, z: 0.18, y: -0.05 })
      .include((sketch) => drawWeapon(weapon, sketch), {
        x: 0.2,
        y: -0.03,
        z: 0.42,
        scale: HELD_SCALE,
      })
      .build('teammate-sleeves', this.scene, this.material);
    view.sleeves.parent = view.arms;
  }

  private createView(sessionId: string, color: string): PlayerView {
    const root = new TransformNode(`teammate-${sessionId}`, this.scene);
    const legs = [-0.11, 0.11].map((x, side) => {
      const leg = this.leg.createInstance(`teammate-leg-${side}-${sessionId}`);
      leg.parent = root;
      leg.position.set(x, HIP, 0);
      return leg;
    });

    const arms = new TransformNode(`teammate-arms-${sessionId}`, this.scene);
    arms.parent = root;
    arms.position.y = SHOULDER;
    const lamp = this.lamp.createInstance(`teammate-lamp-${sessionId}`);
    lamp.parent = arms;
    lamp.position.set(-0.2, -0.03, 0.42);
    return {
      color,
      root,
      torso: null,
      worn: '',
      legs,
      arms,
      sleeves: null,
      held: null,
      lamp,
      tag: new NameTag(this.scene, sessionId, root),
      stride: 0,
      kick: 0,
    };
  }
}
