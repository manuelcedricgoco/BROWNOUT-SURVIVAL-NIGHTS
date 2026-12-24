import { CONTAINERS } from './containers.js';
import { KNOWN_BUILDINGS } from './openings.js';

/** What opens a lock. Buildings and weapon cases have one, by their ID; see LockSystem on the server. */
export type LockKind = 'key' | 'pin';

/** Share of the ordinary buildings that are locked. */
export const LOCKED_SHARE = 0.25;
/** Share of the other doors that stand open when a match begins, and of those that someone has broken. */
export const OPEN_SHARE = 0.25;
export const BROKEN_SHARE = 0.1;

export const PIN_LENGTH = 4;
/** After this many wrong codes the alarm goes off, and nothing can be typed for a while. */
export const PIN_TRIES = 3;
export const PIN_PAUSE_SECONDS = 20;

/** Buildings that only a code opens. */
export const STRONGROOMS: readonly string[] = [...KNOWN_BUILDINGS.values()]
  .filter(({ strong }) => strong)
  .map(({ id }) => id);

/** Weapon cases with a lock of their own. Those behind a code have none. */
export const LOCKED_CASES: readonly string[] = [...CONTAINERS.values()]
  .filter(({ kind, building }) => {
    const strong = building !== null && KNOWN_BUILDINGS.get(building)?.strong === true;
    return kind === 'weaponCase' && !strong;
  })
  .map(({ id }) => id);
