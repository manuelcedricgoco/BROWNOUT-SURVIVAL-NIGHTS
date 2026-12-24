import { TOTAL_NIGHTS } from './game.js';
import type { Place } from './places.js';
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
  /** Whether the Mutation comes, on top of the total. */
  readonly mutation: boolean;
  /** Share of each kind. */
  readonly weights: Readonly<Record<ZombieKind, number>>;
}

const NONE: NightDefinition['weights'] = {
  walker: 0,
  runner: 0,
  brute: 0,
  crawler: 0,
  dog: 0,
  mushroom: 0,
  root: 0,
  carabao: 0,
  mutation: 0,
};

export const NIGHTS: readonly NightDefinition[] = [
  {
    night: 1,
    name: 'First Brownout',
    durationSeconds: 150,
    spawnTotal: 18,
    maxAlive: 5,
    spawnIntervalSeconds: 6,
    healthMultiplier: 1,
    scrapRequired: 6,
    fuelRequired: 2,
    mutation: false,
    weights: { ...NONE, walker: 1 },
  },
  {
    night: 2,
    name: 'Dogs Stop Barking',
    durationSeconds: 165,
    spawnTotal: 26,
    maxAlive: 6,
    spawnIntervalSeconds: 5,
    healthMultiplier: 1,
    scrapRequired: 6,
    fuelRequired: 2,
    mutation: false,
    weights: { ...NONE, walker: 0.76, runner: 0.12, dog: 0.12 },
  },
  {
    night: 3,
    name: 'Habagat',
    durationSeconds: 180,
    spawnTotal: 36,
    maxAlive: 7,
    spawnIntervalSeconds: 4.2,
    healthMultiplier: 1.1,
    scrapRequired: 9,
    fuelRequired: 3,
    mutation: false,
    weights: { ...NONE, walker: 0.58, runner: 0.14, crawler: 0.1, dog: 0.08, mushroom: 0.1 },
  },
  {
    night: 4,
    name: 'The Rice Fields Move',
    durationSeconds: 195,
    spawnTotal: 48,
    maxAlive: 8,
    spawnIntervalSeconds: 3.6,
    healthMultiplier: 1.15,
    scrapRequired: 9,
    fuelRequired: 3,
    mutation: false,
    weights: {
      ...NONE,
      walker: 0.48,
      runner: 0.14,
      brute: 0.06,
      crawler: 0.08,
      dog: 0.08,
      mushroom: 0.08,
      root: 0.08,
    },
  },
  {
    night: 5,
    name: 'Church Bells',
    durationSeconds: 210,
    spawnTotal: 62,
    maxAlive: 10,
    spawnIntervalSeconds: 3,
    healthMultiplier: 1.25,
    scrapRequired: 12,
    fuelRequired: 4,
    mutation: false,
    weights: {
      ...NONE,
      walker: 0.38,
      runner: 0.16,
      brute: 0.06,
      crawler: 0.08,
      dog: 0.1,
      mushroom: 0.08,
      root: 0.08,
      carabao: 0.06,
    },
  },
  {
    night: 6,
    name: 'No Signal',
    durationSeconds: 225,
    spawnTotal: 78,
    maxAlive: 11,
    spawnIntervalSeconds: 2.6,
    healthMultiplier: 1.35,
    scrapRequired: 12,
    fuelRequired: 4,
    mutation: true,
    weights: {
      ...NONE,
      walker: 0.3,
      runner: 0.2,
      brute: 0.08,
      crawler: 0.08,
      dog: 0.12,
      mushroom: 0.08,
      root: 0.08,
      carabao: 0.06,
    },
  },
  {
    night: 7,
    name: 'The Last Blackout',
    durationSeconds: 240,
    spawnTotal: 100,
    maxAlive: 14,
    spawnIntervalSeconds: 2.2,
    healthMultiplier: 1.5,
    scrapRequired: 15,
    fuelRequired: 5,
    mutation: true,
    weights: {
      ...NONE,
      walker: 0.27,
      runner: 0.22,
      brute: 0.09,
      crawler: 0.08,
      dog: 0.12,
      mushroom: 0.08,
      root: 0.08,
      carabao: 0.06,
    },
  },
];

/** Zombies already wandering around town by day. */
export function strayCount(night: number, playerCount: number): number {
  return 2 + night + Math.floor(playerCount / 2);
}

/** Zombies waiting inside a place by day. */
export function residentCount(place: Place, night: number, playerCount: number): number {
  const later = night >= 6 ? 2 : night >= 3 ? 1 : 0;
  return place.residents + later + Math.floor(playerCount / 3);
}

/** How many of the strays are dogs. The rest are walkers. */
export function strayDogCount(night: number, strays: number): number {
  return night >= 2 ? Math.floor(strays / 4) : 0;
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
