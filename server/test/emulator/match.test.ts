import { matchMaker, type Server } from '@colyseus/core';
import type { Room } from '@colyseus/sdk';
import { beforeAll, expect, it, vi } from 'vitest';
import {
  buildJoinOptions,
  ClientMessage,
  countOf,
  FUEL_SECONDS_PER_CAN,
  ItemState,
  NOISE,
  PLANK_HEALTH,
  ServerMessage,
  STASH,
  ZOMBIES,
  type PlayerInput,
  type SurvivalState,
} from '@brownout/shared';
import { addItem } from '../../src/inventory/bag.js';
import type { PlayerSession } from '../../src/players/PlayerSession.js';
import type { Simulation } from '../../src/rooms/Simulation.js';
import { connect, createRoom, firestore, signUp, startServer } from './helpers.js';

/**
 * Plays one staged match with three real clients. The test sets the scene on the server, acts only
 * through client messages, and checks what every client sees.
 */
type SurvivalConnection = Room<unknown, SurvivalState>;

const NAMES = ['Ana', 'Ben', 'Carla'] as const;
/** Where nobody is in anybody's way. */
const CORNERS = [
  { x: -12, z: -4 },
  { x: 44, z: -56 },
  { x: -44, z: -56 },
] as const;

let server: Server;
let accounts: { uid: string; idToken: string }[];
let rooms: SurvivalConnection[];
let ana: SurvivalConnection;
let ben: SurvivalConnection;
let carla: SurvivalConnection;
let simulation: Simulation;
/** Every state each client has been in, in order. */
const seen: string[][] = [[], [], []];
let seq = 0;

const session = (room: SurvivalConnection): PlayerSession => {
  const found = simulation.world.sessions.get(room.sessionId);
  if (!found) throw new Error('no session');
  return found;
};

function send(room: SurvivalConnection, input: Partial<PlayerInput>): void {
  seq += 1;
  room.send(ClientMessage.Input, {
    seq,
    moveX: 0,
    moveZ: 0,
    yaw: 0,
    pitch: 0,
    sprint: false,
    jump: false,
    interact: false,
    ...input,
  });
}

/** Repeats an input at the client's own rate until the server has done what the test waits for. */
async function hold(
  room: SurvivalConnection,
  input: Partial<PlayerInput>,
  until: () => boolean,
): Promise<void> {
  await vi.waitFor(
    () => {
      send(room, input);
      expect(until()).toBe(true);
    },
    { timeout: 8000, interval: 50 },
  );
  send(room, {});
}

const everyone = (check: (state: SurvivalState) => void): Promise<void> =>
  vi.waitFor(() => rooms.forEach(({ state }) => check(state)), { timeout: 3000 });

beforeAll(async () => {
  server = await startServer({ port: 25_671, timeScale: 1 });
  accounts = await Promise.all(NAMES.map((name) => signUp(name)));
  const tokens = accounts.map(({ idToken }) => idToken);
  ana = await createRoom(tokens[0] ?? '');
  ben = await connect(tokens[1]).joinById<SurvivalState>(ana.roomId, buildJoinOptions());
  carla = await connect(tokens[2]).joinById<SurvivalState>(ana.roomId, buildJoinOptions());
  rooms = [ana, ben, carla];
  for (const room of rooms) room.onMessage('*', () => undefined);
  await everyone((state) => expect(state.players.size).toBe(3));

  for (const room of [ben, carla]) room.send(ClientMessage.SetReady, { ready: true });
  await everyone((state) => {
    expect([...state.players.values()].filter(({ ready }) => ready)).toHaveLength(2);
  });
  ana.send(ClientMessage.StartMatch);
  await everyone((state) => expect(state.phase).toBe('day'));

  const room = matchMaker.getLocalRoomById(ana.roomId) as unknown as { simulation: Simulation };
  simulation = room.simulation;
  simulation.world.state.items.clear();
  simulation.zombies.clear();
  rooms.forEach((connection, index) => {
    Object.assign(session(connection).state, CORNERS[index]);
    connection.onStateChange((state) => seen[index]?.push(JSON.stringify(state.toJSON())));
  });
});

it('shows one player walking to everyone else', async () => {
  const start = session(ben).state.x;
  await hold(ben, { moveX: -1 }, () => session(ben).state.x < start - 1);
  await everyone((state) => {
    expect(state.players.get(ben.sessionId)?.x).toBe(session(ben).state.x);
  });
});

it('shows the same shot, wound and kill to everyone', async () => {
  const zombie = simulation.zombies.spawn('walker', { x: -12, z: 4 }, 1);
  const deaths = rooms.map((room) => {
    const died = vi.fn();
    room.onMessage(ServerMessage.ZombieDied, died);
    return died;
  });
  await everyone((state) => expect(state.zombies.get(zombie.id)).toBeDefined());

  // Everyone starts with a pistol in the second quick slot.
  ana.send(ClientMessage.UseSlot, { slot: 1 });
  await everyone((state) => expect(state.players.get(ana.sessionId)?.activeSlot).toBe(1));
  await vi.waitFor(
    () => {
      const { x, z } = session(ana).state;
      const yaw = Math.atan2(zombie.state.x - x, zombie.state.z - z);
      const range = Math.hypot(zombie.state.x - x, zombie.state.z - z);
      const pitch = Math.atan2(1.65 - ZOMBIES.walker.height * 0.6, range);
      ana.send(ClientMessage.Attack, { yaw, pitch });
      expect(zombie.state.mode).toBe('dead');
    },
    { timeout: 8000, interval: 100 },
  );
  await vi.waitFor(() => {
    for (const died of deaths) {
      expect(died).toHaveBeenCalledExactlyOnceWith({
        zombieId: zombie.id,
        kind: 'walker',
        killerSessionId: ana.sessionId,
      });
    }
  });
  await everyone((state) => expect(state.players.get(ana.sessionId)?.kills).toBe(1));
});

it('lets zombies hunt and hurt a player, and shows everyone the same', async () => {
  const { state: victim } = session(ben);
  const zombie = simulation.zombies.spawn('walker', { x: victim.x, z: victim.z + 5 }, 1);
  zombie.state.yaw = Math.PI;
  // By day it cannot see Ben, but hear him.
  ben.send(ClientMessage.Shout);
  await everyone((state) => expect(state.players.get(ben.sessionId)?.noise).toBe(NOISE.shout));
  await vi.waitFor(() => expect(victim.health).toBeLessThan(100), { timeout: 10_000 });
  simulation.zombies.clear();
  await everyone((state) => {
    expect(state.players.get(ben.sessionId)?.health).toBeCloseTo(victim.health, 0);
    expect(state.zombies.size).toBe(0);
  });
});

it('gives an item two players grab at once to only one of them', async () => {
  const spot = { x: -44, z: -54 };
  Object.assign(session(ana).state, { x: -45, z: -54 });
  Object.assign(session(carla).state, { x: -43, z: -54 });
  simulation.world.state.items.set('prize', new ItemState({ kind: 'scrap', quantity: 1, ...spot }));
  await everyone((state) => expect(state.items.get('prize')?.kind).toBe('scrap'));
  send(ana, { interact: true });
  send(carla, { interact: true });
  await everyone((state) => {
    // Walking there brought out the finds of that land, so others may lie around.
    expect(state.items.has('prize')).toBe(false);
    const held = [ana, carla].map(({ sessionId }) => {
      const player = state.players.get(sessionId);
      return player ? countOf(player, 'scrap') : 0;
    });
    expect(held.sort()).toEqual([0, 1]);
  });
});

it('repairs and refuels the generator, boards a door and fills the stash for everyone', async () => {
  const { state: worker } = session(ana);
  Object.assign(worker, { x: 0, z: 4 });
  addItem(worker, 'scrap', simulation.world.state.scrapRequired);
  addItem(worker, 'fuel', 1);
  await hold(ana, { interact: true }, () => simulation.world.state.fuelDelivered === 1);
  Object.assign(worker, { x: 0, z: -13 });
  addItem(worker, 'wood', 1);
  await hold(ana, { interact: true }, () => countOf(worker, 'wood') === 0);
  Object.assign(worker, { x: STASH.x, z: STASH.z + 1.2 });
  // The pistol rounds everyone starts with.
  ana.send(ClientMessage.StoreSlot, { slot: 6 });
  await everyone((state) => {
    expect(state.scrapDelivered).toBe(state.scrapRequired);
    expect(state.generatorFuel).toBe(FUEL_SECONDS_PER_CAN);
    expect(state.openings.get('dalisay.front')?.boards).toBe(PLANK_HEALTH);
    expect(state.stash.get('pistolAmmo')).toBe(24);
  });
});

it('keeps the match going when players lose their connection', async () => {
  carla.reconnection.enabled = false;
  carla.connection.close();
  await vi.waitFor(() => {
    expect(ana.state.players.get(carla.sessionId)?.connected).toBe(false);
  });
  // The host leaves for good, so the next player takes over.
  await ana.leave();
  await vi.waitFor(() => {
    expect(ben.state.players.has(ana.sessionId)).toBe(false);
    expect(ben.state.hostSessionId).toBe(ben.sessionId);
  });
  const before = ben.state.phaseRemaining;
  await vi.waitFor(() => expect(ben.state.phaseRemaining).toBeLessThan(before));
  await hold(ben, { moveX: 1 }, () => session(ben).state.lastInputSeq === seq - 1);
});

it('never showed two clients different versions of the match', () => {
  const [first = [], ...others] = seen;
  const known = new Set(first);
  expect(known.size).toBeGreaterThan(100);
  for (const states of others) {
    // The connections ended at different moments, so compare the part they shared.
    const shared = states.slice(0, Math.min(states.length, first.length) - 40);
    expect(shared.length).toBeGreaterThan(100);
    expect(shared.filter((state) => !known.has(state))).toHaveLength(0);
  }
});

it('saves a running match when the server is told to stop', async () => {
  const { director, world } = simulation;
  while (world.state.night < 2) director.update(world.state.phaseRemaining);
  // Carla has lost her connection and Ben is down, which must not turn into a defeat.
  simulation.survival.damage(session(ben), 999);
  await server.gracefullyShutdown(false);
  for (const { uid } of accounts) {
    const matches = await firestore()
      .collection('matchHistory')
      .where('participantUids', 'array-contains', uid)
      .get();
    expect(matches.docs.map((match) => match.data())).toMatchObject([
      { outcome: 'abandoned', nightsCompleted: 1 },
    ]);
  }
  const [host] = accounts;
  const stats = await firestore().doc(`playerStats/${host?.uid}`).get();
  expect(stats.data()).toMatchObject({ matchesPlayed: 1, zombiesKilled: 1, fuelDelivered: 1 });
});
