import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Tiles } from './Districts';
import { paintGround, PICTURE_SIZE } from './groundPicture';
import { GROUND_SIZE, groundShape, hasLand } from './groundShape';
import { createPaintedMaterial } from './materials';

/** One repeat of the grain of the ground, in metres. */
const GRAIN = 2;
/** The open sea looks the same everywhere, so all of it shares the picture of this spot. */
const OPEN_SEA = -10_000;

/** The ground in large squares, each with a picture of its own. Pictures of squares left behind are painted over. */
export class GroundTiles implements Tiles {
  readonly size = GROUND_SIZE;
  private readonly all: StandardMaterial[] = [];
  private readonly free: StandardMaterial[] = [];
  private sea: StandardMaterial | null = null;
  private grain: Texture | null = null;

  constructor(
    private readonly scene: Scene,
    private readonly keep: (mesh: Mesh) => Mesh,
  ) {}

  /** What the ground is made of up close. */
  setGrain(grain: Texture): void {
    grain.uScale = grain.vScale = GROUND_SIZE / GRAIN;
    this.grain = grain;
    for (const material of this.all) material.ambientTexture = grain;
  }

  *build(key: string): Generator<undefined, readonly AbstractMesh[]> {
    let material = this.sea;
    if (hasLand(key)) {
      const [column = 0, row = 0] = key.split(',').map(Number);
      const picture = yield* paintGround(
        (column - 0.5) * GROUND_SIZE,
        (row - 0.5) * GROUND_SIZE,
        GROUND_SIZE,
      );
      material = this.dress(picture);
    } else {
      material ??= this.sea = this.dress(yield* paintGround(OPEN_SEA, OPEN_SEA, GROUND_SIZE));
    }
    const mesh = new Mesh(`ground-${key}`, this.scene);
    groundShape(key).applyToMesh(mesh);
    mesh.material = material;
    return [this.keep(mesh)];
  }

  drop(meshes: readonly AbstractMesh[]): void {
    for (const mesh of meshes) {
      const material = this.all.find((known) => known === mesh.material);
      if (material && material !== this.sea) this.free.push(material);
      mesh.dispose();
    }
  }

  private dress(picture: Uint8Array): StandardMaterial {
    const used = this.free.pop();
    if (used) {
      (used.diffuseTexture as RawTexture).update(picture);
      return used;
    }
    const material = createPaintedMaterial(this.scene, `ground-${this.all.length}`);
    // Pixels stay sharp up close, and melt together far away.
    const texture = RawTexture.CreateRGBATexture(
      picture,
      PICTURE_SIZE,
      PICTURE_SIZE,
      this.scene,
      true,
      false,
      Texture.NEAREST_LINEAR_MIPLINEAR,
    );
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 4;
    material.diffuseTexture = texture;
    material.ambientTexture = this.grain;
    this.all.push(material);
    return material;
  }
}
