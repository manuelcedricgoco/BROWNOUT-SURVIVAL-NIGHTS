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

export function isVehicleKind(id: string): id is VehicleKind {
  return (VEHICLE_KINDS as readonly string[]).includes(id);
}
