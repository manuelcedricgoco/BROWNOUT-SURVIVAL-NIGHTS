import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { WEAPON_IDS, type WeaponId } from '@brownout/shared';
import { MeshSketch } from '../environment/MeshSketch';
import { createPaintedMaterial } from '../environment/materials';

const HAND = '#a67c5a';
const SLEEVE = '#4c5a66';

const SHAPES: Readonly<Record<WeaponId, (sketch: MeshSketch) => void>> = {
  bolo: (sketch) => {
    sketch.box('#9aa3a8', 0.012, 0.06, 0.34, { z: 0.16 });
    sketch.box('#9aa3a8', 0.012, 0.075, 0.12, { y: -0.004, z: 0.37 });
    sketch.box('#c9d0d4', 0.006, 0.012, 0.44, { y: -0.036, z: 0.21 });
    sketch.box('#5a3d22', 0.03, 0.045, 0.14, { z: -0.07 });
    sketch.box(HAND, 0.055, 0.07, 0.08, { z: -0.07 });
    sketch.box(SLEEVE, 0.07, 0.08, 0.2, { y: -0.03, z: -0.2, rotateX: 0.2 });
  },
  pistol: (sketch) => {
    sketch.box('#33363a', 0.03, 0.04, 0.19, { y: 0.03, z: 0.03 });
    sketch.box('#24262a', 0.028, 0.03, 0.15, { z: 0.04 });
    sketch.box('#3a2f26', 0.03, 0.09, 0.045, { y: -0.045, z: -0.04, rotateX: 0.25 });
    sketch.box('#111111', 0.006, 0.012, 0.01, { y: 0.056, z: 0.11 });
    sketch.box(HAND, 0.05, 0.065, 0.06, { y: -0.05, z: -0.05 });
    sketch.box(SLEEVE, 0.07, 0.08, 0.2, { y: -0.08, z: -0.18, rotateX: 0.25 });
  },
  shotgun: (sketch) => {
    sketch.box('#33363a', 0.026, 0.026, 0.52, { y: 0.025, z: 0.18 });
    sketch.box('#5a412b', 0.036, 0.036, 0.2, { y: -0.01, z: 0.2 });
    sketch.box('#2b2d30', 0.036, 0.06, 0.15, { y: 0.01, z: -0.08 });
    sketch.box('#5a412b', 0.034, 0.07, 0.18, { y: -0.02, z: -0.23, rotateX: 0.15 });
    sketch.box(HAND, 0.055, 0.05, 0.08, { y: -0.03, z: 0.2 });
    sketch.box(HAND, 0.05, 0.06, 0.07, { y: -0.035, z: -0.15 });
    sketch.box(SLEEVE, 0.07, 0.08, 0.2, { x: 0.01, y: -0.08, z: -0.28, rotateX: 0.25 });
  },
};
/** Where the muzzle is, from the middle of the weapon. */
const MUZZLE_Z: Readonly<Record<WeaponId, number>> = { bolo: 0, pistol: 0.15, shotgun: 0.47 };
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
        SHAPES[id](sketch);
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
    const kick = Math.max(0, 1 - this.sinceAttack / KICK_SECONDS);
    const melee = options.weapon === 'bolo';
    const x = 0.2;
    const y = -0.17;
    const z = 0.48;

    for (const id of WEAPON_IDS) {
      const mesh = this.meshes[id];
      mesh.isVisible = options.visible && id === options.weapon;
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
