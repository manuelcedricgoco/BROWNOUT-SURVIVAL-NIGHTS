import { describe, expect, it } from 'vitest';
import {
  areaOfBuilt,
  BUILD,
  BUILD_IDS,
  BUILD_NEEDS,
  BUILD_SECONDS,
  builtId,
  constructions,
  directionFromAngles,
  hasLineOfSight,
  HEARTS,
  HOUSE_IDS,
  KNOWN_BUILDINGS,
  MAX_SLOTS,
  missingForBuild,
  OpeningState,
  openingAt,
  partAhead,
  PARTS,
  partsOf,
  placeOfBuilt,
  resolveCircle,
  salvageOf,
  spotAhead,
  START_TOWN_IDS,
  surroundings,
  TREES_BY_ID,
  unsupportedBy,
  VEHICLE_KINDS,
  parkedAt,
  whyNot,
  zombieSurroundings,
  type BuildId,
  type ItemKind,
  type OpeningView,
  type PartId,
  type PlacedPart,
  type Point,
  type Turn,
} from '../src/index';
import { findField } from './field';
import { untouched } from './untouched';

const TURNS = [0, 1, 2, 3] as const;
const state = () => ({
  ...untouched(),
  town: 'dalisay' as const,
  openings: new Map<string, OpeningView>(),
  roofs: new Map<string, number>(),
  ladders: new Map(),
  players: new Map<string, Point & { status: string; vehicle: string }>(),
  zombies: new Map<string, Point & { kind: 'walker'; mode: string }>(),
  items: new Map<string, Point>(),
  vehicles: new Map(),
  stash: new Map<string, number>(),
});
type State = ReturnType<typeof state>;

function put(now: State, parts: readonly PlacedPart[]): void {
  for (const { id, part } of parts) {
    now.built.set(id, part);
    const { health, shape } = PARTS[part];
    if (shape !== 'roof') now.openings.set(id, { open: false, health, boards: 0 });
  }
  now.builtVersion += 1;
}

const FIELD = findField();
const LOOKING = { ...FIELD, yaw: 0 };

const wallsOf = (parts: readonly PlacedPart[]) =>
  parts.filter(({ part }) => PARTS[part].shape !== 'roof');

describe('what things take', () => {
  it('is what the design says', () => {
    const table: Record<BuildId, [Partial<Record<ItemKind, number>>, number]> = {
      woodWall: [{ wood: 3, nails: 1 }, 2],
      woodWindow: [{ wood: 3, nails: 1 }, 2],
      woodDoor: [{ wood: 4, nails: 2 }, 2],
      woodRoof: [{ wood: 2, nails: 1 }, 2],
      barricade: [{ wood: 2, nails: 1 }, 1.5],
      sheetWall: [{ scrap: 4, wood: 1, nails: 1 }, 2],
      sheetWindow: [{ scrap: 4, wood: 1, nails: 1 }, 2],
      sheetDoor: [{ scrap: 5, wood: 1, nails: 2 }, 2],
      sheetRoof: [{ scrap: 3, nails: 1 }, 2],
      hut: [{ wood: 15, nails: 6 }, 5],
      cabin: [{ wood: 33, nails: 13 }, 12],
      ironHouse: [{ scrap: 59, wood: 10, nails: 17 }, 16],
    };
    expect([...BUILD_IDS].sort()).toEqual(Object.keys(table).sort());
    for (const id of BUILD_IDS) {
      const [needs, seconds] = table[id];
      const found = Object.fromEntries(BUILD_NEEDS[id].map((need) => [need.kind, need.quantity]));
      expect(found, id).toEqual(needs);
      expect(BUILD_SECONDS[id], id).toBe(seconds);
    }
  });

  it('comes back by half, rounded up', () => {
    expect(salvageOf('sheetDoor')).toEqual([
      { kind: 'scrap', quantity: 3 },
      { kind: 'wood', quantity: 1 },
      { kind: 'nails', quantity: 1 },
    ]);
  });

  it('may lie in the stash, but only close to it', () => {
    const { safehouse } = HEARTS.dalisay;
    const slots = Array.from({ length: MAX_SLOTS }, (_, slot) => ({
      kind: slot === 0 ? ('wood' as const) : ('' as const),
      quantity: slot === 0 ? 2 : 0,
      loaded: 0,
    }));
    const now = { town: 'dalisay', stash: new Map([['wood', 1], ['nails', 1]]) } as const; // prettier-ignore
    const near = { x: safehouse.x + 20, z: safehouse.z, slots };
    const far = { ...near, x: safehouse.x + 40 };
    expect(missingForBuild('woodWall', now, near)).toEqual([]);
    expect(missingForBuild('woodWall', now, far)).toEqual([
      { kind: 'wood', quantity: 1 },
      { kind: 'nails', quantity: 1 },
    ]);
  });
});

describe('where things go', () => {
  it('names every place', () => {
    for (const axis of ['x', 'z', 'r'] as const) {
      const place = { axis, column: -12, row: 7 };
      expect(placeOfBuilt(builtId(place))).toEqual(place);
    }
    for (const id of ['dalisay.front', 'x1', 'y1.2', '']) expect(placeOfBuilt(id)).toBeNull();
    for (const { openings } of KNOWN_BUILDINGS.values()) {
      for (const { id } of openings) expect(placeOfBuilt(id), id).toBeNull();
    }
  });

  it.each(HOUSE_IDS)('a %s has all of its parts, whichever way it is turned', (house) => {
    for (const yaw of [0, 1.6]) {
      for (const turn of TURNS) {
        const parts = spotAhead({ ...FIELD, yaw }, house, turn);
        expect(new Set(parts.map(({ id }) => id)).size).toBe(parts.length);
        expect(parts.map(({ part }) => part).sort()).toEqual([...partsOf(house)].sort());
        // Closed all around: nobody walks out of the middle, as long as the door is shut.
        const now = state();
        put(now, parts);
        const around = zombieSurroundings(now);
        const roofs = parts.filter(({ part }) => PARTS[part].shape === 'roof');
        const middle = areaOfBuilt(placeOfBuilt(roofs[0]!.id)!);
        for (let angle = 0; angle < Math.PI * 2; angle += 0.3) {
          const direction = directionFromAngles(angle, 0);
          let at: Point = { x: middle.x, z: middle.z };
          for (let step = 0; step < 100; step += 1) {
            const next = { x: at.x + direction.x * 0.1, z: at.z + direction.z * 0.1 };
            at = resolveCircle(next, 0.4, around);
          }
          const isInside = roofs.some(({ id }) => {
            const area = areaOfBuilt(placeOfBuilt(id)!);
            return Math.max(Math.abs(at.x - area.x), Math.abs(at.z - area.z)) <= 1.5;
          });
          expect(isInside).toBe(true);
        }
      }
    }
  });

  it('a house has its door in front of whoever builds it, and turns on demand', () => {
    const doorOf = (turn: Turn): Point => {
      const door = spotAhead(LOOKING, 'hut', turn).find(({ part }) => part === 'woodDoor')!;
      return areaOfBuilt(placeOfBuilt(door.id)!);
    };
    const doors = TURNS.map(doorOf);
    expect(doors[0]!.z).toBeLessThan(doors[2]!.z);
    expect(doors[1]!.x).not.toBe(doors[3]!.x);
    expect(doors[0]!.z).toBeGreaterThan(FIELD.z + 1);
  });

  it('one part stands ahead, across the way one looks', () => {
    for (const [yaw, axis] of [
      [0, 'x'],
      [Math.PI / 2, 'z'],
    ] as const) {
      // prettier-ignore
      const [{ id }] = spotAhead({ ...FIELD, yaw }, 'woodWall', 0) as [PlacedPart];
      expect(placeOfBuilt(id)!.axis).toBe(axis);
      const [turned] = spotAhead({ ...FIELD, yaw }, 'woodWall', 1) as [PlacedPart];
      expect(placeOfBuilt(turned.id)!.axis).toBe(axis === 'x' ? 'z' : 'x');
      const area = areaOfBuilt(placeOfBuilt(id)!);
      const away = Math.hypot(area.x - FIELD.x, area.z - FIELD.z);
      expect(away).toBeGreaterThan(1.4);
      expect(away).toBeLessThan(5);
    }
  });
});

describe('what is in the way', () => {
  const problem = (now: State, at: Point, what: BuildId = 'barricade', yaw = 0) =>
    whyNot(now, spotAhead({ ...at, yaw }, what, 0));

  it('is nothing on an empty field', () => {
    for (const what of ['hut', 'cabin', 'ironHouse', 'woodWall', 'barricade'] as const) {
      expect(problem(state(), FIELD, what), what).toBeNull();
    }
  });

  it('can be another part, or too many of them', () => {
    const now = state();
    put(now, spotAhead(LOOKING, 'woodWall', 0));
    expect(problem(now, FIELD, 'barricade')).toBe('taken');
    for (let index = now.built.size; index < BUILD.most; index += 1) {
      now.built.set(`x${1000 + index}.0`, 'woodWall');
    }
    expect(problem(now, { x: FIELD.x, z: FIELD.z + 3 })).toBe('tooMany');
  });

  it('can be a building, the base, water, a hill, a tree or a parking place', () => {
    const { safehouse, generator } = HEARTS.dalisay;
    expect(problem(state(), { x: safehouse.x, z: safehouse.z })).toBe('building');
    expect(problem(state(), { x: generator.x, z: generator.z - 3 })).toBe('base');
    const [id, tree] = [...TREES_BY_ID].find(([, box]) => {
      return problem(state(), { x: box.x, z: box.z - 3 }) === 'blocked';
    })!;
    const now = state();
    now.felled.set(id, 0);
    expect(problem(now, { x: tree.x, z: tree.z - 3 })).toBeNull();
    const car = parkedAt(VEHICLE_KINDS[1], 'dalisay');
    expect(['parking', 'someone', 'blocked']).toContain(problem(state(), { x: car.x, z: Math.round(car.z / 3) * 3 - 3 })); // prettier-ignore
  });

  it('lets the middle of a long roof lean on its ends, but not only on itself', () => {
    const now = state();
    const parts = spotAhead(LOOKING, 'ironHouse', 0);
    put(now, parts);
    expect(parts.flatMap(({ id }) => unsupportedBy(now, id))).toEqual([]);
    // Without its left wall and one of the front, the corner has none to lie on.
    const roofs = parts.filter(({ part }) => part === 'sheetRoof').map(({ id }) => id);
    const { column, row } = placeOfBuilt(roofs[0]!)!;
    for (const id of [builtId({ axis: 'x', column, row }), builtId({ axis: 'z', column, row })]) {
      now.built.delete(id);
      now.builtVersion += 1;
    }
    const fallen = unsupportedBy(now, builtId({ axis: 'x', column, row }));
    expect(fallen).toContain(roofs[0]);
    expect(fallen.length).toBeLessThan(roofs.length);
  });

  it('can be someone, a zombie or something on the ground', () => {
    const [{ id }] = spotAhead(LOOKING, 'barricade', 0) as [PlacedPart];
    const { x, z } = areaOfBuilt(placeOfBuilt(id)!);
    for (const kind of ['players', 'zombies', 'items'] as const) {
      const now = state();
      const thing = { x, z, status: 'alive', vehicle: '', kind: 'walker' as const, mode: 'idle' };
      now[kind].set('a', thing);
      expect(problem(now, FIELD), kind).toBe('someone');
    }
  });

  it('leaves room for every house near every safehouse', () => {
    for (const town of START_TOWN_IDS) {
      const field = findField(town);
      const { safehouse } = HEARTS[town];
      const away = Math.hypot(field.x - safehouse.x, field.z - safehouse.z);
      expect(away, town).toBeLessThan(60);
    }
  });

  it('can be too few walls under a roof', () => {
    const now = state();
    expect(problem(now, FIELD, 'woodRoof')).toBe('noWalls');
    const [roof] = spotAhead(LOOKING, 'woodRoof', 0) as [PlacedPart];
    const { column, row } = placeOfBuilt(roof.id)!;
    put(now, [{ id: builtId({ axis: 'x', column, row }), part: 'woodWall' }]);
    expect(whyNot(now, [roof])).toBe('noWalls');
    put(now, [{ id: builtId({ axis: 'z', column, row }), part: 'barricade' }]);
    expect(whyNot(now, [roof])).toBe('noWalls');
    put(now, [{ id: builtId({ axis: 'x', column, row: row + 1 }), part: 'sheetDoor' }]);
    expect(whyNot(now, [roof])).toBeNull();
    put(now, [roof]);
    now.built.delete(builtId({ axis: 'x', column, row }));
    expect(unsupportedBy(now, builtId({ axis: 'x', column, row }))).toEqual([roof.id]);
  });
});

describe('what stands there', () => {
  const wall = (part: PartId) => {
    const now = state();
    const [placed] = spotAhead(LOOKING, 'woodWall', 0) as [PlacedPart];
    put(now, [{ id: placed.id, part }]);
    const area = areaOfBuilt(placeOfBuilt(placed.id)!);
    const sides = [area.z - 1.2, area.z + 1.2].map((z) => ({ x: area.x, z })) as [Point, Point];
    return { now, id: placed.id, area, sides };
  };

  it('hides what is behind it, unless it is low or a window', () => {
    for (const [part, seen] of [
      ['woodWall', false],
      ['woodDoor', false],
      ['woodWindow', true],
      ['barricade', true],
    ] as const) {
      const { now, sides } = wall(part);
      expect(hasLineOfSight(...sides, 1.6, surroundings(now)), part).toBe(seen);
    }
  });

  it('is gone as soon as it is broken', () => {
    const { now, id, sides } = wall('woodDoor');
    expect(hasLineOfSight(...sides, 1.6, surroundings(now))).toBe(false);
    now.openings.set(id, { ...openingAt(now.openings, id), health: 0 });
    expect(hasLineOfSight(...sides, 1.6, surroundings(now))).toBe(true);
    expect(new OpeningState().health).toBeDefined();
  });

  it('is found by whoever looks at it, or stands under it', () => {
    const { now, id, area } = wall('woodDoor');
    const south = { x: area.x + 1.2, z: area.z - 2, y: 0 };
    expect(partAhead(now, { ...south, yaw: 0 })).toEqual({ id, part: 'woodDoor' });
    expect(partAhead(now, { ...south, yaw: Math.PI })).toBeNull();
    expect(partAhead(now, { ...south, z: area.z - 5, yaw: 0 })).toBeNull();
    const { column, row } = placeOfBuilt(id)!;
    const roof = builtId({ axis: 'r', column, row });
    put(now, [{ id: roof, part: 'woodRoof' }]);
    expect(partAhead(now, { x: area.x, z: area.z + 1, y: 0, yaw: 0 })).toEqual({
      id: roof,
      part: 'woodRoof',
    });
  });

  it('is worked out again only when something was built or gone', () => {
    const now = state();
    put(now, spotAhead(LOOKING, 'hut', 0));
    const before = constructions(now);
    expect(constructions(now)).toBe(before);
    expect(before.openings.size).toBe(wallsOf(spotAhead(LOOKING, 'hut', 0)).length);
    now.built.clear();
    now.builtVersion += 1;
    expect(constructions(now).openings.size).toBe(0);
  });
});
