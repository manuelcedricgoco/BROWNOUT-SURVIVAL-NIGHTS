import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '@brownout/shared';
import { MeshSketch } from '../environment/MeshSketch';
import { createPaintedMaterial } from '../environment/materials';
import { drawHands, drawWeapon, MUZZLE_Z } from './weaponShapes';

const KICK_SECONDS = 0.22;

/** The weapon in the player's hands, with a swing or recoil when they attack. */
export class WeaponView {
  private readonly meshes: Readonly<Record<WeaponId, Mesh>>;
  private readonly flash: Mesh;
  private sinceAttack = Infinity;
  private bob = 0;

  constructor(scene: Scene, camera: Camera) {
    const material = createPaintedMaterial(scene, 'weapons', '#14161a');
    this.meshes = Object.fromEntries(
      WEAPON_IDS.map((id) => {
        const sketch = new MeshSketch();
        drawWeapon(id, sketch);
        drawHands(id, sketch);
        const mesh = sketch.build(`weapon-${id}`, scene, material);
        mesh.parent = camera;
        mesh.isVisible = false;
        return [id, mesh];
      }),
    ) as Record<WeaponId, Mesh>;

    const flame = createPaintedMaterial(scene, 'muzzle-flash', '#ffcc66');
    flame.disableLighting = true;
    this.flash = new MeshSketch().blob('#ffcc66', 0.13, 0.13).build('muzzle-flash', scene, flame);
    this.flash.parent = camera;
    this.flash.isVisible = false;
  }

  get parts(): readonly Mesh[] {
    return Object.values(this.meshes);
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

    for (const id of WEAPON_IDS) {
      const mesh = this.meshes[id];
      mesh.isVisible = options.visible && id === options.weapon && !inTheAir;
      if (!mesh.isVisible) continue;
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
}
