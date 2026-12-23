import {
  bodyOf,
  countOf,
  CRASHING,
  distanceSquared,
  driverOf,
  EXIT_SPEED,
  isDriver,
  FUEL_SECONDS_PER_CAN,
  floorHeight,
  freeSeat,
  fromVehicle,
  isWayClear,
  MEND_HEALTH,
  NOISE,
  obstaclesFor,
  PLAYER_RADIUS,
  pushOut,
  resolveCircle,
  seatPosition,
  STARTING_FUEL,
  stepVehicle,
  TANK_SECONDS,
  WORK_SECONDS,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type DriveInput,
  type Obstacle,
  type PlayerInput,
  type PlayerState,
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
/** Burnt fuel is sent to clients in portions of this many seconds. */
const FUEL_PORTION = 0.25;
/** Slower than this counts as standing. */
const STANDING = 0.5;
/** A can is kept when the tank has room for less than this many seconds. */
const LEAST_ROOM = 5;
/** No part of a vehicle is further from its middle than this, with a zombie beside it. */
const AROUND = 4;
const HANDS_OFF: DriveInput = { throttle: 0, steer: 0 };

/** A vehicle in the way of a zombie. */
export class Blockage {
  constructor(
    readonly kind: VehicleKind,
    readonly pose: Pose,
    readonly body: readonly Obstacle[],
  ) {}

  /** Which way to go to get past it: along its side, towards the end that is the shorter way. */
  wayRound(from: Point, to: Point, radius: number): Point {
    const { sin, cos } = { sin: Math.sin(this.pose.yaw), cos: Math.cos(this.pose.yaw) };
    const reach = VEHICLES[this.kind].length / 2 + radius + GAP;
    const past = (end: number): number => {
      const corner = { x: this.pose.x + sin * reach * end, z: this.pose.z + cos * reach * end };
      return Math.sqrt(distanceSquared(from, corner)) + Math.sqrt(distanceSquared(corner, to));
    };
    const end = past(1) <= past(-1) ? 1 : -1;
    return { x: sin * end, z: cos * end };
  }
}

/** The four vehicles: who sits where, and everything that happens to them. */
export class VehicleSystem {
  /** When each was last driven, in simulation time. */
  private readonly drivenAt = new Map<VehicleKind, number>();
  /** Seconds of fuel burnt that the replicated state does not show yet. */
  private readonly burnt = new Map<VehicleKind, number>();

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
    this.step(vehicle, { throttle: moveZ, steer: moveX }, isWorking(vehicle));
  }

  /** Hits by the dead, walls and whatever was rammed. At zero everyone falls out. */
  damage(kind: VehicleKind, amount: number): void {
    const vehicle = this.world.state.vehicles.get(kind);
    if (!vehicle || vehicle.health <= 0) return;
    vehicle.health = Math.max(0, vehicle.health - amount);
    if (vehicle.health > 0) return;
    for (const session of this.world.sessions.values()) {
      if (session.state.vehicle === kind) this.eject(session);
    }
  }

  mend(session: PlayerSession, kind: VehicleKind): void {
    const vehicle = this.world.state.vehicles.get(kind);
    if (!vehicle || removeItem(session.state, 'scrap', 1) < 1) return;
    vehicle.health = Math.min(VEHICLES[kind].health, vehicle.health + MEND_HEALTH);
  }

  /** The driver starts to empty a can into the tank. */
  pour(session: PlayerSession): void {
    if (session.pouringUntil !== null || !this.canPour(session)) return;
    session.pouringUntil = this.world.now + WORK_SECONDS.pour * 1000;
  }

  /** From 0 to 1, for the same bar as other work. */
  pourProgress({ pouringUntil }: PlayerSession): number {
    if (pouringUntil === null) return 0;
    return Math.max(0, 1 - (pouringUntil - this.world.now) / (WORK_SECONDS.pour * 1000));
  }

  /** The vehicle that takes the hits meant for a player, if any. */
  shelterOf({ vehicle }: Pick<PlayerState, 'vehicle'>): VehicleKind | null {
    if (vehicle === '' || !VEHICLES[vehicle].protects) return null;
    return (this.world.state.vehicles.get(vehicle)?.health ?? 0) > 0 ? vehicle : null;
  }

  /** Whether a player's light runs on an engine instead of batteries. */
  powers(player: Pick<PlayerState, 'vehicle' | 'seat'>): boolean {
    if (player.vehicle === '' || !isDriver(player)) return false;
    return isWorking(this.world.state.vehicles.get(player.vehicle));
  }

  /** Whether someone is so close to a rider's vehicle that they could touch it. */
  isRiderNear({ vehicle }: Pick<PlayerState, 'vehicle'>, at: Point, reach: number): boolean {
    const pose = vehicle === '' ? undefined : this.world.state.vehicles.get(vehicle);
    if (!pose || distanceSquared(pose, at) > AROUND ** 2) return false;
    return bodyOf(pose.kind, pose).some((circle) => isTouching(circle, at, reach));
  }

  /** What a zombie of this size would stand in at a point. They climb over wrecks. */
  at(point: Point, radius: number): Blockage | null {
    for (const vehicle of this.world.state.vehicles.values()) {
      if (vehicle.health <= 0 || distanceSquared(vehicle, point) > AROUND ** 2) continue;
      const body = bodyOf(vehicle.kind, vehicle);
      if (!body.some((circle) => isTouching(circle, point, radius))) continue;
      const { x, z, yaw } = vehicle;
      return new Blockage(vehicle.kind, { x, z, yaw }, body);
    }
    return null;
  }

  /** Moves a zombie out of the vehicle it would stand in. */
  pushOut(point: Point, radius: number): Point {
    const blockage = this.at(point, radius);
    if (!blockage) return point;
    return pushOut(pushOut(point, radius, blockage.body), radius, blockage.body);
  }

  update(dt: number): void {
    const { state, sessions, now } = this.world;
    for (const session of sessions.values()) {
      if (session.state.vehicle !== '' && session.state.status !== 'alive') this.eject(session);
      this.updatePouring(session);
    }
    for (const vehicle of state.vehicles.values()) {
      const driver = driverOf(state.players, vehicle.kind);
      const connected = driver !== null && sessions.get(driver)?.state.connected === true;
      const silent = now - (this.drivenAt.get(vehicle.kind) ?? 0) > SILENCE_MS;
      if (vehicle.speed !== 0 && (!connected || silent)) this.step(vehicle, HANDS_OFF, false);
      if (connected && isWorking(vehicle)) this.runEngine(vehicle, dt);
    }
  }

  private runEngine(vehicle: VehicleState, dt: number): void {
    const burnt = (this.burnt.get(vehicle.kind) ?? 0) + dt;
    if (burnt >= FUEL_PORTION) vehicle.fuel = Math.max(0, vehicle.fuel - burnt);
    this.burnt.set(vehicle.kind, burnt >= FUEL_PORTION ? 0 : burnt);
    const { noise } = VEHICLES[vehicle.kind];
    this.world.makeNoise(vehicle, Math.abs(vehicle.speed) > STANDING ? noise : noise / 2);
  }

  private updatePouring(session: PlayerSession): void {
    if (session.pouringUntil === null) return;
    const vehicle = this.vehicleOf(session);
    const stopped = !vehicle || session.state.status !== 'alive' || !this.canPour(session);
    if (!stopped && this.world.now < session.pouringUntil) return;
    session.pouringUntil = null;
    if (stopped) return;
    if (removeItem(session.state, 'fuel', 1) < 1) {
      const left = (vehicle.trunk.get('fuel') ?? 0) - 1;
      if (left > 0) vehicle.trunk.set('fuel', left);
      else vehicle.trunk.delete('fuel');
    }
    vehicle.fuel = Math.min(TANK_SECONDS, vehicle.fuel + FUEL_SECONDS_PER_CAN);
    this.world.makeNoise(vehicle, NOISE.work);
  }

  /** Not in the dark, or a team could drive in circles until morning. */
  private canPour(session: PlayerSession): boolean {
    const vehicle = this.vehicleOf(session);
    if (!vehicle || !isDriver(session.state) || !this.world.isPlaying) return false;
    return (
      this.world.state.phase !== 'night' &&
      Math.abs(vehicle.speed) < STANDING &&
      vehicle.fuel <= TANK_SECONDS - LEAST_ROOM &&
      (countOf(session.state, 'fuel') > 0 || (vehicle.trunk.get('fuel') ?? 0) > 0)
    );
  }

  private step(vehicle: VehicleState, input: DriveInput, running: boolean): void {
    const others = obstaclesFor(vehicle.kind, this.world.state, vehicle);
    const { motion, impact } = stepVehicle(vehicle.kind, vehicle, input, { running, others });
    vehicle.x = motion.x;
    vehicle.z = motion.z;
    vehicle.yaw = motion.yaw;
    vehicle.speed = motion.speed;
    this.seatRiders(vehicle);
    if (impact > CRASHING.from) {
      this.damage(vehicle.kind, (impact - CRASHING.from) * CRASHING.damage);
    }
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

function isWorking(vehicle: VehicleState | undefined): boolean {
  return vehicle !== undefined && vehicle.fuel > 0 && vehicle.health > 0;
}

function isTouching(circle: Obstacle, at: Point, reach: number): boolean {
  return distanceSquared(circle, at) < (circle.radius + reach) ** 2;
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
