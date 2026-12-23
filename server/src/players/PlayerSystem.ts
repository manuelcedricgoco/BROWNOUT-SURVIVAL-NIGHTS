import {
  MAX_BATTERY,
  MAX_STAMINA,
  isDriver,
  NOISE,
  obstaclesOnFoot,
  PLAYER_MAX_HEALTH,
  PLAYER_SPAWNS,
  RESPAWN_NEEDS,
  stepMovement,
  type PlayerInput,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import type { PlayerSession } from './PlayerSession.js';

const MAX_QUEUED_INPUTS = 12;
/** Lets a player catch up after a network hiccup without ever outrunning real time. */
const MAX_INPUT_BUDGET = 6;

export class PlayerSystem {
  constructor(
    private readonly world: World,
    private readonly vehicles: VehicleSystem,
  ) {}

  queueInput(session: PlayerSession, input: PlayerInput): void {
    if (input.seq <= session.receivedSeq) return;
    session.receivedSeq = input.seq;
    session.inputs.push(input);
    if (session.inputs.length > MAX_QUEUED_INPUTS) session.inputs.shift();
  }

  update(): void {
    for (const session of this.world.sessions.values()) {
      session.inputBudget = Math.min(session.inputBudget + 1, MAX_INPUT_BUDGET);
      while (session.inputBudget >= 1) {
        const input = session.inputs.shift();
        if (!input) break;
        session.inputBudget -= 1;
        this.applyInput(session, input);
      }
    }
  }

  spawn(session: PlayerSession): void {
    const index = [...this.world.sessions.keys()].indexOf(session.sessionId);
    const point = PLAYER_SPAWNS[Math.max(0, index) % PLAYER_SPAWNS.length];
    if (!point) throw new Error('PLAYER_SPAWNS is empty');
    const { state } = session;
    state.x = point.x;
    state.y = 0;
    state.z = point.z;
    state.velocityY = 0;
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

  /** Clears held input so a disconnected player does not keep walking or interacting. */
  release(session: PlayerSession): void {
    session.inputs.length = 0;
    // A reloaded page continues from the last acknowledged input, not the last received one.
    session.receivedSeq = session.state.lastInputSeq;
    session.interacting = false;
    session.pressed = false;
  }

  private applyInput(session: PlayerSession, input: PlayerInput): void {
    const { state } = session;
    // Acknowledge even when the player cannot move, or the client would replay it forever.
    state.lastInputSeq = input.seq;
    const interacting = input.interact && state.status === 'alive';
    session.pressed = interacting && (session.pressed || !session.interacting);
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

    const next = stepMovement(state, input, obstaclesOnFoot(this.world.state, state));
    if (next.x !== state.x || next.z !== state.z) {
      const sprinting = next.stamina < state.stamina && input.sprint;
      this.world.makeNoise(next, sprinting ? NOISE.sprint : NOISE.walk);
    }
    state.x = next.x;
    state.y = next.y;
    state.z = next.z;
    state.velocityY = next.velocityY;
    state.stamina = next.stamina;
    state.exhausted = next.exhausted;
  }
}
