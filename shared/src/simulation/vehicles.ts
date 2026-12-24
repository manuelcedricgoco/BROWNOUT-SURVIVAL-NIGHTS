import { VEHICLES, type VehicleKind } from '../constants/vehicles.js';
import { BITE_HEIGHT } from '../constants/climbing.js';
import type { Point } from '../constants/world.js';
import { distanceSquared, type Obstacle, type Standing } from './collision.js';
import { bodyOf, type VehicleMotion } from './driving.js';

/** What both the replicated state of Colyseus and an ordinary Map offer. */
export interface ReadableMap<T> {
  forEach(callback: (value: T, key: string) => void): void;
  get(key: string): T | undefined;
}

export interface VehicleView extends VehicleMotion {
  readonly kind: VehicleKind;
  readonly health: number;
  readonly fuel: number;
  readonly locked: boolean;
}

/** Someone who may be sitting in a vehicle. Seat 0 is the driver's. */
export interface Rider {
  readonly vehicle: VehicleKind | '';
  readonly seat: number;
}

/** Beyond this nothing of a vehicle is in the way of anyone, in metres. */
const NEARBY = 8;

export function isDriver({ vehicle, seat }: Rider): boolean {
  return vehicle !== '' && seat === 0;
}

/** Session of whoever drives a vehicle, if anyone does. */
export function driverOf(players: ReadableMap<Rider>, kind: VehicleKind): string | null {
  let driver: string | null = null;
  players.forEach((player, id) => {
    if (player.vehicle === kind && player.seat === 0) driver = id;
  });
  return driver;
}

export function freeSeat(players: ReadableMap<Rider>, kind: VehicleKind): number | null {
  const taken = new Set<number>();
  players.forEach(({ vehicle, seat }) => {
    if (vehicle === kind) taken.add(seat);
  });
  const free = VEHICLES[kind].seats.findIndex((_, seat) => !taken.has(seat));
  return free < 0 ? null : free;
}

/**
 * Vehicles in the way of someone on foot. One that is being driven never is, and people climb over wrecks as the
 * dead do: nobody can get in and out on the other side, so one across the ramp would lock them in the bunker.
 */
export function obstaclesOnFoot(
  { vehicles, players }: { vehicles: ReadableMap<VehicleView>; players: ReadableMap<Rider> },
  at: Standing,
): Obstacle[] {
  // On a roof nobody is in the way of what is parked below.
  if ((at.y ?? 0) > BITE_HEIGHT) return [];
  return obstacles(vehicles, at, ({ kind, health }) => {
    return health > 0 && driverOf(players, kind) === null;
  });
}

/** Vehicles in the way of another vehicle. */
export function obstaclesFor(
  kind: VehicleKind,
  { vehicles }: { vehicles: ReadableMap<VehicleView> },
  at: Point,
): Obstacle[] {
  return obstacles(vehicles, at, (other) => other.kind !== kind);
}

function obstacles(
  vehicles: ReadableMap<VehicleView>,
  at: Point,
  accept: (vehicle: VehicleView) => boolean,
): Obstacle[] {
  const found: Obstacle[] = [];
  vehicles.forEach((vehicle) => {
    if (distanceSquared(vehicle, at) > NEARBY ** 2 || !accept(vehicle)) return;
    found.push(...bodyOf(vehicle.kind, vehicle));
  });
  return found;
}
