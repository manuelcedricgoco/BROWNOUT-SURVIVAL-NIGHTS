import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildingAt,
  CONTAINERS,
  ITEM_SPAWNS,
  KNOWN_BUILDINGS,
  LOCKED_CASES,
  NOISE,
  PIN_PAUSE_SECONDS,
  REGIONS,
  resolveCircle,
  ServerMessage,
  STRONGROOMS,
  type Point,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { ana, ben, join, play, press, seeded, send } from './garage.js';
import * as garage from './garage.js';

let match: Simulation;

/** A match that began in the lobby, with everything drawn. */
function begin(seed: number): Simulation {
  const started = new Simulation({ random: seeded(seed) });
  join(started, 'a');
  started.start('a', 1);
  return started;
}

/** Codes are never part of the state, so the tests look where the note is. */
function codeOf(target: Simulation, lock: string): string {
  target.locks.find(lock);
  const code = target.world.state.clues.get(lock)!;
  target.world.state.clues.delete(lock);
  return code;
}

describe('what is locked', () => {
  it('is a quarter of the buildings, the strongrooms and some weapon cases, never a safehouse', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const { locks } = begin(seed).world.state;
      const ordinary = [...KNOWN_BUILDINGS.values()].filter(
        ({ strong, safehouse }) => !strong && !safehouse,
      );
      const locked = ordinary.filter(({ id }) => locks.get(id) === 'key');
      expect(locked.length / ordinary.length).toBeGreaterThan(0.2);
      expect(locked.length / ordinary.length).toBeLessThan(0.27);
      for (const id of STRONGROOMS) expect(locks.get(id)).toBe('pin');
      for (const id of LOCKED_CASES) expect(locks.get(id)).toBe('key');
      for (const { id, safehouse } of KNOWN_BUILDINGS.values()) {
        if (safehouse) expect(locks.has(id)).toBe(false);
      }
    }
  });

  it('can all be opened by whoever searches everything that is open', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const { locks, containers, zombies, world, land } = begin(seed);
      const { state } = world;
      const wanted = [...state.locks.keys()];
      const open = [...CONTAINERS.values()].filter((container) => locks.isOpen(container));
      for (const { id } of open) containers.open(id);
      // The rest is in the pockets of residents.
      const missing = wanted.filter((id) => !state.clues.has(id));
      expect(missing.length).toBeLessThan(wanted.length / 2);
      for (const region of REGIONS) {
        land.wake(region);
        for (const zombie of [...world.zombies.values()]) {
          if (zombie.carries) zombies.damage(zombie, 10_000, [...world.sessions.values()][0]!);
        }
        zombies.clear();
      }
      expect(
        wanted.filter((id) => !state.clues.has(id)),
        `seed ${seed}`,
      ).toEqual([]);
    }
  });

  it('hides nothing that lies on the ground, and says nothing about codes', () => {
    match = begin(3);
    garage.wakeAll(match);
    const { items, locks, clues } = match.world.state;
    for (const { kind, x, z } of items.values()) {
      const building = buildingAt({ x, z });
      if (building) expect(locks.has(building.id), `${kind} in ${building.id}`).toBe(false);
    }
    expect(clues.size).toBe(0);
    expect([...locks.values()].every((kind) => kind === 'key' || kind === 'pin')).toBe(true);
    expect(ITEM_SPAWNS.length).toBeGreaterThan(0);
  });

  it('keeps codes and what is in closed containers from every client', () => {
    match = begin(4);
    garage.wakeAll(match);
    const { state } = match.world;
    const sent = JSON.stringify(state.toJSON());
    for (const lock of STRONGROOMS) {
      match.locks.find(lock);
      const code = state.clues.get(lock)!;
      expect(code).toMatch(/^\d{4}$/);
      expect(sent).not.toContain(`"${code}"`);
    }
    // Only what somebody opened is in the room state.
    expect(state.containers.size).toBe(0);
    match.containers.open('c0');
    expect([...state.containers.keys()]).toEqual(['c0']);
  });
});

/** Outside, in front of a door of a building. */
function before(session: PlayerSession, building: string): void {
  const { openings, area } = KNOWN_BUILDINGS.get(building)!;
  const { passage } = openings.find(({ kind }) => kind === 'door')!;
  const across = passage.width > passage.depth;
  const at: Point = across
    ? { x: passage.x, z: passage.z + Math.sign(passage.z - area.z) }
    : { x: passage.x + Math.sign(passage.x - area.x), z: passage.z };
  const { x, z } = resolveCircle(at, 0.4);
  Object.assign(session.state, { x, z, y: 0, yaw: Math.atan2(passage.x - x, passage.z - z) });
}

describe('opening a lock', () => {
  const house = [...KNOWN_BUILDINGS.values()].find(
    ({ strong, safehouse, region }) => !strong && !safehouse && region === 'dalisay',
  )!;
  const strongroom = STRONGROOMS[0]!;

  beforeEach(() => {
    garage.newMatch();
    match = garage.simulation;
    match.world.state.locks.clear();
    match.world.state.clues.clear();
    Object.assign(ben.state, { x: 44, z: -56 });
  });

  it('takes the key that anyone in the team found', () => {
    match.world.state.locks.set(house.id, 'key');
    before(ana, house.id);
    press(ana);
    expect(match.world.state.locks.has(house.id)).toBe(true);
    match.world.state.clues.set(house.id, 'key');
    press(ana);
    expect(match.world.state.locks.has(house.id)).toBe(false);
    expect(match.world.state.clues.size).toBe(0);
  });

  it('or four seconds with a crowbar, which can be heard', () => {
    const makeNoise = vi.spyOn(match.world, 'makeNoise');
    match.world.state.locks.set(house.id, 'key');
    addItem(ana.state, 'crowbar', 1);
    before(ana, house.id);
    play(3.8, [ana, { interact: true }]);
    expect(match.world.state.locks.has(house.id)).toBe(true);
    play(0.4, [ana, { interact: true }]);
    expect(match.world.state.locks.has(house.id)).toBe(false);
    expect(makeNoise.mock.calls.some(([, radius]) => radius === NOISE.pry)).toBe(true);
  });

  it('or the right code, typed at the door', () => {
    match.locks.draw();
    const code = codeOf(match, strongroom);
    expect(code).toMatch(/^\d{4}$/);
    addItem(ana.state, 'crowbar', 1);
    // From somewhere else it does nothing.
    match.enterPin(ana, code);
    expect(match.world.state.locks.has(strongroom)).toBe(true);
    before(ana, strongroom);
    play(5, [ana, { interact: true }]);
    expect(match.world.state.locks.has(strongroom)).toBe(true);
    send(ana);
    match.enterPin(ana, code);
    expect(match.world.state.locks.has(strongroom)).toBe(false);
  });

  it('refuses three wrong codes and then waits, with an alarm that wakes the neighbourhood', () => {
    const emit = vi.spyOn(match.world, 'emit');
    const makeNoise = vi.spyOn(match.world, 'makeNoise');
    match.locks.draw();
    const code = codeOf(match, strongroom);
    const wrong = code === '0000' ? '1111' : '0000';
    before(ana, strongroom);
    const refused = (): unknown =>
      emit.mock.calls
        .map(([event]) => event)
        .filter(({ type }) => type === ServerMessage.PinRefused)
        .at(-1);
    match.enterPin(ana, wrong);
    expect(refused()).toMatchObject({ to: 'a', payload: { triesLeft: 2, pause: 0 } });
    match.enterPin(ana, wrong);
    expect(makeNoise).not.toHaveBeenCalledWith(expect.anything(), NOISE.alarm);
    match.enterPin(ana, wrong);
    expect(refused()).toMatchObject({ payload: { triesLeft: 3, pause: PIN_PAUSE_SECONDS } });
    expect(makeNoise).toHaveBeenCalledWith(expect.anything(), NOISE.alarm);
    expect(emit.mock.calls.some(([{ type }]) => type === ServerMessage.AlarmRaised)).toBe(true);
    // Even the right one has to wait.
    match.enterPin(ana, code);
    expect(match.world.state.locks.has(strongroom)).toBe(true);
    match.world.now += PIN_PAUSE_SECONDS * 1000;
    match.enterPin(ana, code);
    expect(match.world.state.locks.has(strongroom)).toBe(false);
  });
});
