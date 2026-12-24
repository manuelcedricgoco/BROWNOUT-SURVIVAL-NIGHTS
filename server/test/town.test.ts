import { describe, expect, it } from 'vitest';
import {
  type Point,
  safehouseOpening,
  BARRICADE_IDS,
  chooseTownSchema,
  distanceSquared,
  distanceToStructure,
  findInteraction,
  heartOf,
  ITEM_SPAWNS,
  SAFEHOUSE,
  START_TOWN_IDS,
  TICK_RATE,
  TOWN_SITES,
  townAt,
  VEHICLES,
  type StartTownId,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { FlowField } from '../src/zombies/FlowField.js';
import { join, seeded, boardUp } from './garage.js';

function matchIn(town: StartTownId, timeScale = 1): Simulation {
  const match = new Simulation({ random: seeded(11), timeScale });
  join(match, 'a');
  join(match, 'b');
  match.chooseTown('a', town);
  return match;
}

describe('choosing a town', () => {
  it('is for the host, in the lobby, and among six', () => {
    const match = matchIn('dalisay');
    match.chooseTown('b', 'habagat');
    expect(match.world.state.town).toBe('dalisay');
    match.chooseTown('a', 'habagat');
    expect(match.world.state.town).toBe('habagat');
    match.director.start(1);
    match.chooseTown('a', 'ulap');
    expect(match.world.state.town).toBe('habagat');
    expect(chooseTownSchema.safeParse({ town: 'kalawang' }).success).toBe(false);
    expect(chooseTownSchema.safeParse({ town: 'toString' }).success).toBe(false);
  });

  it('counts for whoever joins later, and stays when the host leaves', () => {
    const match = matchIn('abuhan');
    const cara = join(match, 'c');
    expect(townAt(cara.state)).toBe('abuhan');
    match.removePlayer('a');
    expect(match.world.state.town).toBe('abuhan');
    match.chooseTown('b', 'hiraya');
    expect(townAt(cara.state)).toBe('hiraya');
  });
});

describe.each(START_TOWN_IDS)('a match that begins in %s', (town) => {
  const { safehouse, generator, barricades, stash, table } = heartOf(town);

  it('has everyone, two vehicles and their keys there', () => {
    const match = matchIn(town);
    match.director.start(1);
    const { state, sessions } = match.world;
    for (const { state: player } of sessions.values()) {
      expect(distanceToStructure(player, safehouse)).toBe(0);
    }
    for (const kind of ['tricycle', 'motorcycle'] as const) {
      const vehicle = state.vehicles.get(kind)!;
      expect(distanceSquared(vehicle, TOWN_SITES[town])).toBeLessThan(20 ** 2);
      const key = [...state.items.values()].find((item) => item.kind === VEHICLES[kind].key);
      const spot = ITEM_SPAWNS.find((at) => distanceSquared(at, key!) < 0.01);
      expect(spot?.region).toBe(town);
    }
  });

  it('offers its generator, stash, table and openings', () => {
    const match = matchIn(town);
    match.director.start(1);
    match.world.state.items.clear();
    const [ana] = [...match.world.sessions.values()];
    const { state } = match.world;
    /** From one place, looking at another. */
    const offered = (at: Point, towards: Point): unknown => {
      const yaw = Math.atan2(towards.x - at.x, towards.z - at.z);
      Object.assign(ana!.state, { x: at.x, z: at.z, yaw });
      return findInteraction(state, ana!.state, 'a')?.type;
    };
    addItem(ana!.state, 'fuel', 1);
    addItem(ana!.state, 'wood', 1);
    expect(offered({ x: generator.x, z: generator.z + 1.2 }, generator)).toBe('refuel');
    for (const id of BARRICADE_IDS) {
      const { x, z } = barricades[id];
      const towards = { x: x + (safehouse.x - x) * 0.2, z: z + (safehouse.z - z) * 0.2 };
      expect(offered(towards, { x, z }), id).toBe(id === 'side' ? 'board' : 'door');
      boardUp(match, safehouseOpening(town, id));
    }
    expect(offered({ x: stash.x, z: stash.z + 1 }, stash)).toBe('stash');
    expect(offered({ x: table.x - table.width / 2 - 0.8, z: table.z }, table)).toBe('table');
  });

  it('is joined to San Dalisay, and its horde gets to the players', () => {
    const way = new FlowField(SAFEHOUSE, () => 0, { reach: 720 });
    expect(way.reaches(safehouse)).toBe(true);
    const match = matchIn(town);
    match.director.start(3);
    match.zombies.clear();
    match.director.update(1000);
    match.director.update(1000);
    expect(match.world.state.phase).toBe('night');
    const [ana] = [...match.world.sessions.values()];
    let hurt = 0;
    while (hurt === 0 && match.world.state.phase === 'night') {
      match.step();
      hurt = 100 - ana!.state.health;
    }
    expect(hurt).toBeGreaterThan(0);
  });
});

describe('land', () => {
  const far = heartOf('abuhan').safehouse;
  const near = (match: Simulation, at: { x: number; z: number }) => ({
    items: [...match.world.state.items.values()].filter(
      (item) => distanceSquared(item, at) < 50 ** 2 && !item.kind.endsWith('Key'),
    ).length,
    zombies: [...match.world.zombies.values()].filter(
      ({ state }) => distanceSquared(state, at) < 50 ** 2,
    ).length,
  });
  const run = (match: Simulation, seconds: number): void => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) match.step();
  };

  it('is empty until someone comes near, and is filled once a day', () => {
    const match = matchIn('dalisay', 0);
    match.director.start(1);
    run(match, 1);
    expect(near(match, far)).toEqual({ items: 0, zombies: 0 });
    expect(match.containers.isFilled('abuhan')).toBe(false);
    expect(match.world.state.items.size).toBeLessThan(300);
    const [ana, ben] = [...match.world.sessions.values()];
    Object.assign(ana!.state, { x: far.x, z: far.z });
    run(match, 1);
    const found = near(match, far);
    expect(found.items).toBeGreaterThan(0);
    expect(match.containers.isFilled('abuhan')).toBe(true);
    expect(found.zombies).toBeGreaterThan(1);
    // Back and forth does not bring more.
    match.world.state.items.clear();
    Object.assign(ana!.state, { x: ben!.state.x, z: ben!.state.z });
    run(match, 1);
    Object.assign(ana!.state, { x: far.x, z: far.z });
    run(match, 1);
    expect(near(match, far).items).toBe(0);
  });

  it('brings finds but no residents at night', () => {
    const match = matchIn('dalisay', 0);
    match.director.start(1);
    match.director.update(1000);
    match.director.update(1000);
    expect(match.world.state.phase).toBe('night');
    const [ana] = [...match.world.sessions.values()];
    match.zombies.clear();
    Object.assign(ana!.state, { x: far.x, z: far.z });
    run(match, 0.6);
    expect(near(match, far).items).toBeGreaterThan(0);
    expect(match.containers.isFilled('abuhan')).toBe(true);
    expect(near(match, far).zombies).toBe(0);
  });

  it('leaves zombies standing where nobody is', () => {
    const match = matchIn('dalisay', 0);
    match.director.start(1);
    const zombie = match.zombies.spawn('walker', { x: far.x, z: far.z + 12 }, 1);
    zombie.goal = { x: far.x + 5, z: far.z + 12 };
    zombie.state.mode = 'investigate';
    zombie.modeUntil = Infinity;
    const { x, z } = zombie.state;
    run(match, 2);
    expect([zombie.state.x, zombie.state.z]).toEqual([x, z]);
  });
});
