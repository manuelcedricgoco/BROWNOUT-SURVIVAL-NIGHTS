import { beforeEach, describe, expect, it } from 'vitest';
import {
  BLEEDOUT_SECONDS,
  FUEL_SECONDS_PER_CAN,
  getNight,
  ITEM_KINDS,
  ItemState,
  NIGHTS,
  PLANK_HEALTH,
  STARTING_ITEMS,
  STARVING_HEALTH_FLOOR,
  STASH,
  TICK_RATE,
  WALK_SPEED,
  WEAPONS,
  distanceSquared,
  distanceToStructure,
  PLAYER_RADIUS,
  resolveCircle,
  STRUCTURES,
  WORLD_HALF_SIZE,
  ZOMBIE_SPAWNS,
  type ItemKind,
  type PlayerInput,
} from '@brownout/shared';
import { validateMatchResult } from '../src/database/validateMatchResult.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { FlowField } from '../src/zombies/FlowField.js';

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
  simulation.world.state.items.clear();
  simulation.zombies.clear();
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
    ana.state.weapon = 'pistol';
    for (let shot = 0; shot < 10; shot += 1) simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(ana.state.pistolMagazine).toBe(WEAPONS.pistol.magazineSize - 1);
  });

  it('kills a zombie with body shots, credits the shooter and removes the body later', () => {
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: 4 }, 1);
    ana.state.weapon = 'pistol';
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
    ana.state.weapon = 'pistol';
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

  it('reloads from the reserve and refuses a shotgun the player does not own', () => {
    simulation.combat.selectWeapon(ana, 'shotgun');
    expect(ana.state.weapon).toBe('bolo');
    simulation.combat.selectWeapon(ana, 'pistol');
    ana.state.pistolMagazine = 2;
    simulation.combat.reload(ana);
    run(simulation, WEAPONS.pistol.reloadMs / 1000 + 0.1);
    expect(ana.state.pistolMagazine).toBe(12);
    expect(ana.state.inventory.pistolAmmo).toBe(14);
  });
});

describe('zombies', () => {
  beforeEach(() => {
    startMatch();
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
    ['in the corner of the map', { x: 0, z: -57 }, { x: 59.6, z: 59.6 }],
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

describe('paths', () => {
  it(
    'lead from every edge of town to within reach of anywhere a player can stand',
    () => {
      const missed: string[] = [];
      for (let x = 0.5 - WORLD_HALF_SIZE; x < WORLD_HALF_SIZE; x += 0.75) {
        for (let z = 0.5 - WORLD_HALF_SIZE; z < WORLD_HALF_SIZE; z += 0.75) {
          const spot = { x, z };
          // Open ground is easy. What matters is standing against something, or on a crate.
          const touching = STRUCTURES.filter((box) => distanceToStructure(spot, box) < 1);
          if (touching.length === 0) continue;
          const feet = touching.some((box) => box.kind === 'crate') ? 0.8 : 0;
          const settled = resolveCircle(spot, PLAYER_RADIUS, undefined, feet);
          if (distanceSquared(settled, spot) > 1e-6) continue;

          const field = new FlowField(spot, () => false);
          const spawn = ZOMBIE_SPAWNS[missed.length % ZOMBIE_SPAWNS.length] ?? { x: 0, z: -57 };
          let at: { x: number; z: number } = spawn;
          for (let next = field.nextWaypoint(at); next; next = field.nextWaypoint(at)) at = next;
          if (Math.sqrt(distanceSquared(at, spot)) > 2) missed.push(`${x}, ${z}`);
        }
      }
      expect(missed).toEqual([]);
    },
    SLOW_TEST_MS,
  );
});

describe('barricades', () => {
  beforeEach(() => {
    startMatch();
    Object.assign(ana.state, { x: 0, z: -13, flashlightOn: false });
    Object.assign(ben.state, { x: 44, z: -56 });
  });

  it('go up one plank at a time', () => {
    ana.state.inventory.wood = 2;
    interact(simulation, ana, 1);
    expect(simulation.world.state.barricades.get('front')).toBe(0);
    interact(simulation, ana, 1.6);
    expect(simulation.world.state.barricades.get('front')).toBe(PLANK_HEALTH);
    expect(ana.state.inventory.wood).toBe(1);
  });

  it('hold zombies off until they are broken', () => {
    for (const id of ['front', 'back', 'side'] as const) simulation.barricades.addPlank(id);
    Object.assign(ana.state, { z: -16 });
    const zombie = simulation.zombies.spawn('brute', { x: 0, z: -9 }, 1);
    simulation.zombies.damage(zombie, 1, ana);
    run(simulation, 3);
    expect(zombie.state.z).toBeGreaterThan(-12);
    expect(simulation.world.state.barricades.get('front')).toBeLessThan(PLANK_HEALTH);
    run(simulation, 12);
    expect(simulation.world.state.barricades.get('front')).toBe(0);
    expect(ana.state.health).toBeLessThan(100);
  });

  it('do not stop players', () => {
    simulation.barricades.addPlank('front');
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
    simulation.survival.useItem(ana, 'medkit');
    expect(ana.state.inventory.medkit).toBe(1);
    simulation.survival.damage(ana, 30);
    simulation.survival.useItem(ana, 'medkit');
    expect(ana.state).toMatchObject({ health: 100 });
    expect(ana.state.inventory.medkit).toBe(0);
  });

  it('makes players hungry and thirsty, and weakens those who ignore it', () => {
    run(simulation, 1);
    expect(ana.state.hunger).toBeLessThan(100);
    expect(ana.state.thirst).toBeLessThan(ana.state.hunger);

    Object.assign(ana.state, { hunger: 0, thirst: 0, health: STARVING_HEALTH_FLOOR + 1 });
    run(simulation, 5);
    expect(ana.state.weakened).toBe(true);
    expect(ana.state.health).toBe(STARVING_HEALTH_FLOOR);

    simulation.survival.useItem(ana, 'food');
    simulation.survival.useItem(ana, 'water');
    run(simulation, 0.1);
    expect(ana.state.weakened).toBe(false);
  });
});

describe('inventory', () => {
  beforeEach(startMatch);

  function place(kind: ItemKind, quantity: number): void {
    const { x, z } = ana.state;
    simulation.world.state.items.set('item', new ItemState({ kind, quantity, x, z }));
  }

  it('takes only what fits and leaves the rest', () => {
    ana.state.inventory.scrap = 0;
    place('fuel', 9);
    interact(simulation, ana);
    const carried = ana.state.inventory.fuel;
    expect(carried).toBeGreaterThan(0);
    expect(simulation.world.state.items.get('item')?.quantity).toBe(9 - carried);
    interact(simulation, ana, 1);
    expect(ana.state.inventory.fuel).toBe(carried);
  });

  it('drops items for teammates to pick up', () => {
    simulation.inventory.drop(ana, 'medkit');
    simulation.inventory.drop(ana, 'medkit');
    expect(ana.state.inventory.medkit).toBe(0);
    expect(simulation.world.state.items.size).toBe(1);
    Object.assign(ben.state, { x: ana.state.x, z: ana.state.z });
    interact(simulation, ben);
    expect(ben.state.inventory.medkit).toBe(2);
  });

  it('puts the shotgun away when it is dropped, without losing its shells', () => {
    ana.state.inventory.shotgun = 1;
    ana.state.shotgunMagazine = 3;
    simulation.combat.selectWeapon(ana, 'shotgun');
    simulation.inventory.drop(ana, 'shotgun');
    expect(ana.state).toMatchObject({ weapon: 'bolo', shotgunMagazine: 0 });
    expect(ana.state.inventory.shotgunAmmo).toBe(3);
  });

  it('shares items through the stash, but only next to it', () => {
    const { stash } = simulation.world.state;
    simulation.inventory.transfer(ana, { item: 'food', direction: 'store' });
    expect(stash.food).toBe(0);
    for (const { state } of [ana, ben]) Object.assign(state, { x: STASH.x, z: STASH.z + 1.2 });
    simulation.inventory.transfer(ana, { item: 'food', direction: 'store' });
    simulation.inventory.transfer(ana, { item: 'food', direction: 'store' });
    expect(stash.food).toBe(1);
    simulation.inventory.transfer(ben, { item: 'food', direction: 'take' });
    simulation.inventory.transfer(ben, { item: 'food', direction: 'take' });
    expect(stash.food).toBe(0);
    expect(ben.state.inventory.food).toBe(STARTING_ITEMS.food + 1);
  });

  it('places everything the objectives need, for one player or eight', () => {
    for (const players of [1, 8]) {
      const other = new Simulation();
      for (let index = 0; index < players; index += 1) {
        other.addPlayer({ sessionId: `${index}`, uid: `u${index}`, displayName: 'Player' });
      }
      for (const night of NIGHTS) {
        other.inventory.stock(night);
        const found = Object.fromEntries(ITEM_KINDS.map((kind) => [kind, 0]));
        other.world.state.items.forEach(
          ({ kind, quantity }) => ((found[kind] ??= 0), (found[kind] += quantity)),
        );
        expect(found['fuel']).toBeGreaterThan(night.fuelRequired);
        expect(found['scrap']).toBeGreaterThan(night.scrapRequired);
        expect(found['water']).toBeGreaterThanOrEqual(players);
        expect(found['food']).toBeGreaterThanOrEqual(players);
        expect(found['battery']).toBeGreaterThan(0);
        expect(found['shotgun']).toBe(night.night >= 2 ? 1 : 0);
      }
    }
  });
});

describe('generator', () => {
  it('needs repairs and fuel, and burns fuel only at night', () => {
    startMatch();
    const { state } = simulation.world;
    Object.assign(ana.state, { x: 0, z: 4 });
    ana.state.inventory.scrap = 3;
    ana.state.inventory.fuel = 1;
    interact(simulation, ana, 5);
    expect(state.scrapDelivered).toBe(getNight(1).scrapRequired);
    expect(ana.state.inventory.scrap).toBe(1);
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

  it('cannot be used to revive or restock', () => {
    simulation.director.start(1);
    ana.state.inventory.medkit = 0;
    ana.tally.zombiesKilled = 3;
    simulation.survival.damage(ana, 999);
    simulation.removePlayer('a');
    const back = simulation.addPlayer({ sessionId: 'a2', uid: 'uid-ana', displayName: 'Ana' });
    expect(back.state.status).toBe('dead');
    expect(back.state.inventory.medkit).toBe(0);
    expect(back.tally.zombiesKilled).toBe(3);
    expect(simulation.buildResult()).toBeNull();
    expect(simulation.world.departed.size).toBe(0);
  });
});

describe('a full room', () => {
  it(
    'simulates eight players and the largest horde well within a tick',
    () => {
      const full = new Simulation();
      const sessions = Array.from({ length: 8 }, (_, index) =>
        full.addPlayer({ sessionId: `${index}`, uid: `u${index}`, displayName: 'Player' }),
      );
      full.director.start(7);
      full.director.update(1000);
      full.director.update(1000);
      expect(full.world.state.phase).toBe('night');
      const night = getNight(7);
      for (let index = 0; index < 90; index += 1) {
        full.zombies.spawn(
          'walker',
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
          full.players.queueInput(session, input(seq, { moveZ: 1, sprint: true, yaw }));
        }
        full.step();
      }
      const { user, system } = process.cpuUsage(before);
      const average = (user + system) / 1000 / ticks;
      console.log(`tick: ${average.toFixed(2)} ms on average, ${full.world.zombies.size} zombies`);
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
