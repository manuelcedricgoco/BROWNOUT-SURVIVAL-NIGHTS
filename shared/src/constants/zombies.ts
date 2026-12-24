import { SPRINT_SPEED } from './player.js';

export const ZOMBIE_KINDS = [
  'walker',
  'runner',
  'brute',
  'crawler',
  'dog',
  /** Bursts into spores when killed. */
  'mushroom',
  /** Slows whoever it hits. */
  'root',
  'carabao',
  /** Part human, part carabao, part roots. One comes on each of the last nights. */
  'mutation',
] as const;
export type ZombieKind = (typeof ZOMBIE_KINDS)[number];

/** Running straight ahead at a player, after a warning. */
export interface ChargeDefinition {
  /** Distance to the player at which it may start, in metres. */
  readonly from: number;
  readonly to: number;
  /** How long it lowers its head first, still turning with the player. */
  readonly aimMs: number;
  readonly speed: number;
  readonly maxMs: number;
  readonly damage: number;
  readonly barricadeDamage: number;
  /** How long it stands still afterwards. */
  readonly recoverMs: number;
  /** Time from moving again after one charge to the start of the next. */
  readonly cooldownMs: number;
}

/**
 * Every kind runs the same state machine and differs only in these numbers. The states are in
 * ZOMBIE_MODES (types/game.ts).
 */
export interface ZombieDefinition {
  readonly health: number;
  /** Chasing speed by day. Other states move at a fraction of it, also at night. */
  readonly speed: number;
  /** Chasing speed at night. The quick ones keep up with a sprinting player; see SPRINT_SPEED. */
  readonly nightSpeed: number;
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
  /** Used in place of the radius for being hit, by long bodies that still have to fit a door. */
  readonly hitRadius?: number;
  readonly height: number;
  /** How far it sees a player, in metres. Daylight blinds it; see isBlinding. */
  readonly sight: number;
  /** Multiplies the distance at which it hears noises. */
  readonly hearing: number;
  /** How long it stares before giving chase. */
  readonly reactionMs: number;
  /** A hit slows the player for this long. */
  readonly slowSeconds?: number;
  /** Set free when it is killed. */
  readonly spores?: { readonly radius: number; readonly infectionChance: number };
  readonly charge?: ChargeDefinition;
}

export const ZOMBIES: Readonly<Record<ZombieKind, ZombieDefinition>> = {
  walker: {
    health: 80,
    speed: 1.9,
    nightSpeed: SPRINT_SPEED,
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
    nightSpeed: SPRINT_SPEED,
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
    nightSpeed: 3.5,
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
    nightSpeed: 2.5,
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
  dog: {
    health: 35,
    speed: 4.9,
    nightSpeed: SPRINT_SPEED,
    damage: 8,
    infectionChance: 0.22,
    barricadeDamage: 3,
    attackRange: 1.2,
    windupMs: 250,
    attackCooldownMs: 900,
    radius: 0.35,
    hitRadius: 0.5,
    height: 0.75,
    sight: 22,
    hearing: 1.6,
    reactionMs: 300,
  },
  mushroom: {
    health: 70,
    speed: 1.6,
    nightSpeed: SPRINT_SPEED,
    damage: 10,
    infectionChance: 0.15,
    barricadeDamage: 8,
    attackRange: 1.3,
    windupMs: 450,
    attackCooldownMs: 1400,
    radius: 0.45,
    height: 1.7,
    sight: 14,
    hearing: 1,
    reactionMs: 800,
    spores: { radius: 3.5, infectionChance: 0.4 },
  },
  root: {
    health: 160,
    speed: 1.3,
    nightSpeed: 3.5,
    damage: 10,
    infectionChance: 0.08,
    barricadeDamage: 14,
    attackRange: 2.4,
    windupMs: 600,
    attackCooldownMs: 1800,
    radius: 0.5,
    height: 2,
    sight: 14,
    hearing: 1.2,
    reactionMs: 900,
    slowSeconds: 2.5,
  },
  carabao: {
    health: 300,
    speed: 1.8,
    nightSpeed: 4,
    damage: 22,
    infectionChance: 0.05,
    barricadeDamage: 30,
    attackRange: 1.8,
    windupMs: 600,
    attackCooldownMs: 2000,
    radius: 0.7,
    hitRadius: 1,
    height: 1.5,
    sight: 18,
    hearing: 1,
    reactionMs: 800,
    charge: {
      from: 5,
      to: 16,
      aimMs: 1000,
      speed: 8,
      maxMs: 2500,
      damage: 40,
      barricadeDamage: 60,
      recoverMs: 1200,
      cooldownMs: 7000,
    },
  },
  mutation: {
    health: 800,
    speed: 1.7,
    nightSpeed: 3.5,
    damage: 30,
    infectionChance: 0.15,
    barricadeDamage: 45,
    attackRange: 2.2,
    windupMs: 800,
    attackCooldownMs: 2400,
    radius: 0.7,
    hitRadius: 0.9,
    height: 2.6,
    sight: 22,
    hearing: 1.2,
    reactionMs: 1200,
    slowSeconds: 2,
    charge: {
      from: 6,
      to: 16,
      aimMs: 1200,
      speed: 7,
      maxMs: 2500,
      damage: 45,
      barricadeDamage: 90,
      recoverMs: 1500,
      cooldownMs: 10_000,
    },
  },
};

/** Half of the field of view, in radians. */
export const ZOMBIE_VIEW_HALF_ANGLE = Math.PI / 3;
/** Within this distance a zombie notices a player it is not facing. */
export const ZOMBIE_SENSE_DISTANCE = 2.5;
/** A lit flashlight gives a player away. */
export const FLASHLIGHT_SIGHT_FACTOR = 1.35;

/** Zombies in the light of the running generator move at this fraction of their speed. */
export const LIT_AREA_SPEED_FACTOR = 0.6;
