import type { KeyKind } from './items.js';
import type { PlaceId } from './places.js';

export const VEHICLE_KINDS = ['tricycle', 'motorcycle', 'policeCar', 'sportsCar'] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

/** Where someone sits, seen from the middle of the vehicle: x to its right, z to its front. */
export interface Seat {
  readonly x: number;
  /** Height of the feet if the rider were standing, so eyes end up where they belong. */
  readonly y: number;
  readonly z: number;
}

/** Every vehicle is driven by the same rules and differs only in these numbers. */
export interface VehicleDefinition {
  readonly name: string;
  readonly key: KeyKind;
  /** Where its key may lie. `town` is around the plaza. */
  readonly keyPlaces: readonly (PlaceId | 'town')[];
  /** The first one is the driver's. */
  readonly seats: readonly Seat[];
  readonly length: number;
  readonly width: number;
  /** On roads, in metres per second. */
  readonly topSpeed: number;
  /** Fraction of the top speed that is left anywhere else. */
  readonly offRoad: number;
  readonly acceleration: number;
  /** Radius of the tightest curve, in metres. */
  readonly turnRadius: number;
  readonly health: number;
  readonly trunkStacks: number;
  /** How far its engine is heard while it moves, in metres. */
  readonly noise: number;
  /** Damage to a zombie it hits, for each metre per second. */
  readonly ramDamage: number;
  /** Whether hits land on the vehicle instead of on whoever sits in it. */
  readonly protects: boolean;
  /** Where it stands when a match begins. */
  readonly parked: { readonly x: number; readonly z: number; readonly yaw: number };
}

export const VEHICLES: Readonly<Record<VehicleKind, VehicleDefinition>> = {
  tricycle: {
    name: 'tricycle',
    key: 'tricycleKey',
    keyPlaces: ['town'],
    seats: [
      { x: -0.42, y: -0.2, z: 0 },
      // In the sidecar, and behind the driver.
      { x: 0.4, y: -0.4, z: -0.1 },
      { x: -0.42, y: -0.1, z: -0.6 },
    ],
    length: 2.6,
    width: 1.7,
    topSpeed: 9,
    offRoad: 0.7,
    acceleration: 4,
    turnRadius: 2.6,
    health: 250,
    trunkStacks: 8,
    noise: 40,
    ramDamage: 12,
    protects: false,
    parked: { x: 4, z: -4, yaw: Math.PI / 2 },
  },
  motorcycle: {
    name: 'motorcycle',
    key: 'motorcycleKey',
    keyPlaces: ['market', 'stores'],
    seats: [
      { x: 0, y: -0.2, z: -0.05 },
      { x: 0, y: -0.1, z: -0.65 },
    ],
    length: 2.1,
    width: 0.9,
    topSpeed: 14,
    offRoad: 0.8,
    acceleration: 7,
    turnRadius: 2.4,
    health: 120,
    trunkStacks: 2,
    noise: 45,
    ramDamage: 8,
    protects: false,
    parked: { x: 17, z: 5, yaw: Math.PI },
  },
  policeCar: {
    name: 'police car',
    key: 'policeKey',
    keyPlaces: ['school', 'base'],
    seats: [
      { x: -0.42, y: -0.5, z: 0.2 },
      { x: 0.42, y: -0.5, z: 0.2 },
      { x: -0.42, y: -0.45, z: -0.75 },
      { x: 0.42, y: -0.45, z: -0.75 },
    ],
    length: 4.5,
    width: 1.9,
    topSpeed: 13,
    offRoad: 0.6,
    acceleration: 6,
    turnRadius: 4,
    health: 500,
    trunkStacks: 12,
    noise: 40,
    ramDamage: 16,
    protects: true,
    parked: { x: -18, z: 7, yaw: Math.PI },
  },
  sportsCar: {
    name: 'sports car',
    key: 'sportsKey',
    keyPlaces: ['hospital', 'bunker'],
    seats: [
      { x: -0.42, y: -0.65, z: -0.15 },
      { x: 0.42, y: -0.65, z: -0.15 },
    ],
    length: 4.3,
    width: 1.9,
    topSpeed: 17,
    offRoad: 0.45,
    acceleration: 9,
    turnRadius: 4.2,
    health: 300,
    trunkStacks: 4,
    noise: 55,
    ramDamage: 12,
    protects: true,
    parked: { x: 18, z: 88.5, yaw: -Math.PI / 2 },
  },
};

export const REVERSE_SPEED = 4;
/** Nobody gets out of anything faster, in metres per second. */
export const EXIT_SPEED = 3;
/** How far one can be from the side of a vehicle to use it, in metres. */
export const VEHICLE_REACH = 1.6;
/** A tank holds this many seconds of a running engine. That is less than the shortest night. */
export const TANK_SECONDS = 90;
export const STARTING_FUEL = 45;
/** A can is not emptied into a tank with room for less than this many seconds. */
export const LEAST_ROOM = 5;
/** Slower than this counts as standing, in metres per second. */
export const STANDING = 0.5;
/** Health that one unit of scrap restores. */
export const MEND_HEALTH = 100;

/** Hitting zombies. Below `from` metres per second they are only pushed aside. */
export const RAMMING = {
  from: 4,
  /** Before the same zombie can be hit again. */
  intervalMs: 500,
  /** What a hit costs the vehicle: this share of the zombie's full health, but at least `leastCost`. */
  cost: 1 / 20,
  leastCost: 4,
  /** Speed that is left after a hit. Zombies with at least `heavy` health stop it more. */
  speedLeft: 0.94,
  heavy: 300,
  speedLeftHeavy: 0.5,
  /**
   * A single tick leaves at least this share of the speed. Drivers cannot predict a hit, so losing half at
   * once would pull their view back; at this rate it takes 0.3 seconds.
   */
  leastLeftPerTick: 0.89,
} as const;

/** Hitting a wall costs `damage` for each metre per second above `from`. */
export const CRASHING = { from: 5, damage: 6 } as const;

export function isVehicleKind(id: string): id is VehicleKind {
  return (VEHICLE_KINDS as readonly string[]).includes(id);
}
