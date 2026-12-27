import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONTAINERS,
  countOf,
  inputSchema,
  isClosed,
  openingAt,
  OPENINGS,
  safehouseOpening,
  WORK_SECONDS,
  type Target,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import { ana, ben, newMatch, play, simulation } from './garage.js';

const FRONT = safehouseOpening('dalisay', 'front');
const door: Target = { kind: 'opening', id: FRONT };
/** Inside the safehouse at its front door, with the back to it. */
const BEHIND = { x: 0, z: -13.6, y: 0, yaw: Math.PI };

const isOpen = (): boolean => openingAt(simulation.world.state.openings, FRONT).open;
/** What a phone sends for a tap: the button for a moment, and what it is meant for. */
function tap(target: Target, seconds = 0.15): void {
  play(seconds, [ana, { interact: true, target }]);
  play(0.1, [ana, {}]);
}

beforeEach(() => {
  newMatch();
  Object.assign(ana.state, BEHIND);
  Object.assign(ben.state, { x: 44, z: -56 });
});

describe('tapping on something', () => {
  it('opens and closes the door that was tapped, wherever the player looks', () => {
    play(0.15, [ana, { interact: true }]);
    play(0.1, [ana, {}]);
    expect(isOpen()).toBe(false);
    tap(door);
    expect(isOpen()).toBe(true);
    tap(door);
    expect(isOpen()).toBe(false);
  });

  it('opens a door although there is something to pick up beside it', () => {
    simulation.inventory.putDown(ana.state, 'scrap', 1);
    tap(door);
    expect(isOpen()).toBe(true);
    expect(countOf(ana.state, 'scrap')).toBe(0);
  });

  it('opens a door at once although the player has wood to board it up', () => {
    addItem(ana.state, 'wood', 3);
    tap(door);
    expect(isOpen()).toBe(true);
    expect(countOf(ana.state, 'wood')).toBe(3);
  });

  it('picks up only the item that was tapped', () => {
    simulation.inventory.putDown(ana.state, 'scrap', 1);
    simulation.inventory.putDown(ana.state, 'tape', 1);
    const [id] = [...simulation.world.state.items].find(([, { kind }]) => kind === 'tape')!;
    tap({ kind: 'item', id }, 0.6);
    expect(countOf(ana.state, 'tape')).toBe(1);
    expect(countOf(ana.state, 'scrap')).toBe(0);
  });

  it('searches the container that was tapped', () => {
    const { id, box } = [...CONTAINERS.values()].find(({ region }) => region === 'dalisay')!;
    const beside = [
      { x: box.x, z: box.z + box.depth / 2 + 0.6 },
      { x: box.x, z: box.z - box.depth / 2 - 0.6 },
      { x: box.x + box.width / 2 + 0.6, z: box.z },
      { x: box.x - box.width / 2 - 0.6, z: box.z },
    ];
    const { containers } = simulation.world.state;
    for (const at of beside) {
      if (containers.has(id)) break;
      const away = Math.atan2(at.x - box.x, at.z - box.z);
      Object.assign(ana.state, { ...at, y: 0, yaw: (away + Math.PI * 2) % (Math.PI * 2) });
      tap({ kind: 'container', id }, WORK_SECONDS.search + 0.1);
    }
    expect(containers.has(id)).toBe(true);
  });

  it('does nothing for what is out of reach, behind a wall or not there', () => {
    const far = [...OPENINGS.keys()].find((id) => !id.startsWith('dalisay'))!;
    for (const target of [
      { kind: 'opening', id: far },
      { kind: 'opening', id: 'nowhere' },
      { kind: 'item', id: '' },
      { kind: 'table', id: '' },
    ] as const) {
      tap(target, 0.6);
    }
    expect(isClosed(simulation.world.state.openings, far)).toBe(true);
    expect(isOpen()).toBe(false);
    Object.assign(ana.state, { x: 0, z: -17.5 });
    tap(door);
    expect(isOpen()).toBe(false);
  });

  it('ends with the button, which then means whatever is in front again', () => {
    tap(door);
    expect(isOpen()).toBe(true);
    simulation.inventory.putDown(ana.state, 'scrap', 1);
    play(0.15, [ana, { interact: true }]);
    expect(isOpen()).toBe(true);
    expect(countOf(ana.state, 'scrap')).toBe(1);
  });

  it('never throws anyone out of a vehicle', () => {
    Object.assign(ana.state, { vehicle: 'tricycle', seat: 0 });
    tap(door);
    expect(ana.state.vehicle).toBe('tricycle');
  });
});

describe('what a tap may say', () => {
  const input = {
    ...{ seq: 1, moveX: 0, moveZ: 0, yaw: 0, pitch: 0 },
    ...{ sprint: false, jump: false, interact: true },
  };

  it('is a kind of thing and an ID of ordinary length, or nothing', () => {
    expect(inputSchema.safeParse(input).success).toBe(true);
    expect(inputSchema.safeParse({ ...input, target: door }).success).toBe(true);
    for (const target of [{ kind: 'zombie', id: 'a' }, { kind: 'item' }, 'door', null]) {
      expect(inputSchema.safeParse({ ...input, target }).success).toBe(false);
    }
    const id = 'x'.repeat(65);
    expect(inputSchema.safeParse({ ...input, target: { kind: 'item', id } }).success).toBe(false);
  });

  it('has room for the longest ID there is', () => {
    const ids = [...OPENINGS.keys(), ...CONTAINERS.keys()];
    expect(Math.max(...ids.map(({ length }) => length))).toBeLessThanOrEqual(48);
  });
});
