/** Jumps further than this, in metres, are teleports such as respawning, and are not hidden. */
const SNAP_DISTANCE = 3;
const RATE = 10;

/** What is left of a jump. It fades to zero, so corrections are not seen as jumps. */
export class Offset {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;

  /** Makes up for something having jumped by this much. */
  absorb({ x, y = 0, z, yaw = 0 }: { x: number; y?: number; z: number; yaw?: number }): void {
    if (Math.hypot(x, z) > SNAP_DISTANCE) {
      this.clear();
      return;
    }
    this.x -= x;
    this.y -= y;
    this.z -= z;
    this.yaw -= yaw;
  }

  fade(deltaSeconds: number): void {
    const left = Math.exp(-RATE * deltaSeconds);
    this.x *= left;
    this.y *= left;
    this.z *= left;
    this.yaw *= left;
  }

  clear(): void {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.yaw = 0;
  }
}
