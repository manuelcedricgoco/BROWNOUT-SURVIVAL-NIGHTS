import { beforeEach, describe, expect, it } from 'vitest';
import {
  countOf,
  HEARTS,
  MAX_SLOTS,
  SALVAGE,
  SALVAGED,
  ServerMessage,
  TREE,
  TREES_BY_ID,
  type ItemKind,
  type Structure,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { ana, newMatch, play, simulation } from './garage.js';

beforeEach(newMatch);

const home = HEARTS.dalisay.safehouse;
const nearest = (boxes: Structure[]): Structure =>
  boxes.reduce((a, b) =>
    Math.hypot(a.x - home.x, a.z - home.z) < Math.hypot(b.x - home.x, b.z - home.z) ? a : b,
  );
const TREE_BOX = nearest([...TREES_BY_ID.values()]);
const TREE_ID = TREE_BOX.tree!;
const salvage = (kind: 'heap' | 'wreck') => [...SALVAGE.values()].find((one) => one.kind === kind)!;

function hold({ state }: PlayerSession, kind: ItemKind): void {
  Object.assign(state.slots[0]!, { kind, quantity: 1, loaded: 0 });
  state.activeSlot = 0;
}

function standSouthOf({ state }: PlayerSession, box: Structure, gap = 0.9): void {
  Object.assign(state, { x: box.x, y: 0, z: box.z - box.depth / 2 - gap, yaw: 0 });
}

function strike(session = ana): void {
  play(2, [session, {}]);
  simulation.combat.attack(session, { yaw: session.state.yaw, pitch: -0.2 });
}

const lying = (kind: ItemKind): number =>
  [...simulation.world.state.items.values()].reduce(
    (sum, item) => sum + (item.kind === kind ? item.quantity : 0),
    0,
  );

describe('trees', () => {
  it.each([
    ['knife', 9],
    ['bolo', 6],
    ['axe', 3],
  ] as const)('fall to a %s after %i strokes and leave wood', (weapon, strokes) => {
    const { felled } = simulation.world.state;
    standSouthOf(ana, TREE_BOX);
    hold(ana, weapon);
    for (let stroke = 1; stroke < strokes; stroke += 1) strike();
    expect(felled.has(TREE_ID)).toBe(false);
    strike();
    expect(felled.has(TREE_ID)).toBe(true);
    expect(lying('wood')).toBe(TREE.wood);
    // What fell stays down, and there is nothing left to strike.
    strike();
    expect(lying('wood')).toBe(TREE.wood);
  });

  it('do not mind a bat, bullets, or a blade that is too far away', () => {
    standSouthOf(ana, TREE_BOX);
    for (const weapon of ['crowbar', 'pistol'] as const) {
      hold(ana, weapon);
      if (weapon === 'pistol') ana.state.slots[0]!.loaded = 12;
      for (let stroke = 0; stroke < 10; stroke += 1) strike();
    }
    standSouthOf(ana, TREE_BOX, 3);
    hold(ana, 'axe');
    for (let stroke = 0; stroke < 4; stroke += 1) strike();
    expect(simulation.world.state.felled.size).toBe(0);
  });

  it('come after whoever stands in front of them', () => {
    standSouthOf(ana, TREE_BOX, 1.4);
    hold(ana, 'axe');
    const zombie = simulation.zombies.spawn('brute', { x: ana.state.x, z: ana.state.z + 0.8 }, 1);
    const { health } = zombie;
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(zombie.health).toBeLessThan(health);
    simulation.zombies.clear();
    strike();
    strike();
    expect(simulation.world.state.felled.size).toBe(0);
    strike();
    expect(simulation.world.state.felled.size).toBe(1);
  });

  it('are heard, and everyone is told that the blade went into wood', () => {
    standSouthOf(ana, TREE_BOX);
    hold(ana, 'axe');
    simulation.drainEvents();
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.2 });
    const told = simulation
      .drainEvents()
      .find(({ type }) => type === ServerMessage.AttackPerformed);
    expect(told?.payload).toMatchObject({ weapon: 'axe', wood: true, hit: false });
    const heard = simulation.world.noises.map(({ radius }) => radius);
    expect(Math.max(...heard)).toBeGreaterThanOrEqual(TREE.stroke);
  });
});

describe('metal', () => {
  it('comes out of a heap once a day and out of a wreck once', () => {
    const { stripped } = simulation.world.state;
    for (const kind of ['heap', 'wreck'] as const) {
      const { id } = salvage(kind);
      const before = countOf(ana.state, 'scrap');
      simulation.gathering.salvage(ana, id);
      const found = countOf(ana.state, 'scrap') - before;
      expect(found).toBeGreaterThanOrEqual(SALVAGED.least);
      expect(found).toBeLessThanOrEqual(SALVAGED.most);
      simulation.gathering.salvage(ana, id);
      expect(countOf(ana.state, 'scrap')).toBe(before + found);
      expect(stripped.has(id)).toBe(true);
    }
    // Dusk, night, dawn and the next day.
    for (let phase = 0; phase < 4; phase += 1) {
      simulation.world.state.phaseRemaining = 0;
      simulation.step();
    }
    expect(stripped.has(salvage('heap').id)).toBe(false);
    expect(stripped.has(salvage('wreck').id)).toBe(true);
  });

  it('takes three seconds, and starts again after letting go', () => {
    const { id, box } = salvage('heap');
    standSouthOf(ana, box, 0.6);
    play(SALVAGED.seconds - 0.5, [ana, { interact: true }]);
    play(0.1, [ana, {}]);
    play(SALVAGED.seconds - 0.5, [ana, { interact: true }]);
    expect(countOf(ana.state, 'scrap')).toBe(0);
    play(0.7, [ana, { interact: true }]);
    expect(simulation.world.state.stripped.has(id)).toBe(true);
    expect(countOf(ana.state, 'scrap')).toBeGreaterThan(0);
  });

  it('lies on the ground when the bag is full', () => {
    for (let slot = 0; slot < MAX_SLOTS; slot += 1) {
      Object.assign(ana.state.slots[slot]!, { kind: 'knife', quantity: 1, loaded: 0 });
    }
    simulation.gathering.salvage(ana, salvage('heap').id);
    expect(countOf(ana.state, 'scrap')).toBe(0);
    expect(lying('scrap')).toBeGreaterThanOrEqual(SALVAGED.least);
  });
});

describe('the generator', () => {
  it('takes three pieces at a time, but no more than it needs', () => {
    const { state } = simulation.world;
    addItem(ana.state, 'scrap', 8);
    simulation.generator.addScrap(ana);
    expect(state.scrapDelivered).toBe(3);
    simulation.generator.addScrap(ana);
    expect(state.scrapDelivered).toBe(state.scrapRequired);
    simulation.generator.addScrap(ana);
    expect(countOf(ana.state, 'scrap')).toBe(2);
  });
});
