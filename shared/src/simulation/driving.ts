import { RAMP } from '../constants/bunker.js';
import { TICK_SECONDS } from '../constants/game.js';
import { BUILDINGS } from '../constants/places.js';
import { REVERSE_SPEED, VEHICLES, type VehicleKind } from '../constants/vehicles.js';
import { HEARTS } from '../constants/heart.js';
import { PLAN_BUILDINGS, ROADS, type Point, type Structure } from '../constants/world.js';
import { pushOut, resolveCircle, type Obstacle, type Vec3 } from './collision.js';
import { StructureSet, TOWN } from './StructureSet.js';

export interface Pose extends Point {
  readonly yaw: number;
}

/** Everything the movement of a vehicle depends on. The server replicates it so drivers can predict. */
export interface VehicleMotion extends Pose {
  /** Negative while going backwards. */
  readonly speed: number;
}

export interface DriveInput {
  /** 1 is full speed ahead, -1 brakes and then goes backwards. */
  readonly throttle: number;
  /** 1 is right. */
  readonly steer: number;
}

const BRAKING = 14;
/** Slowing down without any throttle. */
const COASTING = 4;
/** Slowing down after leaving the road too fast. */
const DRAG = 9;
/** Sideways grip: how much curves open up with speed. */
const GRIP = 11;
/** Smaller than any body, so nothing is jumped over. */
const LONGEST_STEP = 0.3;
/** What rounding leaves of a contact, in metres. */
const TOUCHING = 1e-4;

const solid = (
  { x, z, width, depth }: Point & Pick<Structure, 'width' | 'depth'>,
  height: number,
): Structure => ({ kind: 'buildingWall', x, z, width, depth, height });

/** The town as it is for a vehicle: people can enter buildings and the bunker, vehicles cannot. */
export const DRIVABLE = TOWN.with([
  ...[
    ...BUILDINGS,
    ...PLAN_BUILDINGS,
    ...Object.values(HEARTS).map(({ safehouse }) => safehouse),
  ].map((building) => solid(building, building.height)),
  solid(
    {
      x: (RAMP.fromX + RAMP.toX) / 2,
      z: RAMP.z,
      width: RAMP.fromX - RAMP.toX,
      depth: RAMP.width + 0.8,
    },
    1,
  ),
]);

const PAVED = new StructureSet(
  [...Object.values(HEARTS).map(({ plaza }) => plaza), ...ROADS].map((road) => solid(road, 0)),
);

export function isPaved({ x, z }: Point): boolean {
  return PAVED.at(x, z).some(
    (road) => Math.abs(x - road.x) <= road.width / 2 && Math.abs(z - road.z) <= road.depth / 2,
  );
}

/** Where the circles of a body are along its length, as a share of the furthest one. */
const PLACES_ALONG = [1, 0, -1] as const;

/** The shape of a vehicle: circles as wide as it is, from its front to its back. */
export function bodyOf(kind: VehicleKind, { x, z, yaw }: Pose): Obstacle[] {
  const { length, width } = VEHICLES[kind];
  const radius = width / 2;
  const ends = length / 2 - radius;
  return PLACES_ALONG.map((place) => ({
    x: x + Math.sin(yaw) * ends * place,
    z: z + Math.cos(yaw) * ends * place,
    radius,
  }));
}

/** A point given from the middle of a vehicle, x to its right and z to its front. */
export function fromVehicle({ x, z, yaw }: Pose, at: Point): Point {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return { x: x + at.x * cos + at.z * sin, z: z + at.z * cos - at.x * sin };
}

/** The other way round. */
export function toVehicle({ x, z, yaw }: Pose, point: Point): Point {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const [dx, dz] = [point.x - x, point.z - z];
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

export function seatPosition(kind: VehicleKind, pose: Pose, seat: number): Vec3 {
  const place = VEHICLES[kind].seats[seat] ?? { x: 0, y: 0, z: 0 };
  return { ...fromVehicle(pose, place), y: place.y };
}

/** Moves a vehicle out of what it overlaps, or returns null when there is no room for it. */
function settle(kind: VehicleKind, pose: Pose, others: readonly Obstacle[]): Pose | null {
  let { x, z } = pose;
  // Drivers predict many of these at once, so this creates few objects.
  const { length, width } = VEHICLES[kind];
  const radius = width / 2;
  const alongX = Math.sin(pose.yaw) * (length / 2 - radius);
  const alongZ = Math.cos(pose.yaw) * (length / 2 - radius);
  for (let pass = 0; pass < 5; pass += 1) {
    let moved = 0;
    for (const place of PLACES_ALONG) {
      const circle = { x: x + alongX * place, z: z + alongZ * place };
      let free: Point = resolveCircle(circle, radius, DRIVABLE);
      if (others.length > 0) free = pushOut(free, radius, others);
      const [dx, dz] = [free.x - circle.x, free.z - circle.z];
      x += dx;
      z += dz;
      moved = Math.max(moved, Math.abs(dx), Math.abs(dz));
    }
    if (moved <= TOUCHING) return { x, z, yaw: pose.yaw };
  }
  return null;
}

/** How the speed changes in one tick, before anything is hit. */
function accelerate(
  kind: VehicleKind,
  motion: VehicleMotion,
  throttle: number,
  running: boolean,
): number {
  const { topSpeed, offRoad, acceleration } = VEHICLES[kind];
  const { speed } = motion;
  const approach = (target: number, rate: number): number => {
    const change = rate * TICK_SECONDS;
    return speed < target ? Math.min(target, speed + change) : Math.max(target, speed - change);
  };
  if (throttle * speed < 0) return approach(0, BRAKING);
  if (!running || throttle === 0) return approach(0, COASTING);
  if (throttle < 0) return approach(REVERSE_SPEED * throttle, acceleration);
  const target = topSpeed * (isPaved(motion) ? 1 : offRoad) * throttle;
  return approach(target, speed < target ? acceleration : DRAG);
}

/**
 * Advances a vehicle by exactly one tick. Like stepMovement it runs on the driver's device and on the
 * server, so it must stay deterministic: no clocks, no randomness. `impact` is the speed lost against
 * something solid. `running` is false without a driver or fuel.
 */
export function stepVehicle(
  kind: VehicleKind,
  motion: VehicleMotion,
  input: DriveInput,
  { running, others }: { readonly running: boolean; readonly others: readonly Obstacle[] },
): { motion: VehicleMotion; impact: number } {
  // A stick pushed diagonally should still give full speed.
  const throttle = Math.max(-1, Math.min(1, input.throttle * 1.4));
  const steer = Math.max(-1, Math.min(1, input.steer * 1.2));
  const speed = accelerate(kind, motion, throttle, running);
  const length = Math.abs(speed) * TICK_SECONDS;
  if (length < 1e-6) return { motion: { ...pick(motion), speed: 0 }, impact: 0 };

  const { turnRadius } = VEHICLES[kind];
  const curvature = steer * Math.min(1 / turnRadius, GRIP / (speed * speed));
  const steps = Math.ceil(length / LONGEST_STEP);
  const stride = (speed * TICK_SECONDS) / steps;
  let pose = pick(motion);
  /** The part of the speed that is not directed into what was hit. */
  let kept = 1;
  for (let step = 0; step < steps; step += 1) {
    const yaw = pose.yaw + curvature * stride;
    const heading = (pose.yaw + yaw) / 2;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const to = { x: pose.x + sin * stride, z: pose.z + cos * stride };
    // When turning is what does not fit, it may still go straight on.
    const next =
      settle(kind, { ...to, yaw }, others) ?? settle(kind, { ...to, yaw: pose.yaw }, others);
    if (!next) {
      kept = 0;
      break;
    }
    const [pushX, pushZ] = [next.x - to.x, next.z - to.z];
    const push = Math.hypot(pushX, pushZ);
    const against = push > TOUCHING ? (pushX * sin + pushZ * cos) / push : 0;
    kept = Math.min(kept, 1 - against * against);
    pose = next;
  }
  const after = speed * kept;
  const yaw = Math.atan2(Math.sin(pose.yaw), Math.cos(pose.yaw));
  return { motion: { x: pose.x, z: pose.z, yaw, speed: after }, impact: Math.abs(speed - after) };
}

function pick({ x, z, yaw }: Pose): Pose {
  return { x, z, yaw };
}
