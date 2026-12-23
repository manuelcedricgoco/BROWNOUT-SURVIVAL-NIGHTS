import type { Camera } from '@babylonjs/core/Cameras/camera';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '@brownout/shared';
import { MeshSketch } from '../environment/MeshSketch';
import { createPaintedMaterial } from '../environment/materials';
import type { ModelId } from '../models/catalog';
import type { Model, ModelLibrary } from '../models/ModelLibrary';
import { drawHands, drawWeapon, MUZZLE_Z } from './weaponShapes';

const KICK_SECONDS = 0.22;
/** What little light finds its way to things right in front of the eyes. */
const GLOOM = '#14161a';

/** The arms that fit each weapon. */
const ARMS: Readonly<Record<WeaponId, ModelId>> = {
  fists: 'armsFists',
  knife: 'armsHandle',
  bolo: 'armsHandle',
  machete: 'armsHandle',
  sword: 'armsHandle',
  spikedBat: 'armsHandle',
  molotov: 'armsBottle',
  pistol: 'armsPistol',
  shotgun: 'armsLong',
  semiAuto: 'armsLong',
  machineGun: 'armsLong',
  sniper: 'armsLong',
};
/** Weapons with a model. The others keep their simple shapes. */
const MODELS: Partial<Record<WeaponId, ModelId>> = {
  bolo: 'bolo',
  pistol: 'pistol',
  shotgun: 'shotgun',
};

/** The weapon in the player's hands, with a swing or recoil when they attack. */
export class WeaponView {
  private readonly weapons = new Map<WeaponId, Mesh>();
  private readonly hands = new Map<WeaponId, Mesh>();
  /** Everything that may be in view now. */
  private shown: readonly Mesh[] = [];
  private readonly flash: Mesh;
  private sinceAttack = Infinity;
  private bob = 0;

  constructor(
    scene: Scene,
    private readonly camera: Camera,
    models: ModelLibrary,
    /** Told about every mesh right in front of the lens. */
    private readonly onPart: (mesh: Mesh) => void,
  ) {
    const material = createPaintedMaterial(scene, 'weapons', GLOOM);
    for (const id of WEAPON_IDS) {
      for (const [kept, draw, model] of [
        [this.weapons, drawWeapon, MODELS[id]],
        [this.hands, drawHands, ARMS[id]],
      ] as const) {
        const sketch = new MeshSketch();
        draw(id, sketch);
        if (!sketch.isEmpty) kept.set(id, this.hold(sketch.build(`weapon-${id}`, scene, material)));
        if (model) void models.load(model).then((found) => this.replace(kept, id, found));
      }
    }

    const flame = createPaintedMaterial(scene, 'muzzle-flash', '#ffcc66');
    flame.disableLighting = true;
    this.flash = new MeshSketch().blob('#ffcc66', 0.13, 0.13).build('muzzle-flash', scene, flame);
    this.flash.parent = camera;
    this.flash.isVisible = false;
  }

  attack(): void {
    this.sinceAttack = 0;
  }

  update(options: {
    weapon: WeaponId;
    visible: boolean;
    /** Lowered while reloading or working with both hands. */
    lowered: boolean;
    moving: boolean;
    deltaSeconds: number;
  }): void {
    this.sinceAttack += options.deltaSeconds;
    if (options.moving) this.bob += options.deltaSeconds * 9;
    const { ammo, cooldownMs, thrown } = WEAPONS[options.weapon];
    // Settles before the next shot, so a machine gun shakes instead of staying raised.
    const settle = Math.min(KICK_SECONDS, cooldownMs / 1000);
    const kick = Math.max(0, 1 - this.sinceAttack / settle);
    const melee = ammo === null;
    // Until the next bottle is at hand.
    const inTheAir = thrown && this.sinceAttack > 0.12 && this.sinceAttack < 0.6;
    const x = 0.2;
    const y = -0.17;
    const z = 0.48;

    for (const mesh of this.shown) mesh.isVisible = false;
    const { weapon } = options;
    this.shown = [this.weapons.get(weapon), this.hands.get(weapon)].filter((mesh) => !!mesh);
    for (const mesh of this.shown) {
      mesh.isVisible = options.visible && !inTheAir;
      mesh.position.set(
        x - (melee ? kick * 0.24 : 0),
        y + Math.sin(this.bob) * 0.007 - (options.lowered ? 0.13 : 0),
        z - (melee ? 0 : kick * 0.07),
      );
      mesh.rotation.x = melee ? -0.5 + kick * 0.9 : -kick * 0.16;
      mesh.rotation.y = melee ? -kick * 1.1 : 0;
    }

    this.flash.isVisible = options.visible && !melee && this.sinceAttack < 0.05;
    this.flash.position.set(x, y + 0.03, z + MUZZLE_Z[options.weapon]);
  }

  private hold(mesh: Mesh): Mesh {
    mesh.parent = this.camera;
    mesh.isVisible = false;
    this.onPart(mesh);
    return mesh;
  }

  private replace(kept: Map<WeaponId, Mesh>, id: WeaponId, model: Model | null): void {
    const [part] = model?.parts ?? [];
    if (!part) return;
    kept.get(id)?.dispose();
    // Several weapons are held by the same arms, and only one weapon at a time.
    if (part.mesh.parent !== this.camera) this.hold(part.mesh);
    if (part.mesh.material instanceof StandardMaterial) {
      part.mesh.material.emissiveColor = Color3.FromHexString(GLOOM);
    }
    kept.set(id, part.mesh);
  }
}
