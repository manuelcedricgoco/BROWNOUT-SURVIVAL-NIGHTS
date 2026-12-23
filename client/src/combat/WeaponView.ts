import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '@brownout/shared';
import { MeshSketch } from '../environment/MeshSketch';
import { createPaintedMaterial } from '../environment/materials';
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { drawHands, drawWeapon, MUZZLE_Z } from './weaponShapes';

const KICK_SECONDS = 0.22;
/** What little light finds its way to things right in front of the eyes. */
const GLOOM = '#14161a';

/** The arms that fit each weapon. */
const ARMS: Readonly<Record<WeaponId, string>> = {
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
      for (const [kept, draw] of [
        [this.weapons, drawWeapon],
        [this.hands, drawHands],
      ] as const) {
        const sketch = new MeshSketch();
        draw(id, sketch);
        if (!sketch.isEmpty) kept.set(id, this.hold(sketch.build(`weapon-${id}`, scene, material)));
      }
    }

    const flame = createPaintedMaterial(scene, 'muzzle-flash', '#ffcc66');
    flame.disableLighting = true;
    this.flash = new MeshSketch().blob('#ffcc66', 0.13, 0.13).build('muzzle-flash', scene, flame);
    this.flash.parent = camera;
    this.flash.isVisible = false;
    models.cover(material);
    void this.dress(models, scene, material);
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
    // At the end of the barrel, which rises and jumps back.
    const reach = MUZZLE_Z[weapon];
    this.flash.position.set(x, y + 0.03 + reach * kick * 0.16, z + reach - kick * 0.07);
  }

  private hold(mesh: Mesh): Mesh {
    mesh.parent = this.camera;
    mesh.isVisible = false;
    this.onPart(mesh);
    return mesh;
  }

  private async dress(models: ModelLibrary, scene: Scene, material: Material): Promise<void> {
    const [weapons, arms] = await Promise.all([models.kit('weapons'), models.kit('arms')]);
    if (scene.isDisposed) return;
    const flash = wholeOf(weapons?.get('muzzleFlash') ?? []);
    if (flash) reshape(this.flash, flash);
    // It is shown so briefly that the first shot would be over before its shader is ready.
    this.flash.material?.forceCompilation(this.flash);
    const grips = new Map<string, Mesh>();
    for (const id of WEAPON_IDS) {
      for (const [kept, name, shape] of [
        [this.weapons, id, weapons?.get(id)],
        [this.hands, ARMS[id], arms?.get(ARMS[id])],
      ] as const) {
        const data = shape && wholeOf(shape);
        if (!data) continue;
        kept.get(id)?.dispose();
        // Several weapons are held by the same arms, and only one weapon at a time.
        let mesh = grips.get(name);
        if (!mesh) {
          mesh = this.hold(new Mesh(`weapon-${name}`, scene));
          mesh.material = material;
          mesh.isPickable = false;
          reshape(mesh, data);
          grips.set(name, mesh);
        }
        kept.set(id, mesh);
      }
    }
    this.shown = [];
  }
}
