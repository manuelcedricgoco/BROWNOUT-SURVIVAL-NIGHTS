import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { ITEM_KINDS, type ItemKind, type Point, type SurvivalState } from '@brownout/shared';
import { isWithin } from './interpolation';
import { MeshSketch } from './MeshSketch';
import { createPaintedMaterial } from './materials';

const SHAPES: Readonly<Record<ItemKind, (sketch: MeshSketch) => void>> = {
  food: (sketch) => {
    for (const [x, z] of [
      [-0.11, 0],
      [0.11, 0.05],
      [0, -0.17],
    ] as const) {
      sketch.cylinder('#b9432f', { height: 0.24, bottom: 0.19, sides: 8 }, { x, z });
      sketch.cylinder('#d9d4c2', { height: 0.05, bottom: 0.2, sides: 8 }, { x, y: 0.13, z });
    }
  },
  water: (sketch) => {
    sketch.cylinder('#4a90b8', { height: 0.42, bottom: 0.26, sides: 8 });
    sketch.cylinder('#d7e6ea', { height: 0.1, bottom: 0.12, sides: 6 }, { y: 0.26 });
  },
  medkit: (sketch) => {
    sketch.box('#e8efe9', 0.45, 0.3, 0.3);
    sketch.box('#2f8a5b', 0.22, 0.07, 0.32).box('#2f8a5b', 0.07, 0.22, 0.32);
  },
  battery: (sketch) => {
    for (const x of [-0.09, 0.09]) {
      sketch.cylinder('#e2c33b', { height: 0.26, bottom: 0.14, sides: 8 }, { x });
      sketch.cylinder('#2a2a2a', { height: 0.1, bottom: 0.145, sides: 8 }, { x, y: -0.09 });
    }
  },
  wood: (sketch) => {
    for (const [y, turn] of [
      [-0.08, 0.1],
      [0, -0.15],
      [0.08, 0.05],
    ] as const) {
      sketch.box('#8a6a40', 0.95, 0.06, 0.2, { y, rotateY: turn });
    }
  },
  scrap: (sketch) => {
    sketch.box('#7d858a', 0.4, 0.05, 0.3, { rotateZ: 0.3 });
    sketch.cylinder('#5a6266', { height: 0.5, bottom: 0.08 }, { rotateZ: 1.2, z: 0.1 });
    sketch.cylinder('#8d7a5a', { height: 0.07, bottom: 0.3, sides: 8 }, { y: 0.1, rotateX: 0.6 });
  },
  fuel: (sketch) => {
    sketch.box('#d8452e', 0.38, 0.5, 0.22);
    sketch.box('#8e2a1b', 0.22, 0.06, 0.08, { y: 0.32 });
    sketch.cylinder('#2a2a2a', { height: 0.12, bottom: 0.09 }, { x: 0.14, y: 0.3 });
  },
  pistolAmmo: (sketch) => {
    sketch.box('#b98b3e', 0.3, 0.16, 0.2).box('#5b4420', 0.31, 0.04, 0.21, { y: 0.04 });
  },
  shotgunAmmo: (sketch) => {
    sketch.box('#a5482f', 0.34, 0.2, 0.24).box('#d9b86a', 0.35, 0.05, 0.25, { y: -0.05 });
  },
  shotgun: (sketch) => {
    sketch.box('#6b4a2e', 0.45, 0.13, 0.08, { x: -0.4, y: -0.03 });
    sketch.box('#3a3d40', 0.8, 0.07, 0.07, { x: 0.2, y: 0.02 });
  },
};

export class ItemRenderer {
  private readonly templates: Readonly<Record<ItemKind, Mesh>>;
  private readonly meshes = new Map<string, InstancedMesh>();

  constructor(scene: Scene) {
    // The slight glow makes supplies findable at night without a marker.
    const material = createPaintedMaterial(scene, 'items', '#1f1c14');
    this.templates = Object.fromEntries(
      ITEM_KINDS.map((kind) => {
        const sketch = new MeshSketch();
        SHAPES[kind](sketch);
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
        mesh.position.set(item.x, 0.5, item.z);
        this.meshes.set(id, mesh);
      }
      const near = isWithin(item, camera, distance);
      mesh.setEnabled(near);
      if (!near) return;
      // Bigger piles look bigger.
      mesh.scaling.setAll(item.quantity > 1 ? 1.15 : 1);
      mesh.position.y = 0.5 + Math.sin(time * 2 + item.x) * 0.06;
      mesh.rotation.y = time + item.z;
    });
    for (const [id, mesh] of this.meshes) {
      if (state.items.has(id)) continue;
      mesh.dispose();
      this.meshes.delete(id);
    }
  }
}
