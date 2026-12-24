import { MUFFLED } from '../constants/hearing.js';
import type { Point } from '../constants/world.js';
import type { GamePhase } from '../types/game.js';
import { distanceSquared, hasLineOfSight, isUnderground } from './collision.js';
import type { Surroundings } from './StructureSet.js';

const EAR_HEIGHT = 1.4;

/** Daylight blinds zombies from sunrise until dusk. It never gets into the bunker. */
export function isBlinding(phase: GamePhase, at: Point): boolean {
  return (phase === 'day' || phase === 'dawn') && !isUnderground(at);
}

/**
 * Whether ears at one place hear a noise at another. `reach` is how far it carries to them in the open. Walls dampen it,
 * but not fences, glass and whatever ends below the ears.
 */
export function isHeard(
  noise: Point,
  ears: Point,
  reach: number,
  structures: Surroundings,
): boolean {
  const squared = distanceSquared(noise, ears);
  if (squared > reach * reach) return false;
  if (squared <= (reach * MUFFLED) ** 2) return true;
  return hasLineOfSight(noise, ears, EAR_HEIGHT, structures);
}
