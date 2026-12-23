import '@babylonjs/core/Shaders/ShadersInclude/bakedVertexAnimation';
import '@babylonjs/core/Shaders/ShadersInclude/bakedVertexAnimationDeclaration';
import { BakedVertexAnimationManager } from '@babylonjs/core/BakedVertexAnimation/bakedVertexAnimationManager';
import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';
import { BONE_SIZE } from './clips';

/**
 * The poses of a crowd in one small texture, a row for each body. All bodies of a kind are then one draw
 * call, however different they move. Babylon.js made this texture for finished clips; writing to it every
 * frame instead lets movements flow into each other.
 */
export class PoseTexture {
  readonly manager: BakedVertexAnimationManager;
  readonly values: Float32Array;
  readonly rowSize: number;
  private readonly texture: RawTexture;
  private readonly free: number[] = [];
  private used = 0;

  constructor(
    scene: Scene,
    bones: number,
    private readonly rows: number,
  ) {
    this.rowSize = bones * BONE_SIZE;
    this.values = new Float32Array(this.rowSize * rows);
    this.texture = RawTexture.CreateRGBATexture(
      this.values,
      bones * 4,
      rows,
      scene,
      false,
      false,
      Constants.TEXTURE_NEAREST_NEAREST,
      Constants.TEXTURETYPE_FLOAT,
    );
    this.manager = new BakedVertexAnimationManager(scene);
    this.manager.texture = this.texture;
  }

  /** A row for a new body, or null when the crowd is full. */
  take(): number | null {
    const row = this.free.pop();
    if (row !== undefined) return row;
    if (this.used === this.rows) return null;
    this.used += 1;
    return this.used - 1;
  }

  release(row: number): void {
    this.free.push(row);
  }

  /** Sends this frame's poses to the graphics card. */
  upload(): void {
    if (this.used > this.free.length) this.texture.update(this.values);
  }
}
