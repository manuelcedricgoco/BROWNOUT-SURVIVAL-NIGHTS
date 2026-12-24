import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTAINER_STACKS,
  CONTAINERS,
  countOf,
  distanceSquared,
  getNight,
  heartOf,
  ITEMS,
  MAX_SLOTS,
  NOISE,
  resolveCircle,
  roomAmong,
  THINGS_INSIDE,
  type Container,
  type ItemKind,
} from '@brownout/shared';
import { thingsIn } from '../src/inventory/ContainerSystem.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import { ana, ben, newMatch, play, restock, send, simulation } from './garage.js';

const all = [...CONTAINERS.values()];
const contents = (id: string): Map<ItemKind, number> =>
  new Map(simulation.world.state.containers.get(id)!.items as Iterable<[ItemKind, number]>);

function standBefore(session: PlayerSession, { box, facing }: Container): void {
  const [dx, dz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[facing]; // prettier-ignore
  const at = {
    x: box.x + dx * (box.width / 2 + 0.5),
    z: box.z + dz * (box.depth / 2 + 0.5),
  };
  const { x, z } = resolveCircle(at, 0.4);
  Object.assign(session.state, { x, z, y: 0, yaw: Math.atan2(box.x - x, box.z - z) });
}

const drawers = all.find(({ kind, region }) => kind === 'drawers' && region === 'dalisay')!;

beforeEach(() => {
  newMatch();
  simulation.world.state.locks.clear();
  Object.assign(ben.state, { x: 44, z: -56 });
});

describe('containers', () => {
  it('open after a second, which can be heard close by, and then show what is in them', () => {
    const makeNoise = vi.spyOn(simulation.world, 'makeNoise');
    standBefore(ana, drawers);
    play(0.8, [ana, { interact: true }]);
    expect(ana.state.workProgress).toBeGreaterThan(0.7);
    expect(simulation.world.state.containers.size).toBe(0);
    play(0.3, [ana, { interact: true }]);
    expect(simulation.world.state.containers.has(drawers.id)).toBe(true);
    expect(makeNoise.mock.calls.at(-1)?.[1]).toBe(NOISE.search);
  });

  it('hold four to ten things, with one in five empty', () => {
    let empty = 0;
    let filled = 0;
    for (let round = 0; round < 4; round += 1) {
      newMatch();
      for (const { id, kind, region } of all) {
        // At home some of the empty ones get what the night takes.
        if (region === 'dalisay') continue;
        simulation.containers.open(id);
        const inside = contents(id);
        expect(inside.size).toBeLessThanOrEqual(CONTAINER_STACKS);
        for (const item of inside.keys()) {
          expect(
            roomAmong(CONTAINER_STACKS, inside, item),
            `${item} in ${id}`,
          ).toBeGreaterThanOrEqual(0);
        }
        if (kind === 'weaponCase') continue;
        const things = thingsIn(inside);
        if (things === 0) empty += 1;
        else {
          filled += 1;
          expect(things, id).toBeGreaterThanOrEqual(THINGS_INSIDE.from);
        }
      }
    }
    expect(empty / (empty + filled)).toBeCloseTo(0.2, 1);
  });

  it('are seldom fuller than ten things', () => {
    const things = all.map(({ id }) => {
      simulation.containers.open(id);
      return thingsIn(contents(id));
    });
    expect(things.filter((count) => count > THINGS_INSIDE.to).length / things.length).toBeLessThan(
      0.1,
    );
  });

  it('are filled once, except for what home needs each day', () => {
    const abroad = all.find(({ region }) => region === 'abuhan')!;
    simulation.containers.open(abroad.id);
    simulation.containers.open(drawers.id);
    simulation.world.state.containers.get(abroad.id)!.items.clear();
    for (const { id, region } of all) {
      if (region !== 'dalisay') continue;
      simulation.containers.open(id);
      simulation.world.state.containers.get(id)!.items.clear();
    }
    restock(simulation, getNight(2));
    simulation.containers.open(abroad.id);
    expect(contents(abroad.id).size).toBe(0);
    const closedAgain = all.filter(({ id, region }) => {
      return region === 'dalisay' && !simulation.world.state.containers.has(id);
    });
    expect(closedAgain.length).toBeGreaterThan(2);
    const { generator } = heartOf('dalisay');
    const near = closedAgain.filter(({ box }) => distanceSquared(box, generator) < 45 ** 2);
    expect(near.length).toBeGreaterThan(0);
  });

  it('give what is taken to one player only, and take things back', () => {
    simulation.containers.open(drawers.id);
    const { items } = simulation.world.state.containers.get(drawers.id)!;
    items.clear();
    items.set('cure', 1);
    standBefore(ana, drawers);
    standBefore(ben, drawers);
    simulation.inventory.take(ana, 'cure');
    simulation.inventory.take(ben, 'cure');
    expect([countOf(ana.state, 'cure'), countOf(ben.state, 'cure')]).toEqual([1, 0]);
    const slot = ana.state.slots.findIndex(({ kind }) => kind === 'cure');
    simulation.inventory.store(ana, slot);
    expect(items.get('cure')).toBe(1);
    // Not from across the room, or before it is open.
    Object.assign(ana.state, { x: ana.state.x + 20 });
    simulation.inventory.take(ana, 'cure');
    expect(items.get('cure')).toBe(1);
  });

  it('take no more than eight stacks', () => {
    simulation.containers.open(drawers.id);
    const { items } = simulation.world.state.containers.get(drawers.id)!;
    items.clear();
    items.set('water', ITEMS.water.stack * CONTAINER_STACKS);
    standBefore(ana, drawers);
    ana.state.slots[8]!.kind = 'cloth';
    ana.state.slots[8]!.quantity = 2;
    simulation.inventory.store(ana, 8);
    expect(ana.state.slots[8]!.kind).toBe('cloth');
    expect(items.has('cloth')).toBe(false);
  });

  it('can be emptied at once, as far as there is room', () => {
    simulation.containers.open(drawers.id);
    const { items } = simulation.world.state.containers.get(drawers.id)!;
    items.clear();
    items.set('cloth', 4);
    items.set('nails', 6);
    standBefore(ana, drawers);
    simulation.inventory.takeAll(ana);
    expect([countOf(ana.state, 'cloth'), countOf(ana.state, 'nails'), items.size]).toEqual([
      4, 6, 0,
    ]);
    items.set('cure', 3);
    for (let slot = 0; slot < MAX_SLOTS; slot += 1) {
      if (ana.state.slots[slot]!.kind === '')
        Object.assign(ana.state.slots[slot]!, { kind: 'knife', quantity: 1 });
    }
    simulation.inventory.takeAll(ana);
    expect(items.get('cure')).toBe(3);
  });

  it('give nothing to the downed', () => {
    simulation.containers.open(drawers.id);
    const { items } = simulation.world.state.containers.get(drawers.id)!;
    items.set('cure', 1);
    standBefore(ana, drawers);
    ana.state.status = 'downed';
    simulation.inventory.takeAll(ana);
    send(ana);
    expect(items.get('cure')).toBeGreaterThanOrEqual(1);
  });
});
