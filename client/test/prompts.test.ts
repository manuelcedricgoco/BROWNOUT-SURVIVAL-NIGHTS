import { describe, expect, it } from 'vitest';
import {
  BARRICADE_MAX_HEALTH,
  BARRICADES,
  fromVehicle,
  MAX_SLOTS,
  PlayerState,
  SlotState,
  SurvivalState,
  TABLE,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type ItemKind,
  type VehicleKind,
} from '@brownout/shared';
import { interactionPrompt, promptLine, REFUEL_PROBLEMS } from '../src/survival/prompts';

function beside(
  kind: VehicleKind,
  vehicle: Partial<Pick<VehicleState, 'locked' | 'health' | 'speed' | 'fuel'>>,
  { along = 0, carrying }: { along?: number; carrying?: ItemKind } = {},
) {
  const state = new SurvivalState();
  const { parked, health, length, width } = VEHICLES[kind];
  const { x, z, yaw } = parked;
  state.vehicles.set(
    kind,
    new VehicleState({ kind, x, z, yaw, health, locked: false, ...vehicle }),
  );
  const at = {
    x: along === 0 ? width / 2 + 0.8 : 0,
    z: along * (length / 2 + 0.8),
  };
  const player = new PlayerState({ displayName: 'Ana', ...fromVehicle(parked, at) });
  for (let slot = 0; slot < MAX_SLOTS; slot += 1) player.slots.push(new SlotState());
  if (carrying) Object.assign(player.slots[0]!, { kind: carrying, quantity: 1 });
  state.players.set('a', player);
  const seat = (id: string, index: number): void => {
    state.players.set(id, new PlayerState({ displayName: id, vehicle: kind, seat: index }));
  };
  const prompt = () => {
    const shown = interactionPrompt(state, player, 'a');
    return shown && [shown.text, shown.available];
  };
  const line = (touch: boolean) => promptLine(state, player, 'a', touch)?.text ?? null;
  return { state, player, seat, prompt, line };
}

describe('the prompt beside a vehicle', () => {
  it('names the key it needs', () => {
    expect(beside('tricycle', { locked: true }).prompt()).toEqual([
      'Locked. Find the tricycle key.',
      false,
    ]);
    expect(beside('policeCar', { locked: true }, { carrying: 'policeKey' }).prompt()).toEqual([
      'Hold to unlock the police car',
      true,
    ]);
  });

  it('tells drivers from passengers', () => {
    const { prompt, seat } = beside('motorcycle', {});
    expect(prompt()).toEqual(['Drive the motorcycle', true]);
    seat('b', 0);
    expect(prompt()).toEqual(['Ride on the motorcycle', true]);
    seat('c', 1);
    expect(prompt()).toEqual(['Every seat is taken.', false]);
    // The driver left, but the seat behind is still taken.
    const other = beside('sportsCar', {});
    other.seat('c', 1);
    expect(other.prompt()).toEqual(['Drive the sports car', true]);
  });

  it('offers the trunk at the back and repairs at the front', () => {
    expect(beside('tricycle', {}, { along: -1 }).prompt()).toEqual(['Open the trunk', true]);
    expect(beside('tricycle', { health: 100 }, { along: 1, carrying: 'scrap' }).prompt()).toEqual([
      'Hold to repair the tricycle with scrap (40%)',
      true,
    ]);
    expect(beside('tricycle', { health: 0 }).prompt()).toEqual([
      'A wreck. Scrap repairs it.',
      false,
    ]);
  });

  it.each(VEHICLE_KINDS)('lets riders of a %s get out', (kind) => {
    const still = beside(kind, {});
    Object.assign(still.player, { vehicle: kind, seat: 0 });
    expect(still.prompt()).toEqual(['Get out', true]);
    const moving = beside(kind, { speed: 6 });
    Object.assign(moving.player, { vehicle: kind, seat: 0 });
    // Not while driving along, where it would only be in the way.
    expect(moving.prompt()).toBeNull();
  });
});

describe('the line under the crosshair', () => {
  it('begins with the key or button', () => {
    const { line } = beside('tricycle', {});
    expect(line(false)).toBe('E: Drive the tricycle');
    expect(line(true)).toBe('Use: Drive the tricycle');
    expect(beside('tricycle', { locked: true }).line(false)).toBe('Locked. Find the tricycle key.');
  });

  it('tells a driver how to refuel when that is possible', () => {
    const { state, player, line } = beside('tricycle', { fuel: 20 }, { carrying: 'fuel' });
    state.phase = 'day';
    Object.assign(player, { vehicle: 'tricycle', seat: 0 });
    expect(line(false)).toBe('E: Get out, R: Refuel');
    state.vehicles.get('tricycle')!.fuel = 90;
    expect(line(false)).toBe('E: Get out');
    // On a phone the buttons say so themselves.
    expect(line(true)).toBeNull();
  });

  it('tells a passenger when nobody drives', () => {
    const { player, seat, line } = beside('policeCar', {});
    Object.assign(player, { vehicle: 'policeCar', seat: 1 });
    expect(line(false)).toBe('E: Get out, Space: Take the wheel');
    seat('b', 0);
    expect(line(false)).toBe('E: Get out');
  });

  it('explains why there is no refuelling', () => {
    expect(REFUEL_PROBLEMS.dark).toBe('Too dark to refuel. Wait for dawn.');
    for (const text of Object.values(REFUEL_PROBLEMS)) expect(text).toMatch(/^[A-Z].*\.$/);
  });
});

describe('the prompt in the safehouse', () => {
  function at(point: { x: number; z: number }, carrying?: ItemKind) {
    const state = new SurvivalState();
    state.phase = 'day';
    const player = new PlayerState({ displayName: 'Ana', ...point });
    for (let slot = 0; slot < MAX_SLOTS; slot += 1) player.slots.push(new SlotState());
    if (carrying) Object.assign(player.slots[0]!, { kind: carrying, quantity: 1 });
    state.players.set('a', player);
    return { state, player };
  }

  it('invites to the crafting table', () => {
    const { state, player } = at({ x: TABLE.x - 1, z: TABLE.z });
    expect(promptLine(state, player, 'a', false)?.text).toBe('E: Use the crafting table');
    expect(promptLine(state, player, 'a', true)?.text).toBe('Use: Use the crafting table');
  });

  it('offers to bolt a plate over an opening with all its boards', () => {
    const { x, z } = BARRICADES.front;
    const { state, player } = at({ x, z: z + 1 }, 'steelPlate');
    state.barricades.set('front', BARRICADE_MAX_HEALTH);
    expect(promptLine(state, player, 'a', false)?.text).toBe(
      'E: Hold to bolt a steel plate over the front door',
    );
    expect(promptLine(state, player, 'a', true)?.text).toBe(
      'Use: Hold to bolt a steel plate over the front door',
    );
  });
});
