import { expect, it } from 'vitest';
import { TICK_SECONDS, ZOMBIE_SPAWNS } from '@brownout/shared';
import { ZombieMover } from '../src/zombies/ZombieMover.js';
import { newMatch, simulation } from './garage.js';

/** Each needs a search of the whole island, so only a few of them get one in the same tick. */
const CROWD = 24;

it('lets many zombies with goals of their own wait for their turn, and then all of them go', () => {
  newMatch();
  const { world, openings, vehicles, zombies } = simulation;
  const mover = new ZombieMover(world, openings, vehicles);
  const crowd = ZOMBIE_SPAWNS.filter((_, index) => index % 6 === 0).slice(0, CROWD);
  expect(crowd).toHaveLength(CROWD);
  const walkers = crowd.map((at, index) => {
    const zombie = zombies.spawn('walker', at, 1);
    const { x, z } = crowd[(index + CROWD / 2) % CROWD]!;
    zombie.goal = { x, z };
    return zombie;
  });
  /** Those that know their way. The others go straight ahead until then. */
  const guided = (): number => mover['followed'].size;
  const tick = (): void => {
    world.now += TICK_SECONDS * 1000;
    for (const zombie of walkers) mover.walk(zombie, { pace: 1, hunting: true }, TICK_SECONDS);
  };
  tick();
  expect(guided()).toBeGreaterThan(0);
  expect(guided()).toBeLessThan(CROWD / 2);
  for (let count = 0; count < CROWD; count += 1) tick();
  expect(guided()).toBe(CROWD);
});
