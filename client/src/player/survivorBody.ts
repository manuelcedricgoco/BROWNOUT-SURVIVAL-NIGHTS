import type { PlayerState, WeaponId } from '@brownout/shared';

/** What a teammate is doing in this frame. Their root is where they stand and turned to where they look. */
export interface Act {
  readonly player: PlayerState;
  readonly weapon: WeaponId;
  readonly driving: boolean;
  /** Height of the seat they are in, compared to standing on the ground, or null outside vehicles. */
  readonly seat: number | null;
  /** How far the legs are turned away from the rest, for whoever looks about in a vehicle. */
  readonly legs: number;
  /** Metres since the last frame, in the direction they look and to their right. */
  readonly ahead: number;
  readonly aside: number;
  /** Metres climbed since the last frame by whoever hangs on a ladder or a fence, down less than 0. Null for others. */
  readonly climbed: number | null;
  /** 1 right after an attack, fading to 0. */
  readonly kick: number;
  readonly deltaSeconds: number;
}

/** How a teammate is drawn. */
export interface SurvivorBody {
  update(act: Act): void;
  dispose(): void;
}

/** Shirts tell teammates apart. */
export const SHIRTS = [
  '#4c78a8',
  '#b0702c',
  '#5b8a4f',
  '#8a5a9a',
  '#a84c4c',
  '#3f8f8a',
  '#a89a3f',
  '#777f8a',
] as const;
