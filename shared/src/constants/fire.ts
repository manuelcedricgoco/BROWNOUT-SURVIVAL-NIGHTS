/** What a bottle does that broke. As a weapon in the hand it is in WEAPONS; for how it flies see THROW. */
export const MOLOTOV = {
  /** Of the fire, in metres. */
  radius: 2.2,
  seconds: 6,
  /** To every zombie in at least one fire. */
  damagePerSecond: 30,
  /** How far away the breaking glass is heard. */
  noise: 25,
} as const;
