/** Frame-rate independent blend factor: the share of the remaining distance to cover this frame. */
export function smoothing(rate: number, deltaSeconds: number): number {
  return 1 - Math.exp(-rate * deltaSeconds);
}

/** Turns an angle towards a target the short way round. */
export function turnTowards(from: number, to: number, amount: number): number {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + difference * amount;
}

export function isWithin(
  a: { readonly x: number; readonly z: number },
  b: { readonly x: number; readonly z: number },
  distance: number,
): boolean {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= distance * distance;
}
