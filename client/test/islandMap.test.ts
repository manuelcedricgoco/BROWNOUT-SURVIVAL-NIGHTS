import {
  HEARTS,
  PLACES,
  PlayerState,
  START_TOWN_IDS,
  STRONGROOMS,
  SurvivalState,
  TOWN_SITES,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  WORLD,
  ZombieState,
  ItemState,
} from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { heading, mapMarks, townOnMap, Trail, whereabouts } from '../src/ui/mapMarks';
import { MAP_SIZE, onMap, paintMap } from '../src/ui/mapPicture';

function match(): SurvivalState {
  const state = new SurvivalState();
  for (const kind of VEHICLE_KINDS) {
    const { x, z } = VEHICLES[kind].parked;
    state.vehicles.set(kind, Object.assign(new VehicleState(), { kind, x, z, locked: true }));
  }
  const add = (id: string, displayName: string, x: number, z: number): void => {
    state.players.set(
      id,
      Object.assign(new PlayerState(), { displayName, x, z, status: 'alive', connected: true }),
    );
  };
  add('me', 'Maria', 0, 0);
  add('friend', 'Jun', 100, 200);
  return state;
}

describe('the picture of the island', () => {
  const pixels = paintMap();
  const colourAt = (x: number, z: number): number[] => {
    const { left, top } = onMap({ x, z });
    const [column, row] = [Math.floor(left * MAP_SIZE.width), Math.floor(top * MAP_SIZE.height)];
    return [
      ...pixels.slice((row * MAP_SIZE.width + column) * 4, (row * MAP_SIZE.width + column) * 4 + 3),
    ];
  };

  it('has north at the top and west at the left', () => {
    expect(onMap({ x: WORLD.minX, z: WORLD.maxZ })).toEqual({ left: 0, top: 0 });
    expect(onMap({ x: WORLD.maxX, z: WORLD.minZ })).toEqual({ left: 1, top: 1 });
    expect(pixels.length).toBe(MAP_SIZE.width * MAP_SIZE.height * 4);
  });

  it('shows sea, land, roads and the Bulwark in different colours', () => {
    const looks = [colourAt(-230, 630), colourAt(-60, 60), colourAt(9.5, -100), colourAt(60, -141)];
    expect(new Set(looks.map(String)).size).toBe(4);
    const [sea = []] = looks;
    expect(sea[2]).toBeGreaterThan(sea[0] ?? 0);
  });
});

describe('what the map shows', () => {
  it('has every start town within the picture, a finger apart from the others', () => {
    // The map is at least this wide in the lobby, in pixels.
    const width = 184;
    const height = (width * MAP_SIZE.height) / MAP_SIZE.width;
    const spots = START_TOWN_IDS.map(townOnMap);
    spots.forEach((spot, index) => {
      expect(spot.left).toBeGreaterThan(0.05);
      expect(spot.left).toBeLessThan(0.95);
      for (const other of spots.slice(index + 1)) {
        const [dx, dy] = [(spot.left - other.left) * width, (spot.top - other.top) * height];
        expect(Math.hypot(dx, dy)).toBeGreaterThan(38);
      }
    });
  });

  it('has the player with the way they look, teammates and the safehouse', () => {
    const state = match();
    state.town = 'hiraya';
    const marks = mapMarks(state, 'me', 1.2);
    expect(marks.find(({ kind }) => kind === 'me')).toEqual({
      kind: 'me',
      name: '',
      ...onMap({ x: 0, z: 0 }),
      yaw: 1.2,
    });
    expect(marks.filter(({ kind }) => kind === 'teammate').map(({ name }) => name)).toEqual([
      'Jun',
    ]);
    const home = marks.find(({ kind }) => kind === 'safehouse');
    const site = onMap(TOWN_SITES.hiraya);
    expect(Math.abs((home?.left ?? 0) - site.left)).toBeLessThan(0.05);
    state.players.get('friend')!.status = 'dead';
    expect(mapMarks(state, 'me', 0).some(({ kind }) => kind === 'teammate')).toBe(false);
  });

  it('tells who has just shouted', () => {
    const state = match();
    const friend = (calling?: ReadonlySet<string>) =>
      mapMarks(state, 'me', 0, calling).find(({ kind }) => kind === 'teammate');
    expect(friend()?.calling).toBeUndefined();
    expect(friend(new Set(['friend']))?.calling).toBe(true);
    expect(friend(new Set(['someone']))?.calling).toBeUndefined();
  });

  it('has only the vehicles everyone can use', () => {
    const state = match();
    expect(mapMarks(state, 'me', 0).some(({ kind }) => kind === 'vehicle')).toBe(false);
    state.vehicles.get('tricycle')!.locked = false;
    expect(mapMarks(state, 'me', 0).filter(({ kind }) => kind === 'vehicle')).toHaveLength(1);
    // The one being ridden is where the player is.
    state.players.get('me')!.vehicle = 'tricycle';
    expect(mapMarks(state, 'me', 0).some(({ kind }) => kind === 'vehicle')).toBe(false);
  });

  it('has whatever the team can open, once its key or code is found', () => {
    const state = match();
    const lock = STRONGROOMS[0]!;
    state.locks.set(lock, 'pin');
    expect(mapMarks(state, 'me', 0).some(({ kind }) => kind === 'clue')).toBe(false);
    state.clues.set(lock, '4821');
    const marks = mapMarks(state, 'me', 0).filter(({ kind }) => kind === 'clue');
    expect(marks).toHaveLength(1);
    // Its name would cover others, so that is in the list instead.
    expect(marks[0]?.name).toBe('');
  });

  it('never tells where zombies and finds are', () => {
    const state = match();
    const before = mapMarks(state, 'me', 0);
    state.zombies.set('z', Object.assign(new ZombieState(), { x: 10, z: 10 }));
    state.items.set('i', Object.assign(new ItemState(), { x: 12, z: 12 }));
    expect(mapMarks(state, 'me', 0)).toEqual(before);
  });
});

describe('where a player is', () => {
  it('is named after the place, the town, or the nearest town', () => {
    const place = (at: { x: number; z: number }): string => whereabouts(at, 0).place;
    expect(place(PLACES.hospital)).toBe('San Dalisay Hospital');
    expect(place(HEARTS.ulap.safehouse)).toBe('Baryo Ulap');
    expect(place({ x: 13, z: 128 })).toMatch(/^Near (San Dalisay|Baryo Ulap)$/);
  });

  it('comes with the way they look, however often they have turned', () => {
    const wind = (degrees: number): string =>
      whereabouts({ x: 0, z: 0 }, (degrees * Math.PI) / 180).wind;
    expect([0, 45, 90, 135, 180, 225, 270, 315, 360].map(wind)).toEqual(
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'], // prettier-ignore
    );
    expect([-90, -10, 22, 23, 450, -720].map(wind)).toEqual(['W', 'N', 'N', 'NE', 'E', 'N']);
  });
});

describe('the lines on the map', () => {
  it('go straight ahead, but not beyond the edge', () => {
    const [from, to] = heading({ x: 10, z: 20 }, Math.PI / 2);
    expect(from).toEqual({ x: 10, z: 20 });
    expect(to.x).toBeCloseTo(330);
    expect(to.z).toBeCloseTo(20);
    for (let yaw = -4; yaw < 4; yaw += 0.3) {
      const [, end] = heading({ x: WORLD.minX + 5, z: WORLD.maxZ - 5 }, yaw);
      const { left, top } = onMap(end);
      for (const share of [left, top]) {
        expect(share).toBeGreaterThan(-1e-6);
        expect(share).toBeLessThan(1 + 1e-6);
      }
    }
  });

  it('keep the last kilometre of the way someone came', () => {
    const trail = new Trail();
    trail.add({ x: 0, z: 0 });
    trail.add({ x: 0, z: 1 });
    expect(trail.points).toEqual([{ x: 0, z: 0 }]);
    for (let z = 5; z <= 2000; z += 5) trail.add({ x: 0, z });
    expect(trail.points).toHaveLength(250);
    expect(trail.points.at(-1)).toEqual({ x: 0, z: 2000 });
  });

  it('begin anew for whoever is suddenly somewhere else', () => {
    const trail = new Trail();
    for (const z of [0, 10, 20]) trail.add({ x: 0, z });
    trail.add({ x: 300, z: 0 });
    expect(trail.points).toEqual([{ x: 300, z: 0 }]);
  });
});
