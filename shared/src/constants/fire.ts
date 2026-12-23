/** What a thrown bottle does. As a weapon in the hand it is in WEAPONS. */
export const MOLOTOV = {
  /** In metres per second, which carries it about 14 metres on level ground. */
  speed: 11,
  gravity: 9.8,
  /** Of the fire, in metres. */
  radius: 2.2,
  seconds: 6,
  /** To every zombie in at least one fire. */
  damagePerSecond: 30,
  /** How far away the breaking glass is heard. */
  noise: 25,
} as const;
