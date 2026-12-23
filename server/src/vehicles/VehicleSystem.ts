import {
  bodyOf,
  distanceSquared,
  driverOf,
  EXIT_SPEED,
  floorHeight,
  freeSeat,
  fromVehicle,
  isWayClear,
  obstaclesFor,
  PLAYER_RADIUS,
  resolveCircle,
  seatPosition,
  STARTING_FUEL,
  stepVehicle,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type DriveInput,
  type PlayerInput,
  type Point,
  type Pose,
  type VehicleKind,
} from '@brownout/shared';
import { removeItem } from '../inventory/bag.js';
import { stopReload, type PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

/** A driver who sends nothing for this long no longer holds the wheel. */
const SILENCE_MS = 500;
/** Room between a vehicle and whoever gets out of it, in metres. */
const GAP = 0.1;
const HANDS_OFF: DriveInput = { throttle: 0, steer: 0 };

/** The four vehicles: who sits where, and everything that happens to them. */
export class VehicleSystem {
  /** When each was last driven, in simulation time. */
  private readonly drivenAt = new Map<VehicleKind, number>();

  constructor(private readonly world: World) {}

  /** Puts every vehicle where it stands when a match begins. */
  prepare(): void {
    for (const kind of VEHICLE_KINDS) {
      const { parked, health } = VEHICLES[kind];
      const { x, z, yaw } = parked;
      const vehicle = new VehicleState({ kind, x, z, yaw, health, fuel: STARTING_FUEL });
      this.world.state.vehicles.set(kind, vehicle);
    }
  }

  unlock(session: PlayerSession, kind: VehicleKind): void {
    const vehicle = this.world.state.vehicles.get(kind);
    if (!vehicle?.locked || removeItem(session.state, VEHICLES[kind].key, 1) < 1) return;
    vehicle.locked = false;
  }

  /** Takes the first free seat. */
  enter(session: PlayerSession, kind: VehicleKind): boolean {
    const { state } = session;
    const vehicle = this.world.state.vehicles.get(kind);
    const seat = freeSeat(this.world.state.players, kind);
    if (!vehicle || vehicle.locked || vehicle.health <= 0 || seat === null) return false;
    state.vehicle = kind;
    state.seat = seat;
    state.velocityY = 0;
    session.work = null;
    stopReload(session);
    this.drivenAt.set(kind, this.world.now);
    this.seatRiders(vehicle);
    return true;
  }

  /** False when it is too fast, or when there is no room to stand anywhere beside it. */
  exit(session: PlayerSession): boolean {
    const vehicle = this.vehicleOf(session);
    if (!vehicle || Math.abs(vehicle.speed) > EXIT_SPEED) return false;
    const point = this.findRoom(vehicle, session.state.seat);
    if (point) this.putOut(session, point);
    return point !== null;
  }

  /** Out, whatever the speed. Without room beside it, they can walk out of where it stood. */
  eject(session: PlayerSession): void {
    const vehicle = this.vehicleOf(session);
    if (vehicle) this.putOut(session, this.findRoom(vehicle, session.state.seat) ?? vehicle);
  }

  /** Moves a passenger to the driver's seat when it is free. */
  slideOver({ state }: PlayerSession): void {
    if (state.vehicle === '' || driverOf(this.world.state.players, state.vehicle) !== null) return;
    state.seat = 0;
    this.drivenAt.set(state.vehicle, this.world.now);
  }

  /** One tick for one input, exactly as the driver's device predicts it. */
  drive(session: PlayerSession, { moveX, moveZ }: PlayerInput): void {
    const vehicle = this.vehicleOf(session);
    if (!vehicle) return;
    this.drivenAt.set(vehicle.kind, this.world.now);
    this.step(vehicle, { throttle: moveZ, steer: moveX }, vehicle.fuel > 0 && vehicle.health > 0);
  }

  update(_dt: number): void {
    const { state, sessions, now } = this.world;
    for (const session of sessions.values()) {
      if (session.state.vehicle !== '' && session.state.status !== 'alive') this.eject(session);
    }
    for (const vehicle of state.vehicles.values()) {
      const driver = driverOf(state.players, vehicle.kind);
      const connected = driver !== null && sessions.get(driver)?.state.connected === true;
      const silent = now - (this.drivenAt.get(vehicle.kind) ?? 0) > SILENCE_MS;
      if (vehicle.speed !== 0 && (!connected || silent)) this.step(vehicle, HANDS_OFF, false);
    }
  }

  private step(vehicle: VehicleState, input: DriveInput, running: boolean): void {
    const others = obstaclesFor(vehicle.kind, this.world.state, vehicle);
    const { motion } = stepVehicle(vehicle.kind, vehicle, input, { running, others });
    vehicle.x = motion.x;
    vehicle.z = motion.z;
    vehicle.yaw = motion.yaw;
    vehicle.speed = motion.speed;
    this.seatRiders(vehicle);
  }

  private seatRiders(vehicle: VehicleState): void {
    for (const { state } of this.world.sessions.values()) {
      if (state.vehicle !== vehicle.kind) continue;
      const { x, y, z } = seatPosition(vehicle.kind, vehicle, state.seat);
      state.x = x;
      state.y = y;
      state.z = z;
    }
  }

  private vehicleOf({ state }: PlayerSession): VehicleState | undefined {
    return state.vehicle === '' ? undefined : this.world.state.vehicles.get(state.vehicle);
  }

  private putOut({ state }: PlayerSession, { x, z }: Point): void {
    state.vehicle = '';
    state.seat = 0;
    state.x = x;
    state.y = floorHeight({ x, z });
    state.z = z;
    state.velocityY = 0;
  }

  /** The free spot beside a vehicle that is nearest to a seat. */
  private findRoom(vehicle: VehicleState, seat: number): Point | null {
    const from = seatPosition(vehicle.kind, vehicle, seat);
    return (
      spotsAround(vehicle.kind, vehicle)
        .sort((a, b) => distanceSquared(a, from) - distanceSquared(b, from))
        .find((spot) => this.isFree(spot, from)) ?? null
    );
  }

  private isFree(spot: Point, from: Point): boolean {
    if (distanceSquared(resolveCircle(spot, PLAYER_RADIUS), spot) > 1e-6) return false;
    if (floorHeight(spot) !== 0 || !isWayClear(from, spot)) return false;
    return VEHICLE_KINDS.every((kind) => {
      const vehicle = this.world.state.vehicles.get(kind);
      return (
        !vehicle ||
        bodyOf(kind, vehicle).every(
          (circle) => distanceSquared(circle, spot) >= (circle.radius + PLAYER_RADIUS) ** 2,
        )
      );
    });
  }
}

/** All the way round a vehicle, just far enough to stand there. */
function spotsAround(kind: VehicleKind, pose: Pose): Point[] {
  const { length, width } = VEHICLES[kind];
  const aside = width / 2 + PLAYER_RADIUS + GAP;
  const ends = length / 2 + PLAYER_RADIUS + GAP;
  const spots: Point[] = [];
  for (let z = -ends; z <= ends; z += ends / 6) spots.push({ x: -aside, z }, { x: aside, z });
  for (const x of [-aside / 2, 0, aside / 2]) spots.push({ x, z: -ends }, { x, z: ends });
  return spots.map((spot) => fromVehicle(pose, spot));
}
