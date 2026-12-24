import {
  HEARTS,
  PLACES,
  SAFEHOUSE,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type Point,
  type VehicleKind,
} from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { duskWarning } from '../src/survival/objectives';
import { bearings, marksAround, PlaceNames, vehicleMarks } from '../src/ui/Compass';

const DEGREE = Math.PI / 180;
/** A mark at an angle from north and a distance from the origin. */
const at = (name: string, degrees: number, metres = 50) => ({
  name,
  x: Math.sin(degrees * DEGREE) * metres,
  z: Math.cos(degrees * DEGREE) * metres,
});
const facing = (degrees: number, point: Point = { x: 0, z: 0 }) => ({
  ...point,
  yaw: degrees * DEGREE,
});

describe('compass', () => {
  it('shows what is ahead in the middle, with its distance', () => {
    const [mark] = bearings(facing(0), [at('A', 0, 73.4)]);
    expect(mark?.name).toBe('A');
    expect(mark?.offset).toBeCloseTo(0);
    expect(mark?.metres).toBeCloseTo(73.4);
  });

  it('spans 120 degrees and leaves out the rest', () => {
    const marks = [at('left', -60), at('right', 59.9), at('beyond', 70), at('behind', 180)];
    const shown = bearings(facing(0), marks);
    expect(shown.map(({ name }) => name)).toEqual(['left', 'right']);
    expect(shown[0]?.offset).toBeCloseTo(-1);
    expect(shown[1]?.offset).toBeCloseTo(1, 2);
    expect(bearings(facing(90), [at('A', 120)])[0]?.offset).toBeCloseTo(0.5);
  });

  it('does not jump when the view turns past south, or all the way round', () => {
    const south = [at('A', 180)];
    for (const degrees of [170, 179.9, 180, -180, -179.9, -190, 530, -540]) {
      const turned = ((((180 - degrees + 180) % 360) + 360) % 360) - 180;
      const [mark] = bearings(facing(degrees), south);
      expect(mark?.offset, `${degrees}`).toBeCloseTo(turned / 60);
    }
  });

  it('leaves out the place one stands in', () => {
    const inside = { name: 'here', x: 0, z: 5, area: { x: 0, z: 5, width: 20, depth: 20 } };
    expect(bearings(facing(0), [inside])).toEqual([]);
    expect(bearings(facing(0, { x: 0, z: -10 }), [inside])).toHaveLength(1);
  });

  it('hides a name that would run into that of something nearer', () => {
    const far = at('far', 5, 90);
    const near = at('near', 0, 40);
    const shown = bearings(facing(0), [far, near, at('aside', 30, 100)]);
    expect(shown.map(({ name }) => name)).toEqual(['', 'near', 'aside']);
    // "Safehouse" and "Hospital" need a third of the way to the edge on a phone.
    const names = (degrees: number) =>
      bearings(facing(0), [at('far', degrees, 90), near]).map(({ name }) => name);
    expect(names(19)).toEqual(['', 'near']);
    expect(names(21)).toEqual(['far', 'near']);
  });
});

describe('vehicles on the compass', () => {
  const state = (...unlocked: VehicleKind[]) => ({
    vehicles: new Map(
      VEHICLE_KINDS.map((kind) => {
        const { x, z } = VEHICLES[kind].parked;
        return [kind, new VehicleState({ kind, x, z, locked: !unlocked.includes(kind) })];
      }),
    ),
  });

  it('are shown once they are unlocked, except the one being ridden', () => {
    const names = (riding: VehicleKind | '', ...unlocked: VehicleKind[]) =>
      vehicleMarks(state(...unlocked), riding).map(({ name }) => name);
    expect(names('')).toEqual([]);
    expect(names('', 'policeCar', 'tricycle')).toEqual(['Tricycle', 'Police car']);
    expect(names('tricycle', 'policeCar', 'tricycle')).toEqual(['Police car']);
  });

  it('point to where the vehicle stands now, but not from right beside it', () => {
    const { x, z } = VEHICLES.tricycle.parked;
    const marks = vehicleMarks(state('tricycle'), '');
    expect(bearings(facing(0, { x, z: z - 30 }), marks)[0]).toMatchObject({
      offset: 0,
      metres: 30,
    });
    expect(bearings(facing(0, { x, z: z - 2 }), marks)).toEqual([]);
  });
});

describe('names of places', () => {
  it('appear on entering, and not again within 30 seconds', () => {
    const names = new PlaceNames();
    expect(names.enter(SAFEHOUSE, 0)).toBe('San Dalisay');
    expect(names.enter(PLACES.hospital, 1)).toBe('San Dalisay Hospital');
    expect(names.enter(PLACES.hospital, 2)).toBeNull();
    expect(names.enter(SAFEHOUSE, 10)).toBeNull();
    expect(names.enter(PLACES.hospital, 20)).toBeNull();
    expect(names.enter(PLACES.market, 25)).toBe('Public Market');
    expect(names.enter(SAFEHOUSE, 26)).toBeNull();
    expect(names.enter(PLACES.hospital, 40)).toBe('San Dalisay Hospital');
  });
});

describe('names of towns', () => {
  it('appear on arriving from another town, but not on the way back from the fields', () => {
    const names = new PlaceNames();
    const between = { x: 13, z: 128 };
    expect(names.enter(SAFEHOUSE, 0)).toBe('San Dalisay');
    expect(names.enter(between, 1)).toBeNull();
    expect(names.enter(SAFEHOUSE, 2)).toBeNull();
    expect(names.enter(HEARTS.ulap.safehouse, 3)).toBe('Baryo Ulap');
    expect(names.enter(HEARTS.ulap.safehouse, 4)).toBeNull();
    expect(names.enter(SAFEHOUSE, 5)).toBe('San Dalisay');
  });
});

describe('what the compass shows', () => {
  it('is the safehouse of the match from everywhere, and the rest within 300 metres', () => {
    const names = (at: Point) => marksAround(at, 'habagat', []).map(({ name }) => name);
    const far = names(HEARTS.abuhan.safehouse);
    expect(far).toContain('Safehouse');
    expect(far).toContain('Volcano');
    expect(far).not.toContain('Hospital');
    expect(names(SAFEHOUSE)).toEqual(
      expect.arrayContaining(['Safehouse', 'Hospital', 'Baryo Ulap']),
    );
    const [home] = marksAround(SAFEHOUSE, 'habagat', []);
    expect(home?.z).toBeGreaterThan(400);
  });
});

describe('a shout', () => {
  it('is named also when something nearer is in the same direction', () => {
    const marks = [at('Hospital', 2, 20), { ...at('Ana', 0, 55), urgent: true as const }];
    const named = bearings(facing(0), marks).filter(({ name }) => name !== '');
    expect(named.map(({ name }) => name)).toEqual(['Ana']);
  });
});

describe('the warning before dusk', () => {
  it('comes 75 seconds ahead, by day only', () => {
    expect(duskWarning({ phase: 'day', phaseRemaining: 75.2 })).toBeNull();
    expect(duskWarning({ phase: 'day', phaseRemaining: 74.95 })).toBe(
      'Dusk in 75 seconds. Head back.',
    );
    // For someone who joins late.
    expect(duskWarning({ phase: 'day', phaseRemaining: 12 })).toBe(
      'Dusk in 12 seconds. Head back.',
    );
    expect(duskWarning({ phase: 'night', phaseRemaining: 20 })).toBeNull();
    expect(duskWarning({ phase: 'day', phaseRemaining: 0 })).toBeNull();
  });
});
