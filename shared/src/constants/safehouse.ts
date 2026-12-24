/** One plank of wood adds this much; a barricade holds three. */
export const PLANK_HEALTH = 60;
export const BARRICADE_MAX_HEALTH = PLANK_HEALTH * 3;
/** A steel plate goes over all three. */
export const PLATE_HEALTH = 120;
export const REINFORCED_MAX_HEALTH = BARRICADE_MAX_HEALTH + PLATE_HEALTH;

/** A press shorter than this opens a door that could be boarded up as well, in seconds. */
export const TAP_SECONDS = 0.35;

/** The generator takes up to so many pieces at a time. */
export const SCRAP_AT_ONCE = 3;

/** Seconds of holding the interact button per unit of work. */
export const WORK_SECONDS = {
  revive: 3,
  repair: 1.5,
  refuel: 1.5,
  refill: 1.5,
  unlock: 1.5,
  mend: 1.5,
  /** Opening a container for the first time. */
  search: 1,
  /** With a crowbar. */
  pry: 4,
  board: 1.5,
  /** Putting it up. */
  ladder: 1.5,
  /** At the table, without holding the button. */
  craft: 2,
  /** The driver pours, with the reload button. */
  pour: 2,
} as const;
