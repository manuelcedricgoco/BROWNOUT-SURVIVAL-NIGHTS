/** Numbers of one bone: a matrix. */
export const BONE_SIZE = 16;

/** One movement, as the finished matrices of every bone for every frame. */
export interface Clip {
  readonly name: string;
  readonly frames: number;
  /** Frames a second. */
  readonly rate: number;
  /** Frame after frame, bone after bone. */
  readonly matrices: Float32Array;
}

/**
 * Mixes a clip into a pose. `share` is how far into the clip, where 1 is its end; `weight` is how far the
 * pose goes towards it, so a small weight every frame makes one movement flow into the next.
 */
export function mixPose(
  pose: Float32Array,
  offset: number,
  clip: Clip,
  share: number,
  weight: number,
): void {
  const { matrices, frames } = clip;
  const size = matrices.length / frames;
  const at = Math.min(1, Math.max(0, share)) * (frames - 1);
  const first = Math.floor(at);
  const between = at - first;
  const from = first * size;
  const to = Math.min(frames - 1, first + 1) * size;
  for (let index = 0; index < size; index += 1) {
    const a = matrices[from + index] ?? 0;
    const b = matrices[to + index] ?? 0;
    const target = a + (b - a) * between;
    const now = pose[offset + index] ?? 0;
    pose[offset + index] = now + (target - now) * weight;
  }
}

/** The part of a clip that keeps repeating. */
export function looped(share: number): number {
  return share - Math.floor(share);
}
