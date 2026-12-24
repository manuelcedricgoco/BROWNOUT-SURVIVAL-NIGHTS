import { expect } from 'vitest';
import {
  CONTAINERS,
  fromVehicle,
  ITEM_SPAWNS,
  OPENINGS,
  OpeningState,
  REGIONS,
  seatPosition,
  TICK_RATE,
  VEHICLES,
  type ItemKind,
  type NightDefinition,
  type PlayerInput,
  type Point,
  type RegionId,
  type VehicleKind,
  type VehicleMotion,
  type VehicleState,
} from '@brownout/shared';
import { planSupplies, type Supply } from '../src/inventory/supplies.js';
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

/** Nails so many planks over a door or window. */
export function boardUp({ openings }: Simulation, id: string, planks = 3): void {
  for (let plank = 0; plank < planks; plank += 1) openings.addPlank(id);
}

/** Opens every door on the island, for tests that walk through them as if they were not there. */
export function openEverything({ world }: Simulation): void {
  for (const { id, health } of OPENINGS.values()) {
    world.state.openings.set(id, new OpeningState({ open: true, health, boards: 0 }));
  }
}

export interface Find extends Point {
  readonly kind: ItemKind;
  readonly quantity: number;
  readonly region: RegionId;
}

const spotKey = ({ x, z }: Point): string => `${x.toFixed(2)} ${z.toFixed(2)}`;
const REGION_AT = new Map(ITEM_SPAWNS.map((spot) => [spotKey(spot), spot.region]));

/** Everything there is to find, on the ground and in every container. Takes it all away. */
export function takeStock({ containers, world }: Simulation): Find[] {
  const { state } = world;
  const finds: Find[] = [];
  for (const { kind, quantity, x, z } of state.items.values()) {
    const region = REGION_AT.get(spotKey({ x, z }));
    if (region) finds.push({ kind, quantity, x, z, region });
  }
  state.items.clear();
  for (const { id, region, box } of CONTAINERS.values()) {
    if (!containers.isFilled(region)) continue;
    containers.open(id);
    const { items } = state.containers.get(id)!;
    items.forEach((quantity, kind) => {
      finds.push({ kind: kind as ItemKind, quantity, x: box.x, z: box.z, region });
    });
    items.clear();
  }
  return finds;
}

/** Lays out a new day's supplies everywhere, as if someone had been all over the island. */
export function restock({ inventory }: Simulation, night: NightDefinition): void {
  inventory.clear();
  inventory.layOutKeys();
  for (const region of REGIONS) inventory.stock(night, region);
}

/** What a day brings in all of the island, for a match that began in San Dalisay. */
export function planDay(
  night: NightDefinition,
  players: number,
  owned: ReadonlySet<ItemKind>,
  random: () => number,
): Supply[] {
  const team = { players, owned, home: 'dalisay' } as const;
  return REGIONS.flatMap(({ id }) => planSupplies(id, night, team, random));
}

/** Fills the whole island for the day, as if someone had been everywhere. */
export function wakeAll({ land }: Simulation): void {
  for (const region of REGIONS) land.wake(region);
}

/** Two players on the first day, with nothing lying around. */
export function newMatch(): void {
  simulation = new Simulation({ random: seeded(7) });
  ana = join(simulation, 'a');
  ben = join(simulation, 'b');
  simulation.director.start(1);
  wakeAll(simulation);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
}

/** Dark, so zombies see and run, but nobody comes for the players. It lasts as long as a test needs. */
export function darken({ world }: Simulation): void {
  Object.assign(world.state, { phase: 'night', phaseRemaining: 1e6, phaseLength: 1e6 });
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
