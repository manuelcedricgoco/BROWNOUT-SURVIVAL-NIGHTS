import { beforeEach, describe, expect, it } from 'vitest';
import {
  BLEEDOUT_SECONDS,
  countOf,
  REVIVE_HEALTH,
  ServerMessage,
  TICK_RATE,
  WALK_SPEED,
  ZOMBIES,
  type ItemKind,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';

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
});

function run(seconds: number): void {
  for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) simulation.step();
}

/** Uses an item, after giving it to the player if they have none. */
function use(session: PlayerSession, kind: ItemKind): void {
  if (countOf(session.state, kind) === 0) addItem(session.state, kind, 1);
  simulation.inventory.use(
    session,
    session.state.slots.findIndex((slot) => slot.kind === kind),
  );
}

function infect(session: PlayerSession): void {
  roll = 0;
  simulation.survival.bite(session, 'walker');
  roll = 0.5;
  session.state.health = 100;
  simulation.drainEvents();
}

describe('bites', () => {
  it('infect by chance, and less often through clothing', () => {
    roll = 0.11;
    ben.state.clothing = 'hoodie';
    simulation.survival.bite(ana, 'walker');
    simulation.survival.bite(ben, 'walker');
    expect(ana.state.infected).toBe(true);
    expect(ben.state.infected).toBe(false);
  });

  it('infect more often from a crawler than from a brute', () => {
    roll = 0.15;
    simulation.survival.bite(ana, 'crawler');
    simulation.survival.bite(ben, 'brute');
    expect(ana.state.infected).toBe(true);
    expect(ben.state.infected).toBe(false);
  });

  it('hurt less through a vest and clothing', () => {
    simulation.survival.bite(ana, 'brute');
    expect(ana.state.health).toBeCloseTo(100 - ZOMBIES.brute.damage);
    Object.assign(ben.state, { vest: 'militaryVest', clothing: 'ridingJacket' });
    simulation.survival.bite(ben, 'brute');
    expect(ben.state.health).toBeCloseTo(100 - 34 * 0.55 * 0.9);
  });

  it('come from zombies that reach a player', () => {
    Object.assign(ana.state, { x: -12, z: -4 });
    Object.assign(ben.state, { x: 44, z: -56 });
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: -2.8 }, 1);
    zombie.state.yaw = Math.PI;
    roll = 0;
    run(3);
    expect(ana.state.health).toBeLessThan(100);
    expect(ana.state.infected).toBe(true);
  });
});

describe('infection', () => {
  beforeEach(() => infect(ana));

  it('takes 10 health a minute, without flashing the screen', () => {
    run(60);
    expect(ana.state.health).toBeCloseTo(90, 1);
    expect(ben.state.health).toBe(100);
    const events = simulation.drainEvents().map(({ type }) => type);
    expect(events).not.toContain(ServerMessage.PlayerHurt);
  });

  it('takes half of that for two minutes after a bandage', () => {
    use(ana, 'bandage');
    run(60);
    expect(ana.state.bandaged).toBe(true);
    expect(ana.state.health).toBeCloseTo(95, 1);
    run(59);
    expect(ana.state.bandaged).toBe(true);
    run(2);
    expect(ana.state.bandaged).toBe(false);
  });

  it('starts the two minutes again with another bandage', () => {
    use(ana, 'bandage');
    run(100);
    use(ana, 'bandage');
    run(100);
    expect(ana.state.bandaged).toBe(true);
  });

  it('ends with a cure', () => {
    use(ana, 'cure');
    expect(ana.state.infected).toBe(false);
    run(60);
    expect(ana.state.health).toBe(100);
  });

  it('stays after being revived, and ends when a dead player returns', () => {
    simulation.survival.damage(ana, 999);
    simulation.survival.restore(ana, REVIVE_HEALTH);
    expect(ana.state.infected).toBe(true);
    simulation.players.spawn(ana);
    expect(ana.state.infected).toBe(false);
  });

  it('can bring a player down, and waits while they are down', () => {
    ana.state.health = 1;
    run(7);
    expect(ana.state).toMatchObject({ status: 'downed', health: 0, infected: true });
    expect(ana.tally.timesDowned).toBe(1);
    simulation.survival.restore(ana, REVIVE_HEALTH);
    simulation.survival.damage(ana, 999);
    run(BLEEDOUT_SECONDS / 2);
    simulation.survival.restore(ana, REVIVE_HEALTH);
    expect(ana.state.health).toBe(REVIVE_HEALTH);
  });

  it('waits for a player who lost their connection', () => {
    simulation.setConnected('a', false);
    run(20);
    expect(ana.state.health).toBe(100);
  });

  it('is still there after leaving and rejoining, with the time left on a bandage', () => {
    use(ana, 'bandage');
    run(60);
    simulation.removePlayer('a');
    run(90);
    const back = simulation.addPlayer({ sessionId: 'a2', uid: 'uid-ana', displayName: 'Ana' });
    expect(back.state.infected).toBe(true);
    run(50);
    expect(back.state.bandaged).toBe(true);
    run(12);
    expect(back.state.bandaged).toBe(false);
  });
});

describe('time left on a bandage and an energy drink', () => {
  beforeEach(() => {
    infect(ana);
    use(ana, 'bandage');
    use(ana, 'energyDrink');
    run(30);
  });

  it.each([
    [
      'without a connection',
      () => {
        simulation.setConnected('a', false);
        run(130);
        simulation.setConnected('a', true);
      },
    ],
    [
      'down',
      () => {
        for (let times = 0; times < 6; times += 1) {
          simulation.survival.damage(ana, 999);
          run(BLEEDOUT_SECONDS - 5);
          simulation.survival.restore(ana, REVIVE_HEALTH);
        }
      },
    ],
  ])('waits while the player is %s', (_name, away) => {
    away();
    run(10);
    expect(ana.state).toMatchObject({ bandaged: true, boosted: true });
    run(6);
    expect(ana.state).toMatchObject({ bandaged: true, boosted: false });
    run(75);
    expect(ana.state.bandaged).toBe(false);
  });
});

describe('medicine', () => {
  it('is kept when it would do nothing', () => {
    for (const kind of ['cure', 'bandage', 'pills'] as const) {
      use(ana, kind);
      expect(countOf(ana.state, kind), kind).toBe(1);
    }
    infect(ana);
    use(ana, 'bandage');
    expect(countOf(ana.state, 'bandage')).toBe(0);
    addItem(ana.state, 'bandage', 1);
    use(ana, 'bandage');
    expect(countOf(ana.state, 'bandage')).toBe(1);
  });

  it('heals by the right amounts', () => {
    for (const [kind, health] of [
      ['bandage', 25],
      ['pills', 35],
      ['firstAidKit', 70],
    ] as const) {
      ana.state.health = 10;
      use(ana, kind);
      expect(ana.state.health, kind).toBe(health);
    }
  });
});

describe('energy drink', () => {
  /** Metres walked in one second, west through the empty street. */
  function walk(session: PlayerSession): number {
    Object.assign(session.state, { x: 0, z: -5 });
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      simulation.players.queueInput(session, {
        seq: session.receivedSeq + 1,
        moveX: -1,
        moveZ: 0,
        yaw: 0,
        pitch: 0,
        sprint: false,
        jump: false,
        interact: false,
      });
      simulation.step();
    }
    return -session.state.x;
  }

  it('makes a player a quarter faster for 45 seconds', () => {
    use(ana, 'energyDrink');
    expect(countOf(ana.state, 'energyDrink')).toBe(0);
    expect(walk(ana)).toBeCloseTo(WALK_SPEED * 1.25, 1);
    run(43);
    expect(ana.state.boosted).toBe(true);
    run(2);
    expect(ana.state.boosted).toBe(false);
    expect(walk(ana)).toBeCloseTo(WALK_SPEED, 1);
  });
});
