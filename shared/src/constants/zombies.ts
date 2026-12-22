export const ZOMBIE_KINDS = ['walker', 'runner', 'brute', 'crawler'] as const;
export type ZombieKind = (typeof ZOMBIE_KINDS)[number];

/**
 * Every kind runs the same state machine and differs only in these numbers. The states are in
 * ZOMBIE_MODES (types/game.ts).
 */
export interface ZombieDefinition {
  readonly health: number;
  /** Chasing speed. Other states move at a fraction of it. */
  readonly speed: number;
  readonly damage: number;
  /** Chance that a hit infects, before clothing. */
  readonly infectionChance: number;
  /** Damage per hit against a barricade. */
  readonly barricadeDamage: number;
  readonly attackRange: number;
  /** Pause between starting an attack and it landing, so players can step back. */
  readonly windupMs: number;
  readonly attackCooldownMs: number;
  readonly radius: number;
  readonly height: number;
  /** How far it sees a player at night, in metres. */
  readonly sight: number;
  /** Multiplies the distance at which it hears noises. */
  readonly hearing: number;
  /** How long it stares before giving chase. */
  readonly reactionMs: number;
}

export const ZOMBIES: Readonly<Record<ZombieKind, ZombieDefinition>> = {
  walker: {
    health: 80,
    speed: 1.9,
    damage: 12,
    infectionChance: 0.12,
    barricadeDamage: 9,
    attackRange: 1.3,
    windupMs: 400,
    attackCooldownMs: 1300,
    radius: 0.45,
    height: 1.75,
    sight: 18,
    hearing: 1,
    reactionMs: 700,
  },
  runner: {
    health: 55,
    speed: 4.4,
    damage: 9,
    infectionChance: 0.1,
    barricadeDamage: 6,
    attackRange: 1.2,
    windupMs: 250,
    attackCooldownMs: 900,
    radius: 0.4,
    height: 1.7,
    sight: 23,
    hearing: 1.3,
    reactionMs: 350,
  },
  brute: {
    health: 340,
    speed: 1.5,
    damage: 34,
    infectionChance: 0.05,
    barricadeDamage: 36,
    attackRange: 1.8,
    windupMs: 700,
    attackCooldownMs: 2200,
    radius: 0.7,
    height: 2.3,
    sight: 16,
    hearing: 0.8,
    reactionMs: 900,
  },
  crawler: {
    health: 45,
    speed: 1.5,
    damage: 14,
    infectionChance: 0.2,
    barricadeDamage: 4,
    attackRange: 1.1,
    windupMs: 300,
    attackCooldownMs: 1100,
    radius: 0.45,
    height: 0.6,
    sight: 10,
    hearing: 1.5,
    reactionMs: 400,
  },
};

/** Half of the field of view, in radians. */
export const ZOMBIE_VIEW_HALF_ANGLE = Math.PI / 3;
/** Within this distance a zombie notices a player it is not facing. */
export const ZOMBIE_SENSE_DISTANCE = 2.5;
/** Zombies see worse in daylight... */
export const DAY_SIGHT_FACTOR = 0.6;
/** ...and a lit flashlight gives a player away. */
export const FLASHLIGHT_SIGHT_FACTOR = 1.35;

/** Zombies in the light of the running generator move at this fraction of their speed. */
export const LIT_AREA_SPEED_FACTOR = 0.6;

/** How far each noise carries, in metres. Weapons have their own; see constants/weapons.ts. */
export const NOISE = {
  walk: 4,
  sprint: 11,
  work: 12,
} as const;
