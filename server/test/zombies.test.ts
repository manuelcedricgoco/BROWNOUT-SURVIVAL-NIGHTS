import { beforeEach, describe, expect, it } from 'vitest';
import {
  PLAYER_EYE_HEIGHT,
  resolveCircle,
  ServerMessage,
  TICK_RATE,
  VESTS,
  WEAPONS,
  ZOMBIES,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import type { ZombieEntity } from '../src/rooms/World.js';

let simulation: Simulation;
let ana: PlayerSession;
let ben: PlayerSession;
/** What the simulation rolls next, and every time after that. */
let roll = 0.5;

beforeEach(() => {
  roll = 0.5;
  // The clock of the campaign stands still, so it stays day and nobody attacks.
  simulation = new Simulation({ random: () => roll, timeScale: 0 });
  ana = simulation.addPlayer({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana' });
  ben = simulation.addPlayer({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben' });
  simulation.director.start(1);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
  // Out of everyone's way.
  place(ben, 44, -56);
});

function run(seconds: number): void {
  for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) simulation.step();
}

function place({ state }: PlayerSession, x: number, z: number): void {
  Object.assign(state, { x, z });
}

function spawnAt(kind: ZombieKind, x: number, z: number, yaw = 0): ZombieEntity {
  const zombie = simulation.zombies.spawn(kind, { x, z }, 1);
  zombie.state.yaw = yaw;
  return zombie;
}

/** Runs until a zombie does something. Returns the seconds it took. */
function runUntil(zombie: ZombieEntity, mode: ZombieMode, limit = 10): number {
  for (let tick = 0; tick <= limit * TICK_RATE; tick += 1) {
    if (zombie.state.mode === mode) return tick / TICK_RATE;
    simulation.step();
  }
  throw new Error(`Still ${zombie.state.mode} instead of ${mode} after ${limit} seconds`);
}

describe('roots', () => {
  it('slow for 2.5 seconds, and another hit starts the time again', () => {
    simulation.survival.bite(ana, 'root');
    run(2);
    expect(ana.state.slowed).toBe(true);
    simulation.survival.bite(ana, 'root');
    run(2);
    expect(ana.state.slowed).toBe(true);
    run(1);
    expect(ana.state.slowed).toBe(false);
  });

  it('wait for a player without a connection, and let go of one who respawns', () => {
    simulation.survival.bite(ana, 'root');
    simulation.setConnected('a', false);
    run(5);
    simulation.setConnected('a', true);
    run(1);
    expect(ana.state.slowed).toBe(true);
    simulation.players.spawn(ana);
    run(0.05);
    expect(ana.state.slowed).toBe(false);
  });

  it('do not come with other bites', () => {
    simulation.survival.bite(ana, 'walker');
    run(0.05);
    expect(ana.state.slowed).toBe(false);
  });
});

describe('spores', () => {
  /** Kills a spore walker in the open street. */
  function burst(x = -10, z = -5): void {
    simulation.zombies.damage(spawnAt('mushroom', x, z), 999, ben);
  }

  it('may infect everyone near a spore walker when it is killed', () => {
    place(ana, -7, -5);
    place(ben, -14, -5);
    roll = 0.39;
    burst();
    expect(ana.state).toMatchObject({ infected: true, health: 100 });
    expect(ben.state).toMatchObject({ infected: false, health: 100 });
  });

  it('spare the lucky and those in good clothing', () => {
    place(ana, -9, -5);
    roll = 0.41;
    burst();
    expect(ana.state.infected).toBe(false);
    roll = 0.3;
    ana.state.clothing = 'ridingJacket';
    burst();
    expect(ana.state.infected).toBe(false);
    ana.state.clothing = '';
    burst();
    expect(ana.state.infected).toBe(true);
  });

  it('do not go through walls', () => {
    place(ana, 5, -17);
    place(ben, 7.2, -14.5);
    roll = 0;
    burst(7.2, -17);
    expect(ana.state.infected).toBe(false);
    expect(ben.state.infected).toBe(true);
  });

  it('do nothing to someone who is down', () => {
    place(ana, -9, -5);
    simulation.survival.damage(ana, 999);
    roll = 0;
    burst();
    expect(ana.state.infected).toBe(false);
  });

  it('stay inside spore walkers that vanish at dawn, and other zombies have none', () => {
    place(ana, -9, -5);
    roll = 0;
    spawnAt('mushroom', -10, -5);
    simulation.zombies.clear();
    simulation.zombies.damage(spawnAt('walker', -10, -5), 999, ben);
    expect(ana.state.infected).toBe(false);
  });
});

describe('a charge', () => {
  const EAST = Math.PI / 2;
  let carabao: ZombieEntity;

  /** Ana stands in the open street, ten metres in front of a carabao. */
  beforeEach(() => {
    place(ana, -4, -5);
    carabao = spawnAt('carabao', -14, -5, EAST);
  });

  it('comes after a second of warning and runs over someone who stands still, once', () => {
    roll = 0;
    runUntil(carabao, 'aim');
    const { x } = carabao.state;
    expect(runUntil(carabao, 'charge')).toBeCloseTo(1, 1);
    expect(carabao.state.x).toBe(x);
    runUntil(carabao, 'recover');
    run(0.5);
    expect(ana.state).toMatchObject({ health: 60, infected: false });
    const hits = simulation.drainEvents().filter(({ type }) => type === ServerMessage.PlayerHurt);
    expect(hits).toHaveLength(1);
  });

  it('misses someone who steps aside once it runs', () => {
    runUntil(carabao, 'charge');
    place(ana, -4, -3.5);
    runUntil(carabao, 'recover');
    expect(ana.state.health).toBe(100);
    expect(carabao.state.x).toBeGreaterThan(-4);
    expect(carabao.state.z).toBeCloseTo(-5, 1);
  });

  it('follows someone who moves before it runs', () => {
    runUntil(carabao, 'aim');
    run(0.4);
    place(ana, -4, -2);
    runUntil(carabao, 'recover');
    expect(ana.state.health).toBe(60);
  });

  it('is softened by a vest', () => {
    ana.state.vest = 'policeVest';
    runUntil(carabao, 'recover');
    expect(ana.state.health).toBeCloseTo(100 - 40 * (1 - VESTS.policeVest.protection));
  });

  it('breaks one plank and hurts nobody behind the boards', () => {
    simulation.zombies.clear();
    for (let plank = 0; plank < 3; plank += 1) simulation.barricades.addPlank('front');
    place(ana, 0, -14);
    place(ben, 0, -12.8);
    const zombie = spawnAt('carabao', 0, -4, Math.PI);
    runUntil(zombie, 'recover');
    expect(simulation.world.state.barricades.get('front')).toBe(120);
    expect([ana.state.health, ben.state.health]).toEqual([100, 100]);
  });

  it('ends at a wall, without going into it', () => {
    simulation.zombies.clear();
    place(ana, -3.7, -10.8);
    const zombie = spawnAt('carabao', -3.7, -4, Math.PI);
    runUntil(zombie, 'charge');
    place(ana, -1, -8);
    const seconds = runUntil(zombie, 'recover');
    expect(seconds).toBeLessThan(1.5);
    const { x, z } = zombie.state;
    const free = resolveCircle({ x, z }, ZOMBIES.carabao.radius);
    expect(Math.hypot(free.x - x, free.z - z)).toBeLessThan(0.01);
    expect(ana.state.health).toBe(100);
  });

  it('is not interrupted by a shot or a noise', () => {
    runUntil(carabao, 'aim');
    simulation.zombies.damage(carabao, 1, ben);
    simulation.world.makeNoise({ x: -14, z: -8 }, 30);
    run(0.1);
    expect(carabao.state.mode).toBe('aim');
    runUntil(carabao, 'charge', 1);
    simulation.zombies.damage(carabao, 1, ben);
    simulation.world.makeNoise({ x: -14, z: -8 }, 30);
    run(0.1);
    expect(carabao.state.mode).toBe('charge');
  });

  it.each(['aim', 'charge'] as const)('goes on when its target is gone during %s', (mode) => {
    runUntil(carabao, mode);
    simulation.removePlayer('a');
    runUntil(carabao, 'recover');
    runUntil(carabao, 'search');
    runUntil(carabao, 'idle', 60);
  });

  it('does not come again for 7 seconds', () => {
    runUntil(carabao, 'recover');
    simulation.survival.restore(ana, 100);
    let seconds = runUntil(carabao, 'chase');
    while (carabao.state.mode !== 'aim' && seconds < 30) {
      // Always in sight, and never within reach.
      place(ana, carabao.state.x < -4 ? carabao.state.x + 8 : carabao.state.x - 8, -5);
      run(0.05);
      seconds += 0.05;
    }
    expect(seconds).toBeGreaterThan(1.2 + 7 - 0.1);
    expect(seconds).toBeLessThan(1.2 + 7 + 0.5);
  });

  it('is not for someone close by', () => {
    place(ana, -10, -5);
    runUntil(carabao, 'attack');
    expect(ana.state.health).toBe(100);
  });
});

describe('spawning', () => {
  /** Zombies of a kind that are standing. */
  function count(kind: ZombieKind): number {
    return [...simulation.world.zombies.values()].filter(({ state }) => state.kind === kind).length;
  }

  /** A new match at nightfall. Its clock stands still. */
  function nightfall(night: number, players = 1): void {
    simulation = new Simulation({ random: () => roll, timeScale: 0 });
    for (let index = 0; index < players; index += 1) {
      simulation.addPlayer({ sessionId: `${index}`, uid: `uid-${index}`, displayName: 'Player' });
    }
    simulation.director.start(night);
    simulation.zombies.clear();
    simulation.director.update(1000);
    simulation.director.update(1000);
    expect(simulation.world.state.phase).toBe('night');
  }

  function goTo(progress: number): void {
    const { state } = simulation.world;
    state.phaseRemaining = state.phaseLength * (1 - progress);
    run(0.1);
  }

  it('makes one in four strays a dog from day 2', () => {
    const strays = (day: number): [walkers: number, dogs: number] => {
      simulation = new Simulation({ random: () => roll });
      simulation.addPlayer({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana' });
      simulation.addPlayer({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben' });
      simulation.director.start(day);
      return [count('walker'), count('dog')];
    };
    expect(strays(1)).toEqual([4, 0]);
    expect(strays(2)).toEqual([4, 1]);
    expect(strays(7)).toEqual([8, 2]);
  });

  it.each([6, 7])('sends one mutation two fifths into night %i', (night) => {
    nightfall(night);
    goTo(0.39);
    expect(count('mutation')).toBe(0);
    goTo(0.41);
    expect(count('mutation')).toBe(1);
    goTo(0.9);
    expect(count('mutation')).toBe(1);
  });

  it('sends none on night 5', () => {
    nightfall(5);
    goTo(0.9);
    expect(count('mutation')).toBe(0);
  });

  it('sends the mutation even when the town is full', () => {
    nightfall(6);
    for (let index = 0; index < 30; index += 1) spawnAt('walker', 40, -50 + index);
    const before = simulation.world.zombies.size;
    goTo(0.41);
    expect(simulation.world.zombies.size).toBe(before + 1);
    expect(count('mutation')).toBe(1);
  });

  it.each([
    [1, 1080],
    [3, 1944],
  ])('gives the mutation of night 6 for %i players %i health', (players, health) => {
    nightfall(6, players);
    goTo(0.41);
    const mutation = [...simulation.world.zombies.values()].find(
      ({ state }) => state.kind === 'mutation',
    );
    expect(mutation?.health).toBeCloseTo(health);
  });
});

describe('shooting', () => {
  it.each([
    ['carabao', true],
    ['walker', false],
  ] as const)('at 0.9 metres from the middle of a %s hits: %s', (kind, hit) => {
    place(ana, -4, -5);
    ana.state.activeSlot = 1;
    const target = spawnAt(kind, -14, -5);
    simulation.combat.attack(ana, { yaw: Math.atan2(-10, 0.9), pitch: 0.05 });
    expect(target.health < ZOMBIES[kind].health).toBe(hit);
  });

  it.each([
    ['dog', 1.5, 0.4],
    ['carabao', 1.2, 1],
    ['carabao', 1.2, 0.4],
    ['crawler', 1.2, 0.2],
  ] as const)('down at a %s %s metres away, %s metres up, hits its body', (kind, away, aim) => {
    place(ana, -4, -5);
    ana.state.activeSlot = 1;
    const target = spawnAt(kind, -4 - away, -5);
    const pitch = Math.atan2(PLAYER_EYE_HEIGHT - aim, away);
    simulation.combat.attack(ana, { yaw: -Math.PI / 2, pitch });
    expect(target.health).toBe(ZOMBIES[kind].health - WEAPONS.pistol.damage);
  });
});
