import type { ZombieMode } from '@brownout/shared';

/** What a zombie did since the last frame. */
export interface Motion {
  readonly mode: ZombieMode;
  /** Metres covered, and metres a second. */
  readonly moved: number;
  readonly speed: number;
  readonly time: number;
  readonly deltaSeconds: number;
  /** From the camera, in metres. */
  readonly distance: number;
}

/** How a zombie looks: simple shapes, or a model where there is one. It hangs from a node that moves. */
export interface InfectedBody {
  /** Moves the limbs. Returns how far the body is lifted off the ground, in metres. */
  animate(motion: Motion): number;
  dispose(): void;
}
