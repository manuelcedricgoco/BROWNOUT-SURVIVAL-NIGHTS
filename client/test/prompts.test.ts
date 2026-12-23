import { describe, expect, it } from 'vitest';
import {
  fromVehicle,
  MAX_SLOTS,
  PlayerState,
  SlotState,
  SurvivalState,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type ItemKind,
  type VehicleKind,
} from '@brownout/shared';
import { interactionPrompt } from '../src/survival/prompts';

function beside(
  kind: VehicleKind,
  vehicle: Partial<Pick<VehicleState, 'locked' | 'health' | 'speed'>>,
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
  return { player, seat, prompt };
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
