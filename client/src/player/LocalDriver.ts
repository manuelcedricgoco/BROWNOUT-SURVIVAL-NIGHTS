import {
  obstaclesFor,
  stepVehicle,
  type PlayerInput,
  type Pose,
  type SurvivalState,
  type VehicleKind,
  type VehicleMotion,
} from '@brownout/shared';
import { angleBetween, turnTowards } from '../environment/interpolation';
import { Offset } from './Offset';

/**
 * Moves the vehicle of the local player at once instead of waiting for the server, the same way as
 * LocalPlayer does for walking.
 */
export class LocalDriver {
  private current: VehicleMotion;
  private previous: VehicleMotion;
  private readonly offset = new Offset();

  constructor(
    readonly kind: VehicleKind,
    vehicle: VehicleMotion,
  ) {
    this.current = pickMotion(vehicle);
    this.previous = this.current;
  }

  /** Where the vehicle is after the latest input. */
  get motion(): VehicleMotion {
    return this.current;
  }

  /** One tick for one input. */
  step(input: PlayerInput, state: SurvivalState): void {
    this.previous = this.current;
    this.current = this.advance(this.current, input, state);
  }

  /** Rebuilds the prediction from the latest authoritative state. */
  reconcile(state: SurvivalState, pending: readonly PlayerInput[]): void {
    const vehicle = state.vehicles.get(this.kind);
    if (!vehicle) return;
    let motion = pickMotion(vehicle);
    for (const input of pending) motion = this.advance(motion, input, state);

    const { current, previous } = this;
    const shift = {
      x: motion.x - current.x,
      z: motion.z - current.z,
      yaw: angleBetween(current.yaw, motion.yaw),
    };
    this.previous = {
      x: previous.x + shift.x,
      z: previous.z + shift.z,
      yaw: previous.yaw + shift.yaw,
      speed: previous.speed,
    };
    this.current = motion;
    this.offset.absorb(shift);
  }

  fade(deltaSeconds: number): void {
    this.offset.fade(deltaSeconds);
  }

  /** Where to draw the vehicle, between the last two ticks. */
  poseAt(blend: number): Pose {
    const { current, previous, offset } = this;
    return {
      x: previous.x + (current.x - previous.x) * blend + offset.x,
      z: previous.z + (current.z - previous.z) * blend + offset.z,
      yaw: turnTowards(previous.yaw, current.yaw, blend) + offset.yaw,
    };
  }

  private advance(motion: VehicleMotion, input: PlayerInput, state: SurvivalState): VehicleMotion {
    const { fuel = 0, health = 0 } = state.vehicles.get(this.kind) ?? {};
    return stepVehicle(
      this.kind,
      motion,
      { throttle: input.moveZ, steer: input.moveX },
      { running: fuel > 0 && health > 0, others: obstaclesFor(this.kind, state, motion) },
    ).motion;
  }
}

function pickMotion({ x, z, yaw, speed }: VehicleMotion): VehicleMotion {
  return { x, z, yaw, speed };
}
