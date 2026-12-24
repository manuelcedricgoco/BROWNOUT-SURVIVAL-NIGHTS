import { describe, expect, it } from 'vitest';
import {
  atTable,
  available,
  findInteraction,
  isMaterial,
  ITEM_KINDS,
  ITEMS,
  MAX_SLOTS,
  missingFor,
  neededTonight,
  PLAYER_SPAWNS,
  RECIPE_IDS,
  RECIPES,
  STASH,
  storageAt,
  TABLE,
  type GamePhase,
  type ItemKind,
  type LadderView,
  type OpeningView,
  type PlayerStatus,
  type RecipeId,
  type Slot,
} from '../src/index';
import { untouched } from './untouched';

function player(
  items: Partial<Record<ItemKind, number>> = {},
  at: { x: number; z: number; yaw?: number } = { x: 4, z: -17 },
) {
  const slots: Slot[] = Object.entries(items).map(([kind, quantity]) => ({
    kind: kind as ItemKind,
    quantity,
    loaded: 0,
  }));
  while (slots.length < MAX_SLOTS) slots.push({ kind: '', quantity: 0, loaded: 0 });
  return {
    yaw: 0,
    ...at,
    y: 0,
    slots,
    backpack: 'smallBackpack',
    vest: '',
    clothing: '',
    activeSlot: 0,
    vehicle: '',
    seat: 0,
    status: 'alive' as PlayerStatus,
  } as const;
}

const stash = (items: Partial<Record<ItemKind, number>> = {}) =>
  new Map<string, number>(Object.entries(items));

const HOME = 'dalisay' as const;

function room(extra: { items?: [string, { x: number; z: number; kind: ItemKind }][] } = {}) {
  return {
    town: HOME as typeof HOME,
    phase: 'day' as GamePhase,
    scrapDelivered: 0,
    scrapRequired: 3,
    fuelDelivered: 0,
    fuelRequired: 2,
    generatorFuel: 0,
    players: new Map(),
    items: new Map(extra.items ?? []),
    ...untouched(),
    openings: new Map<string, OpeningView>(),
    roofs: new Map<string, number>(),
    ladders: new Map<string, LadderView>(),
    containers: new Map<string, unknown>(),
    locks: new Map<string, string>(),
    clues: new Map<string, string>(),
    vehicles: new Map(),
    stash: stash(),
  };
}

describe('recipes', () => {
  it('make what the design says from what it says', () => {
    const table: Record<RecipeId, [number, Partial<Record<ItemKind, number>>]> = {
      bandage: [2, { cloth: 2 }],
      firstAidKit: [1, { bandage: 2, tape: 1 }],
      lightVest: [1, { cloth: 4, tape: 2, scrap: 1 }],
      spikedBat: [1, { wood: 1, nails: 2 }],
      molotov: [2, { emptyBottle: 2, cloth: 1, fuel: 1 }],
      pistolAmmo: [12, { gunpowder: 1, scrap: 1 }],
      shotgunAmmo: [5, { gunpowder: 1, nails: 1 }],
      steelPlate: [1, { scrap: 2, nails: 1, tape: 1 }],
      ladder: [1, { wood: 3, nails: 2 }],
      nails: [5, { scrap: 1 }],
      woodenDoor: [1, { wood: 4, nails: 2 }],
      metalDoor: [1, { scrap: 5, wood: 1, nails: 2 }],
    };
    expect([...RECIPE_IDS].sort()).toEqual(Object.keys(table).sort());
    for (const id of RECIPE_IDS) {
      const { quantity, needs } = RECIPES[id];
      const [makes, from] = table[id];
      expect(quantity, id).toBe(makes);
      expect(Object.fromEntries(needs.map((need) => [need.kind, need.quantity])), id).toEqual(from);
    }
  });

  it('count the bag and the stash together, and say how much is missing', () => {
    expect(available(player({ cloth: 3 }), stash({ cloth: 2 }), 'cloth')).toBe(5);
    expect(missingFor('lightVest', player({ cloth: 1 }), stash({ cloth: 2, tape: 2 }))).toEqual([
      { kind: 'cloth', quantity: 1 },
      { kind: 'scrap', quantity: 1 },
    ]);
    expect(missingFor('bandage', player({ cloth: 1 }), stash({ cloth: 1 }))).toEqual([]);
  });

  it('warn only when the generator would go short', () => {
    const tonight = { ...room(), scrapDelivered: 1 };
    expect(neededTonight('steelPlate', tonight, player({ scrap: 3 }))).toBe('scrap');
    expect(neededTonight('steelPlate', tonight, player({ scrap: 4 }))).toBeNull();
    expect(neededTonight('steelPlate', { ...tonight, stash: stash({ scrap: 1 }) }, player({ scrap: 3 }))).toBeNull(); // prettier-ignore
    expect(neededTonight('steelPlate', { ...tonight, scrapDelivered: 3 }, player())).toBeNull();
    expect(neededTonight('molotov', tonight, player({ fuel: 2 }))).toBe('fuel');
    expect(neededTonight('molotov', { ...tonight, fuelDelivered: 1 }, player({ fuel: 2 }))).toBeNull(); // prettier-ignore
    expect(neededTonight('bandage', tonight, player())).toBeNull();
    // At dawn the night is over, whatever was delivered.
    expect(neededTonight('molotov', { ...tonight, phase: 'dawn' }, player())).toBeNull();
  });
});

describe('new items', () => {
  it('stack as the design says', () => {
    for (const kind of ITEM_KINDS.filter(isMaterial)) expect(ITEMS[kind].stack, kind).toBe(10);
    const { spikedBat, molotov, steelPlate, cloth, tape, nails, gunpowder } = ITEMS;
    expect([spikedBat, molotov, steelPlate].map(({ stack }) => stack)).toEqual([1, 3, 3]);
    expect([cloth, tape, nails, gunpowder].map(({ bundle }) => bundle)).toEqual([2, 1, 2, 1]);
  });
});

describe('the crafting table', () => {
  it('opens from within 2.5 metres, but not through the wall', () => {
    expect(findInteraction(room(), player(), 'me')).toEqual({ type: 'table' });
    const edge = TABLE.x - TABLE.width / 2;
    expect(atTable(HOME, player({}, { x: edge - 2.4, z: TABLE.z }))).toBe(true);
    expect(atTable(HOME, player({}, { x: edge - 2.6, z: TABLE.z }))).toBe(false);
    for (const z of [-19, -18, -17, -16, -15]) {
      const outside = player({}, { x: 6.7, z });
      expect(atTable(HOME, outside), `outside at ${z}`).toBe(false);
      expect(findInteraction(room(), outside, 'me')?.type).not.toBe('table');
    }
    expect(atTable(HOME, { ...player(), vehicle: 'tricycle' })).toBe(false);
  });

  it('is never in reach together with the stash', () => {
    expect(TABLE.x - TABLE.width / 2 - (STASH.x + STASH.width / 2)).toBeGreaterThan(5);
    expect(storageAt(room(), player())).toBeNull();
  });

  it('waits for what lies in front of it, and for boards that are needed', () => {
    const items: [string, { x: number; z: number; kind: ItemKind }][] = [
      ['a', { x: 4, z: -16.5, kind: 'cloth' }],
    ];
    expect(findInteraction(room({ items }), player(), 'me')).toEqual({ type: 'pickUp', id: 'a' });
    const between = { x: 4, z: -20, yaw: Math.PI };
    const door = { type: 'door', id: 'dalisay.back', open: false };
    const offered = (items: Partial<Record<ItemKind, number>>, yaw = Math.PI) =>
      findInteraction(room(), player(items, { ...between, yaw }), 'me');
    expect(offered({ wood: 1 })).toEqual({ ...door, board: 'wood' });
    expect(offered({})).toEqual({ ...door, board: null });
    // Whoever turns away from the door means the table.
    expect(offered({ wood: 1 }, 0)?.type).toBe('table');
  });

  it('leaves room where players start', () => {
    for (const { x, z } of PLAYER_SPAWNS) {
      const apart = Math.max(
        Math.abs(x - TABLE.x) - TABLE.width / 2,
        Math.abs(z - TABLE.z) - TABLE.depth / 2,
      );
      expect(apart).toBeGreaterThan(0.5);
    }
  });
});

describe('steel plates', () => {
  /** Inside, looking at the hole in the wall. */
  const door = { x: -5, z: -17, yaw: -Math.PI / 2 };
  const offered = (boards: number, items: Partial<Record<ItemKind, number>>) => {
    const state = room();
    state.openings.set('dalisay.side', { open: false, health: 0, boards });
    return findInteraction(state, player(items, door), 'me');
  };

  it('go over three boards, once at least half of the last plate is gone', () => {
    const plate = { type: 'board', id: 'dalisay.side', board: 'steelPlate' };
    for (const health of [180, 200, 240]) {
      expect(offered(health, { steelPlate: 1, wood: 1 }), `${health}`).toEqual(plate);
      expect(offered(health, { wood: 1 }), `${health}`).toBeNull();
    }
    for (const health of [241, 300]) {
      expect(offered(health, { steelPlate: 1, wood: 1 }), `${health}`).toBeNull();
    }
  });

  it('wait until the boards are whole', () => {
    expect(offered(179, { steelPlate: 1, wood: 1 })).toEqual({
      type: 'board',
      id: 'dalisay.side',
      board: 'wood',
    });
    expect(offered(179, { steelPlate: 1 })).toEqual({ type: 'unavailable', reason: 'needsWood' });
  });
});
