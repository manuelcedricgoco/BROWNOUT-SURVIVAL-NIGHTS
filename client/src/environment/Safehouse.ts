import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  HEARTS,
  isGeneratorRunning,
  TOWN_SITES,
  type StartTownId,
  type SurvivalState,
} from '@brownout/shared';
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { MeshSketch } from './MeshSketch';
import { createMaterial } from './materials';

/** Every town has the same heart, so its parts are made once and moved to the town of the match. */
const { generator: GENERATOR } = HEARTS.dalisay;

/** The generator's status lamp. The boards of the safehouse are drawn by Fittings, like all others. */
export class Safehouse {
  private readonly status: StandardMaterial;
  private readonly root: TransformNode;

  constructor(scene: Scene, models?: ModelLibrary) {
    this.root = new TransformNode('heart', scene);
    this.status = createMaterial(scene, 'generator-status', '#000000', '#ff3020');
    const { x, z, height } = GENERATOR;
    const bulb = new MeshSketch()
      .blob('#ffffff', 0.22, 0.22, { x: x - 0.9, y: height + 0.1, z })
      .build('generator-status', scene, this.status);
    bulb.parent = this.root;
    void models?.kit('base').then((kit) => {
      if (scene.isDisposed) return;
      const data = wholeOf(kit?.get('statusLamp') ?? [], 1, { x: x - 0.9, y: height + 0.1, z });
      if (data) reshape(bulb, data);
    });
  }

  moveTo(town: StartTownId): void {
    const { x, z } = TOWN_SITES[town];
    this.root.position.set(x, 0, z);
  }

  update(state: SurvivalState, time: number): void {
    if (isGeneratorRunning(state)) {
      this.status.emissiveColor.set(0.2, 1, 0.3);
    } else if (state.scrapDelivered < state.scrapRequired) {
      const blink = Math.sin(time * 6) > 0 ? 1 : 0.15;
      this.status.emissiveColor.set(blink, 0.15 * blink, 0.1 * blink);
    } else {
      this.status.emissiveColor.set(1, state.generatorFuel > 0 ? 0.7 : 0.35, 0.05);
    }
  }
}
