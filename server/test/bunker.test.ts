import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUNKER,
  distanceSquared,
  floorHeight,
  GENERATOR,
  isUnderground,
  PLAYER_EYE_HEIGHT,
  RAMP,
  TICK_RATE,
  WEAPONS,
  ZOMBIES,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import type { ZombieEntity } from '../src/rooms/World.js';
import { darken } from './garage.js';

let simulation: Simulation;
let ana: PlayerSession;
let ben: PlayerSession;

const HALL = { x: BUNKER.x + 5, z: BUNKER.z };
const STORE_ROOM = { x: BUNKER.x - 7, z: BUNKER.z + 5 };
/** Beside the bunker's north wall: a metre apart on the map, but one of them is underground. */
const EDGE = BUNKER.z + BUNKER.depth / 2;
const ABOVE = { x: BUNKER.x + 5, z: EDGE + 1.3 };
const BELOW = { x: BUNKER.x + 5, z: EDGE - 0.7 };

beforeEach(() => {
  simulation = new Simulation({ random: () => 0.5, timeScale: 0 });
  ana = simulation.addPlayer({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana' });
  ben = simulation.addPlayer({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben' });
  simulation.director.start(1);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
  place(ben, { x: 44, z: -56 });
});

function place({ state }: PlayerSession, at: Point): void {
  Object.assign(state, { ...at, y: floorHeight(at) });
}

function spawnAt(kind: ZombieKind, at: Point, yaw = 0): ZombieEntity {
  const zombie = simulation.zombies.spawn(kind, at, 1);
  zombie.state.yaw = yaw;
  return zombie;
}

/** Runs until Ana is hurt. Returns the seconds it took, or null, and how far the zombie walked. */
function untilHurt(
  zombie: ZombieEntity,
  limit: number,
): { seconds: number | null; walked: number } {
  let walked = 0;
  for (let tick = 0; tick < limit * TICK_RATE; tick += 1) {
    if (tick % TICK_RATE === 0) simulation.world.makeNoise(ana.state, 1000);
    const { x, z } = zombie.state;
    simulation.step();
    walked += Math.sqrt(distanceSquared(zombie.state, { x, z }));
    if (ana.state.health < 100) return { seconds: tick / TICK_RATE, walked };
  }
  return { seconds: null, walked };
}

describe('going underground', () => {
  it('follows a player down the ramp and into the rooms', () => {
    place(ana, STORE_ROOM);
    const zombie = spawnAt('walker', { x: -60, z: -86 });
    expect(untilHurt(zombie, 60).seconds).not.toBeNull();
    expect(isUnderground(zombie.state)).toBe(true);
  });

  it('finds the ramp from as far as zombies ever start, without much of a detour', () => {
    place(ana, STORE_ROOM);
    const from = { x: 8, z: -40 };
    const { seconds, walked } = untilHurt(spawnAt('runner', from), 200);
    expect(seconds).not.toBeNull();
    const top = { x: RAMP.fromX, z: RAMP.z };
    const shortest =
      Math.sqrt(distanceSquared(from, top)) + Math.sqrt(distanceSquared(top, STORE_ROOM));
    expect(walked).toBeLessThan(shortest * 1.5);
  });

  it('leads out again', () => {
    place(ana, ABOVE);
    const zombie = spawnAt('walker', BELOW);
    expect(untilHurt(zombie, 90).seconds).not.toBeNull();
    expect(floorHeight(zombie.state)).toBe(0);
  });
});

describe('through the earth', () => {
  it('nobody sees, bites or infects', () => {
    place(ana, ABOVE);
    const walker = spawnAt('walker', BELOW);
    walker.target = 'a';
    walker.lastSeenAt = simulation.world.now;
    walker.state.mode = 'chase';
    const spores = spawnAt('mushroom', { x: BELOW.x + 1, z: BELOW.z });
    simulation.zombies.damage(spores, 1000, ben);
    for (let tick = 0; tick < 3 * TICK_RATE; tick += 1) simulation.step();
    expect(ana.state).toMatchObject({ health: 100, infected: false });
  });

  it('nobody shoots', () => {
    place(ana, ABOVE);
    ana.state.activeSlot = 1;
    const target = spawnAt('walker', { x: BELOW.x, z: BELOW.z - 3 });
    const away = ABOVE.z - target.state.z;
    const pitch = Math.atan2(PLAYER_EYE_HEIGHT - (BUNKER.floor + 1), away);
    simulation.combat.attack(ana, { yaw: Math.PI, pitch });
    expect(target.health).toBe(ZOMBIES.walker.health);
  });

  it('nobody shoots into the ramp from under the ground in front of it', () => {
    const from = { x: RAMP.fromX + 17, z: RAMP.z };
    place(ana, from);
    ana.state.activeSlot = 1;
    const target = spawnAt('walker', { x: RAMP.toX - 1, z: RAMP.z });
    const away = from.x - target.state.x;
    const pitch = Math.atan2(PLAYER_EYE_HEIGHT - (BUNKER.floor + 1), away);
    simulation.combat.attack(ana, { yaw: -Math.PI / 2, pitch });
    expect(target.health).toBe(ZOMBIES.walker.health);
  });
});

describe('fighting underground', () => {
  it.each([
    ['body', 0.45, 1],
    ['head', 0.93, 2],
  ])('hits the %s where it stands', (_name, part, factor) => {
    place(ana, HALL);
    ana.state.activeSlot = 1;
    const target = spawnAt('brute', { x: HALL.x, z: HALL.z - 5 });
    const pitch = Math.atan2(PLAYER_EYE_HEIGHT - ZOMBIES.brute.height * part, 5);
    simulation.combat.attack(ana, { yaw: Math.PI, pitch });
    expect(target.health).toBeCloseTo(ZOMBIES.brute.health - WEAPONS.pistol.damage * factor);
  });

  it('sees a flashlight by day as far as at night', () => {
    const notices = (from: Point, to: Point): boolean => {
      simulation.zombies.clear();
      place(ana, to);
      const zombie = spawnAt('mushroom', from, Math.atan2(to.x - from.x, to.z - from.z));
      for (let tick = 0; tick < TICK_RATE; tick += 1) simulation.step();
      return zombie.target === 'a';
    };
    const south = { x: HALL.x, z: BUNKER.z - 8 };
    const north = { x: HALL.x, z: BUNKER.z + 8 };
    expect(simulation.world.state.phase).toBe('day');
    ana.state.flashlightOn = false;
    expect(notices(south, north)).toBe(false);
    ana.state.flashlightOn = true;
    expect(notices(south, north)).toBe(true);
    // On the plaza the same light gives nobody away by day.
    expect(notices({ x: -8, z: -5 }, { x: 8, z: -5 })).toBe(false);
  });
});

describe('dropping something', () => {
  it('leaves it on this side of a wall and on the floor one stands on', () => {
    place(ana, { x: BUNKER.x + 5, z: EDGE - 0.45 });
    ana.state.yaw = 0;
    simulation.inventory.drop(ana, 0);
    const [item] = [...simulation.world.state.items.values()];
    expect(item && isUnderground(item)).toBe(true);
    expect(Math.abs((item?.z ?? 0) - (EDGE - 0.45))).toBeLessThan(0.5);
  });
});

describe('no safe spots', () => {
  it('bites whoever stands on the generator', () => {
    darken(simulation);
    place(ana, GENERATOR);
    ana.state.y = GENERATOR.height;
    const walker = spawnAt('walker', { x: GENERATOR.x, z: GENERATOR.z + 6 });
    expect(untilHurt(walker, 20).seconds).not.toBeNull();
  });

  it('walks round a fence to a player close behind it', () => {
    place(ana, { x: 100, z: 64.2 });
    const walker = spawnAt('walker', { x: 100, z: 60.8 });
    expect(untilHurt(walker, 90).seconds).not.toBeNull();
  });
});
