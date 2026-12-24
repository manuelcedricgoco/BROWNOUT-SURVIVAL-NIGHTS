import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUNKER,
  floorHeight,
  isBlinding,
  isHeard,
  NOISE,
  SPRINT_SPEED,
  TICK_RATE,
  TOWN,
  WALK_SPEED,
  ZOMBIE_KINDS,
  ZOMBIES,
  type Point,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import type { ZombieEntity } from '../src/rooms/World.js';
import { ana, ben, board, darken, newMatch, park, play, simulation } from './garage.js';

/** The west side of the plaza of San Dalisay: open, and nothing stands in it. */
const STREET = { x: -12, z: -4 };

beforeEach(() => {
  newMatch();
  // Nothing in the way, and by day nobody sees the light.
  simulation.world.state.vehicles.clear();
  simulation.world.state.phaseRemaining = 1e6;
  Object.assign(ben.state, { x: 100, z: 100 });
  put(STREET);
});

function put({ x, z }: Point, session = ana): void {
  Object.assign(session.state, { x, y: floorHeight({ x, z }), z });
}

function spawn(kind: ZombieKind, x: number, z: number): ZombieEntity {
  const zombie = simulation.zombies.spawn(kind, { x, z }, 1);
  // Looks right at whoever comes from the south.
  zombie.state.yaw = Math.PI;
  zombie.modeUntil = Infinity;
  return zombie;
}

function modesDuring(seconds: number, zombie: ZombieEntity, each?: () => void): ZombieMode[] {
  const modes: ZombieMode[] = [zombie.state.mode];
  for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) {
    each?.();
    simulation.step();
    if (modes.at(-1) !== zombie.state.mode) modes.push(zombie.state.mode);
  }
  return modes;
}

describe('by day', () => {
  it('nobody notices someone who walks past two metres away', () => {
    const zombie = spawn('walker', STREET.x + 2, STREET.z + 4);
    play(3, [ana, { moveZ: 1, yaw: 0 }]);
    expect(ana.state.z).toBeGreaterThan(STREET.z + 8);
    expect(zombie.state.mode).toBe('idle');
    expect(ana.state).toMatchObject({ noise: 0, hunted: false });
  });

  it('whoever sprints is heard, hunted and bitten', () => {
    const zombie = spawn('walker', STREET.x, STREET.z + 9);
    play(0.4, [ana, { moveZ: 1, yaw: 0, sprint: true }]);
    expect(zombie.state.mode).toBe('detect');
    expect(ana.state).toMatchObject({ noise: NOISE.sprint, hunted: true });
    // Runs right into it.
    play(1.2, [ana, { moveZ: 1, yaw: 0, sprint: true }]);
    play(2);
    expect(ana.state.health).toBeLessThan(100);
  });

  it('they feel whoever touches them', () => {
    const zombie = spawn('walker', STREET.x + 1.1, STREET.z);
    expect(modesDuring(3, zombie)).toContain('attack');
  });

  it('they run to where the noise was, listen, and stay there', () => {
    const zombie = spawn('walker', STREET.x, STREET.z + 8);
    const from = { x: ana.state.x, z: ana.state.z };
    simulation.world.makeNoise(from, NOISE.work, ana);
    simulation.step();
    // Walks away without a sound.
    put({ x: STREET.x, z: STREET.z - 12 });
    const modes = modesDuring(40, zombie);
    expect(modes.slice(0, 4)).toEqual(['detect', 'chase', 'search', 'idle']);
    expect(Math.hypot(zombie.home.x - from.x, zombie.home.z - from.z)).toBeLessThan(10);
    expect(ana.state).toMatchObject({ health: 100, hunted: false });
  });

  it('eight seconds of silence and nine more end the hunt', () => {
    const zombie = spawn('walker', STREET.x, STREET.z + 5);
    simulation.world.makeNoise({ x: STREET.x + 6, z: STREET.z + 5 }, NOISE.work);
    let seconds = 0;
    for (; seconds < 40; seconds += 1 / TICK_RATE) {
      simulation.step();
      if (seconds > 1 && zombie.state.mode === 'idle') break;
    }
    expect(seconds).toBeGreaterThan(16.5);
    expect(seconds).toBeLessThan(18);
  });

  it('each new noise corrects them, also one that nobody made', () => {
    const zombie = spawn('walker', STREET.x, STREET.z + 9);
    simulation.world.makeNoise(ana.state, NOISE.work, ana);
    play(2);
    expect(zombie.state.mode).toBe('chase');
    simulation.world.makeNoise({ x: STREET.x + 8, z: STREET.z + 9 }, NOISE.glass);
    play(0.2);
    expect(zombie.goal).toEqual({ x: STREET.x + 8, z: STREET.z + 9 });
    expect(ana.state.hunted).toBe(false);
  });

  it('an engine brings them to the vehicle', () => {
    newMatch();
    board('tricycle', ana);
    park('tricycle', { ...STREET, yaw: 0, speed: 0 });
    const zombie = spawn('walker', STREET.x, STREET.z + 15);
    expect(modesDuring(12, zombie)).toContain('attack');
  });
});

describe('hearing', () => {
  const inside = { x: 0, z: -17 };

  it('reaches 60% as far through a wall', () => {
    const { zombieSurroundings } = simulation.world;
    const west = (distance: number): Point => ({ x: inside.x - distance, z: -14.2 });
    const from = { x: inside.x, z: -14.2 };
    expect(isHeard(from, west(11), 20, zombieSurroundings)).toBe(true);
    expect(isHeard(from, west(13), 20, zombieSurroundings)).toBe(false);
    const open = { x: STREET.x, z: STREET.z + 19 };
    expect(isHeard(STREET, open, 20, TOWN)).toBe(true);
    expect(isHeard(STREET, open, 18, TOWN)).toBe(false);
  });

  it('replaces sight from sunrise until dusk, but not in the bunker', () => {
    const deep = { x: BUNKER.x + 5, z: BUNKER.z };
    expect((['dawn', 'day'] as const).map((phase) => isBlinding(phase, STREET))).toEqual([
      true,
      true,
    ]);
    expect((['dusk', 'night'] as const).some((phase) => isBlinding(phase, STREET))).toBe(false);
    expect(isBlinding('day', deep)).toBe(false);
  });

  it('includes slow steps in the dark', () => {
    darken(simulation);
    const zombie = spawn('walker', STREET.x, STREET.z + 5);
    zombie.state.yaw = 0;
    play(0.7, [ana, { moveZ: 1, yaw: 0 }]);
    expect(ana.state.noise).toBe(NOISE.walk);
    expect(zombie.state.mode).not.toBe('idle');
  });

  it('shows how loud someone is for a moment only', () => {
    simulation.world.makeNoise(ana.state, NOISE.pry, ana);
    simulation.world.makeNoise(ana.state, NOISE.door, ana);
    expect(ana.state.noise).toBe(NOISE.pry);
    play(0.8);
    expect(ana.state.noise).toBe(0);
  });
});

describe('at night', () => {
  beforeEach(() => darken(simulation));

  /** Metres a second while it hunts someone far away on open ground. */
  function speedOf(kind: ZombieKind): number {
    // The long straight road north of San Dalisay.
    const zombie = spawn(kind, -63, -80);
    put({ x: -63, z: -62 });
    simulation.zombies.damage(zombie, 1, ana);
    zombie.nextChargeAt = Infinity;
    play(0.2);
    const { z } = zombie.state;
    play(1);
    simulation.zombies.clear();
    return zombie.state.z - z;
  }

  it.each(ZOMBIE_KINDS.map((kind) => [kind] as const))('a %s hunts faster than by day', (kind) => {
    expect(speedOf(kind)).toBeCloseTo(ZOMBIES[kind].nightSpeed, 0);
    expect(ZOMBIES[kind].nightSpeed).toBeGreaterThan(ZOMBIES[kind].speed);
  });

  it('four kinds keep up with a sprint, and the others at most with someone who walks fast', () => {
    const quick = ZOMBIE_KINDS.filter((kind) => ZOMBIES[kind].nightSpeed === SPRINT_SPEED);
    expect(quick).toEqual(['walker', 'runner', 'dog', 'mushroom']);
    for (const kind of ZOMBIE_KINDS) {
      if (quick.includes(kind)) continue;
      expect(ZOMBIES[kind].nightSpeed).toBeLessThan(WALK_SPEED + 1);
    }
  });

  it('one that notices somebody calls all within 15 metres, and they call nobody', () => {
    const first = spawn('walker', STREET.x, STREET.z + 8);
    const near = spawn('brute', STREET.x, STREET.z + 18);
    near.state.yaw = 0;
    // Too far for the first, but not for the second.
    const far = spawn('crawler', STREET.x, STREET.z + 32);
    far.state.yaw = 0;
    while (first.state.mode !== 'detect') simulation.step();
    expect([near.state.mode, near.target]).toEqual(['chase', 'a']);
    expect(far.state.mode).toBe('idle');
    play(1);
    expect(far.state.mode).toBe('idle');
  });

  it('they do not give up after twelve seconds, but go where they heard someone last', () => {
    const zombie = spawn('crawler', STREET.x, STREET.z + 9);
    while (zombie.state.mode !== 'chase') simulation.step();
    put({ x: 60, z: 60 });
    play(0.1);
    put({ x: 100, z: 60 });
    zombie.lastSeenAt = simulation.world.now - 20_000;
    zombie.goal = { x: 40, z: -4 };
    play(0.5);
    expect(zombie.state.mode).toBe('chase');
    simulation.world.makeNoise({ x: -20, z: 4 }, NOISE.sprint, ben);
    play(0.1);
    expect(zombie).toMatchObject({ goal: { x: -20, z: 4 }, target: 'b' });
  });
});
