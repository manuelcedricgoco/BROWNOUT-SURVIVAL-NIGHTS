import { describe, expect, it } from 'vitest';
import {
  CHOP,
  distanceToStructure,
  findInteraction,
  GROVE,
  HEAPS,
  HEARTS,
  INTERACT_RANGE,
  KNOWN_BUILDINGS,
  MAX_SLOTS,
  OUTSIDE_IDS,
  OUTSIDE_SITES,
  PLAN_BUILDINGS,
  PLAYER_RADIUS,
  resolveCircle,
  SALVAGE,
  START_TOWN_IDS,
  STRUCTURES,
  surroundings,
  TREE,
  TREES_BY_ID,
  WATER_POINTS,
  zombieSurroundings,
  type Point,
  type Structure,
  type Surroundings,
} from '../src/index';
import { untouched } from './untouched';

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const near = (kind: Structure['kind'], at: Point, reach: number): Structure[] =>
  STRUCTURES.filter((box) => box.kind === kind && apart(box, at) < reach);
const state = () => ({
  ...{ ...untouched(), openings: new Map(), roofs: new Map(), ladders: new Map() },
  ...{ town: 'dalisay', scrapDelivered: 0, scrapRequired: 6, generatorFuel: 0 },
  ...{ players: new Map(), items: new Map(), vehicles: new Map(), containers: new Map() },
  ...{ locks: new Map<string, string>(), clues: new Map<string, string>() },
});
type State = Parameters<typeof findInteraction>[0];
const someone = (at: Point) =>
  ({
    ...{ x: at.x, y: 0, z: at.z, yaw: 0, vehicle: '', seat: 0, activeSlot: 0 },
    ...{ backpack: 'smallBackpack', vest: '', clothing: '' },
    slots: Array.from({ length: MAX_SLOTS }, () => ({ kind: '', quantity: 0, loaded: 0 })),
  }) as const;
/** Free places around something where one can reach it. */
const beside = (box: Structure): Point[] =>
  Array.from({ length: 24 }, (_, index) => (index / 24) * Math.PI * 2)
    .map((angle) => ({
      x: box.x + Math.sin(angle) * (box.width / 2 + 0.9),
      z: box.z + Math.cos(angle) * (box.depth / 2 + 0.9),
    }))
    .filter((at) => apart(resolveCircle(at, PLAYER_RADIUS), at) < 1e-6);

describe('around a safehouse', () => {
  it.each(START_TOWN_IDS)('in %s there are trees, heaps and water', (town) => {
    const home = HEARTS[town].safehouse;
    expect(near('tree', home, GROVE.near).length).toBeGreaterThanOrEqual(GROVE.trees);
    expect(near('scrapHeap', home, HEAPS.near + 1).length).toBeGreaterThanOrEqual(HEAPS.inTown);
    expect(near('pump', home, 40).length).toBeGreaterThanOrEqual(1);
    expect(near('pump', home, 60).length).toBeGreaterThanOrEqual(2);
  });

  it('leaves every other place something to take apart', () => {
    for (const id of OUTSIDE_IDS) {
      const { x, z, width, depth } = OUTSIDE_SITES[id];
      const heaps = near('scrapHeap', { x, z }, Math.hypot(width, depth) / 2);
      expect(heaps.length, id).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('trees', () => {
  it('fall after as many strokes as the design says', () => {
    const strokes = Object.fromEntries(
      Object.entries(CHOP).map(([weapon, damage]) => [weapon, Math.ceil(TREE.health / damage)]),
    );
    expect(strokes).toEqual({ knife: 9, bolo: 6, machete: 5, sword: 4, axe: 3 });
  });

  it('are gone for people once they fell, and leave a stump for the dead', () => {
    const [id, tree] = [...TREES_BY_ID][0]!;
    const now = state();
    const has = (kind: string, around: Surroundings): boolean =>
      around.at(tree.x, tree.z).some((box: Structure) => box.kind === kind && box.tree === id);
    expect([has('tree', surroundings(now)), has('tree', zombieSurroundings(now))]).toEqual([
      true,
      true,
    ]);
    expect(has('stump', zombieSurroundings(now))).toBe(false);
    now.felled.set(id, 0);
    expect(has('tree', surroundings(now))).toBe(false);
    expect(has('stump', surroundings(now))).toBe(false);
    expect(has('tree', zombieSurroundings(now))).toBe(false);
    expect(has('stump', zombieSurroundings(now))).toBe(true);
  });
});

describe('heaps and wrecks', () => {
  it('can all be reached, and offer their metal once', () => {
    for (const { id, box } of SALVAGE.values()) {
      const places = beside(box);
      expect(places.length, id).toBeGreaterThan(0);
      const now = state() as unknown as State & { stripped: Map<string, boolean> };
      const offers = (at: Point): boolean => {
        const found = findInteraction(now, someone(at), 'a');
        return found?.type === 'salvage' && found.id === id;
      };
      const at = places.find(offers);
      expect(at, id).toBeDefined();
      now.stripped.set(id, true);
      expect(offers(at!), id).toBe(false);
    }
  });
});

describe('water', () => {
  it('comes out of a tap in every building that should have one', () => {
    const WITH = new Set(['smallHouse', 'largeHouse', 'apartments', 'clinic', 'office', 'tower']);
    for (const building of PLAN_BUILDINGS) {
      const taps = building.structures.filter(({ kind }) => kind === 'faucet');
      expect(taps.length, building.plan).toBe(WITH.has(building.plan) ? 1 : 0);
    }
    expect(WATER_POINTS.filter(({ kind }) => kind === 'faucet').length).toBeGreaterThan(125);
  });

  it('is within reach of somewhere to stand, and there is a pump at every barn', () => {
    for (const point of WATER_POINTS) {
      if (Math.max(point.width, point.depth) > 4) continue;
      const free = beside(point).filter((at) => distanceToStructure(at, point) <= INTERACT_RANGE);
      expect(free.length, `${point.kind} ${point.x} ${point.z}`).toBeGreaterThan(0);
    }
    for (const barn of PLAN_BUILDINGS.filter(({ plan }) => plan === 'barn')) {
      expect(near('pump', barn, 26).length, `${barn.x} ${barn.z}`).toBeGreaterThan(0);
    }
  });

  it('never stands in front of a door', () => {
    for (const { openings } of KNOWN_BUILDINGS.values()) {
      for (const { passage, kind } of openings) {
        if (kind === 'window') continue;
        for (const point of WATER_POINTS) {
          expect(distanceToStructure(passage, point)).toBeGreaterThan(0.5);
        }
      }
    }
  });
});
