import { beforeEach, describe, expect, it } from 'vitest';
import {
  openingAt,
  safehouseOpening,
  BLEEDOUT_SECONDS,
  countOf,
  FUEL_SECONDS_PER_CAN,
  getNight,
  PLANK_HEALTH,
  STARVING_HEALTH_FLOOR,
  TICK_RATE,
  WALK_SPEED,
  WEAPONS,
  floorHeight,
  VEHICLE_KINDS,
  ZOMBIE_KINDS,
  type ItemKind,
  type PlayerInput,
} from '@brownout/shared';
import { validateMatchResult } from '../src/database/validateMatchResult.js';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { wakeAll, darken } from './garage.js';

function input(seq: number, overrides: Partial<PlayerInput> = {}): PlayerInput {
  return {
    seq,
    moveX: 0,
    moveZ: 0,
    yaw: 0,
    pitch: 0,
    sprint: false,
    jump: false,
    interact: false,
    ...overrides,
  };
}

/** For tests that compute a lot and would pass the normal 5 seconds on a busy computer. */
const SLOW_TEST_MS = 60_000;

function run(simulation: Simulation, seconds: number): void {
  for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) simulation.step();
}

/** Holds the interact button. */
function interact(simulation: Simulation, session: PlayerSession, seconds = 0.05): void {
  for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) {
    simulation.players.queueInput(session, input(session.receivedSeq + 1, { interact: true }));
    simulation.step();
  }
  simulation.players.queueInput(session, input(session.receivedSeq + 1));
  simulation.step();
}

/** Where everyone starts with a pistol. */
const PISTOL = 1;

let simulation: Simulation;
let ana: PlayerSession;
let ben: PlayerSession;

beforeEach(() => {
  simulation = new Simulation({ random: () => 0.5 });
  ana = simulation.addPlayer({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana' });
  ben = simulation.addPlayer({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben' });
});

/** Starts a match without supplies or stray zombies, so a test controls everything in it. */
function startMatch(): void {
  simulation.director.start(1);
  wakeAll(simulation);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
}

function give({ state }: PlayerSession, kind: ItemKind, quantity: number): void {
  expect(addItem(state, kind, quantity)).toBe(quantity);
}

/** Skips phases without simulating them, so nobody has to fight. */
function skipPhase(): void {
  simulation.director.update(simulation.world.state.phaseRemaining);
}

describe('lobby', () => {
  it('starts only for the host, once everyone else is ready', () => {
    const { state } = simulation.world;
    simulation.start('a', 1);
    expect(state.phase).toBe('lobby');
    simulation.setReady('b', true);
    simulation.start('b', 1);
    expect(state.phase).toBe('lobby');
    simulation.setReady('b', false);
    simulation.start('a', 1);
    expect(state.phase).toBe('lobby');
    simulation.setReady('b', true);
    simulation.start('a', 1);
    expect(state.phase).toBe('day');
  });

  it('does not wait for someone who lost their connection', () => {
    simulation.setConnected('b', false);
    simulation.start('a', 1);
    expect(simulation.world.state.phase).toBe('day');
  });
});

describe('movement authority', () => {
  it('ignores repeated and out-of-order inputs', () => {
    simulation.players.queueInput(ana, input(5));
    simulation.players.queueInput(ana, input(5));
    simulation.players.queueInput(ana, input(4));
    expect(ana.inputs).toHaveLength(1);
  });

  it('does not let a flood of inputs outrun real time', () => {
    Object.assign(ana.state, { x: 0, z: -5 });
    let seq = 0;
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      for (let extra = 0; extra < 5; extra += 1) {
        simulation.players.queueInput(ana, input(++seq, { moveX: -1 }));
      }
      simulation.step();
    }
    expect(Math.abs(ana.state.x)).toBeGreaterThan(WALK_SPEED * 0.9);
    expect(Math.abs(ana.state.x)).toBeLessThanOrEqual(WALK_SPEED * 1.001);
  });

  it('acknowledges input from downed players without moving them', () => {
    startMatch();
    simulation.survival.damage(ana, 999);
    const { x, z } = ana.state;
    simulation.players.queueInput(ana, input(1, { moveZ: 1 }));
    simulation.step();
    expect(ana.state).toMatchObject({ x, z, lastInputSeq: 1, status: 'downed' });
  });
});

describe('combat', () => {
  beforeEach(() => {
    startMatch();
    // The west side of the plaza, facing an open street.
    Object.assign(ana.state, { x: -12, z: -4 });
    Object.assign(ben.state, { x: 44, z: -56 });
  });

  it('cannot attack faster than the weapon allows', () => {
    ana.state.activeSlot = PISTOL;
    for (let shot = 0; shot < 10; shot += 1) simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(ana.state.slots[PISTOL]?.loaded).toBe(WEAPONS.pistol.magazineSize - 1);
  });

  it('kills a zombie with body shots, credits the shooter and removes the body later', () => {
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: 4 }, 1);
    ana.state.activeSlot = PISTOL;
    for (let shot = 0; shot < 3; shot += 1) {
      expect(simulation.world.zombies.size).toBe(1);
      simulation.combat.attack(ana, { yaw: 0, pitch: 0.06 });
      simulation.world.now += WEAPONS.pistol.cooldownMs;
    }
    expect(simulation.world.zombies.size).toBe(0);
    expect(zombie.state.mode).toBe('dead');
    expect(ana.tally.zombiesKilled).toBe(1);
    run(simulation, 2);
    expect(simulation.world.state.zombies.size).toBe(0);
  });

  it('does not shoot through buildings', () => {
    Object.assign(ana.state, { x: 0, z: 22 });
    simulation.zombies.spawn('walker', { x: 0, z: 50 }, 1);
    ana.state.activeSlot = PISTOL;
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(simulation.drainEvents().at(-1)?.payload).toMatchObject({ hit: false });
  });

  it('reaches a crawler with a level swing, but not something behind the player', () => {
    const crawler = simulation.zombies.spawn('crawler', { x: -12, z: -2.5 }, 1);
    simulation.combat.attack(ana, { yaw: Math.PI, pitch: 0 });
    expect(simulation.world.zombies.size).toBe(1);
    simulation.world.now += WEAPONS.bolo.cooldownMs;
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(crawler.state.mode).toBe('dead');
  });

  it('reloads from the bag', () => {
    ana.state.activeSlot = PISTOL;
    ana.state.slots[PISTOL]!.loaded = 2;
    simulation.combat.reload(ana);
    run(simulation, WEAPONS.pistol.reloadMs / 1000 + 0.1);
    expect(ana.state.slots[PISTOL]?.loaded).toBe(12);
    expect(countOf(ana.state, 'pistolAmmo')).toBe(14);
    simulation.combat.reload(ana);
    expect(ana.state.reloading).toBe(false);
  });

  it('fires every gun as often as it should, until it is empty', () => {
    for (const id of ['shotgun', 'semiAuto', 'machineGun', 'sniper'] as const) {
      Object.assign(ana.state.slots[0]!, { kind: id, quantity: 1, loaded: 3 });
      ana.state.activeSlot = 0;
      for (let shot = 0; shot < 5; shot += 1) {
        simulation.world.now += WEAPONS[id].cooldownMs;
        simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
      }
      expect(
        simulation.drainEvents().filter(({ type }) => type === 'attackPerformed'),
      ).toHaveLength(3);
      expect(ana.state.slots[0]?.loaded).toBe(0);
    }
  });
});

describe('zombies', () => {
  beforeEach(() => {
    startMatch();
    darken(simulation);
    Object.assign(ana.state, { x: -12, z: -4, flashlightOn: false });
    Object.assign(ben.state, { x: 44, z: -56, flashlightOn: false });
  });

  /** A walker eight metres from Ana that faces her, or faces away. */
  function walkerNear(facing: boolean) {
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: 4 }, 1);
    zombie.state.yaw = facing ? Math.PI : 0;
    return zombie;
  }

  function modesDuring(seconds: number, zombie: ReturnType<typeof walkerNear>): string[] {
    const modes: string[] = [zombie.state.mode];
    for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) {
      simulation.step();
      if (modes.at(-1) !== zombie.state.mode) modes.push(zombie.state.mode);
    }
    return modes;
  }

  it('idles and patrols while nobody is around', () => {
    Object.assign(ana.state, { x: 50, z: -56 });
    const modes = modesDuring(30, walkerNear(true));
    expect(modes.slice(0, 2)).toEqual(['idle', 'patrol']);
  });

  it('detects a player it can see, gives chase and attacks', () => {
    const modes = modesDuring(9, walkerNear(true));
    expect(modes.slice(0, 4)).toEqual(['idle', 'detect', 'chase', 'attack']);
    expect(ana.state.health).toBeLessThan(100);
  });

  it('does not notice a quiet player behind its back', () => {
    const zombie = walkerNear(false);
    run(simulation, 1);
    expect(zombie.state.mode).toBe('idle');
  });

  it('investigates a gunshot, searches and goes home', () => {
    const zombie = walkerNear(false);
    Object.assign(ana.state, { x: 50, z: 50 });
    simulation.world.makeNoise({ x: -12, z: 12 }, 38);
    const modes = modesDuring(30, zombie);
    expect(modes.slice(0, 5)).toEqual(['idle', 'investigate', 'search', 'return', 'idle']);
  });

  it('searches where it lost its target', () => {
    const zombie = walkerNear(true);
    run(simulation, 2.5);
    expect(zombie.state.mode).toBe('chase');
    Object.assign(ana.state, { x: 50, z: 50 });
    run(simulation, 2);
    // Gone from there too by the time it arrives.
    Object.assign(ana.state, { x: -100, z: -100 });
    expect(modesDuring(20, zombie)).toContain('search');
  });

  it('turns on whoever hurts it', () => {
    const zombie = walkerNear(false);
    simulation.zombies.damage(zombie, 5, ana);
    expect(zombie.state.mode).toBe('chase');
    expect(zombie.target).toBe('a');
  });

  it('gives the player time to step back from an attack', () => {
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: -2.6 }, 1);
    zombie.state.yaw = Math.PI;
    while (zombie.state.mode !== 'attack') simulation.step();
    Object.assign(ana.state, { z: -9 });
    run(simulation, 0.5);
    expect(ana.state.health).toBe(100);
  });

  it('cannot hit through a wall', () => {
    // Either side of the solid east wall of the safehouse.
    Object.assign(ana.state, { x: 5.4, z: -17 });
    const zombie = simulation.zombies.spawn('walker', { x: 6.7, z: -17 }, 1);
    simulation.zombies.damage(zombie, 1, ana);
    run(simulation, 1.5);
    expect(ana.state.health).toBe(100);
  });

  it('leave disconnected players alone', () => {
    simulation.setConnected('a', false);
    walkerNear(true);
    run(simulation, 6);
    expect(ana.state.health).toBe(100);
  });

  it.each([
    ['behind the church', { x: 0, z: 52 }, { x: 0, z: 22 }],
    ['inside the safehouse', { x: 0, z: -57 }, { x: 5.4, z: -21.4 }],
    ['beside the stash', { x: 56, z: 45 }, { x: -3, z: -21.3 }],
    ['on a crate', { x: -26, z: 55 }, { x: -4, z: 9.5 }],
    ['against the school wall', { x: 56, z: -40 }, { x: 32, z: -24.6 }],
    ['in the corner of the map', { x: 60, z: 112 }, { x: 119.6, z: 119.6 }],
  ])('find a way to a player %s', (_name, from, to) => {
    Object.assign(ana.state, to, { y: to.x === -4 ? 0.8 : 0 });
    const zombie = simulation.zombies.spawn('runner', from, 1);
    for (let second = 0; second < 60 && ana.state.health === 100; second += 1) {
      simulation.world.makeNoise(ana.state, 500);
      run(simulation, 1);
    }
    expect(ana.state.health, `stopped at ${zombie.state.x}, ${zombie.state.z}`).toBeLessThan(100);
  });
});

describe('barricades', () => {
  beforeEach(() => {
    startMatch();
    Object.assign(ana.state, { x: 0, z: -13, flashlightOn: false });
    Object.assign(ben.state, { x: 44, z: -56 });
  });

  it('go up one plank at a time', () => {
    give(ana, 'wood', 2);
    interact(simulation, ana, 1);
    expect(openingAt(simulation.world.state.openings, 'dalisay.front').boards).toBe(0);
    interact(simulation, ana, 1.6);
    expect(openingAt(simulation.world.state.openings, 'dalisay.front').boards).toBe(PLANK_HEALTH);
    expect(countOf(ana.state, 'wood')).toBe(1);
  });

  it('hold zombies off until they and the door are broken', () => {
    for (const id of ['front', 'back', 'side'] as const)
      simulation.openings.addPlank(safehouseOpening('dalisay', id));
    Object.assign(ana.state, { z: -16 });
    darken(simulation);
    const zombie = simulation.zombies.spawn('brute', { x: 0, z: -9 }, 1);
    simulation.zombies.damage(zombie, 1, ana);
    run(simulation, 3);
    expect(zombie.state.z).toBeGreaterThan(-12);
    expect(openingAt(simulation.world.state.openings, 'dalisay.front').boards).toBeLessThan(
      PLANK_HEALTH,
    );
    run(simulation, 21);
    expect(openingAt(simulation.world.state.openings, 'dalisay.front').boards).toBe(0);
    expect(ana.state.health).toBeLessThan(100);
  });

  it('do not stop players', () => {
    simulation.openings.toggle('dalisay.front');
    simulation.openings.addPlank('dalisay.front');
    for (let tick = 0; tick < 2 * TICK_RATE; tick += 1) {
      simulation.players.queueInput(ana, input(ana.receivedSeq + 1, { moveZ: 1 }));
      simulation.step();
    }
    expect(ana.state.z).toBeGreaterThan(-9);
  });
});

describe('survival', () => {
  beforeEach(startMatch);

  it('lets a teammate revive a downed player', () => {
    simulation.survival.damage(ana, 999);
    Object.assign(ben.state, { x: ana.state.x + 1, z: ana.state.z });
    interact(simulation, ben, 1);
    expect(ben.state.workProgress).toBe(0);
    expect(ana.state.status).toBe('downed');
    interact(simulation, ben, 3.2);
    expect(ana.state.status).toBe('alive');
    expect(ben.tally.revives).toBe(1);
  });

  it('kills a downed player who is not revived in time', () => {
    simulation.survival.damage(ana, 999);
    run(simulation, BLEEDOUT_SECONDS - 1);
    expect(ana.state.status).toBe('downed');
    run(simulation, 1.1);
    expect(ana.state.status).toBe('dead');
    expect(ana.tally.deaths).toBe(1);
  });

  it('keeps an item that would do nothing', () => {
    simulation.inventory.use(ana, 2);
    expect(countOf(ana.state, 'firstAidKit')).toBe(1);
    simulation.survival.damage(ana, 30);
    simulation.inventory.use(ana, 2);
    expect(ana.state).toMatchObject({ health: 100 });
    expect(countOf(ana.state, 'firstAidKit')).toBe(0);
  });

  it('makes players hungry and thirsty, and weakens those who ignore it', () => {
    run(simulation, 1);
    expect(ana.state.hunger).toBeLessThan(100);
    expect(ana.state.thirst).toBeLessThan(ana.state.hunger);

    Object.assign(ana.state, { hunger: 0, thirst: 0, health: STARVING_HEALTH_FLOOR + 1 });
    run(simulation, 5);
    expect(ana.state.weakened).toBe(true);
    expect(ana.state.health).toBe(STARVING_HEALTH_FLOOR);

    // Quenches some thirst as well.
    give(ana, 'fruitCocktail', 1);
    simulation.inventory.use(ana, 8);
    expect(ana.state).toMatchObject({ hunger: 25, thirst: 15 });
    run(simulation, 0.1);
    expect(ana.state.weakened).toBe(false);
  });
});

describe('generator', () => {
  it('needs repairs and fuel, and burns fuel only at night', () => {
    startMatch();
    const { state } = simulation.world;
    Object.assign(ana.state, { x: 0, z: 4 });
    // Three at a time, so that is two goes for six.
    give(ana, 'scrap', 7);
    give(ana, 'fuel', 1);
    interact(simulation, ana, 5);
    expect(state.scrapDelivered).toBe(getNight(1).scrapRequired);
    expect(countOf(ana.state, 'scrap')).toBe(1);
    expect(state).toMatchObject({ fuelDelivered: 1, generatorFuel: FUEL_SECONDS_PER_CAN });
    expect(ana.tally.fuelDelivered).toBe(1);

    skipPhase();
    run(simulation, 1);
    expect(state.generatorFuel).toBe(FUEL_SECONDS_PER_CAN);
    skipPhase();
    expect(state.phase).toBe('night');
    run(simulation, 1);
    expect(state.generatorFuel).toBeCloseTo(FUEL_SECONDS_PER_CAN - 1);
  });
});

describe('campaign', () => {
  it('runs day, dusk, night and dawn, then the next day', () => {
    simulation.director.start(1);
    const phases = [simulation.world.state.phase];
    for (let index = 0; index < 4; index += 1) {
      skipPhase();
      phases.push(simulation.world.state.phase);
    }
    expect(phases).toEqual(['day', 'dusk', 'night', 'dawn', 'day']);
    expect(simulation.world.state.night).toBe(2);
    expect(simulation.world.state.fuelRequired).toBe(getNight(2).fuelRequired);
  });

  it('attacks harder as a night goes on, and has a few strays by day', () => {
    simulation.director.start(1);
    const strays = simulation.world.zombiesSpawned;
    expect(strays).toBeGreaterThan(0);
    skipPhase();
    skipPhase();
    const spawnedIn = (seconds: number): number => {
      const before = simulation.world.zombiesSpawned;
      for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) {
        simulation.world.zombies.clear();
        for (const { state } of [ana, ben]) state.health = 100;
        simulation.step();
      }
      return simulation.world.zombiesSpawned - before;
    };
    const early = spawnedIn(30);
    simulation.world.state.phaseRemaining = 35;
    expect(spawnedIn(30)).toBeGreaterThan(early);
  });

  it('ends in victory after night seven with a result that passes validation', () => {
    simulation.director.start(1);
    while (simulation.world.isPlaying) skipPhase();
    const result = simulation.buildResult();
    expect(result).toMatchObject({ outcome: 'victory', finalNight: 7, nightsCompleted: 7 });
    expect(result?.players[0]).toMatchObject({
      completedNights: [1, 2, 3, 4, 5, 6, 7],
      nightsSurvived: 7,
      highestNightSurvived: 7,
    });
    expect(result && validateMatchResult(result)).toEqual([]);
  });

  it('ends in defeat when nobody is standing', () => {
    simulation.director.start(1);
    simulation.survival.damage(ana, 999);
    simulation.step();
    expect(simulation.world.state.phase).toBe('day');
    simulation.survival.damage(ben, 999);
    simulation.step();
    expect(simulation.world.state).toMatchObject({ phase: 'ended', outcome: 'defeat' });
  });

  it('brings the dead back at dawn without the night counting for them', () => {
    simulation.director.start(1);
    skipPhase();
    skipPhase();
    ana.state.status = 'dead';
    ana.state.hunger = 0;
    skipPhase();
    expect(ana.state).toMatchObject({ status: 'alive', health: 100 });
    expect(ana.state.hunger).toBeGreaterThan(0);
    expect(ana.tally.completedNights).toEqual([]);
    expect(ben.tally.completedNights).toEqual([1]);
  });

  it('records a match abandoned at dawn, including players who left', () => {
    simulation.director.start(1);
    for (let phase = 0; phase < 3; phase += 1) skipPhase();
    simulation.removePlayer('a');
    simulation.removePlayer('b');
    const result = simulation.buildResult();
    expect(result).toMatchObject({ outcome: 'abandoned', nightsCompleted: 1 });
    expect(result?.players).toHaveLength(2);
    expect(result && validateMatchResult(result)).toEqual([]);
  });

  it('counts a match that everyone left as abandoned, not lost', () => {
    startMatch();
    skipPhase();
    skipPhase();
    simulation.removePlayer('a');
    simulation.removePlayer('b');
    run(simulation, 1);
    expect(simulation.buildResult()).toMatchObject({ outcome: 'abandoned' });
  });

  it('does not record a match that never reached nightfall', () => {
    expect(simulation.buildResult()).toBeNull();
    simulation.director.start(1);
    expect(simulation.buildResult()).toBeNull();
    skipPhase();
    expect(simulation.buildResult()).toBeNull();
  });
});

describe('leaving and rejoining', () => {
  it('passes the host role on', () => {
    expect(simulation.world.state.hostSessionId).toBe('a');
    simulation.setConnected('a', false);
    expect(simulation.world.state.hostSessionId).toBe('b');
  });

  it('lets the same player go on where they were through a new connection', () => {
    simulation.setReady('a', true);
    const lobby = simulation.replacePlayer('a', {
      sessionId: 'a2',
      uid: 'uid-ana',
      displayName: 'Ana',
    });
    expect(simulation.world.state.hostSessionId).toBe('a2');
    expect(lobby.state.ready).toBe(true);
    expect([...simulation.world.state.players.keys()].sort()).toEqual(['a2', 'b']);

    startMatch();
    Object.assign(lobby.state, { x: 3, z: -30, yaw: 1 });
    simulation.inventory.drop(lobby, 2);
    const match = simulation.replacePlayer('a2', {
      sessionId: 'a3',
      uid: 'uid-ana',
      displayName: 'Ana',
    });
    expect(match.state).toMatchObject({ x: 3, z: -30, yaw: 1, status: 'alive' });
    expect(countOf(match.state, 'firstAidKit')).toBe(0);
    expect(simulation.world.state.hostSessionId).toBe('a3');
    expect(simulation.world.departed.size).toBe(0);
  });

  it('makes the match wait while nobody is connected', () => {
    startMatch();
    const { state } = simulation.world;
    simulation.setConnected('b', false);
    run(simulation, 1);
    const left = state.phaseRemaining;
    simulation.setConnected('a', false);
    run(simulation, 30);
    expect(state.phaseRemaining).toBe(left);
    simulation.setConnected('a', true);
    run(simulation, 1);
    expect(state.phaseRemaining).toBeLessThan(left);
  });

  it('cannot be used to revive or restock', () => {
    simulation.director.start(1);
    simulation.inventory.drop(ana, 2);
    simulation.inventory.use(ana, 1);
    Object.assign(ana.state, { backpack: 'hikingBackpack', vest: 'lightVest', clothing: 'hoodie' });
    ana.state.slots[25]!.kind = 'wood';
    ana.state.slots[25]!.quantity = 4;
    ana.tally.zombiesKilled = 3;
    simulation.survival.damage(ana, 999);
    simulation.removePlayer('a');
    const back = simulation.addPlayer({ sessionId: 'a2', uid: 'uid-ana', displayName: 'Ana' });
    expect(back.state.status).toBe('dead');
    expect(countOf(back.state, 'firstAidKit')).toBe(0);
    expect(countOf(back.state, 'wood')).toBe(4);
    expect(back.state.slots[1]).toMatchObject({ kind: 'pistol', loaded: 12 });
    expect(back.state).toMatchObject({
      activeSlot: 1,
      backpack: 'hikingBackpack',
      vest: 'lightVest',
      clothing: 'hoodie',
    });
    expect(back.tally.zombiesKilled).toBe(3);
    expect(simulation.buildResult()).toBeNull();
    expect(simulation.world.departed.size).toBe(0);
  });
});

describe('a full room', () => {
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x: x * 112, z: z * 112 })));
  it.each([
    ['together', [], false],
    ['spread over the map', [...corners, { x: -93, z: -81 }, { x: 0, z: 100 }], false],
    ['driving four vehicles', [], true],
    ['among eight fires', [], false],
  ] as const)(
    'simulates eight players and the largest horde well within a tick, %s',
    (name, places, driving) => {
      const full = new Simulation();
      const sessions = Array.from({ length: 8 }, (_, index) =>
        full.addPlayer({ sessionId: `${index}`, uid: `u${index}`, displayName: 'Player' }),
      );
      full.director.start(7);
      full.director.update(1000);
      full.director.update(1000);
      expect(full.world.state.phase).toBe('night');
      places.forEach((at, index) => {
        Object.assign(sessions[index]?.state ?? {}, at, { y: floorHeight(at) });
      });
      if (driving) {
        sessions.forEach(({ state }, index) => {
          state.vehicle = VEHICLE_KINDS[index % 4]!;
          state.seat = Math.floor(index / 4);
        });
      }
      const night = getNight(7);
      for (let index = 0; index < 90; index += 1) {
        full.zombies.spawn(
          ZOMBIE_KINDS[index % ZOMBIE_KINDS.length] ?? 'walker',
          { x: (index % 10) * 5 - 20, z: -50 + (index % 3) },
          night.night,
        );
      }
      let seq = 0;
      const ticks = 20 * TICK_RATE;
      // Processor time and not the clock, so a busy computer does not fail the test.
      const before = process.cpuUsage();
      for (let tick = 0; tick < ticks; tick += 1) {
        seq += 1;
        for (const [index, session] of sessions.entries()) {
          session.state.health = 100;
          const yaw = ((tick / 60 + index) % 6) - 3;
          // Only drivers' vehicles turn; everyone else walks where they look.
          const moveX = driving ? Math.sin(tick / 25) : 0;
          const moveZ = driving && tick % 200 >= 160 ? -1 : 1;
          full.players.queueInput(session, input(seq, { moveX, moveZ, sprint: true, yaw }));
        }
        if (name === 'among eight fires' && tick % 120 === 0) {
          for (let fire = 0; fire < 8; fire += 1) {
            full.fire.ignite({ x: fire * 4 - 16, z: tick / 20 - 30 }, 'u0');
          }
          // They would be gone too soon.
          full.world.zombies.forEach((zombie) => void (zombie.health = 10_000));
        }
        full.world.state.vehicles.forEach((vehicle) => {
          vehicle.health = 500;
          vehicle.fuel = 60;
        });
        full.step();
      }
      const { user, system } = process.cpuUsage(before);
      const average = (user + system) / 1000 / ticks;
      console.log(
        `tick: ${average.toFixed(2)} ms on average, ${full.world.zombies.size} zombies, ${name}`,
      );
      // A tick lasts 50 ms. The margin leaves room for a slower server and several rooms.
      expect(average).toBeLessThan(15);
    },
    SLOW_TEST_MS,
  );
});

describe('zombie replication', () => {
  /** Counts how often a walking zombie's position changes for clients within a second. */
  function updatesPerSecond(distance: number): number {
    startMatch();
    ben.state.connected = false;
    const zombie = simulation.zombies.spawn('walker', { x: 0, z: 0 }, 1);
    let updates = 0;
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      // Moved by hand, so the distance to the players stays as the test wants it.
      zombie.state.x = tick * 0.01;
      zombie.state.z = 0;
      for (const { state } of [ana, ben]) Object.assign(state, { x: distance, z: 0 });
      const before = zombie.replica.x;
      simulation.zombies.update(0);
      if (zombie.replica.x !== before) updates += 1;
    }
    return updates;
  }

  it('sends the movement of distant zombies less often', () => {
    const near = updatesPerSecond(5);
    const middle = updatesPerSecond(20);
    const far = updatesPerSecond(60);
    expect(near).toBeGreaterThanOrEqual(TICK_RATE - 1);
    expect(middle).toBeCloseTo(TICK_RATE / 2, -1);
    expect(far).toBeCloseTo(TICK_RATE / 4, -1);
    expect(far).toBeLessThan(middle);
  });

  it('shows at once that a zombie died, however far away', () => {
    startMatch();
    for (const { state } of [ana, ben]) Object.assign(state, { x: 60, z: 0 });
    const zombie = simulation.zombies.spawn('walker', { x: 0, z: 0 }, 1);
    simulation.zombies.damage(zombie, 10_000, ana);
    expect(simulation.world.state.zombies.get(zombie.id)?.mode).toBe('dead');
  });
});
