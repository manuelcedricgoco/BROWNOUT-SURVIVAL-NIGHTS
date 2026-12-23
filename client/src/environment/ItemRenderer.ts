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
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { isWithin } from './interpolation';
import { ITEM_SHAPES } from './itemShapes';
import { MeshSketch } from './MeshSketch';
import { createPaintedMaterial } from './materials';

/** Weapons are drawn as large as they are in the hand, which is hard to find on the ground. */
const WEAPON_SCALE = 1.7;

export class ItemRenderer {
  /** One mesh of each kind, also used for icons. */
  readonly templates: Readonly<Record<ItemKind, Mesh>>;
  /** Whether the items have their models, once that is known. */
  readonly modelled: Promise<boolean>;
  private readonly meshes = new Map<string, InstancedMesh>();

  constructor(scene: Scene, models?: ModelLibrary) {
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
    models?.cover(material);
    this.modelled = models ? this.dress(models) : Promise.resolve(false);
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

  private async dress(models: ModelLibrary): Promise<boolean> {
    const kits = await Promise.all(
      (['supplies', 'tools', 'weapons'] as const).map((id) => models.kit(id)),
    );
    if (kits.includes(null)) return false;
    for (const kind of ITEM_KINDS) {
      const parts = kits.map((kit) => kit?.get(kind)).find((found) => found);
      const data = parts && wholeOf(parts);
      if (data) reshape(this.templates[kind], data);
    }
    // Those on the ground are made again, with the size of their new shape.
    for (const mesh of this.meshes.values()) mesh.dispose();
    this.meshes.clear();
    return true;
  }
}
