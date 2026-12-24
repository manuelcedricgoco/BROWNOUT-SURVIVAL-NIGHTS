import { beforeEach, describe, expect, it } from 'vitest';
import {
  BARRICADE_IDS,
  countOf,
  isBarred,
  isClosed,
  KNOWN_BUILDINGS,
  OPENINGS,
  openingAt,
  PLANK_HEALTH,
  safehouseOpening,
  TAP_SECONDS,
  type Opening,
  type OpeningView,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import { Simulation } from '../src/rooms/Simulation.js';
import { ana, ben, join, newMatch, play, press, seeded, simulation, vehicle } from './garage.js';

const FRONT = 'dalisay.front';
const now = (id = FRONT): OpeningView => openingAt(simulation.world.state.openings, id);
/** Inside the safehouse, looking at its front door. */
const AT_DOOR = { x: 0, z: -13.6, y: 0, yaw: 0 };

beforeEach(() => {
  newMatch();
  Object.assign(ana.state, AT_DOOR);
  Object.assign(ben.state, { x: 44, z: -56 });
});

describe('doors', () => {
  it('open and close with one press each, for everyone', () => {
    expect(now().open).toBe(false);
    press(ana);
    expect(now().open).toBe(true);
    // Holding the button does not make it flap.
    play(1, [ana, { interact: true }]);
    expect(now().open).toBe(false);
    play(0.1, [ana, {}]);
    // Nothing is sent about a door that is as it was.
    expect(simulation.world.state.openings.has(FRONT)).toBe(false);
  });

  it('stop whoever walks into them until they are open', () => {
    play(1.5, [ana, { moveZ: 1 }]);
    expect(ana.state.z).toBeLessThan(-12.3);
    press(ana);
    play(1.5, [ana, { moveZ: 1 }]);
    expect(ana.state.z).toBeGreaterThan(-10);
  });

  it('open with a tap and are boarded up while holding, for whoever has wood', () => {
    addItem(ana.state, 'wood', 2);
    press(ana);
    expect(now()).toMatchObject({ open: true, boards: 0 });
    play(TAP_SECONDS + 0.3, [ana, { interact: true }]);
    play(0.1, [ana, {}]);
    expect(now()).toMatchObject({ open: true, boards: 0 });
    play(1.6, [ana, { interact: true }]);
    play(0.1, [ana, {}]);
    expect(now()).toMatchObject({ open: true, boards: PLANK_HEALTH });
    expect(countOf(ana.state, 'wood')).toBe(1);
    // A teammate still gets through, and can close it behind the boards.
    play(1.5, [ana, { moveZ: 1 }]);
    expect(ana.state.z).toBeGreaterThan(-10);
    Object.assign(ana.state, AT_DOOR);
    press(ana);
    expect(now()).toMatchObject({ open: false, boards: PLANK_HEALTH });
  });

  it('stay open while someone or something is in the way', () => {
    press(ana);
    const inside = { x: 0, z: -12 };
    Object.assign(ben.state, inside);
    press(ana);
    expect(now().open).toBe(true);
    Object.assign(ben.state, { x: 44, z: -56 });
    simulation.zombies.spawn('walker', inside, 1);
    press(ana);
    expect(now().open).toBe(true);
    simulation.zombies.clear();
    Object.assign(vehicle('tricycle'), { ...inside, speed: 0 });
    press(ana);
    expect(now().open).toBe(true);
    Object.assign(vehicle('tricycle'), { x: 20, z: 0 });
    press(ana);
    expect(now().open).toBe(false);
  });

  it('are not used by the downed, or from too far away', () => {
    ana.state.status = 'downed';
    press(ana);
    expect(now().open).toBe(false);
    ana.state.status = 'alive';
    Object.assign(ana.state, { z: -15 });
    press(ana);
    expect(now().open).toBe(false);
  });

  it('that are gone can only be boarded up', () => {
    simulation.openings.damage(FRONT, 1000);
    press(ana);
    expect(now()).toMatchObject({ open: false, health: 0 });
    addItem(ana.state, 'wood', 1);
    play(1.7, [ana, { interact: true }]);
    expect(now()).toMatchObject({ health: 0, boards: PLANK_HEALTH });
  });

  it('are partly open or broken when a match begins, but not at home or behind a lock', () => {
    const counts = { closed: 0, open: 0, broken: 0 };
    for (let seed = 1; seed <= 6; seed += 1) {
      const match = new Simulation({ random: seeded(seed) });
      join(match, 'a');
      match.start('a', 1);
      const { openings, locks } = match.world.state;
      for (const { kind, id, building } of OPENINGS.values()) {
        if (kind !== 'door') continue;
        const { open, health } = openingAt(openings, id);
        const { safehouse, strong } = KNOWN_BUILDINGS.get(building)!;
        if (locks.has(building) || safehouse || strong) {
          expect(isClosed(openings, id), id).toBe(true);
        } else if (health <= 0) counts.broken += 1;
        else if (open) counts.open += 1;
        else counts.closed += 1;
      }
      for (const id of BARRICADE_IDS.filter((side) => side !== 'side')) {
        expect(isBarred(openings, safehouseOpening('dalisay', id))).toBe(true);
      }
    }
    const all = counts.closed + counts.open + counts.broken;
    expect(counts.open / all).toBeCloseTo(0.25, 1);
    expect(counts.broken / all).toBeCloseTo(0.1, 1);
  });
});

describe('windows', () => {
  const window: Opening = [...OPENINGS.values()].find((other) => {
    return other.kind === 'window' && other.passage.width > other.passage.depth;
  })!;
  const { x, z } = window.passage;

  it('break when someone shoots through them, and everyone near hears it', () => {
    Object.assign(ana.state, { x, z: z - 2, y: 0, yaw: 0, activeSlot: 1 });
    const zombie = simulation.zombies.spawn('walker', { x, z: z - 14 }, 1);
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(now(window.id).health).toBe(0);
    play(0.5);
    expect(zombie.state.mode).not.toBe('idle');
    expect(isBarred(simulation.world.state.openings, window.id)).toBe(false);
  });

  it('break under a blow, but only within reach', () => {
    Object.assign(ana.state, { x, z: z - 3.5, y: 0, yaw: 0, activeSlot: 0 });
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    expect(now(window.id).health).toBeGreaterThan(0);
    play(2);
    Object.assign(ana.state, { x, z: z - 1, y: 0 });
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    play(1);
    expect(now(window.id).health).toBe(0);
  });
});
