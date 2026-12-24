/** How long the hardest one lasts, in seconds, and how far it turns the view, in radians. */
const SECONDS = 0.7;
const ANGLE = 0.045;

const STILL = { pitch: 0, yaw: 0 } as const;

/** Shakes the view after a hard landing, or when a roof comes down close by. */
export class Shake {
  private strength = 0;
  private time = 0;

  /** From 0 to 1. A weaker one never ends a stronger one. */
  add(strength: number): void {
    this.strength = Math.max(this.strength, Math.min(1, strength));
  }

  update(deltaSeconds: number): { readonly pitch: number; readonly yaw: number } {
    if (this.strength === 0) return STILL;
    this.time += deltaSeconds;
    this.strength = Math.max(0, this.strength - deltaSeconds / SECONDS);
    const size = ANGLE * this.strength ** 2;
    return { pitch: Math.sin(this.time * 47) * size, yaw: Math.sin(this.time * 39 + 1) * size };
  }
}
