import { beforeEach, describe, expect, it } from 'vitest';
import {
  BARRICADE_IDS,
  BARRICADE_MAX_HEALTH,
  bodyOf,
  countOf,
  distanceSquared,
  distanceToStructure,
  DRIVABLE,
  floorHeight,
  ITEM_SPAWNS,
  ItemState,
  isTownArea,
  getNight,
  PLAYER_RADIUS,
  RAMP,
  resolveCircle,
  ROADS,
  SAFEHOUSE,
  seatPosition,
  STASH,
  stepVehicle,
  VEHICLE_KINDS,
  VEHICLES,
  WORLD_HALF_SIZE,
  type ItemKind,
  type VehicleKind,
  type VehicleMotion,
} from '@brownout/shared';
import { addItem, clearSlot, removeItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { FlowField } from '../src/zombies/FlowField.js';
import {
  ana,
  ben,
  board,
  join,
  newMatch,
  play,
  press,
  seeded,
  send,
  simulation,
  standAt,
  vehicle,
} from './garage.js';

const KEYS: readonly ItemKind[] = VEHICLE_KINDS.map((kind) => VEHICLES[kind].key);

beforeEach(newMatch);

function keysOnGround(): ItemKind[] {
  return [...simulation.world.state.items.values()]
    .map(({ kind }) => kind)
    .filter((kind) => KEYS.includes(kind));
}

/** Where a random drive from a random road ends. */
function wildDrive(kind: VehicleKind, seed: number): VehicleMotion {
  const random = seeded(seed + 1);
  for (let skip = 0; skip < 5; skip += 1) random();
  let motion: VehicleMotion = { ...VEHICLES[kind].parked, speed: 0 };
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const road = ROADS[Math.floor(random() * ROADS.length)]!;
    const start = {
      x: road.x + (random() - 0.5) * road.width,
      z: road.z + (random() - 0.5) * road.depth,
      yaw: (random() - 0.5) * Math.PI * 2,
      speed: 0,
    };
    const free = bodyOf(kind, start).every(
      ({ x, z, radius }) =>
        Math.max(Math.abs(x), Math.abs(z)) + radius < WORLD_HALF_SIZE &&
        DRIVABLE.at(x, z).every((box) => distanceToStructure({ x, z }, box) > radius + 0.05),
    );
    if (!free) continue;
    motion = start;
    break;
  }
  let input = { throttle: 1, steer: 0 };
  for (let tick = 0; tick < 400; tick += 1) {
    if (tick % 15 === 0) {
      input = { throttle: random() < 0.8 ? 1 : -1, steer: Math.round(random() * 4 - 2) / 2 };
    }
    motion = stepVehicle(kind, motion, input, { running: true, others: [] }).motion;
  }
  return motion;
}

describe('keys', () => {
  it.each([1, 4, 7])('lie in their own places on the first day of night %i', (night) => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const match = new Simulation({ random: seeded(seed) });
      join(match, 'a');
      match.director.start(night);
      for (const kind of VEHICLE_KINDS) {
        const { key, keyPlaces } = VEHICLES[kind];
        const found = [...match.world.state.items.values()].filter((item) => item.kind === key);
        expect(found).toHaveLength(1);
        const spot = ITEM_SPAWNS.find(({ x, z }) => distanceSquared({ x, z }, found[0]!) < 0.01);
        expect(keyPlaces).toContain(isTownArea(spot!.area) ? 'town' : spot!.area);
        if (key === 'tricycleKey') expect(spot!.area).toBe('plaza');
      }
    }
  });

  it('stay where they lie, and come back only when they are nowhere', () => {
    const match = new Simulation({ random: seeded(3) });
    const cara = join(match, 'c');
    match.director.start(1);
    const { state } = match.world;
    const lying = (): Map<string, string> =>
      new Map(
        [...state.items]
          .filter(([, { kind }]) => KEYS.includes(kind))
          .map(([id, { kind, x, z }]) => [kind, `${id} ${x} ${z}`]),
      );
    const before = lying();
    expect(before.size).toBe(4);
    match.inventory.stock(getNight(1));
    expect(lying()).toEqual(before);

    const take = (kind: ItemKind): void => {
      for (const [id, item] of state.items) if (item.kind === kind) state.items.delete(id);
    };
    for (const key of KEYS) take(key);
    addItem(cara.state, 'tricycleKey', 1);
    state.stash.set('policeKey', 1);
    state.vehicles.get('sportsCar')!.locked = false;
    match.inventory.stock(getNight(1));
    expect([...lying().keys()]).toEqual(['motorcycleKey']);
    take('motorcycleKey');
    state.vehicles.get('sportsCar')!.trunk.set('motorcycleKey', 1);
    match.inventory.stock(getNight(1));
    expect(lying().size).toBe(0);
  });

  it('stay behind when their owner leaves the match', () => {
    addItem(ana.state, 'policeKey', 1);
    const { x, z } = ana.state;
    simulation.removePlayer('a');
    const [key] = [...simulation.world.state.items.values()];
    expect(key?.kind).toBe('policeKey');
    expect(key?.x).toBeCloseTo(x, 1);
    expect(key?.z).toBeCloseTo(z, 1);
    const back = join(simulation, 'a2');
    expect(countOf(back.state, 'policeKey')).toBe(0);
    const same = simulation.addPlayer({ sessionId: 'a3', uid: 'uid-a', displayName: 'Ana' });
    expect(countOf(same.state, 'policeKey')).toBe(0);
    expect(keysOnGround()).toEqual(['policeKey']);
  });

  it('unlock their own vehicle for everyone, after 1.5 seconds, and are used up', () => {
    standAt(ana, 'policeCar');
    addItem(ana.state, 'tricycleKey', 1);
    play(2, [ana, { interact: true }]);
    expect(vehicle('policeCar').locked).toBe(true);
    addItem(ana.state, 'policeKey', 1);
    play(1.4, [ana, { interact: true }]);
    expect(vehicle('policeCar').locked).toBe(true);
    expect(ana.state.workProgress).toBeGreaterThan(0.8);
    play(0.5, [ana, { interact: true }]);
    expect(vehicle('policeCar').locked).toBe(false);
    expect(countOf(ana.state, 'policeKey')).toBe(0);
    expect(countOf(ana.state, 'tricycleKey')).toBe(1);
    // Still holding the button does not get in.
    expect(ana.state.vehicle).toBe('');
    board('policeCar', ben);
  });
});

describe('seats', () => {
  it.each(VEHICLE_KINDS)('fill up in order on a %s, driver first', (kind) => {
    const { seats } = VEHICLES[kind];
    const all = [ana, ben, ...['c', 'd', 'e'].map((id) => join(simulation, id))];
    const riders = all.slice(0, seats.length);
    board(kind, ...riders);
    riders.forEach(({ state }, index) => {
      expect(state.seat).toBe(index);
      const { x, y, z } = seatPosition(kind, vehicle(kind), index);
      expect([state.x, state.y, state.z]).toEqual([x, y, z]);
    });
    const late = all[seats.length]!;
    standAt(late, kind);
    press(late);
    expect(late.state.vehicle).toBe('');
  });

  it('go to only one of two who press at the same time', () => {
    vehicle('motorcycle').locked = false;
    const cara = join(simulation, 'c');
    for (const session of [ana, ben, cara]) standAt(session, 'motorcycle');
    press(ana, ben, cara);
    const seated = [ana, ben, cara].filter(({ state }) => state.vehicle === 'motorcycle');
    expect(seated.map(({ state }) => state.seat)).toEqual([0, 1]);
  });

  it('are taken and left with separate presses of the button', () => {
    vehicle('tricycle').locked = false;
    standAt(ana, 'tricycle');
    play(2, [ana, { interact: true }]);
    expect(ana.state.vehicle).toBe('tricycle');
    press(ana);
    expect(ana.state.vehicle).toBe('tricycle');
    press(ana);
    expect(ana.state.vehicle).toBe('');
    expect(ana.state.y).toBe(0);
  });

  it('are out of reach of whoever is behind a wall or too far away', () => {
    vehicle('tricycle').locked = false;
    Object.assign(ana.state, { x: vehicle('tricycle').x, z: vehicle('tricycle').z + 4 });
    press(ana);
    expect(ana.state.vehicle).toBe('');
    // Against the outside of the safehouse's east wall.
    Object.assign(vehicle('tricycle'), { x: 7.2, z: -13.6, yaw: 0 });
    Object.assign(ana.state, { x: 5.3, z: -13.6 });
    press(ana);
    expect(ana.state.vehicle).toBe('');
  });

  it('cannot be left at more than 3 metres per second', () => {
    board('policeCar', ana, ben);
    vehicle('policeCar').speed = 3.5;
    press(ana, ben);
    expect([ana.state.vehicle, ben.state.vehicle]).toEqual(['policeCar', 'policeCar']);
    vehicle('policeCar').speed = 2;
    send(ben, { interact: true });
    simulation.step();
    expect(ben.state.vehicle).toBe('');
  });

  it('are changed by a passenger with the jump button once the driver has left', () => {
    board('tricycle', ana, ben);
    play(0.2, [ben, { jump: true }]);
    expect(ben.state.seat).toBe(1);
    press(ana);
    expect(ana.state.vehicle).toBe('');
    play(0.1, [ben, { jump: true }]);
    expect(ben.state.seat).toBe(0);
  });

  it('are kept without a connection, while the vehicle rolls to a stop', () => {
    board('policeCar', ana, ben);
    play(1.5, [ana, { moveZ: 1 }]);
    const { speed } = vehicle('policeCar');
    expect(speed).toBeGreaterThan(5);
    simulation.setConnected('a', false);
    play(5);
    expect(vehicle('policeCar').speed).toBe(0);
    expect(ana.state.vehicle).toBe('policeCar');
    simulation.setConnected('a', true);
    play(1, [ana, { moveZ: -1 }]);
    expect(vehicle('policeCar').speed).toBeLessThan(-2);
  });

  it('does not freeze a moving vehicle when its driver stops sending', () => {
    board('policeCar', ana);
    vehicle('policeCar').speed = 5;
    play(4);
    expect(vehicle('policeCar').speed).toBe(0);
  });

  it('are lost by whoever goes down, dies or leaves', () => {
    // Someone has to be alive, or the match is over.
    const cara = join(simulation, 'c');
    board('policeCar', ana, ben);
    vehicle('policeCar').speed = 12;
    simulation.survival.damage(ben, 1000);
    simulation.step();
    expect([ben.state.status, ben.state.vehicle, ben.state.y]).toEqual(['downed', '', 0]);
    ana.state.status = 'dead';
    ben.state.status = 'dead';
    simulation.step();
    expect(ana.state.vehicle).toBe('');
    vehicle('policeCar').speed = 0;
    board('policeCar', cara);
    simulation.removePlayer('c');
    const dan = join(simulation, 'd');
    board('policeCar', dan);
    expect(dan.state.seat).toBe(0);
  });

  it('are not taken back at dawn', () => {
    board('tricycle', ana);
    ana.state.status = 'dead';
    simulation.step();
    simulation.players.spawn(ana);
    expect([ana.state.vehicle, ana.state.y]).toEqual(['', 0]);
  });
});

describe('driving', () => {
  it('follows the inputs of the driver, one step for each', () => {
    board('sportsCar', ana, ben);
    let expected: VehicleMotion = { ...VEHICLES.sportsCar.parked, speed: 0 };
    for (let tick = 0; tick < 60; tick += 1) {
      const input = { moveZ: 1, moveX: tick > 30 ? 0.5 : 0 };
      send(ana, input);
      send(ben, { moveZ: -1, moveX: -1 });
      simulation.step();
      expected = stepVehicle(
        'sportsCar',
        expected,
        { throttle: input.moveZ, steer: input.moveX },
        { running: true, others: [] },
      ).motion;
      const { x, z, yaw, speed } = vehicle('sportsCar');
      expect({ x, z, yaw, speed }).toEqual(expected);
      expect(ana.state.lastInputSeq).toBe(ana.receivedSeq);
      const seat = seatPosition('sportsCar', expected, 1);
      expect([ben.state.x, ben.state.z]).toEqual([seat.x, seat.z]);
    }
  });

  it('needs fuel', () => {
    board('tricycle', ana);
    vehicle('tricycle').fuel = 0;
    play(1, [ana, { moveZ: 1 }]);
    expect(vehicle('tricycle').speed).toBe(0);
  });

  it('stops at another vehicle', () => {
    Object.assign(vehicle('policeCar'), { x: 9.5, z: -45, yaw: 0.5 });
    Object.assign(vehicle('tricycle'), { x: 9.5, z: -55, yaw: 0 });
    board('tricycle', ana);
    play(4, [ana, { moveZ: 1 }]);
    expect(vehicle('tricycle').z).toBeLessThan(-46);
    expect(vehicle('policeCar').z).toBe(-45);
  });

  it('keeps people on foot out of parked vehicles only', () => {
    const { x, z } = VEHICLES.policeCar.parked;
    Object.assign(ben.state, { x: x - 4, z });
    const across = { moveZ: 1, yaw: Math.PI / 2 };
    play(2, [ben, across]);
    expect(ben.state.x).toBeLessThan(x - 1);
    board('policeCar', ana);
    play(2, [ben, across]);
    expect(ben.state.x).toBeGreaterThan(x + 1);
  });

  it.each(['policeCar', 'sportsCar'] as const)(
    'does not lock anyone in the bunker with the wreck of a %s across the ramp',
    (kind) => {
      Object.assign(vehicle(kind), { x: RAMP.fromX + 0.95, z: RAMP.z, yaw: 0, health: 0 });
      const { x, z } = { x: RAMP.toX - 1, z: RAMP.z };
      Object.assign(ana.state, { x, z, y: floorHeight({ x, z }) });
      play(6, [ana, { moveZ: 1, yaw: Math.PI / 2 }]);
      expect(ana.state.x).toBeGreaterThan(RAMP.fromX + 3);
      expect(ana.state.y).toBe(0);
    },
  );

  it('does not squeeze the dead through a wall into the safehouse', () => {
    const { barricades } = simulation.world.state;
    for (const id of BARRICADE_IDS) barricades.set(id, BARRICADE_MAX_HEALTH);
    Object.assign(vehicle('policeCar'), { x: -7.25, z: -20, yaw: 0 });
    Object.assign(ana.state, { x: 0, z: -17 });
    for (const z of [-21, -20, -19]) {
      const { state } = simulation.zombies.spawn('walker', { x: -6.6, z }, 1);
      for (let tick = 0; tick < 20; tick += 1) {
        simulation.step();
        expect(state.x).toBeLessThan(-6);
      }
      simulation.zombies.clear();
    }
  });
});

describe('getting out', () => {
  it.each(VEHICLE_KINDS)(
    'of a %s always leads to free ground that is joined to the safehouse',
    (kind) => {
      const home = new FlowField(SAFEHOUSE, () => false);
      let refused = 0;
      for (let seed = 0; seed < 200; seed += 1) {
        const seat = seed % VEHICLES[kind].seats.length;
        const motion = wildDrive(kind, seed);
        for (const way of ['exit', 'eject'] as const) {
          Object.assign(vehicle(kind), { x: motion.x, z: motion.z, yaw: motion.yaw, speed: 0 });
          Object.assign(ana.state, { vehicle: kind, seat });
          if (way === 'exit' && !simulation.vehicles.exit(ana)) {
            refused += 1;
            continue;
          }
          if (way === 'eject') simulation.vehicles.eject(ana);
          expect(ana.state.vehicle).toBe('');
          const { state } = ana;
          const free = resolveCircle(state, PLAYER_RADIUS);
          expect(Math.sqrt(distanceSquared(free, state))).toBeLessThan(0.02);
          expect(home.reaches(state)).toBe(true);
          expect(distanceSquared(state, motion)).toBeLessThan(4 ** 2);
          if (way === 'eject') continue;
          for (const circle of bodyOf(kind, motion)) {
            const gap = Math.sqrt(distanceSquared(circle, state)) - circle.radius - PLAYER_RADIUS;
            expect(gap).toBeGreaterThan(-0.02);
          }
        }
      }
      // There is nearly always room on one side or another.
      expect(refused).toBeLessThan(4);
    },
    20_000,
  );

  it('does not lead through a wall', () => {
    // Along the outside of the safehouse's west wall, just north of the hole in it.
    Object.assign(vehicle('policeCar'), { x: -7.3, z: -14, yaw: 0 });
    board('policeCar', ana);
    press(ana);
    expect(ana.state.vehicle).toBe('');
    expect(ana.state.x).toBeLessThan(-6);
  });
});

describe('riders', () => {
  it('stop what they were doing when they get in', () => {
    vehicle('tricycle').locked = false;
    ana.state.activeSlot = 1;
    ana.state.slots[1]!.loaded = 1;
    simulation.combat.reload(ana);
    expect(ana.state.reloading).toBe(true);
    ana.work = { key: 'repair', seconds: 1 };
    standAt(ana, 'tricycle');
    press(ana);
    expect(ana.state.vehicle).toBe('tricycle');
    expect(ana.state.reloading).toBe(false);
    expect(ana.work).toBeNull();
    play(3);
    expect(ana.state.slots[1]!.loaded).toBe(1);
  });

  it('stop reloading when they take the wheel', () => {
    board('tricycle', ana, ben);
    ben.state.activeSlot = 1;
    ben.state.slots[1]!.loaded = 1;
    simulation.reload(ben);
    expect(ben.state.reloading).toBe(true);
    press(ana);
    send(ben, { jump: true });
    play(3);
    expect(ben.state.seat).toBe(0);
    expect(ben.state.reloading).toBe(false);
    expect(ben.state.slots[1]!.loaded).toBe(1);
  });

  it('can shoot as passengers, but not while driving', () => {
    board('tricycle', ana, ben);
    for (const session of [ana, ben]) {
      session.state.activeSlot = 1;
      simulation.combat.attack(session, { yaw: 0, pitch: 0 });
    }
    expect(ana.state.slots[1]!.loaded).toBe(ben.state.slots[1]!.loaded + 1);
  });

  it('can eat and heal, but reach nothing outside', () => {
    board('tricycle', ana, ben);
    const { x, z } = ben.state;
    simulation.world.state.items.set('i', new ItemState({ kind: 'wood', x, z }));
    const cara = join(simulation, 'c');
    Object.assign(cara.state, { x: x + 1.5, z, status: 'downed', bleedout: 30 });
    vehicle('tricycle').speed = 3.5;
    play(0.5, [ben, { interact: true }]);
    expect(simulation.world.state.items.has('i')).toBe(true);
    expect(cara.state.reviveProgress).toBe(0);
    ben.state.hunger = 20;
    const slot = ben.state.slots.findIndex(({ kind }) => kind === 'sardines');
    simulation.inventory.use(ben, slot);
    expect(ben.state.hunger).toBeGreaterThan(50);
  });

  it('look where they want', () => {
    board('tricycle', ana, ben);
    play(0.1, [ben, { yaw: 2, pitch: 0.3 }]);
    expect(ben.state.yaw).toBeCloseTo(2);
    expect(ben.state.pitch).toBeCloseTo(0.3);
  });
});

it('leaves everything else beside a vehicle as it was', () => {
  // Items first, then the vehicle.
  vehicle('tricycle').locked = false;
  standAt(ana, 'tricycle');
  const { x, z } = ana.state;
  simulation.world.state.items.set('i', new ItemState({ kind: 'wood', x, z }));
  press(ana);
  expect(countOf(ana.state, 'wood')).toBe(1);
  expect(ana.state.vehicle).toBe('');
  expect(removeItem(ana.state, 'wood', 1)).toBe(1);
  Object.assign(ana.state, { x: STASH.x, z: STASH.z + 1 });
  press(ana);
  expect(ana.state.vehicle).toBe('');
});

describe('trunks', () => {
  /** Empties a bag and puts these in its first slots. */
  function carry(session: PlayerSession, ...things: [ItemKind, number, number?][]): void {
    session.state.slots.forEach(clearSlot);
    things.forEach(([kind, quantity, loaded = 0], slot) => {
      Object.assign(session.state.slots[slot]!, { kind, quantity, loaded });
    });
  }

  function atTrunk(kind: VehicleKind, ...sessions: PlayerSession[]): void {
    vehicle(kind).locked = false;
    for (const session of sessions) standAt(session, kind, 'back');
  }

  it('hold 8 fuel cans in a tricycle, not 9', () => {
    atTrunk('tricycle', ana);
    for (let can = 0; can < 9; can += 1) {
      carry(ana, ['fuel', 1]);
      simulation.inventory.store(ana, 0);
      expect(countOf(ana.state, 'fuel')).toBe(can < 8 ? 0 : 1);
    }
    expect(vehicle('tricycle').trunk.get('fuel')).toBe(8);
  });

  it('take as much of a stack as fits', () => {
    atTrunk('motorcycle', ana);
    vehicle('motorcycle').trunk.set('fuel', 1);
    vehicle('motorcycle').trunk.set('wood', 3);
    carry(ana, ['wood', 5], ['scrap', 4]);
    simulation.inventory.store(ana, 0);
    expect(vehicle('motorcycle').trunk.get('wood')).toBe(5);
    expect(countOf(ana.state, 'wood')).toBe(3);
    simulation.inventory.store(ana, 1);
    expect(vehicle('motorcycle').trunk.has('scrap')).toBe(false);
    expect(countOf(ana.state, 'scrap')).toBe(4);
  });

  it('take a gun with its rounds or not at all', () => {
    atTrunk('motorcycle', ana);
    vehicle('motorcycle').trunk.set('fuel', 1);
    carry(ana, ['pistol', 1, 7]);
    simulation.inventory.store(ana, 0);
    expect(ana.state.slots[0]).toMatchObject({ kind: 'pistol', loaded: 7 });
    expect([...vehicle('motorcycle').trunk.keys()]).toEqual(['fuel']);
    vehicle('motorcycle').trunk.clear();
    simulation.inventory.store(ana, 0);
    expect(ana.state.slots[0]!.kind).toBe('');
    expect(vehicle('motorcycle').trunk.get('pistol')).toBe(1);
    expect(vehicle('motorcycle').trunk.get('pistolAmmo')).toBe(7);
    // A gun in a trunk still gets its ammunition placed.
    vehicle('motorcycle').trunk.set('sniper', 1);
    simulation.inventory.stock(getNight(1));
    const kinds = [...simulation.world.state.items.values()].map(({ kind }) => kind);
    expect(kinds).toContain('sniperAmmo');
  });

  it('give the last of something to one of two', () => {
    atTrunk('policeCar', ana, ben);
    vehicle('policeCar').trunk.set('cure', 1);
    carry(ana);
    carry(ben);
    simulation.inventory.take(ana, 'cure');
    simulation.inventory.take(ben, 'cure');
    expect([countOf(ana.state, 'cure'), countOf(ben.state, 'cure')]).toEqual([1, 0]);
    expect(vehicle('policeCar').trunk.size).toBe(0);
  });

  it('are out of reach while locked, from the side and from a seat', () => {
    const { trunk } = vehicle('policeCar');
    trunk.set('cure', 5);
    const taken = (): number => {
      carry(ana);
      simulation.inventory.take(ana, 'cure');
      return countOf(ana.state, 'cure');
    };
    standAt(ana, 'policeCar', 'back');
    expect(taken()).toBe(0);
    vehicle('policeCar').locked = false;
    expect(taken()).toBe(1);
    standAt(ana, 'policeCar', 'side');
    expect(taken()).toBe(0);
    standAt(ana, 'policeCar', 'front');
    expect(taken()).toBe(0);
    board('policeCar', ana);
    expect(taken()).toBe(0);
    // Nor is the stash in reach from a seat.
    simulation.world.state.stash.set('cure', 5);
    Object.assign(ana.state, { x: STASH.x, z: STASH.z + 1 });
    expect(taken()).toBe(0);
  });

  it('of a wreck keep what is in them and still open', () => {
    atTrunk('policeCar', ana);
    vehicle('policeCar').trunk.set('cure', 2);
    simulation.vehicles.damage('policeCar', 1000);
    carry(ana);
    simulation.inventory.take(ana, 'cure');
    expect(countOf(ana.state, 'cure')).toBe(1);
  });

  it('never lose or copy anything', () => {
    const random = seeded(11);
    const cara = join(simulation, 'c');
    const team = [ana, ben, cara];
    atTrunk('tricycle', ana, ben);
    Object.assign(cara.state, { x: STASH.x, z: STASH.z + 1 });
    const kinds: ItemKind[] = ['fuel', 'wood', 'pistolAmmo', 'water', 'cure', 'scrap'];
    carry(ana, ['fuel', 1], ['wood', 5], ['pistolAmmo', 60], ['pistol', 1, 5]);
    carry(ben, ['fuel', 1], ['fuel', 1], ['water', 4], ['pistolAmmo', 13]);
    carry(cara, ['cure', 3], ['scrap', 10], ['wood', 2], ['pistol', 1, 7]);
    const { stash } = simulation.world.state;
    const totals = (): Map<string, number> => {
      const sums = new Map<string, number>();
      const add = (kind: string, count: number): void => {
        if (kind !== '' && count > 0) sums.set(kind, (sums.get(kind) ?? 0) + count);
      };
      for (const { state } of team) {
        state.slots.forEach(({ kind, quantity, loaded }) => {
          add(kind, quantity);
          add('pistolAmmo', loaded);
        });
      }
      stash.forEach((count, kind) => add(kind, count));
      vehicle('tricycle').trunk.forEach((count, kind) => add(kind, count));
      return new Map([...sums].sort());
    };
    const before = totals();
    for (let action = 0; action < 300; action += 1) {
      const session = team[Math.floor(random() * 3)]!;
      if (random() < 0.5) simulation.inventory.store(session, Math.floor(random() * 10));
      else simulation.inventory.take(session, kinds[Math.floor(random() * kinds.length)]!);
      if (action % 50 === 49) {
        // They trade places, so things move from the stash to the trunk and back.
        [ana, cara].forEach(({ state }) => {
          const wasAtStash = state.z < -15;
          if (wasAtStash) standAt(ana.state === state ? ana : cara, 'tricycle', 'back');
          else Object.assign(state, { x: STASH.x, y: 0, z: STASH.z + 1 });
        });
      }
      expect(totals()).toEqual(before);
    }
    expect(vehicle('tricycle').trunk.size).toBeGreaterThan(0);
  });
});
