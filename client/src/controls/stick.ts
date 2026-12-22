/** Small movements around the middle are a resting thumb, not a direction. */
const DEAD_ZONE = 0.14;
/** Pushing the thumb this far past the rim sprints without the Sprint button. */
const SPRINT_PUSH = 1.45;

export interface StickReading {
  /** -1 to 1, right and forward. */
  readonly moveX: number;
  readonly moveZ: number;
  readonly pushed: boolean;
  /** Where to draw the knob, in pixels from the middle. */
  readonly knobX: number;
  readonly knobY: number;
}

/** Turns a thumb's distance from the middle of the stick, in screen pixels, into movement. */
export function readStick(x: number, y: number, radius: number): StickReading {
  const distance = Math.hypot(x, y);
  const strength = Math.min(1, distance / radius);
  if (distance === 0 || strength < DEAD_ZONE) {
    return { moveX: 0, moveZ: 0, pushed: false, knobX: x, knobY: y };
  }
  const directionX = x / distance;
  const directionY = y / distance;
  // Starts from zero at the edge of the dead zone, so slow walking stays possible.
  const speed = (strength - DEAD_ZONE) / (1 - DEAD_ZONE);
  return {
    moveX: directionX * speed,
    moveZ: -directionY * speed,
    pushed: distance >= radius * SPRINT_PUSH && -directionY > 0.5,
    knobX: directionX * strength * radius,
    knobY: directionY * strength * radius,
  };
}
