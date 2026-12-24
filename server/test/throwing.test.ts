import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canReach,
  canThrow,
  countOf,
  floorHeight,
  heldWeapon,
  ITEM_KINDS,
  openingAt,
  OPENINGS,
  PLACES,
  PLAN_BUILDINGS,
  PLAYER_RADIUS,
  resolveCircle,
  ServerMessage,
  slotToThrow,
  THROWN_NOISE,
  thrownSound,
  TICK_SECONDS,
  TOWN,
  type ItemKind,
  type Point,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import { FlowField } from '../src/zombies/FlowField.js';
import {
  ana,
  ben,
  darken,
  newMatch,
  openEverything,
  play,
  press,
  seeded,
  simulation,
  vehicle,
} from './garage.js';

const items = () => simulation.world.state.items;
const FORWARD = { yaw: 0, pitch: 0 };
/** The west side of the plaza of San Dalisay: open, and nothing stands in it. */
const STREET = { x: -12, z: -4 };

function put({ x, z }: Point, session = ana): void {
  Object.assign(session.state, { x, y: floorHeight({ x, z }), z });
}

/** Fills the first slots of an otherwise empty bag. */
function carry(...slots: readonly (readonly [ItemKind, number])[]): void {
  for (const slot of ana.state.slots) Object.assign(slot, { kind: '', quantity: 0, loaded: 0 });
  slots.forEach(([kind, quantity], index) => {
    Object.assign(ana.state.slots[index]!, { kind, quantity });
  });
}

function throwNow(aim = FORWARD): void {
  simulation.world.now += 1000;
  simulation.combat.attack(ana, aim);
}

beforeEach(() => {
  newMatch();
  simulation.world.state.vehicles.clear();
  simulation.world.state.phaseRemaining = 1e6;
  put({ x: 100, z: 100 }, ben);
  put(STREET);
});

describe('what is ready to throw', () => {
  it('is an empty bottle, else a can, else the first thing that is no weapon', () => {
    const choice = (...kinds: (ItemKind | '')[]): number | null =>
      slotToThrow(kinds.map((kind) => ({ kind, quantity: 1, loaded: 0 })));
    expect(choice('pistol', 'scrap', 'cornedBeef', 'emptyBottle')).toBe(3);
    expect(choice('pistol', 'scrap', 'cornedBeef')).toBe(2);
    expect(choice('pistol', 'scrap', 'water')).toBe(1);
    expect(choice('pistol', '', 'policeKey')).toBeNull();
  });

  it('is shown in place of the weapon, until another one or nothing is chosen', () => {
    carry(['machete', 1], ['sardines', 2]);
    simulation.throwing.ready(ana, 1);
    expect(ana.state.throwing).toBe('sardines');
    simulation.throwing.ready(ana, null);
    expect(ana.state.throwing).toBe('');
    simulation.throwing.ready(ana, 1);
    simulation.inventory.use(ana, 0);
    expect(ana.state.throwing).toBe('');
    expect(heldWeapon(ana.state)).toBe('machete');
  });

  it('is never a key, a molotov cocktail or nothing at all', () => {
    expect(ITEM_KINDS.filter((kind) => !canThrow(kind))).toEqual([
      'molotov',
      ...['tricycleKey', 'motorcycleKey', 'policeKey', 'sportsKey'],
    ]);
    carry(['policeKey', 1], ['molotov', 1]);
    for (const slot of [0, 1, 2, 500]) {
      simulation.throwing.ready(ana, slot);
      expect(ana.state.throwing).toBe('');
    }
  });

  it('is put away by those who go down, take the wheel, reload or have none left', () => {
    const ready = (): void => {
      carry(['pistol', 1], ['sardines', 1], ['pistolAmmo', 12]);
      ana.state.activeSlot = 0;
      simulation.throwing.ready(ana, 1);
      expect(ana.state.throwing).toBe('sardines');
    };
    ready();
    simulation.combat.reload(ana);
    expect(ana.state).toMatchObject({ throwing: '', reloading: true });
    simulation.throwing.ready(ana, 1);
    expect(ana.state).toMatchObject({ throwing: 'sardines', reloading: false });
    ana.state.status = 'downed';
    simulation.throwing.update(TICK_SECONDS);
    expect(ana.state.throwing).toBe('');
    ana.state.status = 'alive';
    ready();
    simulation.inventory.drop(ana, 1);
    simulation.throwing.update(TICK_SECONDS);
    expect(ana.state.throwing).toBe('');
    newMatch();
    vehicle('tricycle').locked = false;
    ready();
    Object.assign(ana.state, { vehicle: 'tricycle', seat: 0 });
    simulation.throwing.update(TICK_SECONDS);
    expect(ana.state.throwing).toBe('');
    simulation.throwing.ready(ana, 1);
    expect(ana.state.throwing).toBe('');
  });
});

describe('throwing', () => {
  it('takes one piece at a time, which lies there and can be picked up again', () => {
    carry(['scrap', 3]);
    simulation.throwing.ready(ana, 0);
    simulation.drainEvents();
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.7 });
    // Too soon after the first.
    simulation.combat.attack(ana, { yaw: 0, pitch: -0.7 });
    expect(countOf(ana.state, 'scrap')).toBe(2);
    expect(ana.state.throwing).toBe('scrap');
    expect(simulation.drainEvents()).toEqual([
      {
        type: ServerMessage.ItemThrown,
        payload: { sessionId: 'a', kind: 'scrap', ...STREET, y: 0, yaw: 0, pitch: -0.7 },
      },
    ]);
    play(3);
    const [item] = items().values();
    expect(items().size).toBe(1);
    expect(item).toMatchObject({ kind: 'scrap', quantity: 1 });
    expect(item!.z - STREET.z).toBeGreaterThan(11);
    expect(item!.z - STREET.z).toBeLessThan(15);
    put(item!);
    press(ana);
    expect(countOf(ana.state, 'scrap')).toBe(3);
  });

  it('keeps the rounds in a gun, and takes the piece that was chosen', () => {
    carry(['pistol', 1], ['pistol', 1]);
    ana.state.slots[0]!.loaded = 2;
    ana.state.slots[1]!.loaded = 5;
    simulation.throwing.ready(ana, 1);
    throwNow();
    play(3);
    expect([...items().values()][0]).toMatchObject({ kind: 'pistol', loaded: 5 });
    expect(ana.state.slots[0]).toMatchObject({ kind: 'pistol', loaded: 2 });
  });

  it('finds what is ready again after the bag was tidied', () => {
    carry(['sardines', 1], ['scrap', 1]);
    simulation.throwing.ready(ana, 0);
    simulation.inventory.move(ana, 0, 1);
    throwNow();
    expect(countOf(ana.state, 'sardines')).toBe(0);
    expect(countOf(ana.state, 'scrap')).toBe(1);
    expect(ana.state.throwing).toBe('');
  });

  it('breaks glass, which is gone, and is heard as far as the thing is loud', () => {
    const heard = vi.spyOn(simulation.world, 'makeNoise');
    for (const [kind, sound] of [
      ['cloth', 'soft'],
      ['sardines', 'hard'],
      ['water', 'glass'],
      ['emptyBottle', 'glass'],
    ] as const) {
      expect(thrownSound(kind)).toBe(sound);
      heard.mockClear();
      items().clear();
      carry([kind, 1]);
      simulation.throwing.ready(ana, 0);
      throwNow();
      play(2);
      expect(heard).toHaveBeenCalledExactlyOnceWith(expect.anything(), THROWN_NOISE[sound]);
      expect(items().size).toBe(sound === 'glass' ? 0 : 1);
    }
  });

  it('breaks a window in the way', () => {
    const window = [...OPENINGS.values()].find(
      ({ kind, passage }) => kind === 'window' && passage.width > passage.depth,
    )!;
    const { x, z, base = 0, height } = window.passage;
    carry(['scrap', 1]);
    simulation.throwing.ready(ana, 0);
    put({ x, z: z - 2 });
    const middle = (base + height) / 2;
    throwNow({ yaw: 0, pitch: -Math.atan2(middle - 1.6 + 0.2, 2) });
    play(2);
    expect(openingAt(simulation.world.state.openings, window.id).health).toBe(0);
  });

  it('draws the blind away from whoever threw it', () => {
    const zombie = simulation.zombies.spawn('walker', { x: STREET.x, z: STREET.z + 12 }, 1);
    carry(['emptyBottle', 1]);
    simulation.throwing.ready(ana, 0);
    throwNow({ yaw: 0.9, pitch: -0.7 });
    play(3);
    expect(zombie.state.mode).toBe('chase');
    expect(zombie.goal.x).toBeGreaterThan(STREET.x + 5);
    expect(zombie.target).toBeNull();
    expect(ana.state.hunted).toBe(false);
  });

  it('hurts nobody, but whoever it hits looks for the thrower', () => {
    darken(simulation);
    const zombie = simulation.zombies.spawn('brute', { x: STREET.x, z: STREET.z + 9 }, 1);
    zombie.state.yaw = 0;
    zombie.modeUntil = Infinity;
    const { health } = zombie;
    carry(['scrap', 1]);
    simulation.throwing.ready(ana, 0);
    throwNow({ yaw: 0, pitch: -0.2 });
    while (items().size === 0) simulation.step();
    expect(zombie.health).toBe(health);
    expect(zombie.state.mode).toBe('investigate');
    expect(zombie.goal).toEqual(STREET);
  });

  it('loses nothing in the air when the night begins', () => {
    carry(['scrap', 1]);
    simulation.throwing.ready(ana, 0);
    throwNow();
    simulation.director.update(1e6);
    play(2);
    expect(items().size).toBe(1);
  });
});

describe('whatever is thrown', () => {
  /** Where people throw from: inside and beside every building, and all over the special places. */
  const groups: Point[][] = [
    ...PLAN_BUILDINGS.map(({ x, z, width, depth }) => [
      { x: x + width / 2 + 1.2, z },
      { x, z: z - depth / 2 - 1.2 },
      { x, z },
    ]),
    ...Object.values(PLACES).map(({ x, z }) =>
      [0, 1, 2, 3, 4].map((turn) => ({ x: x + turn * 4 - 8, z: z + ((turn * 7) % 5) * 3 - 6 })),
    ),
  ];
  const isFree = (at: Point, radius = PLAYER_RADIUS): boolean => {
    const { x, z } = resolveCircle(at, radius, TOWN, floorHeight(at));
    return Math.hypot(x - at.x, z - at.z) < 1e-6;
  };

  it('lies where somebody can walk to it, all over the island', () => {
    openEverything(simulation);
    const random = seeded(11);
    const { world } = simulation;
    const lost: string[] = [];
    let count = 0;
    for (const group of groups) {
      // Paths know squares of a metre, so they begin where there is room.
      const spots = group.filter((spot) => isFree(spot));
      const start = spots.find((spot) => isFree(spot, 0.8));
      if (!start) continue;
      const field = new FlowField(start, () => 0);
      const isInReach = (item: Point): boolean =>
        Array.from({ length: 16 }, (_, turn) => turn).some((turn) => {
          // From closer than the interact button works.
          const [angle, away] = [(turn / 4) * Math.PI, turn < 8 ? 1 : 2];
          const beside = {
            x: item.x + Math.sin(angle) * away,
            z: item.z + Math.cos(angle) * away,
          };
          if (!isFree(beside) || !field.reaches(beside)) return false;
          const height = { item: floorHeight(item), beside: floorHeight(beside) };
          return canReach({ ...item, y: height.item }, { ...beside, y: height.beside }, TOWN);
        });
      for (const spot of spots.filter((other) => field.reaches(other))) {
        items().clear();
        put(spot);
        for (let turn = 0; turn < 6; turn += 1) {
          const aim = { yaw: random() * Math.PI * 2, pitch: random() * 1.6 - 1.2 };
          simulation.throwing.launch(ana, aim, 'scrap');
        }
        for (let tick = 0; tick < 80; tick += 1) simulation.throwing.update(TICK_SECONDS);
        count += items().size;
        expect(items().size).toBe(6);
        for (const { x, z } of items().values()) {
          if (field.reaches({ x, z }) || isInReach({ x, z })) continue;
          lost.push(
            `${x.toFixed(1)} ${z.toFixed(1)} from ${spot.x.toFixed(1)} ${spot.z.toFixed(1)}`,
          );
        }
      }
      world.events.length = 0;
      world.noises.length = 0;
    }
    expect(count).toBeGreaterThan(1000);
    expect(lost).toEqual([]);
  });
});

it('nothing gets lost in a full bag either', () => {
  carry(['scrap', 5]);
  simulation.throwing.ready(ana, 0);
  const before = countOf(ana.state, 'scrap');
  for (let turn = 0; turn < before; turn += 1) {
    throwNow({ yaw: turn, pitch: 0.2 });
    play(1);
  }
  const lying = [...items().values()].reduce((sum, { quantity }) => sum + quantity, 0);
  expect(lying).toBe(before);
  expect(addItem(ana.state, 'scrap', lying)).toBe(before);
});
