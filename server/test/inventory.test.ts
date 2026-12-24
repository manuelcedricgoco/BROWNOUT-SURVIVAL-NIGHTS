import { beforeEach, describe, expect, it } from 'vitest';
import {
  countOf,
  heldWeapon,
  ITEM_KINDS,
  ITEM_SPAWNS,
  ITEMS,
  ItemState,
  isBackpack,
  isConsumable,
  isWeaponItem,
  MAX_SLOTS,
  NIGHTS,
  STASH,
  TICK_RATE,
  WEAPONS,
  type ItemKind,
} from '@brownout/shared';
import { addItem, clearSlot } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { planDay, restock, takeStock, type Find } from './garage.js';

let simulation: Simulation;
let ana: PlayerSession;
let ben: PlayerSession;

beforeEach(() => {
  simulation = new Simulation({ random: () => 0.5 });
  ana = simulation.addPlayer({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana' });
  ben = simulation.addPlayer({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben' });
  simulation.director.start(1);
  simulation.world.state.items.clear();
  simulation.zombies.clear();
});

type Filled = [slot: number, kind: string, quantity: number];

function slotsOf({ state }: PlayerSession): Filled[] {
  const filled: Filled[] = [];
  state.slots.forEach((slot, index) => {
    if (slot.kind) filled.push([index, slot.kind, slot.quantity]);
  });
  return filled;
}

function put({ state }: PlayerSession, index: number, kind: ItemKind, quantity = 1, loaded = 0) {
  Object.assign(state.slots[index]!, { kind, quantity, loaded });
}

function empty({ state }: PlayerSession): void {
  for (let index = 0; index < MAX_SLOTS; index += 1) clearSlot(state.slots[index]!);
}

/** Puts something at Ana's feet and returns its id. */
function place(kind: ItemKind, quantity = 1, loaded = 0): string {
  const { x, z } = ana.state;
  simulation.world.state.items.set('item', new ItemState({ kind, quantity, loaded, x, z }));
  return 'item';
}

function onGround(): Filled[] {
  return [...simulation.world.state.items.values()].map(({ kind, quantity, loaded }) => [
    loaded,
    kind,
    quantity,
  ]);
}

function goToStash(...sessions: PlayerSession[]): void {
  for (const { state } of sessions) Object.assign(state, { x: STASH.x, z: STASH.z + 1.2 });
}

function run(seconds: number): void {
  for (let tick = 0; tick < seconds * TICK_RATE; tick += 1) simulation.step();
}

describe('starting out', () => {
  it('gives everyone a bolo in hand, a loaded pistol and a small backpack', () => {
    expect(slotsOf(ana)).toEqual([
      [0, 'bolo', 1],
      [1, 'pistol', 1],
      [2, 'firstAidKit', 1],
      [3, 'bandage', 1],
      [4, 'sardines', 1],
      [5, 'water', 1],
      [6, 'pistolAmmo', 24],
      [7, 'battery', 1],
    ]);
    expect(ana.state.slots).toHaveLength(MAX_SLOTS);
    expect(ana.state.slots[1]?.loaded).toBe(WEAPONS.pistol.magazineSize);
    expect(ana.state).toMatchObject({ backpack: 'smallBackpack', vest: '', clothing: '' });
    expect(heldWeapon(ana.state)).toBe('bolo');
  });
});

describe('filling slots', () => {
  it('fills started stacks first', () => {
    expect(addItem(ana.state, 'water', 7)).toBe(7);
    expect(ana.state.slots[5]).toMatchObject({ kind: 'water', quantity: 5 });
    expect(ana.state.slots[8]).toMatchObject({ kind: 'water', quantity: 3 });
  });

  it('keeps things to use at hand, and materials in the backpack', () => {
    empty(ana);
    addItem(ana.state, 'wood', 1);
    addItem(ana.state, 'pills', 1);
    addItem(ana.state, 'sword', 1);
    addItem(ana.state, 'sniperAmmo', 5);
    expect(slotsOf(ana)).toEqual([
      [0, 'pills', 1],
      [1, 'sword', 1],
      [6, 'wood', 1],
      [7, 'sniperAmmo', 5],
    ]);
  });

  it('takes only what fits', () => {
    for (let slot = 0; slot < 18; slot += 1) put(ana, slot, 'knife');
    put(ana, 17, 'scrap', 18);
    expect(addItem(ana.state, 'scrap', 5)).toBe(2);
    expect(addItem(ana.state, 'scrap', 5)).toBe(0);
    expect(countOf(ana.state, 'scrap')).toBe(20);
  });

  it('carries at most three fuel cans', () => {
    const id = place('fuel', 5);
    simulation.inventory.pickUp(ana, id);
    expect(countOf(ana.state, 'fuel')).toBe(3);
    expect(onGround()).toEqual([[0, 'fuel', 2]]);
  });
});

describe('moving', () => {
  it('moves to a free slot', () => {
    simulation.inventory.move(ana, 5, 10);
    expect(ana.state.slots[5]?.kind).toBe('');
    expect(ana.state.slots[10]).toMatchObject({ kind: 'water', quantity: 1 });
  });

  it('stacks what fits and leaves the rest', () => {
    put(ana, 5, 'water', 4);
    put(ana, 10, 'water', 3);
    simulation.inventory.move(ana, 10, 5);
    expect(ana.state.slots[5]?.quantity).toBe(5);
    expect(ana.state.slots[10]?.quantity).toBe(2);
  });

  it('trades places, with the rounds in a gun and the weapon staying in hand', () => {
    simulation.inventory.move(ana, 0, 1);
    expect(ana.state.slots[0]).toMatchObject({ kind: 'pistol', loaded: 12 });
    expect(ana.state.slots[1]).toMatchObject({ kind: 'bolo', loaded: 0 });
    expect(heldWeapon(ana.state)).toBe('bolo');
  });

  it('keeps the weapon in hand, whichever end of the move it is on', () => {
    simulation.inventory.move(ana, 1, 0);
    expect(heldWeapon(ana.state)).toBe('bolo');
    simulation.inventory.move(ana, 5, ana.state.activeSlot);
    expect(heldWeapon(ana.state)).toBe('bolo');
    simulation.inventory.move(ana, ana.state.activeSlot, 12);
    expect(heldWeapon(ana.state)).toBe('fists');
  });

  it('ignores slots that are not there', () => {
    const before = slotsOf(ana);
    for (const [from, to] of [
      [0, 0],
      [0, 18],
      [30, 0],
      [17, 3],
    ] as const) {
      simulation.inventory.move(ana, from, to);
    }
    simulation.inventory.use(ana, 30);
    simulation.inventory.drop(ana, 17);
    simulation.inventory.store(ana, 41);
    expect(slotsOf(ana)).toEqual(before);
    expect(simulation.world.state.items.size).toBe(0);
  });
});

describe('weapons in slots', () => {
  it('holds the weapon in a quick slot', () => {
    simulation.inventory.use(ana, 1);
    expect(heldWeapon(ana.state)).toBe('pistol');
  });

  it('takes a weapon out of the backpack by swapping it into the hand', () => {
    put(ana, 10, 'sword');
    simulation.inventory.use(ana, 10);
    expect(ana.state.activeSlot).toBe(0);
    expect(heldWeapon(ana.state)).toBe('sword');
    expect(ana.state.slots[10]?.kind).toBe('bolo');
  });

  it('fights with fists when the weapon in hand is gone', () => {
    simulation.inventory.drop(ana, 0);
    expect(heldWeapon(ana.state)).toBe('fists');
    Object.assign(ana.state, { x: -12, z: -4 });
    const zombie = simulation.zombies.spawn('walker', { x: -12, z: -2.5 }, 1);
    const { health } = zombie;
    simulation.combat.attack(ana, { yaw: 0, pitch: 0.3 });
    expect(zombie.health).toBe(health - WEAPONS.fists.damage);
  });

  it.each([
    ['moving it away', () => simulation.inventory.move(ana, 1, 10), 10],
    ['holding something else', () => simulation.inventory.use(ana, 0), 1],
    ['swapping it for another', () => (put(ana, 9, 'knife'), simulation.inventory.use(ana, 9)), 9],
    ['holding its twin', () => (put(ana, 9, 'pistol'), simulation.inventory.use(ana, 9)), 9],
    [
      'moving its twin here',
      () => (put(ana, 9, 'pistol'), simulation.inventory.move(ana, 9, 1)),
      9,
    ],
  ])('cancels a reload by %s, without losing rounds', (_name, action, slot) => {
    put(ana, 1, 'pistol', 1, 2);
    simulation.inventory.use(ana, 1);
    simulation.combat.reload(ana);
    run(0.2);
    expect(ana.state.reloading).toBe(true);
    action();
    run(WEAPONS.pistol.reloadMs / 1000 + 0.5);
    expect(ana.state.reloading).toBe(false);
    expect(ana.state.slots[slot]).toMatchObject({ kind: 'pistol', loaded: 2 });
    expect(countOf(ana.state, 'pistolAmmo')).toBe(24);
  });

  it('does not finish a reload in a gun from the stash', () => {
    goToStash(ana);
    simulation.world.state.stash.set('pistol', 1);
    put(ana, 1, 'pistol', 1, 2);
    simulation.inventory.use(ana, 1);
    simulation.combat.reload(ana);
    simulation.inventory.store(ana, 1);
    simulation.inventory.take(ana, 'pistol');
    run(WEAPONS.pistol.reloadMs / 1000 + 0.5);
    expect(ana.state.slots[1]).toMatchObject({ kind: 'pistol', loaded: 0 });
  });

  it('can be dropped during a reload, with the rounds still inside', () => {
    put(ana, 1, 'pistol', 1, 2);
    simulation.inventory.use(ana, 1);
    simulation.combat.reload(ana);
    simulation.inventory.drop(ana, 1);
    run(WEAPONS.pistol.reloadMs / 1000 + 0.5);
    expect(ana.state.reloading).toBe(false);
    expect(onGround()).toEqual([[2, 'pistol', 1]]);
    expect(countOf(ana.state, 'pistolAmmo')).toBe(24);
  });
});

describe('dropping and picking up', () => {
  it('drops one bundle at a time for teammates to pick up', () => {
    simulation.inventory.drop(ana, 6);
    expect(ana.state.slots[6]?.quantity).toBe(12);
    const [id = ''] = simulation.world.state.items.keys();
    simulation.inventory.pickUp(ben, id);
    expect(countOf(ben.state, 'pistolAmmo')).toBe(36);
    expect(simulation.world.state.items.size).toBe(0);
  });

  it('hands a gun over with its rounds', () => {
    simulation.inventory.drop(ana, 1);
    expect(onGround()).toEqual([[12, 'pistol', 1]]);
    empty(ben);
    const [id = ''] = simulation.world.state.items.keys();
    simulation.inventory.pickUp(ben, id);
    expect(ben.state.slots[0]).toMatchObject({ kind: 'pistol', loaded: 12 });
  });

  it('takes nothing from the ground while down', () => {
    simulation.survival.damage(ana, 999);
    simulation.inventory.drop(ana, 0);
    simulation.inventory.use(ana, 1);
    expect(onGround()).toEqual([]);
    expect(ana.state.activeSlot).toBe(0);
  });
});

describe('things to wear', () => {
  it('puts on a vest at once, and carries a second one', () => {
    simulation.inventory.pickUp(ana, place('lightVest'));
    expect(ana.state.vest).toBe('lightVest');
    expect(countOf(ana.state, 'lightVest')).toBe(0);
    simulation.inventory.pickUp(ana, place('policeVest'));
    expect(ana.state.vest).toBe('lightVest');
    expect(ana.state.slots[8]?.kind).toBe('policeVest');
    simulation.inventory.use(ana, 8);
    expect(ana.state.vest).toBe('policeVest');
    expect(ana.state.slots[8]).toMatchObject({ kind: 'lightVest', quantity: 1 });
  });

  it('puts on a bigger backpack and leaves the old one behind', () => {
    for (let slot = 0; slot < 18; slot += 1) put(ana, slot, 'knife');
    simulation.inventory.pickUp(ana, place('hikingBackpack'));
    expect(ana.state.backpack).toBe('hikingBackpack');
    expect(onGround()).toEqual([[0, 'smallBackpack', 1]]);
    expect(addItem(ana.state, 'wood', 5)).toBe(5);
  });

  it('does not grab the old backpack again while the button is still held', () => {
    place('hikingBackpack');
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      ana.interacting = true;
      simulation.step();
    }
    expect(ana.state.backpack).toBe('hikingBackpack');
    expect(countOf(ana.state, 'smallBackpack')).toBe(0);
  });

  it('refuses a smaller backpack while its missing slots are in use', () => {
    ana.state.backpack = 'hikingBackpack';
    put(ana, 9, 'smallBackpack');
    put(ana, 25, 'wood', 2);
    simulation.inventory.use(ana, 9);
    expect(ana.state.backpack).toBe('hikingBackpack');
    simulation.inventory.move(ana, 25, 10);
    simulation.inventory.use(ana, 9);
    expect(ana.state.backpack).toBe('smallBackpack');
    expect(ana.state.slots[9]?.kind).toBe('hikingBackpack');
  });

  it('takes off a vest into a free slot, and not into a full bag', () => {
    ana.state.vest = 'lightVest';
    simulation.inventory.takeOff(ana, 'vest');
    expect(ana.state.vest).toBe('');
    expect(ana.state.slots[8]?.kind).toBe('lightVest');
    simulation.inventory.takeOff(ana, 'vest');
    expect(countOf(ana.state, 'lightVest')).toBe(1);

    for (let slot = 0; slot < 18; slot += 1) put(ana, slot, 'knife');
    ana.state.clothing = 'hoodie';
    simulation.inventory.takeOff(ana, 'clothing');
    expect(ana.state.clothing).toBe('hoodie');
  });
});

describe('stash', () => {
  it('is shared, but only next to it', () => {
    const { stash } = simulation.world.state;
    simulation.inventory.store(ana, 6);
    expect(stash.get('pistolAmmo') ?? 0).toBe(0);
    goToStash(ana, ben);
    simulation.inventory.store(ana, 6);
    expect(stash.get('pistolAmmo')).toBe(24);
    simulation.inventory.take(ben, 'pistolAmmo');
    expect(stash.get('pistolAmmo')).toBe(12);
    expect(countOf(ben.state, 'pistolAmmo')).toBe(36);
    simulation.inventory.take(ben, 'sword');
    expect(countOf(ben.state, 'sword')).toBe(0);
  });

  it('keeps the rounds of a gun as ammunition', () => {
    goToStash(ana);
    simulation.inventory.store(ana, 1);
    const { stash } = simulation.world.state;
    expect(stash.get('pistol')).toBe(1);
    expect(stash.get('pistolAmmo')).toBe(12);
    simulation.inventory.take(ana, 'pistol');
    expect(ana.state.slots[1]).toMatchObject({ kind: 'pistol', loaded: 0 });
  });
});

/** Small and repeatable, so a failure can be reproduced. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('supplies', () => {
  const FOOD: readonly ItemKind[] = ['sardines', 'cornedBeef', 'fruitCocktail'];
  const NO_GUNS = new Set<ItemKind>();
  const EVERY_GUN = new Set<ItemKind>(['pistol', 'shotgun', 'semiAuto', 'machineGun', 'sniper']);
  const kindsIn = (supplies: readonly { kind: ItemKind }[]): Set<ItemKind> =>
    new Set(supplies.map(({ kind }) => kind));

  it.each([1, 8])('always places the objectives and a cure for %i players', (players) => {
    const random = seeded(players);
    for (const night of NIGHTS) {
      const supplies = planDay(night, players, EVERY_GUN, random);
      const amount = (...kinds: readonly ItemKind[]): number =>
        supplies.reduce(
          (sum, { kind, quantity }) => sum + (kinds.includes(kind) ? quantity : 0),
          0,
        );
      expect(supplies.length).toBeLessThanOrEqual(ITEM_SPAWNS.length);
      expect(amount('fuel')).toBeGreaterThan(night.fuelRequired);
      expect(amount('cure')).toBeGreaterThan(0);
      expect(amount('water')).toBeGreaterThan(players);
      expect(amount(...FOOD)).toBeGreaterThan(players);
      expect(amount('firstAidKit', 'bandage')).toBeGreaterThan(players / 2);
      expect(amount('battery')).toBeGreaterThan(0);
      expect(amount('shotgun')).toBeGreaterThanOrEqual(night.night >= 2 ? 1 : 0);
    }
  });

  it('puts all of it on the ground, replaces what nobody took and keeps what was dropped', () => {
    const night = NIGHTS[0]!;
    const { items } = simulation.world.state;
    simulation.inventory.drop(ana, 0);
    restock(simulation, night);
    const count = items.size;
    expect(count).toBeGreaterThan(20);
    restock(simulation, night);
    expect(items.size).toBe(count);
    expect([...items.values()].filter(({ kind }) => kind === 'bolo')).toHaveLength(1);
  });

  it.each([1, 2, 8])('adds three finds in town for %i players', (players) => {
    const supplies = planDay(NIGHTS[0]!, players, NO_GUNS, seeded(3));
    // Nothing that can be a find is placed for another reason on the first night.
    const finds = supplies.filter(({ kind, region }) => region === 'dalisay' && ITEMS[kind].find);
    expect(finds).toHaveLength(3);
  });

  it('keeps rare gear for later nights, and offers all of it by the last', () => {
    const random = seeded(11);
    const seen = NIGHTS.map((night) => {
      const kinds = new Set<ItemKind>();
      for (let day = 0; day < 300; day += 1) {
        for (const kind of kindsIn(planDay(night, 1, NO_GUNS, random))) kinds.add(kind);
      }
      return kinds;
    });
    const gear = ITEM_KINDS.filter((kind) => ITEMS[kind].find);
    seen.forEach((kinds, index) => {
      const expected = gear.filter((kind) => (ITEMS[kind].find?.fromNight ?? 0) <= index + 1);
      expect(gear.filter((kind) => kinds.has(kind))).toEqual(expected);
    });
  });

  it('brings ammunition for guns the team owns, in a bag or in the stash', () => {
    const night = NIGHTS[0]!;
    const { stash } = simulation.world.state;
    let finds: Find[] = [];
    const rounds = (kind: ItemKind): number =>
      finds
        .filter((find) => find.kind === kind)
        .reduce((sum, { quantity }) => sum + quantity / ITEMS[kind].bundle, 0);
    restock(simulation, night);
    finds = takeStock(simulation);
    expect(rounds('sniperAmmo')).toBe(0);
    put(ana, 8, 'sniper');
    stash.set('semiAuto', 1);
    restock(simulation, night);
    finds = takeStock(simulation);
    expect(rounds('sniperAmmo')).toBe(2);
    expect(rounds('semiAutoAmmo')).toBe(2);
    expect(rounds('machineGunAmmo')).toBe(0);
  });

  it('places ammunition with every gun that is found', () => {
    const random = seeded(5);
    for (let day = 0; day < 200; day += 1) {
      const kinds = kindsIn(planDay(NIGHTS[6]!, 1, NO_GUNS, random));
      for (const kind of kinds) {
        const ammo = isWeaponItem(kind) ? WEAPONS[kind].ammo : null;
        if (ammo) expect(kinds.has(ammo), kind).toBe(true);
      }
    }
  });
});

describe('bottles', () => {
  /** Beside the fountain on the plaza. */
  const FOUNTAIN = { x: -8.5, z: -2.6 };

  function hold(session: PlayerSession, seconds: number): void {
    for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) {
      session.interacting = true;
      simulation.step();
    }
  }

  function drink(slot: number): void {
    ana.state.thirst = 10;
    simulation.inventory.use(ana, slot);
  }

  beforeEach(() => {
    empty(ana);
    Object.assign(ana.state, FOUNTAIN);
  });

  it('leaves an empty one in the slot of the last full one', () => {
    put(ana, 3, 'water');
    drink(3);
    expect(slotsOf(ana)).toEqual([[3, 'emptyBottle', 1]]);
    expect(onGround()).toEqual([]);
  });

  it('puts an empty one with the others, or in a free slot, while there are full ones', () => {
    put(ana, 3, 'water', 3);
    drink(3);
    drink(3);
    expect(slotsOf(ana)).toEqual([
      [3, 'water', 1],
      [6, 'emptyBottle', 2],
    ]);
  });

  it('leaves an empty one on the ground when the bag is full', () => {
    for (let slot = 0; slot < 18; slot += 1) put(ana, slot, 'knife');
    put(ana, 3, 'water', 2);
    drink(3);
    expect(ana.state.slots[3]).toMatchObject({ kind: 'water', quantity: 1 });
    expect(onGround()).toEqual([[0, 'emptyBottle', 1]]);
  });

  it('keeps the bottle of someone who is not thirsty', () => {
    put(ana, 3, 'water');
    ana.state.thirst = 100;
    simulation.inventory.use(ana, 3);
    expect(slotsOf(ana)).toEqual([[3, 'water', 1]]);
  });

  it('fills every empty one after 1.5 seconds', () => {
    put(ana, 2, 'water', 3);
    put(ana, 8, 'emptyBottle', 5);
    put(ana, 9, 'emptyBottle', 2);
    hold(ana, 1.4);
    expect(countOf(ana.state, 'water')).toBe(3);
    expect(ana.state.workProgress).toBeGreaterThan(0.9);
    hold(ana, 0.15);
    expect(countOf(ana.state, 'water')).toBe(10);
    expect(countOf(ana.state, 'emptyBottle')).toBe(0);
  });

  it('neither loses nor copies one, however full the bag', () => {
    const random = seeded(9);
    for (let round = 0; round < 200; round += 1) {
      empty(ana);
      let bottles = 0;
      for (let slot = 0; slot < 18; slot += 1) {
        const kind = (['emptyBottle', 'water', 'knife', 'pills'] as const)[
          Math.floor(random() * 4)
        ]!;
        const quantity = kind === 'knife' ? 1 : 1 + Math.floor(random() * 5);
        put(ana, slot, kind, quantity);
        if (kind === 'emptyBottle' || kind === 'water') bottles += quantity;
      }
      const other = countOf(ana.state, 'pills') + countOf(ana.state, 'knife');
      simulation.inventory.refill(ana);
      expect(countOf(ana.state, 'water')).toBe(bottles);
      expect(countOf(ana.state, 'emptyBottle')).toBe(0);
      expect(countOf(ana.state, 'pills') + countOf(ana.state, 'knife')).toBe(other);
    }
  });

  it('stops when the button is let go or the player goes down', () => {
    put(ana, 8, 'emptyBottle');
    hold(ana, 1);
    ana.interacting = false;
    run(0.05);
    hold(ana, 1);
    expect(countOf(ana.state, 'water')).toBe(0);
    ana.state.status = 'downed';
    hold(ana, 1);
    expect(countOf(ana.state, 'water')).toBe(0);
    expect(ana.state.workProgress).toBe(0);
  });
});

describe('conservation', () => {
  /**
   * Everything in the match, with the rounds in guns counted as ammunition. Checks without `expect`,
   * which is too slow for hundreds of thousands of slots.
   */
  // From here on only what these two touch.
  function total(): Record<string, number> {
    const counts = Object.fromEntries(ITEM_KINDS.map((kind) => [kind, 0])) as Record<
      ItemKind,
      number
    >;
    const add = (kind: ItemKind | '', quantity: number, loaded = 0): void => {
      if (kind === '') {
        if (quantity !== 0 || loaded !== 0) throw new Error('An empty slot is not empty');
        return;
      }
      counts[kind] += quantity;
      const ammo = isWeaponItem(kind) ? WEAPONS[kind].ammo : null;
      if (ammo) counts[ammo] += loaded;
      else if (loaded !== 0) throw new Error(`${kind} has rounds in it`);
    };
    for (const { state } of [ana, ben]) {
      state.slots.forEach((slot) => add(slot.kind, slot.quantity, slot.loaded));
      add(state.backpack, 1);
      if (state.vest) add(state.vest, 1);
      if (state.clothing) add(state.clothing, 1);
    }
    simulation.world.state.items.forEach((item) => add(item.kind, item.quantity, item.loaded));
    simulation.world.state.stash.forEach((quantity, kind) => add(kind as ItemKind, quantity));
    return counts;
  }

  it('never loses or copies anything', () => {
    const random = seeded(7);
    const pick = (count: number): number => Math.floor(random() * count);
    const { inventory, world } = simulation;
    goToStash(ana, ben);
    put(ana, 8, 'hikingBackpack');
    put(ana, 9, 'lightVest');
    put(ana, 10, 'policeVest');
    put(ben, 8, 'militaryBackpack');
    put(ben, 9, 'hoodie');
    put(ben, 10, 'machineGun', 1, 60);
    put(ben, 11, 'scrap', 9);
    const before = total();
    const key = JSON.stringify(before);

    const used = new Set<string>();
    for (let step = 0; step < 3000; step += 1) {
      const session = pick(2) === 0 ? ana : ben;
      const slot = pick(MAX_SLOTS);
      const kind = session.state.slots[slot]?.kind ?? '';
      const item = [...world.state.items.keys()][pick(world.state.items.size)];
      const action = pick(7);
      if (action === 0 && !isConsumable(kind)) inventory.use(session, slot);
      if (action === 1) inventory.move(session, slot, pick(MAX_SLOTS));
      if (action === 2) inventory.drop(session, slot);
      if (action === 3 && pick(3) === 0) inventory.store(session, slot);
      if (action === 4) inventory.take(session, ITEM_KINDS[pick(ITEM_KINDS.length)]!);
      if (action === 5) inventory.takeOff(session, pick(2) === 0 ? 'vest' : 'clothing');
      if (action === 6 && item !== undefined) inventory.pickUp(session, item);
      if (isBackpack(session.state.backpack)) used.add(session.state.backpack);
      const after = total();
      if (JSON.stringify(after) !== key) {
        expect(after, `after step ${step}, action ${action}`).toEqual(before);
      }
    }
    // Otherwise the test would not have tried what it is for.
    expect(used.size).toBe(3);
  });
});
