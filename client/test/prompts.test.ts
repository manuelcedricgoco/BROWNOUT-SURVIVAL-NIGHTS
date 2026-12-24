import { describe, expect, it } from 'vitest';
import {
  BARRICADE_MAX_HEALTH,
  BARRICADES,
  CONTAINERS,
  ContainerState,
  KNOWN_BUILDINGS,
  OpeningState,
  STRONGROOMS,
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
import {
  interactionPrompt,
  promptLine,
  REFUEL_PROBLEMS,
  type PromptLine,
} from '../src/survival/prompts';

/** As it reads on the screen. */
function inWords(line: PromptLine | null): string | null {
  if (!line) return null;
  return line.steps
    .map(({ key, hold, text }) => [hold ? 'Hold' : '', key, text].filter(Boolean).join(' '))
    .join(', ');
}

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
  const line = (touch: boolean) => inWords(promptLine(state, player, 'a', touch));
  return { state, player, seat, prompt, line };
}

describe('the prompt beside a vehicle', () => {
  it('names the key it needs, with its picture', () => {
    const locked = beside('tricycle', { locked: true });
    expect(locked.prompt()).toEqual(['Locked. Needs the tricycle key', false]);
    expect(promptLine(locked.state, locked.player, 'a', false)?.item).toBe('tricycleKey');
    const { state, player, line } = beside(
      'policeCar',
      { locked: true },
      { carrying: 'policeKey' },
    );
    expect(line(false)).toBe('Hold E Unlock');
    expect(promptLine(state, player, 'a', false)?.item).toBe('policeKey');
  });

  it('tells drivers from passengers', () => {
    const { prompt, seat } = beside('motorcycle', {});
    expect(prompt()).toEqual(['Drive', true]);
    seat('b', 0);
    expect(prompt()).toEqual(['Ride', true]);
    seat('c', 1);
    expect(prompt()).toEqual(['No free seat', false]);
    // The driver left, but the seat behind is still taken.
    const other = beside('sportsCar', {});
    other.seat('c', 1);
    expect(other.prompt()).toEqual(['Drive', true]);
  });

  it('offers the trunk at the back and repairs at the front', () => {
    expect(beside('tricycle', {}, { along: -1 }).prompt()).toEqual(['Trunk', true]);
    expect(beside('tricycle', { health: 100 }, { along: 1, carrying: 'scrap' }).prompt()).toEqual([
      'Repair 40%',
      true,
    ]);
    expect(beside('tricycle', { health: 0 }).prompt()).toEqual(['Wreck. Needs scrap', false]);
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
  it('begins with the key, or has a picture of the button', () => {
    const { line } = beside('tricycle', {});
    expect(line(false)).toBe('E Drive');
    expect(line(true)).toBe('Drive');
    expect(beside('tricycle', { locked: true }).line(false)).toBe('Locked. Needs the tricycle key');
  });

  it('tells a driver how to refuel when that is possible', () => {
    const { state, player, line } = beside('tricycle', { fuel: 20 }, { carrying: 'fuel' });
    state.phase = 'day';
    Object.assign(player, { vehicle: 'tricycle', seat: 0 });
    expect(line(false)).toBe('E Get out, R Refuel');
    state.vehicles.get('tricycle')!.fuel = 90;
    expect(line(false)).toBe('E Get out');
    // On a phone the buttons say so themselves.
    expect(line(true)).toBeNull();
  });

  it('tells a passenger when nobody drives', () => {
    const { player, seat, line } = beside('policeCar', {});
    Object.assign(player, { vehicle: 'policeCar', seat: 1 });
    expect(line(false)).toBe('E Get out, Space Drive');
    seat('b', 0);
    expect(line(false)).toBe('E Get out');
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
    expect(inWords(promptLine(state, player, 'a', false))).toBe('E Craft');
    expect(inWords(promptLine(state, player, 'a', true))).toBe('Craft');
  });

  it('offers to bolt a plate over an opening with all its boards', () => {
    const { x, z } = BARRICADES.front;
    const { state, player } = at({ x, z: z + 1 }, 'steelPlate');
    // Broken, or the prompt would also say how to open it.
    const boards = BARRICADE_MAX_HEALTH;
    state.openings.set('dalisay.front', new OpeningState({ open: false, health: 0, boards }));
    player.yaw = Math.PI;
    const line = promptLine(state, player, 'a', false);
    expect(inWords(line)).toBe('Hold E Bolt on steel');
    expect(line?.item).toBe('steelPlate');
    expect(inWords(promptLine(state, player, 'a', true))).toBe('Hold Bolt on steel');
  });
});

describe('the prompt at a door', () => {
  const [id, { openings }] = [...KNOWN_BUILDINGS].find(([key, { openings: all }]) => {
    return key.startsWith('p') && all[0]?.kind === 'door' && all[0].passage.width > 1;
  })!;
  const { passage } = openings[0]!;

  function before(lock: string, door: typeof passage, carrying?: ItemKind) {
    const state = new SurvivalState();
    state.phase = 'day';
    const { area } = KNOWN_BUILDINGS.get(lock)!;
    const alongX = door.width > door.depth;
    const [dx, dz] = alongX ? [0, Math.sign(door.z - area.z)] : [Math.sign(door.x - area.x), 0];
    const player = new PlayerState({
      displayName: 'Ana',
      x: door.x + dx,
      z: door.z + dz,
      yaw: Math.atan2(-dx, -dz),
    });
    for (let slot = 0; slot < MAX_SLOTS; slot += 1) player.slots.push(new SlotState());
    if (carrying) Object.assign(player.slots[0]!, { kind: carrying, quantity: 1 });
    state.players.set('a', player);
    return { state, player, text: () => inWords(promptLine(state, player, 'a', false)) };
  }

  it('tells the tap from holding the button', () => {
    expect(before(id, passage).text()).toBe('E Open');
    const { state, text } = before(id, passage, 'wood');
    expect(text()).toBe('E Open, Hold E Board up');
    state.openings.set(openings[0]!.id, new OpeningState({ open: true, health: 240, boards: 0 }));
    expect(text()).toMatch(/^E Close/);
  });

  it('names what a lock takes', () => {
    const locked = before(id, passage);
    locked.state.locks.set(id, 'key');
    expect(locked.text()).toMatch(/^Locked\. Key .+, or a crowbar$/);
    locked.state.clues.set(id, 'key');
    expect(locked.text()).toBe('Hold E Unlock');
    const pried = before(id, passage, 'crowbar');
    pried.state.locks.set(id, 'key');
    expect(pried.text()).toBe('Hold E Pry open (loud)');
    const room = STRONGROOMS[0]!;
    const strong = before(room, KNOWN_BUILDINGS.get(room)!.openings[0]!.passage);
    strong.state.locks.set(room, 'pin');
    expect(strong.text()).toBe('E Enter the code');
  });

  it('knows whether a container was searched', () => {
    const [key, { box }] = [...CONTAINERS].find(([, { kind, facing }]) => {
      return kind === 'cabinet' && facing === 0;
    })!;
    const { state, player, text } = before(id, passage);
    Object.assign(player, { x: box.x, z: box.z + box.depth / 2 + 0.6, yaw: Math.PI });
    expect(text()).toBe('Hold E Open the cabinet');
    state.containers.set(key, new ContainerState());
    expect(text()).toBe('E Look inside');
  });
});
