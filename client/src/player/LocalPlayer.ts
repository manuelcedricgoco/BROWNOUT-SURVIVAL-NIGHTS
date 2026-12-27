import {
  isDriver,
  obstaclesOnFoot,
  stepMovement,
  surroundings,
  TICK_SECONDS,
  type MovementState,
  type PlayerInput,
  type PlayerState,
  type Pose,
  type SurvivalState,
  type VehicleKind,
} from '@brownout/shared';
import type { Controls } from '../controls/Controls';
import { LocalDriver } from './LocalDriver';
import { Offset } from './Offset';

const MAX_PENDING = 100;

/**
 * Moves the local player immediately instead of waiting for the server. Each input is simulated
 * here with the same code the server runs, kept until the server acknowledges it, and replayed on
 * top of every authoritative update. While the player drives, the inputs move the vehicle instead.
 */
export class LocalPlayer {
  private current: MovementState;
  private previous: MovementState;
  private readonly pending: PlayerInput[] = [];
  private seq: number;
  private accumulator = 0;
  private readonly offset = new Offset();
  private riding = false;
  private atTheWheel: LocalDriver | null = null;

  constructor(
    server: PlayerState,
    private readonly controls: Controls,
    private readonly send: (input: PlayerInput) => void,
  ) {
    this.current = pickMovement(server);
    this.previous = this.current;
    this.seq = server.lastInputSeq;
  }

  /** Runs as many fixed ticks as fit in the elapsed time. */
  update(deltaSeconds: number, state: SurvivalState, canMove: boolean): void {
    // After a long pause, such as a hidden tab, do not try to catch up on everything.
    this.accumulator = Math.min(this.accumulator + deltaSeconds, TICK_SECONDS * 5);
    while (this.accumulator >= TICK_SECONDS) {
      this.accumulator -= TICK_SECONDS;
      const input = this.createInput();
      this.send(input);
      this.previous = this.current;
      if (canMove) {
        if (this.atTheWheel) this.atTheWheel.step(input, state);
        else if (!this.riding) this.current = walk(this.current, input, state);
        this.pending.push(input);
        if (this.pending.length > MAX_PENDING) this.pending.shift();
      }
    }
    this.offset.fade(deltaSeconds);
    this.atTheWheel?.fade(deltaSeconds);
  }

  /** Rebuilds the prediction from the latest authoritative state. */
  reconcile(state: SurvivalState, server: PlayerState): void {
    while (this.pending[0] && this.pending[0].seq <= server.lastInputSeq) this.pending.shift();
    if (server.status !== 'alive') this.pending.length = 0;

    const wasRiding = this.riding;
    this.riding = server.vehicle !== '';
    this.takeTheWheel(state, server);
    this.atTheWheel?.reconcile(state, this.pending);

    let next = pickMovement(server);
    if (this.riding || wasRiding) {
      // Viewpoint smooths the way from and to a seat.
      if (!this.riding) for (const input of this.pending) next = walk(next, input, state);
      this.current = next;
      this.previous = next;
      this.offset.clear();
      return;
    }
    for (const input of this.pending) next = walk(next, input, state);
    const shift = {
      x: next.x - this.current.x,
      y: next.y - this.current.y,
      z: next.z - this.current.z,
    };
    this.previous = {
      ...this.previous,
      x: this.previous.x + shift.x,
      y: this.previous.y + shift.y,
      z: this.previous.z + shift.z,
    };
    this.current = next;
    this.offset.absorb(shift);
  }

  /** Where the player is after the latest input, unless they ride. */
  get movement(): Readonly<MovementState> {
    return this.current;
  }

  /** The vehicle the player drives. */
  get driver(): LocalDriver | null {
    return this.atTheWheel;
  }

  /** Where to draw the vehicle the player drives this frame. */
  get driving(): { kind: VehicleKind; pose: Pose } | null {
    const { atTheWheel } = this;
    if (!atTheWheel) return null;
    return { kind: atTheWheel.kind, pose: atTheWheel.poseAt(this.accumulator / TICK_SECONDS) };
  }

  /** Position to draw this frame, between the last two ticks. */
  get renderPosition(): { x: number; y: number; z: number } {
    const blend = this.accumulator / TICK_SECONDS;
    return {
      x: this.previous.x + (this.current.x - this.previous.x) * blend + this.offset.x,
      y: this.previous.y + (this.current.y - this.previous.y) * blend + this.offset.y,
      z: this.previous.z + (this.current.z - this.previous.z) * blend + this.offset.z,
    };
  }

  private takeTheWheel({ vehicles }: SurvivalState, server: PlayerState): void {
    const vehicle = server.vehicle === '' ? undefined : vehicles.get(server.vehicle);
    if (!vehicle || !isDriver(server)) this.atTheWheel = null;
    else if (this.atTheWheel?.kind !== vehicle.kind) {
      this.atTheWheel = new LocalDriver(vehicle.kind, vehicle);
    }
  }

  private createInput(): PlayerInput {
    const { controls } = this;
    const { interact, target } = controls;
    this.seq += 1;
    return {
      seq: this.seq,
      moveX: controls.moveX,
      moveZ: controls.moveZ,
      yaw: controls.yaw,
      pitch: controls.pitch,
      sprint: controls.sprint,
      jump: controls.takeJump(),
      interact: interact || target !== null,
      // A finger on the button itself means whatever matters most.
      ...(target && !interact && { target }),
    };
  }
}

function walk(from: MovementState, input: PlayerInput, state: SurvivalState): MovementState {
  const around = surroundings(state);
  return stepMovement(from, input, obstaclesOnFoot(state, from), around);
}

function pickMovement(state: MovementState): MovementState {
  const { x, y, z, velocityY, stamina, exhausted, weakened, boosted, slowed } = state;
  const { climbing, gripping } = state;
  return {
    ...{ x, y, z, velocityY, stamina, exhausted, weakened, boosted, slowed },
    ...{ climbing, gripping },
  };
}
