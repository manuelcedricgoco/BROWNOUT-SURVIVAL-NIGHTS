import {
  distanceSquared,
  driverOf,
  VEHICLES,
  type SurvivalState,
  type VehicleKind,
  type VehicleState,
} from '@brownout/shared';
import type { SoundPlace } from './SoundBoard';

/** The hum of each engine while standing, in hertz. Small ones sound higher. */
const IDLE: Readonly<Record<VehicleKind, number>> = {
  tricycle: 66,
  motorcycle: 78,
  policeCar: 44,
  sportsCar: 54,
};

export function engineTone(kind: VehicleKind, speed: number): number {
  return IDLE[kind] * (1 + (1.5 * Math.abs(speed)) / VEHICLES[kind].topSpeed);
}

/** The running engine that is heard best, if any. They are heard as far as by the dead. */
export function loudestEngine(
  { vehicles, players }: Pick<SurvivalState, 'vehicles' | 'players'>,
  listener: SoundPlace,
): { vehicle: VehicleState; loudness: number } | null {
  let best: { vehicle: VehicleState; loudness: number } | null = null;
  vehicles.forEach((vehicle) => {
    const { kind, fuel, health } = vehicle;
    if (fuel <= 0 || health <= 0 || driverOf(players, kind) === null) return;
    const distance = Math.sqrt(distanceSquared(vehicle, listener));
    const loudness = Math.max(0, 1 - distance / VEHICLES[kind].noise) ** 2;
    if (loudness > (best?.loudness ?? 0)) best = { vehicle, loudness };
  });
  return best;
}
