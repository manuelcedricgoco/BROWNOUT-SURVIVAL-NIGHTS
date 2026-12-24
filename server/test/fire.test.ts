import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openingAt,
  safehouseOpening,
  BARRICADE_IDS,
  BUNKER,
  floorHeight,
  heldWeapon,
  ServerMessage,
  TICK_RATE,
  VEHICLES,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import type { ZombieEntity } from '../src/rooms/World.js';
import { ana, ben, join, newMatch, play, simulation, vehicle } from './garage.js';

const fires = () => simulation.world.state.fires;
/** Down at one's own feet. */
const AT_FEET = { yaw: 0, pitch: 1.5 };

function arm({ state }: PlayerSession, bottles: number): void {
  Object.assign(state.slots[0]!, { kind: 'molotov', quantity: bottles });
  state.activeSlot = 0;
}

function goTo({ state }: PlayerSession, at: Point): void {
  Object.assign(state, { x: at.x, z: at.z, y: floorHeight(at) });
}

/** A zombie that stays where it is, however much it burns. */
function dummy(at: Point, health = 10_000, kind: ZombieKind = 'walker'): ZombieEntity {
  const zombie = simulation.zombies.spawn(kind, at, 1);
  Object.assign(zombie, { health, speed: 0 });
  return zombie;
}

/** Lets a bottle break right here, without anyone throwing it. */
function ignite(at: Point, by = ana): void {
  simulation.fire.ignite(at, by.uid);
}

beforeEach(() => {
  newMatch();
  goTo(ana, { x: 5, z: 0 });
  goTo(ben, { x: 5, z: 40 });
});

describe('throwing', () => {
  it('uses up one bottle at a time, a second apart', () => {
    arm(ana, 2);
    simulation.drainEvents();
    simulation.combat.attack(ana, { yaw: 1, pitch: -0.3 });
    simulation.combat.attack(ana, { yaw: 1, pitch: -0.3 });
    expect(ana.state.slots[0]?.quantity).toBe(1);
    const thrown = simulation.drainEvents().filter(({ type }) => type === ServerMessage.ItemThrown);
    expect(thrown).toEqual([
      {
        type: ServerMessage.ItemThrown,
        payload: { sessionId: 'a', kind: 'molotov', x: 5, y: 0, z: 0, yaw: 1, pitch: -0.3 },
      },
    ]);
    play(1);
    simulation.combat.attack(ana, AT_FEET);
    expect(ana.state.slots[0]).toMatchObject({ kind: '', quantity: 0 });
    expect(heldWeapon(ana.state)).toBe('fists');
    play(3);
    expect(fires().size).toBe(2);
  });

  it('is not for the downed, for drivers or for the lobby, but for passengers', () => {
    arm(ana, 3);
    const tries = (): number => {
      simulation.world.now += 2000;
      simulation.combat.attack(ana, AT_FEET);
      return ana.state.slots[0]!.quantity;
    };
    ana.state.status = 'downed';
    expect(tries()).toBe(3);
    ana.state.status = 'alive';
    simulation.world.state.phase = 'lobby';
    expect(tries()).toBe(3);
    simulation.world.state.phase = 'day';
    vehicle('tricycle').locked = false;
    Object.assign(ana.state, { vehicle: 'tricycle', seat: 0 });
    expect(tries()).toBe(3);
    ana.state.seat = 1;
    expect(tries()).toBe(2);
  });

  it('breaks on the first zombie', () => {
    const near = dummy({ x: 5, z: 5 });
    dummy({ x: 5, z: 8 });
    arm(ana, 1);
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    play(1);
    const [fire] = fires().values();
    expect(Math.hypot(fire!.x - near.state.x, fire!.z - near.state.z)).toBeLessThan(1);
  });

  it.each(['crawler', 'dog', 'walker', 'brute'] as const)('flies over a %s in front', (kind) => {
    arm(ana, 1);
    dummy({ x: 5, z: 5 }, 10_000, kind);
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.9 });
    play(3);
    // As far as without anyone there.
    expect([...fires().values()][0]!.z).toBeGreaterThan(11);
  });

  it('breaks on a head it comes down on', () => {
    arm(ana, 1);
    // At this angle it comes back down to a height of 1.8 metres about 12.5 metres away.
    dummy({ x: 5, z: 12.3 });
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.9 });
    const bottle = vi.spyOn(simulation.fire, 'ignite');
    play(3);
    expect(bottle).toHaveBeenCalledOnce();
    const { z } = [...fires().values()][0]!;
    expect(z).toBeGreaterThan(11.6);
    expect(z).toBeLessThan(12.9);
  });

  it('goes over boards as bullets do', () => {
    simulation.openings.toggle('dalisay.front');
    for (const id of BARRICADE_IDS) {
      for (let board = 0; board < 3; board += 1)
        simulation.openings.addPlank(safehouseOpening('dalisay', id));
    }
    goTo(ana, { x: 0, z: -15 });
    arm(ana, 1);
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    play(1.5);
    const [fire] = fires().values();
    expect(fire!.z).toBeGreaterThan(-11);
  });

  it('is heard from 25 metres when it breaks', () => {
    const makeNoise = vi.spyOn(simulation.world, 'makeNoise');
    arm(ana, 1);
    simulation.combat.attack(ana, { yaw: 0.5, pitch: 0 });
    play(1.5);
    const [fire] = fires().values();
    const [at, radius] = makeNoise.mock.calls.find(([, distance]) => distance === 25)!;
    expect(radius).toBe(25);
    expect(at.x).toBeCloseTo(fire!.x, 3);
    expect(at.z).toBeCloseTo(fire!.z, 3);
  });
});

describe('a fire', () => {
  it('does 30 damage a second for 6 seconds, 2.2 metres around', () => {
    const [inside, outside] = [dummy({ x: 7, z: 0 }), dummy({ x: 7.4, z: 0 })];
    ignite({ x: 5, z: 0 });
    play(1);
    expect(inside.health).toBeCloseTo(10_000 - 30, 5);
    play(4.8);
    expect(fires().size).toBe(1);
    play(0.3);
    expect(fires().size).toBe(0);
    play(1);
    expect(inside.health).toBeCloseTo(10_000 - 180, 5);
    expect(outside.health).toBe(10_000);
  });

  it('is no hotter where two burn', () => {
    const zombie = dummy({ x: 5, z: 0 });
    ignite({ x: 5, z: 0 });
    ignite({ x: 5.5, z: 0 }, ben);
    play(7);
    expect(zombie.health).toBeCloseTo(10_000 - 180, 5);
  });

  it('stays on its side of walls and out of the bunker', () => {
    const outside = dummy({ x: 7, z: -14 });
    ignite({ x: 5.4, z: -14 });
    const above = { x: BUNKER.x, z: BUNKER.z + BUNKER.depth / 2 + 1 };
    const below = dummy({ x: BUNKER.x, z: BUNKER.z + BUNKER.depth / 2 - 0.6 });
    ignite(above);
    play(7);
    expect([outside.health, below.health]).toEqual([10_000, 10_000]);
  });

  it('hurts neither players nor vehicles nor boards', () => {
    simulation.openings.addPlank('dalisay.front');
    goTo(ana, { x: 0, z: -13 });
    goTo(ben, { x: 0.5, z: -13.5 });
    const { x, z } = VEHICLES.tricycle.parked;
    const { health } = vehicle('tricycle');
    ignite({ x: 0, z: -13 });
    ignite({ x, z });
    play(7);
    expect([ana.state.health, ben.state.health]).toEqual([100, 100]);
    expect([ana.state.infected, vehicle('tricycle').health]).toEqual([false, health]);
    expect(openingAt(simulation.world.state.openings, 'dalisay.front').boards).toBe(60);
  });

  it('counts what dies in it for whoever threw it, also after they left and came back', () => {
    const die = (): void => {
      dummy({ x: 5, z: 1 }, 5);
      ignite({ x: 5, z: 0 });
      play(0.5);
    };
    die();
    expect([ana.state.kills, ana.tally.zombiesKilled, ben.state.kills]).toEqual([1, 1, 0]);

    simulation.removePlayer('a');
    die();
    expect(simulation.world.departed.get('uid-a')?.tally.zombiesKilled).toBe(2);

    dummy({ x: 5, z: 1 }, 40);
    const back = join(simulation, 'a');
    play(3);
    expect([back.state.kills, back.tally.zombiesKilled]).toEqual([3, 3]);
    expect(simulation.buildResult()?.players ?? []).toHaveLength(0);
    simulation.world.nightsCompleted = 1;
    const kills = simulation.buildResult()!.players.map((player) => player.zombiesKilled);
    expect(kills.sort()).toEqual([0, 3]);
  });

  it('draws the dead to whoever threw it, but not to someone who is gone', () => {
    const zombie = dummy({ x: 5, z: 1 });
    ignite({ x: 5, z: 0 });
    play(0.5);
    expect(['chase', 'attack']).toContain(zombie.state.mode);
    expect(zombie.target).toBe('a');

    const other = dummy({ x: -100, z: 0 });
    simulation.removePlayer('a');
    ignite({ x: -100, z: 1 });
    play(1);
    expect(other.health).toBeLessThan(10_000);
    expect(other.target).toBeNull();
  });

  it('is out when the match ends, and so is what is still in the air', () => {
    arm(ana, 1);
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.8 });
    ignite({ x: 5, z: 0 });
    play(0.1);
    ana.state.status = 'dead';
    ben.state.status = 'dead';
    play(0.1);
    expect(simulation.world.state.phase).toBe('ended');
    expect(fires().size).toBe(0);
  });

  it('burns out in the same time however many there are', () => {
    for (let index = 0; index < 40; index += 1) ignite({ x: index * 2 - 40, z: 0 });
    expect(fires().size).toBe(40);
    for (let tick = 0; tick < 6 * TICK_RATE; tick += 1) simulation.step();
    expect(fires().size).toBe(0);
  });
});
