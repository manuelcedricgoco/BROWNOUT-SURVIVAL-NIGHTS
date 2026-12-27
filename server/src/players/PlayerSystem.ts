import {
  MAX_BATTERY,
  MAX_STAMINA,
  heartOf,
  isBlinding,
  isDriver,
  NOISE,
  obstaclesOnFoot,
  PLAYER_MAX_HEALTH,
  RESPAWN_NEEDS,
  stepMovement,
  TAP_SECONDS,
  TICK_SECONDS,
  type MovementInput,
  type MovementState,
  type PlayerInput,
  type PlayerState,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import type { PlayerSession } from './PlayerSession.js';

const MAX_QUEUED_INPUTS = 12;
/** Lets a player catch up after a network hiccup without ever outrunning real time. */
const MAX_INPUT_BUDGET = 6;
const STILL = { moveX: 0, moveZ: 0, sprint: false, jump: false } as const;

function canMove({ status, connected }: PlayerState): boolean {
  return status === 'alive' && connected;
}

export class PlayerSystem {
  constructor(
    private readonly world: World,
    private readonly vehicles: VehicleSystem,
    private readonly survival: SurvivalSystem,
  ) {}

  queueInput(session: PlayerSession, input: PlayerInput): void {
    if (input.seq <= session.receivedSeq) return;
    session.receivedSeq = input.seq;
    session.inputs.push(input);
    if (session.inputs.length > MAX_QUEUED_INPUTS) session.inputs.shift();
  }

  update(): void {
    for (const session of this.world.sessions.values()) {
      if (this.world.now >= session.quietAt) session.state.noise = 0;
      session.inputBudget = Math.min(session.inputBudget + 1, MAX_INPUT_BUDGET);
      while (session.inputBudget >= 1) {
        const input = session.inputs.shift();
        if (!input) break;
        session.inputBudget -= 1;
        this.applyInput(session, input);
      }
      if (!canMove(session.state)) this.comeDown(session);
    }
  }

  spawn(session: PlayerSession): void {
    const index = [...this.world.sessions.keys()].indexOf(session.sessionId);
    const { playerSpawns } = heartOf(this.world.state.town);
    const point = playerSpawns[Math.max(0, index) % playerSpawns.length];
    if (!point) throw new Error('No place to appear in the safehouse');
    const { state } = session;
    state.x = point.x;
    state.y = 0;
    state.z = point.z;
    state.velocityY = 0;
    state.climbing = false;
    state.gripping = false;
    session.peak = 0;
    state.vehicle = '';
    state.seat = 0;
    state.status = 'alive';
    state.health = PLAYER_MAX_HEALTH;
    state.stamina = MAX_STAMINA;
    state.exhausted = false;
    state.hunger = Math.max(state.hunger, RESPAWN_NEEDS);
    state.thirst = Math.max(state.thirst, RESPAWN_NEEDS);
    state.weakened = false;
    state.battery = Math.max(state.battery, MAX_BATTERY / 2);
    state.bleedout = 0;
    state.reviveProgress = 0;
    state.infected = false;
    state.bandaged = false;
    state.boosted = false;
    state.slowed = false;
    session.bandageSeconds = 0;
    session.boostSeconds = 0;
    session.slowSeconds = 0;
  }

  /** Continues at the same spot, for a player whose connection was replaced by a newer one. */
  moveTo(session: PlayerSession, { x, y, z, yaw, pitch }: PlayerState): void {
    const { state } = session;
    state.x = x;
    state.y = y;
    state.z = z;
    state.yaw = yaw;
    state.pitch = pitch;
    session.peak = y;
  }

  /** Puts a player who left back as they were, so rejoining cannot heal, cure, revive or restock. */
  resume(session: PlayerSession, previous: PlayerSession): void {
    const { state } = session;
    const before = previous.state;
    session.tally = previous.tally;
    state.status = before.status === 'alive' ? 'alive' : 'dead';
    state.health = before.health;
    state.battery = before.battery;
    state.hunger = before.hunger;
    state.thirst = before.thirst;
    state.infected = before.infected;
    session.bandageSeconds = previous.bandageSeconds;
    session.boostSeconds = previous.boostSeconds;
    state.activeSlot = before.activeSlot;
    state.backpack = before.backpack;
    state.vest = before.vest;
    state.clothing = before.clothing;
    state.kills = before.kills;
    state.slots.forEach((slot, index) => {
      const { kind = '', quantity = 0, loaded = 0 } = before.slots[index] ?? {};
      slot.kind = kind;
      slot.quantity = quantity;
      slot.loaded = loaded;
    });
  }

  /** Clears held input so a disconnected player does not keep walking, interacting or making noise. */
  release(session: PlayerSession): void {
    session.inputs.length = 0;
    // A reloaded page continues from the last acknowledged input, not the last received one.
    session.receivedSeq = session.state.lastInputSeq;
    session.interacting = false;
    session.pressed = false;
    session.tapped = false;
    session.target = undefined;
    session.honking = false;
    session.voice = 'quiet';
  }

  private applyInput(session: PlayerSession, input: PlayerInput): void {
    const { state } = session;
    // Acknowledge even when the player cannot move, or the client would replay it forever.
    state.lastInputSeq = input.seq;
    const interacting = input.interact && state.status === 'alive';
    session.pressed = interacting && (session.pressed || !session.interacting);
    if (interacting) {
      session.target = input.target;
      session.heldSeconds = (session.interacting ? session.heldSeconds : 0) + TICK_SECONDS;
    } else if (session.interacting && session.heldSeconds < TAP_SECONDS) session.tapped = true;
    session.interacting = interacting;
    if (state.status === 'dead') return;

    state.yaw = input.yaw;
    state.pitch = input.pitch;
    if (state.status !== 'alive') return;

    if (state.vehicle !== '') {
      if (input.jump) this.vehicles.slideOver(session);
      if (isDriver(state)) this.vehicles.drive(session, input);
      return;
    }

    const next = this.step(session, input);
    if (next.x !== state.x || next.z !== state.z) {
      const sprinting = next.stamina < state.stamina && input.sprint;
      if (sprinting) this.world.makeNoise(next, NOISE.sprint, session);
      else if (!isBlinding(this.world.state.phase, next)) {
        this.world.makeNoise(next, NOISE.walk, session);
      }
    }
    this.move(session, next);
    state.stamina = next.stamina;
    state.exhausted = next.exhausted;
  }

  private step({ state }: PlayerSession, input: MovementInput): MovementState {
    const obstacles = obstaclesOnFoot(this.world.state, state);
    return stepMovement(state, input, obstacles, this.world.surroundings);
  }

  /** Whoever went down or lost their connection lets go, and falls if there is nothing under them. */
  private comeDown(session: PlayerSession): void {
    const { state } = session;
    if (state.vehicle !== '') return;
    state.climbing = false;
    state.gripping = false;
    const next = this.step(session, { ...STILL, yaw: state.yaw });
    if (next.y !== state.y || next.velocityY !== state.velocityY) this.move(session, next);
  }

  private move(session: PlayerSession, next: MovementState): void {
    const { state } = session;
    state.x = next.x;
    state.y = next.y;
    state.z = next.z;
    state.velocityY = next.velocityY;
    state.climbing = next.climbing;
    state.gripping = next.gripping;
    session.peak = Math.max(session.peak, next.y);
    if (next.velocityY !== 0) return;
    // Standing somewhere, or holding on.
    const height = session.peak - next.y;
    session.peak = next.y;
    if (!next.climbing && this.world.isPlaying) this.survival.land(session, height);
  }
}
