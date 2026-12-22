import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** Shadows cover this many metres around the player. */
const AREA = 80;
const LIGHT_DISTANCE = 60;
/** Heights above and below the ground that can cast or catch a shadow, along the sun's rays. */
const DEPTH = 45;
/** 0 is black, 1 is no shadow at all. */
const DARKNESS = 0.1;
/** Moving the shadow map in steps keeps its edges from shimmering with every footstep. */
const STEP = 4;
/** Below this the sun is too weak for its shadows to be seen, so they are not drawn. */
const FAINTEST_SUN = 0.2;
const CASTERS = ['district-', 'zombie-', 'teammate-leg', 'teammate-torso', 'teammate-sleeves'];

/** Real shadows from the sun, for devices that can afford drawing the town a second time. */
export class SunShadows {
  private generator: ShadowGenerator | null = null;
  private everyFrames = 1;
  private active = false;

  constructor(private readonly sun: DirectionalLight) {
    sun.shadowFrustumSize = AREA;
    sun.shadowMinZ = LIGHT_DISTANCE - DEPTH;
    sun.shadowMaxZ = LIGHT_DISTANCE + DEPTH;
  }

  /** `size` is the width of the shadow map in pixels; zero turns shadows off. */
  configure(size: number, everyFrames: number): void {
    this.generator?.dispose();
    this.generator = null;
    this.active = false;
    this.everyFrames = everyFrames;
    if (size === 0) return;
    this.generator = new ShadowGenerator(size, this.sun);
    this.generator.usePercentageCloserFiltering = true;
    this.generator.filteringQuality = ShadowGenerator.QUALITY_LOW;
    this.generator.bias = 0.001;
    this.generator.normalBias = 0.06;
    this.updateCasters();
  }

  /** Whether the sun casts shadows right now. */
  get isActive(): boolean {
    return this.active;
  }

  update(camera: Vector3): void {
    if (!this.generator) return;
    const active = this.sun.intensity > FAINTEST_SUN;
    if (active !== this.active) {
      this.active = active;
      // Switching shadows off on the light would rebuild every shader in the middle of a match.
      this.generator.setDarkness(active ? DARKNESS : 1);
      const map = this.generator.getShadowMap();
      if (map) {
        map.refreshRate = active ? this.everyFrames : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      }
    }
    if (!active) return;
    this.updateCasters();
    const { direction, position } = this.sun;
    const snap = (value: number): number => Math.round(value / STEP) * STEP;
    const length = direction.length();
    position.set(
      snap(camera.x) - (direction.x / length) * LIGHT_DISTANCE,
      -(direction.y / length) * LIGHT_DISTANCE,
      snap(camera.z) - (direction.z / length) * LIGHT_DISTANCE,
    );
  }

  /**
   * Changes the list in place. Babylon rebuilds the shaders of every mesh whenever this list goes
   * from empty to filled, which its own renderListPredicate causes on every frame.
   */
  private updateCasters(): void {
    const list = this.generator?.getShadowMap()?.renderList;
    if (!list) return;
    let count = 0;
    for (const mesh of this.sun.getScene().meshes) {
      if (!mesh.isVisible || !CASTERS.some((prefix) => mesh.name.startsWith(prefix))) continue;
      if (count === list.length) list.push(mesh);
      else list[count] = mesh;
      count += 1;
    }
    if (count < list.length) list.splice(count);
  }
}
