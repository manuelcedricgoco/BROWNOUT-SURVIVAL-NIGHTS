import {
  driverOf,
  fromVehicle,
  isDriver,
  VEHICLES,
  type PlayerState,
  type SurvivalState,
  type VehicleKind,
} from '@brownout/shared';
import type { VehiclePoses } from './VehiclePoses';

export interface Headlights {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

const HEIGHT = 0.75;

/** Whether the driver has the lights on, and the engine to run them. */
export function areHeadlightsOn({ players, vehicles }: SurvivalState, kind: VehicleKind): boolean {
  const { fuel = 0, health = 0 } = vehicles.get(kind) ?? {};
  const driver = driverOf(players, kind);
  return fuel > 0 && health > 0 && driver !== null && players.get(driver)?.flashlightOn === true;
}

/** The headlights a rider sees by. Passengers who turn on their own light aim with that instead. */
export function headlightsFor(
  state: SurvivalState,
  rider: PlayerState,
  poses: Pick<VehiclePoses, 'get'>,
): Headlights | null {
  const { vehicle } = rider;
  const pose = poses.get(vehicle);
  if (vehicle === '' || !pose || !areHeadlightsOn(state, vehicle)) return null;
  if (rider.flashlightOn && !isDriver(rider)) return null;
  const front = fromVehicle(pose, { x: 0, z: VEHICLES[vehicle].length / 2 });
  return { ...front, y: HEIGHT, yaw: pose.yaw };
}
