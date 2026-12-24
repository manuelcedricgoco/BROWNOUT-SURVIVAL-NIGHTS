import { describe, expect, it } from 'vitest';
import {
  distanceToStructure,
  floorHeight,
  ITEM_SPAWNS,
  PLACE_IDS,
  PLACE_SPOTS,
  placeAt,
  PLACES,
  PLAYER_RADIUS,
  resolveCircle,
  ROADS,
  STRUCTURES,
  WATER_SOURCES,
  START_TOWN_IDS,
  TOWN_BUILDINGS,
  TOWN_HALF_SIZE,
  TOWN_PLACE_IDS,
  type Point,
} from '../src/index';

describe('places', () => {
  it.each(PLACE_IDS)('%s holds its own supplies, and room for all that is found there', (id) => {
    for (const [x, z] of PLACE_SPOTS[id]) expect(placeAt({ x, z }), `${x}, ${z}`).toBe(id);
    // Eight players find two more, and every gun may come with a pile of ammunition.
    const found = PLACES[id].loot.reduce((sum, { kinds, count }, index) => {
      return (
        sum + (count + (index === 0 ? 2 : 0)) * (kinds.some((kind) => kind === 'pistol') ? 2 : 1)
      );
    }, 0);
    expect(PLACE_SPOTS[id].length).toBeGreaterThanOrEqual(found);
  });

  it('lie where the map says', () => {
    expect(placeAt({ x: 0, z: 0 })).toBeNull();
    expect(placeAt({ x: -88, z: 84 })).toBe('hospital');
    expect(placeAt({ x: 32, z: -30 })).toBe('school');
    for (const id of TOWN_PLACE_IDS) {
      const { x, z, width, depth } = PLACES[id];
      expect(Math.abs(x) + width / 2, id).toBeLessThan(TOWN_HALF_SIZE - 4);
      expect(Math.abs(z) + depth / 2, id).toBeLessThan(TOWN_HALF_SIZE - 4);
    }
  });

  it('have water at the hospital, the school, the plaza, the western farms and the lake', () => {
    const kinds = WATER_SOURCES.map(({ kind }) => kind);
    expect(kinds.filter((kind) => kind === 'faucet')).toHaveLength(2);
    expect(kinds).toEqual(expect.arrayContaining(['fountain', 'pump', 'water']));
    // One on the plaza of every other town, and one in the west of San Dalisay.
    expect(kinds.filter((kind) => kind === 'pump')).toHaveLength(START_TOWN_IDS.length);
    const [hospital, school] = WATER_SOURCES;
    expect(hospital && placeAt(hospital)).toBe('hospital');
    expect(school && placeAt(school)).toBe('school');
  });
});

describe('roads', () => {
  it('to the new places are clear', () => {
    // A jeepney has always stood on the first few, which are older.
    const wrong: string[] = [];
    for (const road of ROADS.slice(6)) {
      for (const box of STRUCTURES) {
        if (box.walkOver) continue;
        const apart =
          Math.abs(road.x - box.x) >= (road.width + box.width) / 2 ||
          Math.abs(road.z - box.z) >= (road.depth + box.depth) / 2;
        if (!apart) wrong.push(`${JSON.stringify(road)} runs into ${JSON.stringify(box)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('in San Dalisay always have something to hide behind within 25 metres', () => {
    for (const { x, z, width, depth } of ROADS.slice(0, 16)) {
      const length = Math.max(width, depth);
      for (let along = -length / 2; along <= length / 2; along += 5) {
        const point: Point = width > depth ? { x: x + along, z } : { x, z: z + along };
        const cover = STRUCTURES.some((box) => {
          return box.height > 1.2 && !box.seeThrough && distanceToStructure(point, box) < 25;
        });
        expect(cover, JSON.stringify(point)).toBe(true);
      }
    }
  });
});

describe('the whole map', () => {
  /** Where everything stood before the town grew, except the market and the school. Homes can be entered since. */
  const PRESENT_TOWN = {
    church: '0 36',
    municipalHall: '-30 8',
    sariSari: '-16 -14, 15 -12',
    // Buildings with rooms
    smallHouse: '-28 -20, -44 -22, -46 14, -46 31, 26 34, -28 36, 50 -14',
    kubo: '-18 -40, 4 -44, -34 -45, 46 30',
    clinic: '-30 -34',
    workshop: '30 -10',
    jeepney: '9 2, -14 20',
    truck: '-44 -4',
    car: '-10 -29, 38 -4, 14 40',
    tricycle: '21 -6, -34 -8',
    wall: '-7 21.5, 7 21.5',
    crate: '-4 9.5, -5.2 9.7, 4.5 -7.4, 19.5 16, -21.5 3, 23.5 -13',
    tree: '-18 26, -40 44, -50 50, -53 22, -40 -10, -53 -12, -20 -28, -22 -52, -44 -53, -52 -44, -4 -34, -3 -53, 14 -52, 16 -40, 13 -22, 24 -46, 34 -46, 47 -44, 54 -28, 54 8, 46 20, 38 25, 36 46, 23 47, 10 54, -11 53, -20 48, -14 31, 20 22, -20 -9',
  };

  it('keeps the present town', () => {
    const standing = new Set([
      ...STRUCTURES.map(({ kind, x, z }) => `${kind} ${x} ${z}`),
      ...TOWN_BUILDINGS.dalisay.map(({ plan, x, z }) => `${plan} ${x} ${z}`),
    ]);
    for (const [kind, places] of Object.entries(PRESENT_TOWN)) {
      for (const place of places.split(', ')) {
        expect(standing.has(`${kind} ${place}`), `${kind} ${place}`).toBe(true);
      }
    }
  });

  it('has a clear spot for every supply, on the floor it lies on', () => {
    for (const spot of ITEM_SPAWNS) {
      const { x, z } = resolveCircle(spot, PLAYER_RADIUS, undefined, floorHeight(spot));
      expect(Math.hypot(x - spot.x, z - spot.z), JSON.stringify(spot)).toBeLessThan(1e-9);
    }
  });
});
