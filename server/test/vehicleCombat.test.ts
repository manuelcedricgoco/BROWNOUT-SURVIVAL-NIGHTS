import { beforeEach, describe, expect, it } from 'vitest';
import {
  safehouseOpening,
  BARRICADE_IDS,
  BARRICADES,
  bodyOf,
  countOf,
  distanceSquared,
  getNight,
  SAFEHOUSE,
  TICK_RATE,
  VEHICLES,
  ZOMBIE_KINDS,
  ZOMBIES,
  type VehicleKind,
  type ZombieKind,
} from '@brownout/shared';
import { addItem, clearSlot } from '../src/inventory/bag.js';
import type { ZombieEntity } from '../src/rooms/World.js';
import { Simulation } from '../src/rooms/Simulation.js';
import {
  ana,
  ben,
  board,
  join,
  newMatch,
  park,
  play,
  press,
  seeded,
  send,
  simulation,
  standAt,
  vehicle,
  boardUp,
  darken,
} from './garage.js';

beforeEach(newMatch);

const spawn = (kind: ZombieKind, x: number, z: number, health = 1): ZombieEntity =>
  simulation.zombies.spawn(kind, { x, z }, health);

/** On a straight, empty road, facing north. */
function onRoad(kind: VehicleKind, speed = 0, z = -85): void {
  park(kind, { x: -63, z, yaw: 0, speed });
}

function until(done: () => boolean, seconds: number, step: () => void): number {
  for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) {
    if (done()) return tick / TICK_RATE;
    step();
  }
  return Infinity;
}

describe('fuel', () => {
  it('lasts 45 seconds at first and burns only while someone is at the wheel', () => {
    expect(vehicle('tricycle').fuel).toBe(45);
    play(5);
    expect(vehicle('tricycle').fuel).toBe(45);
    board('tricycle', ana, ben);
    const before = vehicle('tricycle').fuel;
    play(10);
    expect(before - vehicle('tricycle').fuel).toBeCloseTo(10, 0);
    press(ana);
    expect(ana.state.vehicle).toBe('');
    const left = vehicle('tricycle').fuel;
    play(5);
    expect(vehicle('tricycle').fuel).toBe(left);
    board('tricycle', ana);
    play(40);
    expect(vehicle('tricycle').fuel).toBe(0);
    play(1, [ana, { moveZ: 1 }]);
    expect(vehicle('tricycle').speed).toBe(0);
  });

  it('is poured in by the driver in 2 seconds while standing', () => {
    board('policeCar', ana, ben);
    addItem(ana.state, 'fuel', 2);
    vehicle('policeCar').fuel = 10;
    simulation.reload(ben);
    play(3);
    expect(vehicle('policeCar').fuel).toBeLessThan(10);
    vehicle('policeCar').fuel = 10;
    simulation.reload(ana);
    play(1.8);
    expect(ana.state.workProgress).toBeGreaterThan(0.8);
    expect(countOf(ana.state, 'fuel')).toBe(2);
    play(0.4);
    expect(ana.state.workProgress).toBe(0);
    expect(countOf(ana.state, 'fuel')).toBe(1);
    expect(vehicle('policeCar').fuel).toBeCloseTo(53, 0);
    expect(ana.tally.fuelDelivered).toBe(0);
  });

  it('never goes above 90 seconds, and is not wasted on a full tank', () => {
    board('policeCar', ana);
    addItem(ana.state, 'fuel', 3);
    vehicle('policeCar').fuel = 80;
    simulation.reload(ana);
    play(2.1);
    expect(vehicle('policeCar').fuel).toBeGreaterThan(89);
    expect(vehicle('policeCar').fuel).toBeLessThanOrEqual(90);
    expect(countOf(ana.state, 'fuel')).toBe(2);
    simulation.reload(ana);
    play(2.1);
    expect(countOf(ana.state, 'fuel')).toBe(2);
  });

  it('comes from the trunk when the driver has none', () => {
    board('tricycle', ana);
    vehicle('tricycle').fuel = 0;
    simulation.reload(ana);
    play(2.1);
    expect(vehicle('tricycle').fuel).toBe(0);
    vehicle('tricycle').trunk.set('fuel', 2);
    simulation.reload(ana);
    play(2.1);
    expect(vehicle('tricycle').fuel).toBeGreaterThan(44);
    expect(vehicle('tricycle').trunk.get('fuel')).toBe(1);
    vehicle('tricycle').fuel = 0;
    simulation.reload(ana);
    play(2.1);
    expect(vehicle('tricycle').trunk.has('fuel')).toBe(false);
  });

  it('stays in the can when the driver moves on or gets out', () => {
    board('policeCar', ana);
    addItem(ana.state, 'fuel', 1);
    simulation.reload(ana);
    play(1);
    play(1.5, [ana, { moveZ: 1 }]);
    expect(countOf(ana.state, 'fuel')).toBe(1);
    expect(ana.state.workProgress).toBe(0);
    vehicle('policeCar').speed = 0;
    simulation.reload(ana);
    play(1);
    press(ana);
    play(2);
    expect(countOf(ana.state, 'fuel')).toBe(1);
  });

  it('cannot be poured at night, but at dusk and at dawn', () => {
    board('policeCar', ana);
    const { state } = simulation.world;
    for (const [phase, left] of [
      ['night', 1],
      ['dusk', 0],
      ['night', 1],
      ['dawn', 0],
    ] as const) {
      ana.state.slots.forEach(clearSlot);
      addItem(ana.state, 'fuel', 1);
      vehicle('policeCar').fuel = 20;
      state.phase = phase;
      state.phaseRemaining = 100;
      simulation.reload(ana);
      play(2.1);
      expect(countOf(ana.state, 'fuel'), phase).toBe(left);
    }
    // Nor carried on with after nightfall.
    ana.state.slots.forEach(clearSlot);
    addItem(ana.state, 'fuel', 1);
    vehicle('policeCar').fuel = 20;
    state.phase = 'dusk';
    state.phaseRemaining = 1;
    simulation.reload(ana);
    play(3);
    expect(state.phase).toBe('night');
    expect(countOf(ana.state, 'fuel')).toBe(1);
  });

  it.each([1, 7])('one tank does not last through night %i', (night) => {
    const match = new Simulation({ random: seeded(night) });
    const driver = join(match, 'a');
    match.director.start(night);
    const { state } = match.world;
    const car = state.vehicles.get('sportsCar')!;
    Object.assign(car, { fuel: 90, locked: false });
    Object.assign(driver.state, { vehicle: 'sportsCar', seat: 0 });
    addItem(driver.state, 'fuel', 3);
    car.trunk.set('fuel', 8);
    state.phase = 'dusk';
    state.phaseRemaining = 0.01;
    const drive = (): void => {
      Object.assign(driver.state, { health: 100 });
      Object.assign(car, { health: 300 });
      match.players.queueInput(driver, {
        seq: driver.receivedSeq + 1,
        moveX: 1,
        moveZ: 0.4,
        yaw: 0,
        pitch: 0,
        sprint: false,
        jump: false,
        interact: false,
      });
      match.reload(driver);
      match.step();
    };
    for (let tick = 0; tick < 93 * TICK_RATE; tick += 1) drive();
    expect(state.phase).toBe('night');
    expect(state.phaseRemaining).toBeGreaterThan(50);
    expect([car.fuel, car.speed]).toEqual([0, 0]);
  });
});

describe('an engine', () => {
  /** Whether a zombie this far from the police car comes to look. */
  function isHeard(distance: number, prepare: () => void): boolean {
    newMatch();
    darken(simulation);
    onRoad('policeCar', 0, -60);
    prepare();
    // Down the road, with nothing in between, and looking the other way.
    const zombie = spawn('walker', -63, -60 - distance);
    zombie.state.yaw = Math.PI;
    play(0.3);
    // Once it turned round it may see who sits in it.
    return zombie.state.mode !== 'idle';
  }

  it('is heard while driving, half as far while standing, and not without a driver', () => {
    expect(isHeard(15, () => undefined)).toBe(false);
    const running = (): void => board('policeCar', ana);
    expect(isHeard(17, running)).toBe(true);
    expect(isHeard(23, running)).toBe(false);
    const driving = (): void => {
      running();
      onRoad('policeCar', 10, -60);
    };
    expect(isHeard(36, driving)).toBe(true);
    expect(isHeard(44, driving)).toBe(false);
  });
});

describe('ramming', () => {
  it('kills a walker outright with a fast police car, and counts for the driver', () => {
    board('policeCar', ana, ben);
    onRoad('policeCar', 13);
    spawn('walker', -63, -79);
    play(0.5, [ana, { moveZ: 1 }]);
    expect(simulation.world.zombies.size).toBe(0);
    expect([ana.state.kills, ben.state.kills]).toEqual([1, 0]);
    expect(ana.tally.zombiesKilled).toBe(1);
    // A twentieth of 80, and the least it can be.
    expect(vehicle('policeCar').health).toBe(500 - 4);
    expect(vehicle('policeCar').speed).toBeGreaterThan(11);
  });

  it('takes several hits for a brute, and costs half of the speed', () => {
    board('policeCar', ana);
    onRoad('policeCar', 13);
    const brute = spawn('brute', -63, -78, getNight(4).healthMultiplier);
    const full = brute.health;
    let slowest = 13;
    for (let tick = 0; tick < 10; tick += 1) {
      play(0.05, [ana, { moveZ: 1 }]);
      slowest = Math.min(slowest, vehicle('policeCar').speed);
    }
    expect(brute.health).toBeCloseTo(full - 13 * 16, -1);
    // Not quite half, because the engine pushes on meanwhile.
    expect(slowest).toBeLessThan(8.5);
    expect(vehicle('policeCar').health).toBe(500 - 17);
    onRoad('policeCar', 13, brute.state.z - 5);
    play(0.5, [ana, { moveZ: 1 }]);
    expect(simulation.world.zombies.size).toBe(0);
  });

  it('hits the same zombie at most twice a second', () => {
    board('tricycle', ana);
    onRoad('tricycle', 9);
    const brute = spawn('brute', -63, -82, 20);
    const full = brute.health;
    for (let tick = 0; tick < 20; tick += 1) {
      vehicle('tricycle').speed = 5;
      play(0.05, [ana, { moveZ: 1 }]);
    }
    expect(full - brute.health).toBeGreaterThan(5 * 12);
    expect(full - brute.health).toBeLessThan(5 * 12 * 3);
  });

  it('does nothing at walking pace, and never harms people', () => {
    board('policeCar', ana);
    onRoad('policeCar', 3.5);
    const walker = spawn('walker', -63, -82);
    Object.assign(ben.state, { x: -63, z: -80.5 });
    play(0.4, [ana, { moveZ: 0.2 }]);
    expect(walker.health).toBe(80);
    onRoad('policeCar', 13);
    play(0.6, [ana, { moveZ: 1 }]);
    expect(ben.state.health).toBeGreaterThan(80);
    expect(ben.state.status).toBe('alive');
  });

  it('a wall costs health above 5 metres per second only', () => {
    board('policeCar', ana);
    // The southern fence of the camp.
    park('policeCar', { x: 95, z: 59, yaw: 0, speed: 4.5 });
    play(1, [ana, { moveZ: 0.2 }]);
    expect(vehicle('policeCar').health).toBe(500);
    park('policeCar', { x: 95, z: 59, yaw: 0, speed: 13 });
    play(0.5, [ana, { moveZ: 1 }]);
    const lost = 500 - vehicle('policeCar').health;
    expect(lost).toBeGreaterThan(40);
    expect(lost).toBeLessThan(50);
  });
});

describe('the dead', () => {
  /** Lets one zombie at a rider for some seconds. */
  function attack(kind: VehicleKind, by: ZombieKind, seconds: number): void {
    newMatch();
    board(kind, ana);
    onRoad(kind, 0, -60);
    const side = VEHICLES[kind].width / 2 + 1;
    spawn(by, -63 - side, -60);
    play(seconds);
  }

  it('bite riders on open seats, and the body of a car', () => {
    for (const kind of ['tricycle', 'motorcycle'] as const) {
      attack(kind, 'walker', 4);
      expect(ana.state.health).toBeLessThan(90);
      expect(vehicle(kind).health).toBe(VEHICLES[kind].health);
    }
    for (const kind of ['policeCar', 'sportsCar'] as const) {
      attack(kind, 'walker', 4);
      expect(ana.state.health).toBe(100);
      expect(ana.state.infected).toBe(false);
      const lost = VEHICLES[kind].health - vehicle(kind).health;
      expect(lost).toBeGreaterThan(0);
      expect(lost % ZOMBIES.walker.barricadeDamage).toBe(0);
    }
  });

  it('charge into the body of a car too', () => {
    newMatch();
    darken(simulation);
    board('policeCar', ana);
    onRoad('policeCar', 0, -60);
    spawn('carabao', -63, -72);
    until(
      () => vehicle('policeCar').health < 500,
      8,
      () => play(0.05),
    );
    expect(vehicle('policeCar').health).toBe(500 - 60);
    expect(ana.state.health).toBe(100);
  });

  it('infect riders with spores only on open seats', () => {
    for (const [kind, infected] of [
      ['policeCar', false],
      ['tricycle', true],
    ] as const) {
      newMatch();
      board(kind, ana);
      for (let count = 0; count < 20; count += 1) {
        const mushroom = spawn('mushroom', ana.state.x + 1.5, ana.state.z);
        simulation.zombies.damage(mushroom, 1000, ben);
      }
      expect(ana.state.infected).toBe(infected);
    }
  });

  it('throw everyone out of what they have wrecked', () => {
    board('policeCar', ana, ben);
    vehicle('policeCar').speed = 10;
    simulation.vehicles.damage('policeCar', 499);
    expect(ana.state.vehicle).toBe('policeCar');
    simulation.vehicles.damage('policeCar', 9);
    expect(vehicle('policeCar').health).toBe(0);
    expect([ana.state.vehicle, ben.state.vehicle]).toEqual(['', '']);
    play(5);
    expect(vehicle('policeCar').speed).toBe(0);
    standAt(ana, 'policeCar');
    press(ana);
    expect(ana.state.vehicle).toBe('');
  });

  it('are kept busy for a while, and mended with 1 scrap for 100 health', () => {
    vehicle('policeCar').locked = false;
    vehicle('policeCar').health = 0;
    standAt(ana, 'policeCar', 'front');
    addItem(ana.state, 'scrap', 7);
    play(1.4, [ana, { interact: true }]);
    expect(vehicle('policeCar').health).toBe(0);
    play(0.2, [ana, { interact: true }]);
    expect(vehicle('policeCar').health).toBe(100);
    expect(countOf(ana.state, 'scrap')).toBe(6);
    play(8, [ana, { interact: true }]);
    expect(vehicle('policeCar').health).toBe(500);
    expect(countOf(ana.state, 'scrap')).toBe(2);
  });

  it('walk round a parked vehicle, and break one that blocks the only way', () => {
    // Across the road, in the open.
    park('policeCar', { x: -63, z: -60, yaw: Math.PI / 2 });
    Object.assign(ana.state, { x: -63, z: -52 });
    const walker = spawn('walker', -63, -66);
    simulation.zombies.damage(walker, 1, ana);
    const seconds = until(
      () => distanceSquared(walker.state, ana.state) < 2 ** 2,
      20,
      () => {
        ana.state.health = 100;
        play(0.05);
      },
    );
    expect(seconds).toBeLessThan(15);
    expect(vehicle('policeCar').health).toBe(500);
  });

  it.each(ZOMBIE_KINDS)('%s never stand inside a vehicle', (kind) => {
    park('policeCar', { x: -63, z: -60, yaw: 0.6 });
    Object.assign(ana.state, { x: -63, z: -52 });
    const zombie = spawn(kind, -63, -66);
    simulation.zombies.damage(zombie, 1, ana);
    for (let tick = 0; tick < 120; tick += 1) {
      ana.state.health = 100;
      play(0.05);
      for (const circle of bodyOf('policeCar', vehicle('policeCar'))) {
        const gap = Math.sqrt(distanceSquared(circle, zombie.state)) - circle.radius;
        expect(gap).toBeGreaterThan(ZOMBIES[kind].radius - 0.05);
      }
    }
  });

  it('see through a flashlight that costs no battery while the engine runs', () => {
    board('policeCar', ana, ben);
    ana.state.battery = 0;
    simulation.survival.toggleFlashlight(ana);
    simulation.survival.toggleFlashlight(ben);
    const { battery } = ben.state;
    play(2);
    expect(ana.state.flashlightOn).toBe(true);
    expect(ana.state.battery).toBe(0);
    expect(ben.state.battery).toBeLessThan(battery);
    vehicle('policeCar').fuel = 0;
    play(0.1);
    expect(ana.state.flashlightOn).toBe(false);
  });
});

describe('nights', () => {
  function atNight(night: number, players: number, seed: number): Simulation {
    const match = new Simulation({ random: seeded(seed) });
    for (let index = 0; index < players; index += 1) join(match, `p${index}`);
    match.director.start(night);
    match.director.update(1000);
    match.director.update(1000);
    expect(match.world.state.phase).toBe('night');
    return match;
  }

  it.each([
    [4, 1],
    [4, 4],
    [7, 1],
    [7, 4],
  ])('cannot be waited out in a police car: night %i, %i players', (night, players) => {
    const match = atNight(night, players, night * 10 + players);
    const { state, sessions } = match.world;
    const car = state.vehicles.get('policeCar')!;
    Object.assign(car, { x: 0, z: 0, fuel: 90, locked: false });
    [...sessions.values()].forEach((session, seat) => {
      Object.assign(session.state, { vehicle: 'policeCar', seat });
    });
    let arrived = Infinity;
    let thrownOut = Infinity;
    for (let tick = 0; tick < 220 * TICK_RATE && thrownOut === Infinity; tick += 1) {
      match.step();
      if (car.health < 500) arrived = Math.min(arrived, tick / TICK_RATE);
      if (car.health <= 0) thrownOut = tick / TICK_RATE;
    }
    expect(thrownOut - arrived).toBeLessThan(90);
  });

  it.each(BARRICADE_IDS)('are not kept out by a police car parked at the %s', (opening) => {
    const match = atNight(4, 1, 5);
    const { state } = match.world;
    const [player] = [...match.world.sessions.values()];
    const { x, z } = BARRICADES[opening];
    const outside = { front: [0, 1.35], back: [0, -1.35], side: [-1.35, 0] }[opening];
    Object.assign(state.vehicles.get('policeCar')!, {
      x: x + outside[0]!,
      z: z + outside[1]!,
      yaw: opening === 'side' ? 0 : Math.PI / 2,
    });
    for (const id of BARRICADE_IDS) {
      if (id !== opening) boardUp(match, safehouseOpening('dalisay', id));
    }
    Object.assign(player!.state, { x: 0, z: -17 });
    const isInside = (): boolean =>
      [...match.world.zombies.values()].some(
        ({ state: at }) =>
          Math.abs(at.x - SAFEHOUSE.x) < SAFEHOUSE.width / 2 - 0.3 &&
          Math.abs(at.z - SAFEHOUSE.z) < SAFEHOUSE.depth / 2 - 0.3,
      );
    const seconds = until(isInside, 190, () => {
      player!.state.health = 100;
      match.step();
    });
    expect(seconds).toBeLessThan(190);
  });
});

it('does not let a driver reload a gun', () => {
  // A driver's shots and reloads are ignored, also when their hands were busy before.
  ana.state.activeSlot = 1;
  ana.state.slots[1]!.loaded = 1;
  board('tricycle', ana);
  send(ana);
  simulation.reload(ana);
  play(3);
  expect(ana.state.reloading).toBe(false);
  expect(ana.state.slots[1]!.loaded).toBe(1);
});
