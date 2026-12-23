/** One plank of wood adds this much; a barricade holds three. */
export const PLANK_HEALTH = 60;
export const BARRICADE_MAX_HEALTH = PLANK_HEALTH * 3;
/** A steel plate goes over all three. */
export const PLATE_HEALTH = 120;
export const REINFORCED_MAX_HEALTH = BARRICADE_MAX_HEALTH + PLATE_HEALTH;

/** Seconds of holding the interact button per unit of work. */
export const WORK_SECONDS = {
  revive: 3,
  barricade: 1.5,
  repair: 1.5,
  refuel: 1.5,
  refill: 1.5,
  unlock: 1.5,
  mend: 1.5,
  plate: 1.5,
  /** At the table, without holding the button. */
  craft: 2,
  /** The driver pours, with the reload button. */
  pour: 2,
} as const;
