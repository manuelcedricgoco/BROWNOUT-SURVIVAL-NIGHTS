/** Frame-rate independent blend factor: the share of the remaining distance to cover this frame. */
export function smoothing(rate: number, deltaSeconds: number): number {
  return 1 - Math.exp(-rate * deltaSeconds);
}

/** From one angle to another the short way round, in radians. */
export function angleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Turns an angle towards a target the short way round. */
export function turnTowards(from: number, to: number, amount: number): number {
  return from + angleBetween(from, to) * amount;
}

export function isWithin(
  a: { readonly x: number; readonly z: number },
  b: { readonly x: number; readonly z: number },
  distance: number,
): boolean {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= distance * distance;
}
