import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openingAt,
  safehouseOpening,
  countOf,
  craftSchema,
  ITEM_KINDS,
  ITEMS,
  ItemState,
  MAX_SLOTS,
  RECIPE_IDS,
  RECIPES,
  ServerMessage,
  slotCount,
  TABLE,
  type ItemKind,
  type RecipeId,
} from '@brownout/shared';
import { addItem, clearSlot } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import type { Simulation } from '../src/rooms/Simulation.js';
import { ana, ben, join, newMatch, play, seeded, send, simulation, darken } from './garage.js';

const AT_TABLE = { x: TABLE.x - 1.2, z: TABLE.z };

function empty({ state }: PlayerSession): void {
  for (let index = 0; index < MAX_SLOTS; index += 1) clearSlot(state.slots[index]!);
}

function give({ state }: PlayerSession, items: Partial<Record<ItemKind, number>>): void {
  for (const [kind, quantity] of Object.entries(items)) {
    expect(addItem(state, kind as ItemKind, quantity)).toBe(quantity);
  }
}

/** Everything a player carries, by kind. */
function bagOf({ state }: PlayerSession): Partial<Record<ItemKind, number>> {
  const kinds = ITEM_KINDS.filter((kind) => countOf(state, kind) > 0);
  return Object.fromEntries(kinds.map((kind) => [kind, countOf(state, kind)]));
}

const stash = (): Simulation['world']['state']['stash'] => simulation.world.state.stash;
const stashed = (): Record<string, number> => Object.fromEntries(stash().entries());
const craft = (session: PlayerSession, id: RecipeId): void =>
  simulation.crafting.start(session, id);

beforeEach(() => {
  newMatch();
  for (const session of [ana, ben]) {
    empty(session);
    Object.assign(session.state, AT_TABLE);
  }
});

describe('making things', () => {
  it.each(RECIPE_IDS)('turns what it takes into %s in 2 seconds', (id) => {
    const { quantity, needs } = RECIPES[id];
    for (const { kind, quantity: count } of needs) {
      give(ana, { [kind]: count });
    }
    const before = bagOf(ana);
    craft(ana, id);
    let progress = 0;
    for (let tick = 0; tick < 39; tick += 1) {
      play(0.05);
      expect(ana.state.workProgress).toBeGreaterThan(progress);
      progress = ana.state.workProgress;
    }
    expect(bagOf(ana)).toEqual(before);
    simulation.drainEvents();
    play(0.1);
    expect(bagOf(ana)).toEqual({ [id]: quantity });
    expect(stashed()).toEqual({});
    expect(ana.state.workProgress).toBe(0);
    expect(simulation.drainEvents()).toContainEqual({
      type: ServerMessage.ItemMade,
      payload: { kind: id, quantity, stored: 0 },
      to: 'a',
    });
    play(3);
    expect(bagOf(ana)).toEqual({ [id]: quantity });
  });

  it('uses the bag first, then the stash', () => {
    give(ana, { cloth: 3, scrap: 2 });
    stash().set('cloth', 5);
    stash().set('tape', 2);
    craft(ana, 'lightVest');
    play(2.1);
    expect(bagOf(ana)).toEqual({ scrap: 1, lightVest: 1 });
    expect(stashed()).toEqual({ cloth: 4 });
  });

  it('puts what does not fit into the stash', () => {
    for (let slot = 0; slot < slotCount(ana.state); slot += 1) {
      Object.assign(ana.state.slots[slot]!, { kind: 'knife', quantity: 1 });
    }
    stash().set('cloth', 2);
    craft(ana, 'bandage');
    play(2.1);
    expect(stashed()).toEqual({ bandage: 2 });
    expect(simulation.drainEvents()).toContainEqual({
      type: ServerMessage.ItemMade,
      payload: { kind: 'bandage', quantity: 2, stored: 2 },
      to: 'a',
    });
    // Used up, the cloth makes room for the bandages.
    Object.assign(ana.state.slots[4]!, { kind: 'cloth', quantity: 2 });
    craft(ana, 'bandage');
    play(2.1);
    expect(ana.state.slots[4]).toMatchObject({ kind: 'bandage', quantity: 2 });
    expect(stashed()).toEqual({ bandage: 2 });
  });

  it('is heard like other work', () => {
    give(ana, { cloth: 2 });
    craft(ana, 'bandage');
    const makeNoise = vi.spyOn(simulation.world, 'makeNoise');
    play(1.9);
    expect(makeNoise).not.toHaveBeenCalled();
    play(0.2);
    expect(makeNoise).toHaveBeenCalledExactlyOnceWith(ana.state, 12, ana);
  });

  it('makes one of two who share the last cloth in the same tick', () => {
    stash().set('cloth', 2);
    craft(ana, 'bandage');
    craft(ben, 'bandage');
    play(4);
    expect(countOf(ana.state, 'bandage') + countOf(ben.state, 'bandage')).toBe(2);
    expect(stashed()).toEqual({});
    expect([ana.state.workProgress, ben.state.workProgress]).toEqual([0, 0]);
  });

  it('makes nothing when a teammate took something meanwhile', () => {
    give(ana, { cloth: 1 });
    stash().set('cloth', 1);
    craft(ana, 'bandage');
    play(1);
    stash().delete('cloth');
    play(0.1);
    expect(ana.state.workProgress).toBe(0);
    // Not even when it comes back.
    stash().set('cloth', 1);
    play(3);
    expect(bagOf(ana)).toEqual({ cloth: 1 });
  });

  it('goes on with the first of two in a row', () => {
    give(ana, { cloth: 2, gunpowder: 1, scrap: 1 });
    craft(ana, 'bandage');
    play(1);
    craft(ana, 'pistolAmmo');
    play(1.1);
    expect(bagOf(ana)).toEqual({ bandage: 2, gunpowder: 1, scrap: 1 });
    play(3);
    expect(bagOf(ana)).toEqual({ bandage: 2, gunpowder: 1, scrap: 1 });
  });
});

describe('stopping', () => {
  const ways: Record<string, () => void> = {
    'walking away': () => Object.assign(ana.state, { x: 0 }),
    'going down': () => void (ana.state.status = 'downed'),
    'losing the connection': () => simulation.setConnected('a', false),
    'getting into a vehicle': () => void (ana.state.vehicle = 'tricycle'),
    'picking something up': () => {
      const { x, z } = AT_TABLE;
      simulation.world.state.items.set('i', new ItemState({ kind: 'wood', x: x - 1, z }));
      send(ana, { interact: true });
    },
  };

  it.each(Object.keys(ways))('for good by %s', (way) => {
    give(ana, { cloth: 2 });
    craft(ana, 'bandage');
    play(1);
    expect(ana.state.workProgress).toBeGreaterThan(0);
    ways[way]!();
    play(0.1);
    expect(ana.state.workProgress).toBe(0);
    send(ana);
    simulation.setConnected('a', true);
    Object.assign(ana.state, { ...AT_TABLE, status: 'alive', vehicle: '' });
    play(3);
    expect(countOf(ana.state, 'cloth')).toBe(2);
    expect(countOf(ana.state, 'bandage')).toBe(0);
  });

  it('is not caused by still holding the button that opened the list', () => {
    give(ana, { cloth: 2 });
    craft(ana, 'bandage');
    play(2.1, [ana, { interact: true }]);
    expect(countOf(ana.state, 'bandage')).toBe(2);
  });
});

describe('the server', () => {
  it('refuses to make things away from the table, without what they take, or out of turn', () => {
    const refused = (): void => {
      craft(ana, 'bandage');
      play(0.1);
      expect(ana.state.workProgress).toBe(0);
      play(2.5);
      expect(countOf(ana.state, 'bandage')).toBe(0);
    };
    give(ana, { cloth: 1 });
    refused();
    give(ana, { cloth: 1 });
    Object.assign(ana.state, { x: 0 });
    refused();
    // The other side of the wall.
    Object.assign(ana.state, { x: 6.8 });
    refused();
    Object.assign(ana.state, { ...AT_TABLE, status: 'downed', bleedout: 50 });
    refused();
    ana.state.status = 'alive';
    simulation.world.state.phase = 'ended';
    refused();
    simulation.world.state.phase = 'lobby';
    refused();
  });

  it('knows its recipes only', () => {
    expect(craftSchema.safeParse({ recipe: 'molotov' }).success).toBe(true);
    for (const recipe of ['cure', 'fuel', '', 3, undefined]) {
      expect(craftSchema.safeParse({ recipe }).success, String(recipe)).toBe(false);
    }
  });
});

describe('steel plates', () => {
  const front = (): number => openingAt(simulation.world.state.openings, 'dalisay.front').boards;
  const board = (health: number): void => {
    simulation.openings.damage('dalisay.front', front());
    for (let plank = 0; plank < 3; plank += 1) simulation.openings.addPlank('dalisay.front');
    if (health > 180) simulation.openings.addPlate('dalisay.front');
    simulation.openings.damage('dalisay.front', front() - health);
    expect(front()).toBe(health);
  };

  it('are bolted over the boards in 1.5 seconds', () => {
    Object.assign(ana.state, { x: 0, z: -13.5 });
    for (const health of [180, 240]) {
      board(health);
      give(ana, { steelPlate: 1 });
      play(1.4, [ana, { interact: true }]);
      expect(front()).toBe(health);
      play(0.2, [ana, { interact: true }]);
      expect(front()).toBe(300);
      expect(bagOf(ana)).toEqual({});
      send(ana);
      play(0.1);
    }
  });

  it('are not taken away by one more board', () => {
    board(230);
    simulation.openings.addPlank('dalisay.front');
    expect(front()).toBe(230);
    board(150);
    simulation.openings.addPlank('dalisay.front');
    expect(front()).toBe(180);
  });

  it('make a barricade hold two thirds longer', () => {
    const secondsToBreak = (health: number): number => {
      newMatch();
      darken(simulation);
      Object.assign(ana.state, { x: 0, z: -15 });
      Object.assign(ben.state, { x: 0, z: -18 });
      for (const id of ['back', 'side'] as const)
        simulation.openings.addPlank(safehouseOpening('dalisay', id));
      board(health);
      const walker = simulation.zombies.spawn('walker', { x: 0, z: -11.2 }, 1);
      simulation.zombies.damage(walker, 1, ana);
      let ticks = 0;
      for (; front() > 0 && ticks < 4000; ticks += 1) {
        ana.state.health = 100;
        simulation.step();
      }
      return ticks / 20;
    };
    const ratio = secondsToBreak(300) / secondsToBreak(180);
    expect(ratio).toBeGreaterThan(1.5);
    expect(ratio).toBeLessThan(1.84);
  });
});

describe('conservation', () => {
  it('changes nothing but what the recipes say', () => {
    const cat = join(simulation, 'c');
    empty(cat);
    const team = [ana, ben, cat];
    const random = seeded(11);
    const pick = (count: number): number => Math.floor(random() * count);
    for (const { kind, quantity } of RECIPE_IDS.flatMap((id) => RECIPES[id].needs)) {
      stash().set(kind, (stash().get(kind) ?? 0) + quantity * 12);
    }
    const total = (): Record<string, number> => {
      const sum: Record<string, number> = {};
      const add = (kind: string, quantity: number): void => {
        if (quantity !== 0) sum[kind] = (sum[kind] ?? 0) + quantity;
        if (sum[kind] === 0) delete sum[kind];
      };
      stash().forEach((quantity, kind) => add(kind, quantity));
      for (const { state } of team) {
        state.slots.forEach(({ kind, quantity }) => add(kind, quantity));
      }
      return sum;
    };
    const expected = total();
    let made = 0;
    for (let round = 0; round < 300; round += 1) {
      for (const session of team) {
        // One moment at the stash, the next at the table.
        Object.assign(session.state, { x: -4.4, z: -19.5 });
        const slot = pick(MAX_SLOTS);
        if (pick(2) === 0) simulation.inventory.store(session, slot);
        else simulation.inventory.take(session, ITEM_KINDS[pick(ITEM_KINDS.length)]!);
        Object.assign(session.state, AT_TABLE);
        craft(session, RECIPE_IDS[pick(RECIPE_IDS.length)]!);
      }
      for (let tick = 0; tick < 41; tick += 1) {
        for (const session of team) simulation.crafting.update(session, 0.05);
      }
      for (const event of simulation.drainEvents()) {
        if (event.type !== ServerMessage.ItemMade) continue;
        made += 1;
        const id = event.payload.kind as RecipeId;
        expected[id] = (expected[id] ?? 0) + RECIPES[id].quantity;
        for (const { kind, quantity } of RECIPES[id].needs) {
          expected[kind] = (expected[kind] ?? 0) - quantity;
          if (expected[kind] === 0) delete expected[kind];
        }
      }
      expect(total(), `round ${round}`).toEqual(expected);
    }
    expect(made).toBeGreaterThan(50);
    for (const { state } of team) {
      state.slots.forEach(({ kind, quantity }) => {
        if (kind) expect(quantity).toBeLessThanOrEqual(ITEMS[kind].stack);
      });
    }
  });
});
