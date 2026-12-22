import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createPaintedMaterial } from './materials';

const SIDES = 12;
const DARKNESS = 0.5;
/** Just above the safehouse floor, the highest surface characters walk on. */
const HEIGHT = 0.1;

/**
 * A dark spot under every character, which stops them from seeming to float. All spots together are
 * one draw call, so even the oldest phones get them.
 */
export class SoftShadows {
  private readonly template: Mesh;
  private readonly spots: InstancedMesh[] = [];
  private used = 0;

  constructor(scene: Scene) {
    const positions = [0, 0, 0];
    const colors = [0, 0, 0, DARKNESS];
    const indices: number[] = [];
    for (let side = 0; side < SIDES; side += 1) {
      const angle = (side / SIDES) * Math.PI * 2;
      positions.push(Math.cos(angle), 0, Math.sin(angle));
      colors.push(0, 0, 0, 0);
      indices.push(0, 1 + side, 1 + ((side + 1) % SIDES));
    }
    const data = new VertexData();
    data.positions = positions;
    data.colors = colors;
    data.indices = indices;
    data.normals = positions.map((_, index) => (index % 3 === 1 ? 1 : 0));
    const material = createPaintedMaterial(scene, 'soft-shadow');
    material.disableLighting = true;
    material.backFaceCulling = false;
    this.template = new Mesh('soft-shadow', scene);
    data.applyToMesh(this.template);
    this.template.material = material;
    this.template.hasVertexAlpha = true;
    this.template.isPickable = false;
    this.template.isVisible = false;
  }

  /** Call before placing this frame's shadows. */
  begin(): void {
    this.used = 0;
  }

  place(x: number, y: number, z: number, radius: number): void {
    let spot = this.spots[this.used];
    if (!spot) {
      spot = this.template.createInstance(`soft-shadow-${this.used}`);
      this.spots.push(spot);
    }
    this.used += 1;
    spot.setEnabled(true);
    spot.position.set(x, y + HEIGHT, z);
    spot.scaling.set(radius, 1, radius);
  }

  /** Hides what the last frame needed and this one did not. */
  end(): void {
    for (let index = this.used; index < this.spots.length; index += 1) {
      this.spots[index]?.setEnabled(false);
    }
  }
}
