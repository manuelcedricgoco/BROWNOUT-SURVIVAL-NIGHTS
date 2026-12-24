/** Nobody comes down a roof or a ladder this fast, in metres per second. */
const FALLING = 4.5;
/** Heights arrive in ticks, so a fall is only over once they have stayed the same for this long. In seconds. */
const SETTLED = 0.12;

/** Tells from someone's height alone when they have landed, and how far they fell. */
export class FallWatch {
  private last: number | null = null;
  private since = 0;
  private fallen = 0;

  /** Returns how many metres someone fell who has just landed, and 0 at any other time. */
  update(height: number, deltaSeconds: number): number {
    this.since += deltaSeconds;
    if (this.last === null) this.last = height;
    const down = this.last - height;
    if (Math.abs(down) > 1e-4) {
      if (down / this.since > FALLING || (this.fallen > 0 && down > 0)) this.fallen += down;
      this.last = height;
      this.since = 0;
      return 0;
    }
    if (this.fallen === 0 || this.since < SETTLED) return 0;
    const { fallen } = this;
    this.fallen = 0;
    return fallen;
  }
}
