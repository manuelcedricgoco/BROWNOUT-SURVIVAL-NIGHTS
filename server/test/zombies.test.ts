import { beforeEach, describe, expect, it } from 'vitest';
import { TICK_RATE, type ZombieKind } from '@brownout/shared';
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
