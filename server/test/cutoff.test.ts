import { beforeEach, describe, expect, it } from 'vitest';
import { distanceSquared, NIGHTS, SPRINT_SPEED, type Point } from '@brownout/shared';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { TravelTracker } from '../src/players/TravelTracker.js';
import type { Simulation } from '../src/rooms/Simulation.js';
import type { ZombieEntity } from '../src/rooms/World.js';
import { ana, ben, newMatch, simulation } from './garage.js';

const TICK = 1 / 20;
let match: Simulation;

/** Night one, with nobody around yet and both players on the road west of town. */
beforeEach(() => {
  newMatch();
  match = simulation;
  match.world.state.vehicles.clear();
  match.director.update(1000);
  match.director.update(1000);
  expect(match.world.state.phase).toBe('night');
  match.world.state.phaseRemaining = 1e6;
  match.zombies.clear();
  goTo(ana, { x: -63, z: -50 });
  goTo(ben, { x: -62, z: -50 });
});

function goTo({ state }: PlayerSession, { x, z }: Point): void {
  Object.assign(state, { x, y: 0, z, health: 100 });
}

/** Moves both players along at this speed, and returns every zombie that came. */
function travel(seconds: number, speedZ: number): Map<ZombieEntity, Point> {
  const came = new Map<ZombieEntity, Point>();
  const known = new Set(match.world.zombies.keys());
  for (let time = 0; time < seconds; time += TICK) {
    for (const session of [ana, ben]) {
      goTo(session, { x: session.state.x, z: session.state.z + speedZ * TICK });
    }
    match.step();
    for (const [id, zombie] of match.world.zombies) {
      if (known.has(id)) continue;
      known.add(id);
      came.set(zombie, { x: ana.state.x, z: ana.state.z });
    }
  }
  return came;
}

function far(x: number, z: number, kind: 'walker' | 'mutation' = 'walker'): ZombieEntity {
  return match.zombies.spawn(kind, { x, z }, 1);
}

const isAround = ({ id }: ZombieEntity): boolean => match.world.zombies.has(id);

describe('whoever travels at night', () => {
  it('meets the horde ahead, but never sees it appear', () => {
    travel(6, 3.4);
    match.zombies.clear();
    const came = travel(30, 3.4);
    expect(came.size).toBeGreaterThan(3);
    for (const [{ home }, player] of came) {
      expect(home.z).toBeGreaterThan(player.z);
      const distance = Math.sqrt(distanceSquared(home, player));
      expect(distance).toBeGreaterThan(34);
      expect(distance).toBeLessThan(65);
    }
  });

  it('is awaited further along the way', () => {
    travel(6, 3.4);
    match.zombies.clear();
    const came = [...travel(12, 3.4)];
    const [zombie, player] = came[0]!;
    // It went for a place ahead, and not for where the player was.
    expect(zombie.goal.z).toBeGreaterThan(player.z + 5);
  });

  it('does not leave the horde behind', () => {
    travel(6, 3.4);
    match.zombies.clear();
    const behind = far(-63, -112);
    const boss = far(-60, -112, 'mutation');
    behind.health = 33;
    const before = match.world.zombiesSpawned;
    const came = [...travel(12, 3.4).keys()];
    // The same one, as hurt as it was.
    expect(came.some(({ health }) => health === 33)).toBe(true);
    expect(isAround(behind)).toBe(false);
    expect(match.world.state.zombies.has(behind.id)).toBe(false);
    expect(isAround(boss)).toBe(true);
    // It does not count twice, and the two here were there before.
    expect(match.world.zombiesSpawned).toBe(before + match.world.zombies.size - 2);
  });

  it('is still followed by whoever hunts them', () => {
    travel(6, 3.4);
    match.zombies.clear();
    const hunter = far(-63, -112);
    match.zombies.damage(hunter, 1, ana);
    travel(9, 3.4);
    expect(isAround(hunter)).toBe(true);
  });
});

describe('whoever is on the way', () => {
  /** Where Ana seems to be going after so many seconds at 3.4 m/s. */
  function track(seconds: number, vehicle: '' | 'tricycle'): Point | null {
    const tracker = new TravelTracker();
    Object.assign(ana.state, { vehicle });
    for (let second = 0; second <= seconds; second += 1) {
      goTo(ana, { x: -63, z: second * 3.4 });
      tracker.update(second * 1000, new Map([['ana', ana]]));
    }
    return tracker.of('ana');
  }

  it('has walked for a while', () => {
    expect(track(4, '')).toBeNull();
    expect(track(5, '')?.z).toBeCloseTo(3.4);
  });

  it('does not drive: the way of a vehicle is dangerous enough', () => {
    expect(track(10, 'tricycle')).toBeNull();
  });
});

describe('whoever stays', () => {
  it('is attacked from all sides by the whole horde', () => {
    travel(6, 0);
    match.zombies.clear();
    const behind = far(-63, -112);
    const came = travel(25, 0);
    expect(isAround(behind)).toBe(true);
    const sides = new Set([...came.keys()].map(({ home }) => Math.sign(home.x + 63)));
    expect(sides.size).toBe(2);
  });
});

it('sends as many as the night has, also to those who travel', () => {
  match.world.state.phaseRemaining = NIGHTS[0]!.durationSeconds;
  match.world.state.phaseLength = NIGHTS[0]!.durationSeconds;
  const spawned = match.world.zombiesSpawned;
  let way = 3.4;
  while (match.world.state.phase === 'night') {
    if (Math.abs(ana.state.z + way) > 100) way = -way;
    travel(1, way);
  }
  // 18 for one player and 40% more for the second.
  expect(match.world.zombiesSpawned - spawned).toBeLessThanOrEqual(25);
});

describe('a zombie that attacks', () => {
  /** Ana passes one at arm's length, or does something else once it winds up. */
  function pass(speed: number, whenItWindsUp: number): number {
    match.zombies.clear();
    match.world.state.phaseRemaining = 1e6;
    goTo(ben, { x: 100, z: 100 });
    goTo(ana, { x: -63, z: -50 });
    // So that nothing calls it away.
    ben.state.connected = false;
    const zombie = far(-62, -45);
    zombie.state.yaw = Math.PI;
    let seen = false;
    // One attack only: at night it is back at once.
    for (let tick = 0; tick < 60 && !(seen && zombie.state.mode !== 'attack'); tick += 1) {
      for (const other of [...match.world.zombies.values()]) {
        if (other !== zombie) match.zombies.recall(other);
      }
      seen ||= zombie.state.mode === 'attack';
      Object.assign(ana.state, { z: ana.state.z + (seen ? whenItWindsUp : speed) * TICK });
      match.step();
    }
    return ana.state.health;
  }

  it('reaches someone who walks past it', () => {
    expect(pass(3.4, 3.4)).toBeLessThan(100);
  });

  it('misses someone who turns and runs in time', () => {
    expect(pass(3.4, -SPRINT_SPEED)).toBe(100);
  });
});
