import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { floorHeight, MOLOTOV, type FireState, type Point } from '@brownout/shared';
import { isWithin } from '../environment/interpolation';
import { createPaintedMaterial } from '../environment/materials';
import { MeshSketch } from '../environment/MeshSketch';
import { Particles } from '../environment/Particles';
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';

const SPARKS_PER_SECOND = 9;
/** Two sets of flames that sway differently make one fire. */
const LAYERS = [
  { turn: 0, speed: 9, size: 1 },
  { turn: 2.2, speed: 13, size: 0.72 },
] as const;

interface FireView {
  readonly flames: readonly InstancedMesh[];
  age: number;
}

interface Fires {
  forEach(use: (fire: FireState, id: string) => void): void;
  has(id: string): boolean;
}

/**
 * The fires that bottles leave. Flames shine by their own colour: a light for each fire would
 * cost time on every pixel of the town.
 */
export class FireRenderer {
  private readonly flames: Mesh;
  private readonly sparks: Particles;
  private readonly fires = new Map<string, FireView>();
  /** Flames of fires that went out, for the next one. */
  private readonly spare: FireView[] = [];
  private created = 0;

  /** `onLit` hears of every new fire, which is where a bottle broke. */
  constructor(
    scene: Scene,
    models?: ModelLibrary,
    private readonly onLit: (at: Point) => void = () => undefined,
  ) {
    const material = createPaintedMaterial(scene, 'fire', '#ffffff');
    material.disableLighting = true;
    this.flames = drawFlames().build('fire-template', scene, material);
    this.flames.isVisible = false;

    if (models) {
      void models.kit('weapons').then((kit) => {
        if (scene.isDisposed) return;
        const flames = wholeOf(kit?.get('flames') ?? []);
        if (flames) reshape(this.flames, flames);
      });
    }

    this.sparks = new Particles(scene, 'sparks', {
      color: '#ffb347',
      emissive: '#ff9a2e',
      size: 0.05,
      gravity: -0.8,
      lifetime: 0.8,
    });
  }

  setLimit(particles: number): void {
    this.sparks.setLimit(particles);
  }

  update({
    fires,
    camera,
    visibility,
    deltaSeconds,
  }: {
    fires: Fires;
    camera: Point;
    visibility: number;
    deltaSeconds: number;
  }): void {
    fires.forEach((fire, id) => {
      let view = this.fires.get(id);
      if (!view) {
        view = this.light(fire);
        this.fires.set(id, view);
      }
      view.age += deltaSeconds;
      const near = isWithin(fire, camera, visibility);
      this.flicker(view, near);
      if (near && Math.random() < SPARKS_PER_SECOND * deltaSeconds) {
        const [angle, reach] = [Math.random() * Math.PI * 2, Math.random() * MOLOTOV.radius * 0.7];
        const [x, z] = [fire.x + Math.sin(angle) * reach, fire.z + Math.cos(angle) * reach];
        this.sparks.burst(x, floorHeight(fire) + 0.4, z, 1, 0.5);
      }
    });
    for (const [id, view] of this.fires) {
      if (fires.has(id)) continue;
      for (const flame of view.flames) flame.setEnabled(false);
      this.spare.push(view);
      this.fires.delete(id);
    }
    this.sparks.update(deltaSeconds);
  }

  private light(fire: FireState): FireView {
    this.onLit(fire);
    const view = this.spare.pop() ?? this.createFire();
    view.age = 0;
    const y = floorHeight(fire);
    for (const flame of view.flames) flame.position.set(fire.x, y, fire.z);
    this.sparks.burst(fire.x, y + 0.3, fire.z, 10, 1.2);
    return view;
  }

  private createFire(): FireView {
    const number = this.created++;
    const flames = LAYERS.map((_, layer) =>
      this.flames.createInstance(`flames-${number}-${layer}`),
    );
    return { flames, age: 0 };
  }

  private flicker({ flames, age }: FireView, visible: boolean): void {
    // It spreads at once and dies down in its last second.
    const growing = Math.min(1, 0.35 + age * 3);
    const dying = Math.min(1, Math.max(0.25, MOLOTOV.seconds - age));
    LAYERS.forEach(({ turn, speed, size }, layer) => {
      const flame = flames[layer];
      if (!flame) return;
      flame.setEnabled(visible);
      const sway = Math.sin(age * speed + turn) * 0.16 + Math.sin(age * speed * 1.7) * 0.1;
      const wide = growing * size;
      flame.scaling.set(wide, growing * dying * (1 + sway), wide);
      flame.rotation.y = turn + Math.sin(age * 2.3 + turn) * 0.25;
    });
  }
}

/** Tongues of flame around the middle, the tallest ones inside, as wide as the fire burns. */
function drawFlames(): MeshSketch {
  const sketch = new MeshSketch();
  const rings = [
    { count: 1, reach: 0, height: 1.5, width: 0.7 },
    { count: 5, reach: 0.75, height: 1.05, width: 0.6 },
    { count: 9, reach: 1.6, height: 0.6, width: 0.5 },
  ];
  rings.forEach(({ count, reach, height, width }, ring) => {
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2 + ring * 0.4;
      const tall = height * (0.8 + ((index * 7) % 5) * 0.1);
      const at = { x: Math.sin(angle) * reach, z: Math.cos(angle) * reach };
      const tongue = (color: string, high: number, wide: number): void => {
        const size = { height: high, bottom: wide, top: 0.02, sides: 5 };
        sketch.cylinder(color, size, { ...at, y: high / 2, rotateY: angle });
      };
      // Red at the tips and hottest at the bottom.
      tongue(index % 3 === 1 ? '#ff8a1f' : '#f2611c', tall, width);
      tongue('#ffa92b', tall * 0.62, width * 1.12);
      tongue('#ffe07a', tall * 0.3, width * 1.2);
    }
  });
  return sketch;
}
