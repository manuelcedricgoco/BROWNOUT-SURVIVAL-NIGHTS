import {
  stepMovement,
  TICK_SECONDS,
  type MovementState,
  type PlayerInput,
  type PlayerState,
} from '@brownout/shared';
import type { Controls } from '../controls/Controls';

/** Corrections larger than this are teleports, such as respawning, and are not smoothed. */
const SNAP_DISTANCE = 3;
const CORRECTION_RATE = 10;
const MAX_PENDING = 100;

/**
 * Moves the local player immediately instead of waiting for the server. Each input is simulated
 * here with the same code the server runs, kept until the server acknowledges it, and replayed on
 * top of every authoritative update.
 */
export class LocalPlayer {
  private current: MovementState;
  private previous: MovementState;
  private readonly pending: PlayerInput[] = [];
  private seq: number;
  private accumulator = 0;
  /** What is left of the last correction; fades to zero so corrections are not visible jumps. */
  private errorX = 0;
  private errorY = 0;
  private errorZ = 0;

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
  update(deltaSeconds: number, canMove: boolean): void {
    // After a long pause, such as a hidden tab, do not try to catch up on everything.
    this.accumulator = Math.min(this.accumulator + deltaSeconds, TICK_SECONDS * 5);
    while (this.accumulator >= TICK_SECONDS) {
      this.accumulator -= TICK_SECONDS;
      const input = this.createInput();
      this.send(input);
      this.previous = this.current;
      if (canMove) {
        this.current = stepMovement(this.current, input);
        this.pending.push(input);
        if (this.pending.length > MAX_PENDING) this.pending.shift();
      }
    }
    const fade = Math.exp(-CORRECTION_RATE * deltaSeconds);
    this.errorX *= fade;
    this.errorY *= fade;
    this.errorZ *= fade;
  }

  /** Rebuilds the prediction from the latest authoritative state. */
  reconcile(server: PlayerState): void {
    while (this.pending[0] && this.pending[0].seq <= server.lastInputSeq) this.pending.shift();
    let state = pickMovement(server);
    if (server.status === 'alive') {
      for (const input of this.pending) state = stepMovement(state, input);
    } else {
      this.pending.length = 0;
    }

    const shiftX = state.x - this.current.x;
    const shiftY = state.y - this.current.y;
    const shiftZ = state.z - this.current.z;
    this.previous = {
      ...this.previous,
      x: this.previous.x + shiftX,
      y: this.previous.y + shiftY,
      z: this.previous.z + shiftZ,
    };
    this.current = state;
    if (Math.hypot(shiftX, shiftZ) > SNAP_DISTANCE) {
      this.errorX = 0;
      this.errorY = 0;
      this.errorZ = 0;
    } else {
      this.errorX -= shiftX;
      this.errorY -= shiftY;
      this.errorZ -= shiftZ;
    }
  }

  get stamina(): number {
    return this.current.stamina;
  }

  /** Position to draw this frame, between the last two ticks. */
  get renderPosition(): { x: number; y: number; z: number } {
    const blend = this.accumulator / TICK_SECONDS;
    return {
      x: this.previous.x + (this.current.x - this.previous.x) * blend + this.errorX,
      y: this.previous.y + (this.current.y - this.previous.y) * blend + this.errorY,
      z: this.previous.z + (this.current.z - this.previous.z) * blend + this.errorZ,
    };
  }

  private createInput(): PlayerInput {
    const { controls } = this;
    this.seq += 1;
    return {
      seq: this.seq,
      moveX: controls.moveX,
      moveZ: controls.moveZ,
      yaw: controls.yaw,
      pitch: controls.pitch,
      sprint: controls.sprint,
      jump: controls.takeJump(),
      interact: controls.interact,
    };
  }
}

function pickMovement(state: MovementState): MovementState {
  const { x, y, z, velocityY, stamina, exhausted, weakened, boosted, slowed } = state;
  return { x, y, z, velocityY, stamina, exhausted, weakened, boosted, slowed };
}
