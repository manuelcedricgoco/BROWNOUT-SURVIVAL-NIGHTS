import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  BARRICADE_IDS,
  BARRICADE_MAX_HEALTH,
  BARRICADES,
  GENERATOR,
  isGeneratorRunning,
  PLANK_HEALTH,
  SAFEHOUSE,
  type BarricadeId,
  type SurvivalState,
} from '@brownout/shared';
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { MeshSketch } from './MeshSketch';
import { createMaterial, createPaintedMaterial } from './materials';

interface BarricadeView {
  readonly node: TransformNode;
  readonly planks: readonly Mesh[];
  readonly plate: Mesh;
  health: number;
  shake: number;
}

/** Middle of each board, in the order in which they are nailed on. */
const PLANK_HEIGHTS = [0.95, 1.65, 0.4] as const;
const PLATE_HEIGHT = 1.1;

function placeOfPlank(index: number): { y: number; z: number; tilt: number } {
  return { y: PLANK_HEIGHTS[index] ?? 0, z: index * 0.04, tilt: (index - 1) * 0.09 };
}

/** The parts of the base that change: planks over the openings and the generator's status lamp. */
export class Safehouse {
  private readonly barricades: Readonly<Record<BarricadeId, BarricadeView>>;
  private readonly status: StandardMaterial;

  constructor(scene: Scene, models?: ModelLibrary) {
    const material = createPaintedMaterial(scene, 'planks');
    this.barricades = Object.fromEntries(
      BARRICADE_IDS.map((id) => [id, this.buildBarricade(scene, id, material)]),
    ) as Record<BarricadeId, BarricadeView>;

    this.status = createMaterial(scene, 'generator-status', '#000000', '#ff3020');
    const { x, z, height } = GENERATOR;
    const bulb = new MeshSketch()
      .blob('#ffffff', 0.22, 0.22, { x: x - 0.9, y: height + 0.1, z })
      .build('generator-status', scene, this.status);
    bulb.freezeWorldMatrix();
    if (models) {
      models.cover(material);
      void models.kit('base').then((kit) => {
        if (scene.isDisposed) return;
        for (const id of BARRICADE_IDS) {
          const { planks, plate } = this.barricades[id];
          planks.forEach((plank, index) => {
            const data = wholeOf(kit?.get(`plank-${index}`) ?? [], 1, placeOfPlank(index));
            if (data) reshape(plank, data);
          });
          const data = wholeOf(kit?.get('plate') ?? [], 1, { y: PLATE_HEIGHT });
          if (data) reshape(plate, data);
        }
        const data = wholeOf(kit?.get('statusLamp') ?? [], 1, { x: x - 0.9, y: height + 0.1, z });
        if (data) reshape(bulb, data);
      });
    }
  }

  update(state: SurvivalState, time: number, deltaSeconds: number): void {
    for (const id of BARRICADE_IDS) {
      const view = this.barricades[id];
      const health = state.barricades.get(id) ?? 0;
      if (health < view.health) view.shake = 1;
      view.health = health;
      view.shake = Math.max(0, view.shake - deltaSeconds * 4);
      const standing = Math.ceil(health / PLANK_HEALTH);
      view.planks.forEach((plank, index) => plank.setEnabled(index < standing));
      view.plate.setEnabled(health > BARRICADE_MAX_HEALTH);
      view.node.rotation.x = Math.sin(time * 60) * 0.05 * view.shake;
    }

    if (isGeneratorRunning(state)) {
      this.status.emissiveColor.set(0.2, 1, 0.3);
    } else if (state.scrapDelivered < state.scrapRequired) {
      const blink = Math.sin(time * 6) > 0 ? 1 : 0.15;
      this.status.emissiveColor.set(blink, 0.15 * blink, 0.1 * blink);
    } else {
      this.status.emissiveColor.set(1, state.generatorFuel > 0 ? 0.7 : 0.35, 0.05);
    }
  }

  private buildBarricade(scene: Scene, id: BarricadeId, material: StandardMaterial): BarricadeView {
    const { x, z, width, depth } = BARRICADES[id];
    const node = new TransformNode(`barricade-${id}`, scene);
    node.position.set(x, 0, z);
    if (depth > width) node.rotation.y = Math.PI / 2;
    const length = Math.max(width, depth) + 0.4;
    const planks = PLANK_HEIGHTS.map((_, index) => {
      const { tilt, ...at } = placeOfPlank(index);
      const plank = new MeshSketch()
        .box(index % 2 ? '#8a6a40' : '#7a5b35', length, 0.34, 0.09, { ...at, rotateZ: tilt })
        .build(`plank-${id}-${index}`, scene, material);
      plank.parent = node;
      return plank;
    });
    // On the outside, where the dead have to get through it first.
    const outside = z > SAFEHOUSE.z ? 1 : -1;
    const sketch = new MeshSketch().box('#7f898f', length - 0.2, 1.3, 0.04, { y: PLATE_HEIGHT });
    for (const side of [-1, 1]) {
      for (const y of [0.6, 1.1, 1.6]) {
        sketch.box('#c9d0d4', 0.08, 0.08, 0.07, { x: side * (length / 2 - 0.22), y });
      }
    }
    const plate = sketch.build(`plate-${id}`, scene, material);
    plate.position.z = outside * 0.17;
    plate.parent = node;
    return { node, planks, plate, health: 0, shake: 0 };
  }
}
