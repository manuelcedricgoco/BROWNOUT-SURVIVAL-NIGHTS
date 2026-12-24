import { beforeEach, describe, expect, it } from 'vitest';
import {
  KNOWN_BUILDINGS,
  NOISE,
  openingAt,
  OPENINGS,
  TICK_RATE,
  type Opening,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
import type { ZombieEntity } from '../src/rooms/World.js';
import { FlowField } from '../src/zombies/FlowField.js';
import { ana, ben, boardUp, darken, newMatch, simulation } from './garage.js';

const all = [...OPENINGS.values()];

/** Half a building: only one way in, so there is no other way around. */
function only(kind: Opening['kind'], material: string): Opening {
  return all.find((other) => {
    const { openings, area, strong } = KNOWN_BUILDINGS.get(other.building)!;
    const hasRoom = area.width > 5 && area.depth > 5;
    return (
      other.kind === kind &&
      other.material === material &&
      !strong &&
      openings.length <= 6 &&
      hasRoom
    );
  })!;
}

/** Points in front of an opening, outside, and behind it. */
function around(
  { passage, building }: Opening,
  distance: number,
): { outside: Point; inside: Point } {
  const { area } = KNOWN_BUILDINGS.get(building)!;
  const across = passage.width > passage.depth;
  const out = across ? Math.sign(passage.z - area.z) : Math.sign(passage.x - area.x);
  const at = (side: number): Point =>
    across
      ? { x: passage.x, z: passage.z + side * distance }
      : { x: passage.x + side * distance, z: passage.z };
  return { outside: at(out), inside: at(-out) };
}

/** Seconds until something is so, or the limit. */
function until(done: () => boolean, limit: number): number {
  for (let tick = 0; tick < limit * TICK_RATE; tick += 1) {
    if (done()) return tick / TICK_RATE;
    ana.state.health = 100;
    simulation.step();
  }
  return limit;
}

const health = (id: string): number => openingAt(simulation.world.state.openings, id).health;

function hunt(kind: ZombieKind, from: Point): ZombieEntity {
  darken(simulation);
  const zombie = simulation.zombies.spawn(kind, from, 1);
  simulation.zombies.damage(zombie, 1, ana);
  return zombie;
}

beforeEach(() => {
  newMatch();
  Object.assign(ben.state, { x: 0, z: 170 });
  ana.state.flashlightOn = false;
});

describe('breaking in', () => {
  /** Shuts every other way into the building for good. */
  function leaveOnly(opening: Opening): void {
    for (const { id } of KNOWN_BUILDINGS.get(opening.building)!.openings) {
      if (id === opening.id) continue;
      for (let board = 0; board < 5; board += 1) simulation.openings.addPlate(id);
    }
  }

  it('takes walkers longer the stronger the door is', () => {
    const seconds = (['bamboo', 'wood', 'steel'] as const).map((material) => {
      newMatch();
      Object.assign(ben.state, { x: 0, z: 170 });
      const door = only('door', material);
      const { inside, outside } = around(door, 1.6);
      leaveOnly(door);
      Object.assign(ana.state, { ...inside, y: 0 });
      hunt('walker', outside);
      return until(() => health(door.id) <= 0, 200);
    });
    expect(seconds[0]).toBeLessThan(25);
    expect(seconds[1]).toBeGreaterThan(1.7 * seconds[0]!);
    expect(seconds[2]).toBeGreaterThan(2.7 * seconds[1]!);
    expect(seconds[2]).toBeLessThan(200);
  });

  it('ends with a bite behind the door, and nothing lasting happens to the open side', () => {
    const door = only('door', 'wood');
    const { inside, outside } = around(door, 1.6);
    leaveOnly(door);
    Object.assign(ana.state, { ...inside, y: 0 });
    const zombie = hunt('walker', outside);
    until(() => health(door.id) <= 0, 60);
    let hurt = false;
    for (let tick = 0; tick < 10 * TICK_RATE && !hurt; tick += 1) {
      simulation.step();
      hurt = ana.state.health < 100;
    }
    expect(hurt).toBe(true);
    expect(zombie.state.mode).not.toBe('idle');
  });

  it('goes through a window when that is quicker', () => {
    const window = all.find(({ kind, id, building }) => {
      return kind === 'window' && KNOWN_BUILDINGS.get(building)!.openings.length > 2 && id !== '';
    })!;
    const { inside, outside } = around(window, 1.6);
    // The doors are shut and boarded up. Glass is not.
    for (const { id, kind } of KNOWN_BUILDINGS.get(window.building)!.openings) {
      if (kind === 'door') boardUp(simulation, id);
    }
    Object.assign(ana.state, { ...inside, y: 0 });
    const zombie = hunt('walker', outside);
    const { area } = KNOWN_BUILDINGS.get(window.building)!;
    const isInside = (): boolean =>
      Math.abs(zombie.state.x - area.x) < area.width / 2 - 0.3 &&
      Math.abs(zombie.state.z - area.z) < area.depth / 2 - 0.3;
    expect(until(isInside, 40)).toBeLessThan(40);
    expect(health(window.id)).toBe(0);
  });

  it('takes an open door before a closed one', () => {
    const building = KNOWN_BUILDINGS.get('dalisay')!;
    const [first, second] = building.openings.filter(({ kind }) => kind === 'door');
    simulation.openings.toggle(second!.id);
    // About as many steps as it takes to break it.
    const cost = (id: string): number => (id === second!.id ? 0 : 60);
    const field = new FlowField(around(first!, 1.6).inside, cost);
    let at: Point | null = around(first!, 2).outside;
    let nearest = Infinity;
    for (let step = 0; at && step < 200; step += 1) {
      const { passage } = second!;
      nearest = Math.min(nearest, Math.hypot(at.x - passage.x, at.z - passage.z));
      at = field.nextWaypoint(at);
    }
    expect(nearest).toBeLessThan(1.5);
  });

  it('happens by day for a noise behind the door, but not for a silence', () => {
    const door = only('door', 'wood');
    const { inside, outside } = around(door, 1.6);
    leaveOnly(door);
    Object.assign(ana.state, { ...inside, y: 0 });
    const zombie = simulation.zombies.spawn('walker', outside, 1);
    simulation.world.makeNoise(ana.state, NOISE.pry, ana);
    until(() => false, 30);
    // It tried for a while and lost interest.
    const once = health(door.id);
    expect(once).toBeLessThan(OPENINGS.get(door.id)!.health);
    expect(once).toBeGreaterThan(0);
    expect(['idle', 'patrol']).toContain(zombie.state.mode);
    for (let second = 0; second < 90 && health(door.id) > 0; second += 1) {
      simulation.world.makeNoise(ana.state, NOISE.pry, ana);
      until(() => false, 1);
    }
    expect(health(door.id)).toBe(0);
  });

  it('is left alone by the dead who only wander, in the day', () => {
    const door = only('door', 'wood');
    const { inside, outside } = around(door, 4);
    const zombie = simulation.zombies.spawn('walker', inside, 1);
    Object.assign(ana.state, { x: outside.x + 60, z: outside.z + 60 });
    zombie.goal = outside;
    zombie.state.mode = 'investigate';
    zombie.modeUntil = Infinity;
    for (let tick = 0; tick < 20 * TICK_RATE; tick += 1) simulation.step();
    expect(health(door.id)).toBe(OPENINGS.get(door.id)!.health);
  });
});
