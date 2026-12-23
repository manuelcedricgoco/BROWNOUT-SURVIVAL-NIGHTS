import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  floorHeight,
  isWeaponItem,
  ITEM_KINDS,
  type ItemKind,
  type Point,
  type SurvivalState,
} from '@brownout/shared';
import { isWithin } from './interpolation';
import { ITEM_SHAPES } from './itemShapes';
import { MeshSketch } from './MeshSketch';
import { createPaintedMaterial } from './materials';

/** Weapons are drawn as large as they are in the hand, which is hard to find on the ground. */
const WEAPON_SCALE = 1.7;

export class ItemRenderer {
  /** One mesh of each kind, also used for icons. */
  readonly templates: Readonly<Record<ItemKind, Mesh>>;
  private readonly meshes = new Map<string, InstancedMesh>();

  constructor(scene: Scene) {
    // The slight glow makes supplies findable at night without a marker.
    const material = createPaintedMaterial(scene, 'items', '#1f1c14');
    this.templates = Object.fromEntries(
      ITEM_KINDS.map((kind) => {
        const sketch = new MeshSketch();
        ITEM_SHAPES[kind](sketch);
        const mesh = sketch.build(`item-${kind}`, scene, material);
        mesh.isVisible = false;
        return [kind, mesh];
      }),
    ) as Record<ItemKind, Mesh>;
  }

  update(state: SurvivalState, time: number, camera: Point, distance: number): void {
    state.items.forEach((item, id) => {
      let mesh = this.meshes.get(id);
      if (!mesh) {
        mesh = this.templates[item.kind].createInstance(`item-${id}`);
        mesh.position.set(item.x, 0, item.z);
        this.meshes.set(id, mesh);
      }
      const near = isWithin(item, camera, distance);
      mesh.setEnabled(near);
      if (!near) return;
      // Bigger piles look bigger.
      const scale = isWeaponItem(item.kind) ? WEAPON_SCALE : 1;
      mesh.scaling.setAll(item.quantity > 1 ? scale * 1.15 : scale);
      mesh.position.y = floorHeight(item) + 0.5 + Math.sin(time * 2 + item.x) * 0.06;
      mesh.rotation.y = time + item.z;
    });
    for (const [id, mesh] of this.meshes) {
      if (state.items.has(id)) continue;
      mesh.dispose();
      this.meshes.delete(id);
    }
  }
}
