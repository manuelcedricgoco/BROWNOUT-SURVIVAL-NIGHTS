import { expect } from 'vitest';
import {
  fromVehicle,
  seatPosition,
  TICK_RATE,
  VEHICLES,
  type PlayerInput,
  type VehicleKind,
  type VehicleMotion,
  type VehicleState,
} from '@brownout/shared';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';

/** A match with vehicles, for the tests about them. Every test file has its own. */
export let simulation: Simulation;
export let ana: PlayerSession;
export let ben: PlayerSession;

export function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export function join(target: Simulation, id: string): PlayerSession {
  return target.addPlayer({ sessionId: id, uid: `uid-${id}`, displayName: `Player ${id}` });
}

/** Two players on the first day, with nothing lying around. */
export function newMatch(): void {
  simulation = new Simulation({ random: seeded(7) });
  ana = join(simulation, 'a');
  ben = join(simulation, 'b');
  simulation.director.start(1);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
}

export const vehicle = (kind: VehicleKind): VehicleState =>
  simulation.world.state.vehicles.get(kind)!;

export function send(session: PlayerSession, input: Partial<PlayerInput> = {}): void {
  simulation.players.queueInput(session, {
    seq: session.receivedSeq + 1,
    moveX: 0,
    moveZ: 0,
    yaw: session.state.yaw,
    pitch: 0,
    sprint: false,
    jump: false,
    interact: false,
    ...input,
  });
}

/** Runs the game while these players hold these controls. */
export function play(
  seconds: number,
  ...controls: readonly (readonly [PlayerSession, Partial<PlayerInput>])[]
): void {
  for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) {
    for (const [session, input] of controls) send(session, input);
    simulation.step();
  }
}

/** Presses the interact button once. */
export function press(...sessions: PlayerSession[]): void {
  for (const session of sessions) send(session, { interact: true });
  simulation.step();
  for (const session of sessions) send(session);
  simulation.step();
}

export function standAt(
  session: PlayerSession,
  kind: VehicleKind,
  where: 'side' | 'back' | 'front' = 'side',
): void {
  const { length, width } = VEHICLES[kind];
  const at = {
    side: { x: -width / 2 - 0.8, z: 0 },
    back: { x: 0, z: -length / 2 - 0.8 },
    front: { x: 0, z: length / 2 + 0.8 },
  }[where];
  Object.assign(session.state, fromVehicle(vehicle(kind), at));
}

/** Puts a vehicle somewhere else, with everyone in it. */
export function park(kind: VehicleKind, pose: Partial<VehicleMotion>): void {
  Object.assign(vehicle(kind), pose);
  for (const { state } of simulation.world.sessions.values()) {
    if (state.vehicle === kind) {
      Object.assign(state, seatPosition(kind, vehicle(kind), state.seat));
    }
  }
}

export function board(kind: VehicleKind, ...sessions: PlayerSession[]): void {
  vehicle(kind).locked = false;
  for (const session of sessions) {
    standAt(session, kind);
    press(session);
    expect(session.state.vehicle).toBe(kind);
  }
}
