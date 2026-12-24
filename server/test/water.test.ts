import { beforeEach, describe, expect, it } from 'vitest';
import {
  CANTEEN_DRINKS,
  findInteraction,
  HEARTS,
  ITEMS,
  NOISE,
  WATER_POINTS,
  WORK_SECONDS,
  type ItemKind,
} from '@brownout/shared';
import { ana, newMatch, play, simulation } from './garage.js';

beforeEach(newMatch);

const home = HEARTS.dalisay.safehouse;
const PUMP = WATER_POINTS.filter(({ kind }) => kind === 'pump').reduce((a, b) =>
  Math.hypot(a.x - home.x, a.z - home.z) < Math.hypot(b.x - home.x, b.z - home.z) ? a : b,
);

function carry(...items: readonly (readonly [ItemKind, number?, number?])[]): void {
  ana.state.slots.forEach((slot, index) => {
    const [kind = '' as const, quantity = 1, loaded = 0] = items[index] ?? [];
    Object.assign(slot, { kind, quantity: kind === '' ? 0 : quantity, loaded });
  });
}
const slot = (index = 0) => ana.state.slots[index]!;

/** Beside the pump, on whichever side there is room. */
function standAtPump(): void {
  for (let angle = 0; angle < Math.PI * 2; angle += 0.4) {
    const at = { x: PUMP.x + Math.sin(angle) * 1.2, z: PUMP.z + Math.cos(angle) * 1.2 };
    Object.assign(ana.state, { ...at, y: 0, yaw: 0 });
    play(0.1, [ana, {}]);
    if (findInteraction(simulation.world.state, ana.state, 'a')?.type === 'refill') return;
  }
  throw new Error('Nobody gets at the pump.');
}

describe('a canteen', () => {
  it('holds three drinks and is empty after that', () => {
    carry(['canteen']);
    for (let drink = 1; drink <= CANTEEN_DRINKS; drink += 1) {
      expect(slot().kind).toBe('canteen');
      ana.state.thirst = 0;
      simulation.inventory.use(ana, 0);
      expect(ana.state.thirst).toBe(100);
    }
    expect(slot()).toMatchObject({ kind: 'emptyCanteen', quantity: 1, loaded: 0 });
  });

  it('is not wasted on someone who is not thirsty', () => {
    carry(['canteen']);
    ana.state.thirst = 100;
    simulation.inventory.use(ana, 0);
    expect(slot()).toMatchObject({ kind: 'canteen', loaded: 0 });
  });

  it('counts as empty in the stash once someone drank from it', () => {
    const { stash } = simulation.world.state;
    const { x, z } = HEARTS.dalisay.stash;
    Object.assign(ana.state, { x: x + 1.2, z, y: 0 });
    carry(['canteen', 1, 1], ['canteen', 1, 0]);
    simulation.inventory.store(ana, 0);
    simulation.inventory.store(ana, 1);
    expect(stash.get('emptyCanteen')).toBe(1);
    expect(stash.get('canteen')).toBe(1);
  });
});

describe('a pump', () => {
  it('fills every bottle and canteen in the bag, and is heard', () => {
    carry(['emptyBottle', 3], ['emptyCanteen'], ['canteen', 1, 2], ['bandage', 1]);
    standAtPump();
    let loudest = 0;
    for (let tick = 0; tick < WORK_SECONDS.refill * 20 + 2; tick += 1) {
      play(0.05, [ana, { interact: true }]);
      loudest = Math.max(loudest, ana.state.noise);
    }
    expect(slot(0)).toMatchObject({ kind: 'water', quantity: 3 });
    expect(slot(1)).toMatchObject({ kind: 'canteen', loaded: 0 });
    expect(slot(2)).toMatchObject({ kind: 'canteen', loaded: 0 });
    expect(slot(3).kind).toBe('bandage');
    expect(loudest).toBe(NOISE.water);
    expect(ITEMS.canteen.stack).toBe(1);
  });
});
