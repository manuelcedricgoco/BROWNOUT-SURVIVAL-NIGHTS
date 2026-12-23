import {
  VEHICLES,
  type Pose,
  type SurvivalState,
  type VehicleKind,
  type VehicleMotion,
} from '@brownout/shared';
import { angleBetween, smoothing, turnTowards } from '../environment/interpolation';
import { Offset } from '../player/Offset';

/**
 * How fast vehicles approach where they should be. They move at their own speed meanwhile, so this only has
 * to make up for differences, such as inputs of a driver that arrive late and then all at once.
 */
const RATE = 4;
/** Without news a vehicle keeps going for this many seconds at most. */
const LONGEST_GUESS = 0.15;
/** Further away than this it has been put somewhere else, in metres. */
const TELEPORT = 6;

interface Followed {
  pose: Pose;
  /** What the server said last, and how long ago. */
  known: VehicleMotion;
  age: number;
  /** How much it turns for every metre. */
  curvature: number;
  predicted: boolean;
  readonly offset: Offset;
}

/**
 * Where vehicles are drawn: the local driver's where it is predicted, the others where they are by now
 * as far as anyone can tell. Riders see from inside, so these have to move evenly.
 */
export class VehiclePoses {
  private readonly followed = new Map<VehicleKind, Followed>();

  get(kind: VehicleKind | ''): Pose | null {
    return (kind !== '' && this.followed.get(kind)?.pose) || null;
  }

  update(
    state: Pick<SurvivalState, 'vehicles'>,
    driving: { readonly kind: VehicleKind; readonly pose: Pose } | null,
    deltaSeconds: number,
  ): void {
    state.vehicles.forEach((vehicle) => {
      const { kind } = vehicle;
      let followed = this.followed.get(kind);
      if (!followed) {
        const known = pickMotion(vehicle);
        const pose = { x: known.x, z: known.z, yaw: known.yaw };
        followed = { pose, known, age: 0, curvature: 0, predicted: false, offset: new Offset() };
        this.followed.set(kind, followed);
      }
      listen(followed, vehicle, kind, deltaSeconds);
      if (driving?.kind === kind) lead(followed, driving.pose, deltaSeconds);
      else follow(followed, deltaSeconds);
    });
  }
}

/** Notices what is new from the server. */
function listen(
  followed: Followed,
  vehicle: VehicleMotion,
  kind: VehicleKind,
  deltaSeconds: number,
): void {
  const { known } = followed;
  followed.age += deltaSeconds;
  const { x, z, yaw, speed } = vehicle;
  if (x === known.x && z === known.z && yaw === known.yaw && speed === known.speed) return;
  const distance = Math.hypot(x - known.x, z - known.z) * Math.sign(speed);
  const sharpest = 1 / VEHICLES[kind].turnRadius;
  followed.curvature =
    Math.abs(distance) < 0.05 || Math.abs(distance) > TELEPORT
      ? 0
      : Math.max(-sharpest, Math.min(sharpest, angleBetween(known.yaw, yaw) / distance));
  followed.known = pickMotion(vehicle);
  followed.age = 0;
}

function lead(followed: Followed, pose: Pose, deltaSeconds: number): void {
  const { offset } = followed;
  offset.fade(deltaSeconds);
  if (!followed.predicted) {
    followed.predicted = true;
    offset.clear();
    offset.absorb({
      x: pose.x - followed.pose.x,
      z: pose.z - followed.pose.z,
      yaw: angleBetween(followed.pose.yaw, pose.yaw),
    });
  }
  followed.pose = { x: pose.x + offset.x, z: pose.z + offset.z, yaw: pose.yaw + offset.yaw };
}

function follow(followed: Followed, deltaSeconds: number): void {
  followed.predicted = false;
  const { known, curvature, age } = followed;
  const target = along(known, curvature, known.speed * Math.min(age, LONGEST_GUESS));
  const moving = age < LONGEST_GUESS ? known.speed * deltaSeconds : 0;
  const pose = along(followed.pose, curvature, moving);
  if (Math.hypot(target.x - pose.x, target.z - pose.z) > TELEPORT) {
    followed.pose = target;
    return;
  }
  const blend = smoothing(RATE, deltaSeconds);
  followed.pose = {
    x: pose.x + (target.x - pose.x) * blend,
    z: pose.z + (target.z - pose.z) * blend,
    yaw: turnTowards(pose.yaw, target.yaw, blend),
  };
}

/** The pose some metres further along a curve. */
function along({ x, z, yaw }: Pose, curvature: number, metres: number): Pose {
  const heading = yaw + (curvature * metres) / 2;
  return {
    x: x + Math.sin(heading) * metres,
    z: z + Math.cos(heading) * metres,
    yaw: yaw + curvature * metres,
  };
}

function pickMotion({ x, z, yaw, speed }: VehicleMotion): VehicleMotion {
  return { x, z, yaw, speed };
}
