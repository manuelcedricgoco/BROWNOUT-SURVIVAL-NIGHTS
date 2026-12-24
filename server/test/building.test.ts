import { beforeEach, describe, expect, it } from 'vitest';
import {
  areaOfBuilt,
  BUILD,
  BUILD_NEEDS,
  BUILD_SECONDS,
  countOf,
  findInteraction,
  heartOf,
  isBarred,
  NOISE,
  openingAt,
  PART_HEALTH,
  PARTS,
  placeOfBuilt,
  spotAhead,
  whyNot,
  WORK_SECONDS,
  type BuildId,
  type PartId,
  type Point,
  type Turn,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { ana, ben, darken, newMatch, play, press, simulation } from './garage.js';

/** Where even the largest house fits, whichever way it is turned. */
function findField(): Point {
  const { x, z } = heartOf('dalisay').safehouse;
  for (let ring = 6; ring < 60; ring += 1.5) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.15) {
      const at = { x: x + Math.sin(angle) * ring, z: z + Math.cos(angle) * ring };
      const spots = ([0, 1, 2, 3] as const).map((turn) => {
        return spotAhead({ ...at, yaw: 0 }, 'ironHouse', turn);
      });
      if (spots.every((spot) => whyNot(simulation.world.state, spot) === null)) return at;
    }
  }
  throw new Error('There is no room for a house.');
}
let field: Point;

beforeEach(() => {
  newMatch();
  Object.assign(ana.state, { x: 200, z: 0 });
  Object.assign(ben.state, { x: 0, z: -13.6 });
  field ??= findField();
  Object.assign(ana.state, { ...field, y: 0, yaw: 0 });
  // Whoever stands too close to something is pushed away first.
  play(0.1, [ana, {}]);
});

const built = () => simulation.world.state.built;
const now = (id: string) => openingAt(simulation.world.state.openings, id);

/** Everything needed, in the stash or the bag. */
function pay(what: BuildId, { state }: PlayerSession = ana): void {
  for (const { kind, quantity } of BUILD_NEEDS[what]) addItem(state, kind, quantity);
}
function build(what: BuildId, turn: Turn = 0, session = ana): void {
  pay(what, session);
  simulation.building.choose(session, what, turn);
  play(BUILD_SECONDS[what] + 0.1, [session, { interact: true }]);
  play(0.1, [session, {}]);
}
/** The ID of the first part that would be built ahead of Ana. */
const ahead = (what: BuildId, turn: Turn = 0): string => spotAhead(ana.state, what, turn)[0]!.id;
const middleOf = (id: string): Point => areaOfBuilt(placeOfBuilt(id)!);
const breakIt = (id: string): void => simulation.openings.damage(id, 10_000);

describe('building', () => {
  it('takes its time and only then what it needs', () => {
    const id = ahead('woodWall');
    pay('woodWall');
    simulation.building.choose(ana, 'woodWall', 0);
    play(BUILD_SECONDS.woodWall - 0.3, [ana, { interact: true }]);
    expect(built().size).toBe(0);
    expect(ana.state.workProgress).toBeGreaterThan(0.7);
    expect(countOf(ana.state, 'wood')).toBe(3);
    // Letting go starts it again.
    play(0.1, [ana, {}]);
    expect(ana.state.workProgress).toBe(0);
    play(BUILD_SECONDS.woodWall + 0.1, [ana, { interact: true }]);
    expect(built().get(id)).toBe('woodWall');
    expect(now(id)).toMatchObject({ open: false, health: PART_HEALTH.wood, boards: 0 });
    expect([countOf(ana.state, 'wood'), countOf(ana.state, 'nails')]).toEqual([0, 0]);
  });

  it.each(['hut', 'cabin', 'ironHouse'] as const)('puts up a whole %s at once', (house) => {
    const parts = spotAhead(ana.state, house, 1);
    // Far more than anyone carries lies in the stash.
    for (const { kind, quantity } of BUILD_NEEDS[house]) {
      simulation.world.state.stash.set(kind, quantity + 1);
    }
    simulation.building.choose(ana, house, 1);
    play(BUILD_SECONDS[house] + 0.1, [ana, { interact: true }]);
    expect([...built()].sort()).toEqual(parts.map(({ id, part }) => [id, part]).sort());
    for (const { kind } of BUILD_NEEDS[house]) {
      expect(simulation.world.state.stash.get(kind)).toBe(1);
    }
  });

  it('does nothing without material, in a bad place, or for whoever cannot', () => {
    const attempt = (): number => {
      play(BUILD_SECONDS.barricade + 0.2, [ana, { interact: true }]);
      play(0.1, [ana, {}]);
      return built().size;
    };
    simulation.building.choose(ana, 'barricade', 0);
    expect(attempt()).toBe(0);
    pay('barricade');
    Object.assign(ben.state, middleOf(ahead('barricade')));
    expect(attempt()).toBe(0);
    Object.assign(ben.state, { x: 0, z: -13.6 });
    ana.state.status = 'downed';
    expect(attempt()).toBe(0);
    ana.state.status = 'alive';
    expect(attempt()).toBe(1);
  });

  it('keeps the interact button to itself until it is put away', () => {
    Object.assign(ana.state, { x: 0, z: -13.6, y: 0, yaw: 0 });
    simulation.building.choose(ana, 'woodWall', 0);
    press(ana);
    expect(now('dalisay.front').open).toBe(false);
    simulation.building.choose(ana, null, 0);
    press(ana);
    expect(now('dalisay.front').open).toBe(true);
  });

  it('is heard', () => {
    pay('barricade');
    simulation.building.choose(ana, 'barricade', 0);
    let loudest = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      play(0.05, [ana, { interact: true }]);
      loudest = Math.max(loudest, ana.state.noise);
    }
    expect(loudest).toBeGreaterThanOrEqual(NOISE.work);
  });

  it('never puts up the same wall twice when two build it at once', () => {
    Object.assign(ben.state, { ...field, x: field.x + 0.01, y: 0, yaw: 0 });
    for (const session of [ana, ben]) {
      pay('barricade', session);
      simulation.building.choose(session, 'barricade', 0);
    }
    const both = [ana, ben].map((session) => [session, { interact: true }] as const);
    play(BUILD_SECONDS.barricade * 2 + 0.2, ...both);
    expect(built().size).toBe(1);
    expect(countOf(ana.state, 'wood') + countOf(ben.state, 'wood')).toBe(2);
  });
});

describe('what was built', () => {
  it('stops people, and a door in it opens', () => {
    const id = ahead('woodDoor');
    build('woodDoor');
    simulation.building.choose(ana, null, 0);
    const { x, z } = middleOf(id);
    Object.assign(ana.state, { x, z: z - 1.2, yaw: 0 });
    play(1.5, [ana, { moveZ: 1 }]);
    expect(ana.state.z).toBeLessThan(z);
    press(ana);
    expect(now(id).open).toBe(true);
    play(1, [ana, { moveZ: 1 }]);
    expect(ana.state.z).toBeGreaterThan(z + 0.5);
  });

  it('can be boarded up, and breaks', () => {
    const id = ahead('sheetDoor');
    build('sheetDoor');
    simulation.openings.addPlank(id);
    expect(now(id).boards).toBeGreaterThan(0);
    breakIt(id);
    breakIt(id);
    expect(isBarred(simulation.world.state.openings, id)).toBe(false);
    // The wall around the door still stands, so that a new one can be hung.
    expect(built().has(id)).toBe(true);
    simulation.openings.hang(id, 'metalDoor');
    expect(now(id)).toMatchObject({ health: PART_HEALTH.sheet, hung: 'metalDoor' });
  });

  it('is gone when a wall breaks, and the roofs with it', () => {
    build('hut');
    const walls = [...built()].filter(([, part]) => part === 'woodWall').map(([id]) => id);
    const roof = [...built()].find(([, part]) => part === 'woodRoof')![0];
    for (const id of walls) {
      breakIt(id);
      expect(built().has(id)).toBe(false);
      expect(simulation.world.state.openings.has(id)).toBe(false);
    }
    // The door and the window still hold it.
    expect(built().has(roof)).toBe(true);
    const window = [...built()].find(([, part]) => part === 'woodWindow')![0];
    simulation.building.choose(ana, 'takeDown', 0);
    const { x, z } = middleOf(window);
    const isAlongX = placeOfBuilt(window)!.axis === 'x';
    Object.assign(ana.state, isAlongX ? { x, z: z - 1.5, yaw: 0 } : { x: x - 1.5, z, yaw: 1.5708 });
    play(BUILD.takeDownSeconds + 0.1, [ana, { interact: true }]);
    expect(built().has(window)).toBe(false);
    expect(built().has(roof)).toBe(false);
  });

  it('can be taken down by anyone for half of what it took', () => {
    const id = ahead('sheetWall');
    build('sheetWall');
    Object.assign(ben.state, { x: ana.state.x, z: ana.state.z + 0.5, y: 0, yaw: 0 });
    const { z } = middleOf(id);
    ben.state.z = z - 1.5;
    simulation.building.choose(ben, 'takeDown', 0);
    play(BUILD.takeDownSeconds + 0.1, [ben, { interact: true }]);
    expect(built().size).toBe(0);
    expect(countOf(ben.state, 'scrap')).toBe(2);
    expect(countOf(ben.state, 'nails')).toBe(1);
  });

  it('is mended a plank at a time', () => {
    const id = ahead('woodWall');
    build('woodWall');
    simulation.building.choose(ana, null, 0);
    simulation.openings.damage(id, 100);
    addItem(ana.state, 'wood', 2);
    const { x, z } = middleOf(id);
    Object.assign(ana.state, { x, z: z - 1, yaw: 0 });
    const offered = findInteraction(simulation.world.state, ana.state, 'a');
    expect(offered).toEqual({ type: 'fix', id, with: 'wood' });
    play(WORK_SECONDS.mend + 0.1, [ana, { interact: true }]);
    play(0.1, [ana, {}]);
    expect(now(id).health).toBe(PART_HEALTH.wood - 100 + BUILD.mend);
    play(WORK_SECONDS.mend + 0.1, [ana, { interact: true }]);
    expect(now(id).health).toBe(PART_HEALTH.wood);
    expect(countOf(ana.state, 'wood')).toBe(0);
  });

  it('gives way under whoever lands on a roof', () => {
    build('hut');
    const roof = [...built()].find(([, part]) => part === 'woodRoof')![0];
    Object.assign(ana.state, { ...middleOf(roof), y: BUILD.height + 0.2, velocityY: 0 });
    play(1.5, [ana, {}]);
    expect(built().has(roof)).toBe(false);
    expect(ana.state.y).toBeLessThan(0.5);
  });
});

describe('zombies', () => {
  /** A hut around Ana, and one zombie outside. */
  function besiege(): void {
    darken(simulation);
    build('hut');
    simulation.building.choose(ana, null, 0);
    const roof = [...built()].find(([, part]) => part === 'woodRoof')![0];
    Object.assign(ana.state, middleOf(roof));
  }

  it('break into what was built, and then find the way through', () => {
    besiege();
    const { x, z } = ana.state;
    const zombie = simulation.zombies.spawn('brute', { x, z: z - 6 }, 1);
    const whole = [...built().keys()].filter((id) => !id.startsWith('r'));
    const damage = (): boolean =>
      whole.some((id) => {
        const part = built().get(id) as PartId | undefined;
        return part === undefined || now(id).health < PARTS[part].health;
      });
    let seconds = 0;
    for (; seconds < 60 && ana.state.health === 100; seconds += 0.5) {
      ana.state.status = 'alive';
      play(0.5, [ana, {}]);
    }
    expect(damage()).toBe(true);
    expect(ana.state.health).toBeLessThan(100);
    expect(Math.hypot(zombie.state.x - x, zombie.state.z - z)).toBeLessThan(3);
  });

  it('walk around a wall that has an end', () => {
    darken(simulation);
    const id = ahead('sheetWall');
    build('sheetWall');
    const { x, z } = middleOf(id);
    Object.assign(ana.state, { x, z: z - 2 });
    const zombie = simulation.zombies.spawn('runner', { x, z: z + 5 }, 1);
    let seconds = 0;
    for (; seconds < 20 && ana.state.health === 100; seconds += 0.5) {
      // Nobody sees through it, so it has to hear them.
      simulation.world.makeNoise(ana.state, 20, ana);
      play(0.5, [ana, {}]);
    }
    expect(ana.state.health).toBeLessThan(100);
    expect(now(id).health).toBe(PART_HEALTH.sheet);
    expect(zombie.state.z).toBeLessThan(z);
  });
});
