import { TOTAL_NIGHTS } from './game.js';
import type { ZombieKind } from './zombies.js';

export interface NightDefinition {
  readonly night: number;
  readonly name: string;
  readonly durationSeconds: number;
  /** Total zombies for one player, before scaling. */
  readonly spawnTotal: number;
  /** Zombies alive at once for one player, before scaling. */
  readonly maxAlive: number;
  readonly spawnIntervalSeconds: number;
  readonly healthMultiplier: number;
  /** Scrap needed to repair the generator, which breaks down every day. */
  readonly scrapRequired: number;
  /** Fuel cans the team is asked to deliver. */
  readonly fuelRequired: number;
  readonly weights: Readonly<Record<ZombieKind, number>>;
}

export const NIGHTS: readonly NightDefinition[] = [
  {
    night: 1,
    name: 'First Brownout',
    durationSeconds: 150,
    spawnTotal: 18,
    maxAlive: 6,
    spawnIntervalSeconds: 6,
    healthMultiplier: 1,
    scrapRequired: 2,
    fuelRequired: 2,
    weights: { walker: 1, runner: 0, brute: 0, crawler: 0 },
  },
  {
    night: 2,
    name: 'Dogs Stop Barking',
    durationSeconds: 165,
    spawnTotal: 26,
    maxAlive: 8,
    spawnIntervalSeconds: 5,
    healthMultiplier: 1,
    scrapRequired: 2,
    fuelRequired: 2,
    weights: { walker: 0.88, runner: 0.12, brute: 0, crawler: 0 },
  },
  {
    night: 3,
    name: 'Habagat',
    durationSeconds: 180,
    spawnTotal: 36,
    maxAlive: 10,
    spawnIntervalSeconds: 4.2,
    healthMultiplier: 1.1,
    scrapRequired: 3,
    fuelRequired: 3,
    weights: { walker: 0.7, runner: 0.18, brute: 0, crawler: 0.12 },
  },
  {
    night: 4,
    name: 'The Rice Fields Move',
    durationSeconds: 195,
    spawnTotal: 48,
    maxAlive: 13,
    spawnIntervalSeconds: 3.6,
    healthMultiplier: 1.15,
    scrapRequired: 3,
    fuelRequired: 3,
    weights: { walker: 0.62, runner: 0.2, brute: 0.06, crawler: 0.12 },
  },
  {
    night: 5,
    name: 'Church Bells',
    durationSeconds: 210,
    spawnTotal: 62,
    maxAlive: 16,
    spawnIntervalSeconds: 3,
    healthMultiplier: 1.25,
    scrapRequired: 4,
    fuelRequired: 4,
    weights: { walker: 0.54, runner: 0.25, brute: 0.08, crawler: 0.13 },
  },
  {
    night: 6,
    name: 'No Signal',
    durationSeconds: 225,
    spawnTotal: 78,
    maxAlive: 19,
    spawnIntervalSeconds: 2.6,
    healthMultiplier: 1.35,
    scrapRequired: 4,
    fuelRequired: 4,
    weights: { walker: 0.46, runner: 0.3, brute: 0.11, crawler: 0.13 },
  },
  {
    night: 7,
    name: 'The Last Blackout',
    durationSeconds: 240,
    spawnTotal: 100,
    maxAlive: 24,
    spawnIntervalSeconds: 2.2,
    healthMultiplier: 1.5,
    scrapRequired: 5,
    fuelRequired: 5,
    weights: { walker: 0.4, runner: 0.33, brute: 0.14, crawler: 0.13 },
  },
];

/** Walkers already wandering around town by day. */
export function strayCount(night: number, playerCount: number): number {
  return 2 + night + Math.floor(playerCount / 2);
}

/**
 * Attacks build up over a night: zombies arrive more than twice as fast by the end as at the start.
 * `progress` goes from 0 at nightfall to 1 at sunrise.
 */
export function spawnIntervalFactor(progress: number): number {
  return 1.4 - 0.8 * Math.min(1, Math.max(0, progress));
}

/** Zombies also get slightly faster each night. */
export function nightSpeedFactor(night: number): number {
  return 1 + 0.025 * (night - 1);
}

export function getNight(night: number): NightDefinition {
  const definition = NIGHTS[night - 1];
  if (!definition) throw new RangeError(`Night must be 1-${TOTAL_NIGHTS}, received ${night}`);
  return definition;
}

/** Difficulty multiplier for the number of players taking part. */
export function playerScale(playerCount: number): number {
  return 1 + 0.4 * (Math.max(1, playerCount) - 1);
}
