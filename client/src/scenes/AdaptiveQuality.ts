import type { Quality } from '../game/settings';
import { GRAPHICS_LEVELS, graphicsPreset, type GraphicsLevel } from './graphics';

const TOO_SLOW = 34;
const COMFORTABLE = 55;
/** Resolution may drop to this share of the level's before the level itself is lowered. */
const LOWEST_SCALE = 0.6;

/**
 * Keeps the frame rate up on Automatic: first by lowering the resolution, then the graphics level.
 * Resolution comes back when there is room. The level does not, or it would keep changing.
 */
export class AdaptiveQuality {
  level: GraphicsLevel;
  /** Share of the level's resolution in use, 0 to 1. */
  scale = 1;
  private automatic = true;

  constructor(
    private readonly phone: boolean,
    private readonly guess: GraphicsLevel,
    private readonly devicePixelRatio: () => number,
  ) {
    this.level = guess;
  }

  setQuality(quality: Quality): void {
    this.automatic = quality === 'auto';
    this.level = quality === 'auto' ? this.guess : quality;
    this.scale = 1;
  }

  /** Rendered pixels per CSS pixel. */
  get pixelRatio(): number {
    const { pixelRatio } = graphicsPreset(this.level, this.phone);
    return Math.min(this.devicePixelRatio(), pixelRatio) * this.scale;
  }

  /** Takes a measured frame rate. Returns true when anything has to be applied again. */
  adjust(fps: number): boolean {
    if (!this.automatic) return false;
    if (fps < TOO_SLOW) {
      if (this.scale > LOWEST_SCALE) {
        this.scale = Math.max(LOWEST_SCALE, this.scale * 0.85);
        return true;
      }
      const lower = GRAPHICS_LEVELS[GRAPHICS_LEVELS.indexOf(this.level) - 1];
      if (!lower) return false;
      this.level = lower;
      this.scale = 1;
      return true;
    }
    if (fps > COMFORTABLE && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.05);
      return true;
    }
    return false;
  }
}
