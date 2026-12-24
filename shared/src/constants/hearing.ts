/**
 * How far each noise carries in the open, in metres. Weapons, engines and thrown things have their own; see WEAPONS,
 * VEHICLES and THROWN_NOISE.
 */
export const NOISE = {
  /** Only where zombies see: by day nobody hears someone walk. */
  walk: 4,
  door: 4,
  /** Coming down from a height, and when it hurts. */
  landing: 5,
  fall: 12,
  search: 5,
  /** Into the microphone. */
  talk: 8,
  /** A pump or a tap. */
  water: 8,
  sprint: 11,
  work: 12,
  glass: 15,
  /** Shouting into the microphone. */
  cry: 20,
  pry: 25,
  /** A roof that comes down. */
  collapse: 30,
  /** The shout button. */
  shout: 35,
  alarm: 60,
  horn: 75,
} as const;

/** Shouting takes breath, so one waits this long before the next one... */
export const SHOUT_SECONDS = 3;
/** ...and teammates hear it, and see where it came from, within this distance, in metres. */
export const SHOUT_DISTANCE = 60;

/** Share of that distance which is left behind a wall or a closed door. */
export const MUFFLED = 0.6;
/** A blind zombie feels someone who is this close to touching it, in metres. */
export const ARMS_LENGTH = 0.35;
/** At night, one that notices somebody calls all others within this distance, in metres. */
export const SCREAM_DISTANCE = 15;
/** Without a noise for this long, zombies that cannot see stop to look around... */
export const SILENCE_SECONDS = 8;
/** ...and lose interest after this much longer. */
export const LISTEN_SECONDS = 9;
