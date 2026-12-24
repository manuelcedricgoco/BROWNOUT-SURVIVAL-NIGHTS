import { describe, expect, it } from 'vitest';
import {
  canReach,
  CONTAINER_SIZES,
  CONTAINERS,
  distanceToStructure,
  findInteraction,
  floorHeight,
  hasLineOfSight,
  isClosed,
  KNOWN_BUILDINGS,
  LOCKED_CASES,
  MAX_SLOTS,
  openingAt,
  OPENINGS,
  PLAN_BUILDINGS,
  PLAYER_RADIUS,
  raycastStructures,
  resolveCircle,
  stepFlight,
  stepMovement,
  STRONGROOMS,
  surroundings,
  throwFrom,
  TOWN,
  zombieSurroundings,
  type Container,
  type Interaction,
  type ItemKind,
  type Opening,
  type OpeningView,
  type Point,
  type Surroundings,
} from '../src/index';
import { untouched } from './untouched';

const none = new Map<string, OpeningView>();
/** What players meet when only openings have changed. */
const world = (openings: Map<string, OpeningView>): Surroundings =>
  surroundings({ ...untouched(), openings, roofs: new Map(), ladders: new Map() });
const all = [...OPENINGS.values()];
const isDoor = ({ kind }: Opening): boolean => kind === 'door';
const isWindow = ({ kind }: Opening): boolean => kind === 'window';

/** Points this far in front of and behind an opening. */
function sides({ passage: { x, z, width, depth } }: Opening, distance: number): [Point, Point] {
  return width > depth
    ? [
        { x, z: z - distance },
        { x, z: z + distance },
      ]
    : [
        { x: x - distance, z },
        { x: x + distance, z },
      ];
}
const yawTo = (from: Point, to: Point): number => Math.atan2(to.x - from.x, to.z - from.z);

function changed(id: string, change: Partial<OpeningView>): Map<string, OpeningView> {
  return new Map([[id, { ...openingAt(none, id), ...change }]]);
}

/** Runs from one point towards another for a second and a half. */
function walk(from: Point, to: Point, openings: Map<string, OpeningView>, jump = false): Point {
  let state = {
    ...{ x: from.x, y: 0, z: from.z, velocityY: 0, stamina: 100 },
    ...{ exhausted: false, weakened: false, boosted: false, slowed: false },
    ...{ climbing: false, gripping: false },
  };
  const input = { moveX: 0, moveZ: 1, yaw: yawTo(from, to), sprint: false, jump };
  const around = world(openings);
  for (let tick = 0; tick < 30; tick += 1) {
    state = stepMovement(state, input, [], around);
  }
  return state;
}

/** How far someone got past the middle of an opening, on the way they went. */
function past({ passage }: Opening, from: Point, at: Point): number {
  const yaw = yawTo(from, passage);
  return (at.x - passage.x) * Math.sin(yaw) + (at.z - passage.z) * Math.cos(yaw);
}

describe('openings', () => {
  it('are in every building with rooms', () => {
    expect(KNOWN_BUILDINGS.size).toBeGreaterThan(PLAN_BUILDINGS.length);
    for (const { id, openings } of KNOWN_BUILDINGS.values()) {
      expect(openings.filter(({ kind }) => kind === 'door').length, id).toBeGreaterThan(0);
    }
    expect(all.length).toBeGreaterThan(700);
    expect(all.filter(isWindow).length).toBeGreaterThan(200);
  });

  it('fill a gap in a wall, and nothing else stands in them', () => {
    for (const { id, kind, passage } of all) {
      const size = Math.max(passage.width, passage.depth);
      expect(size, id).toBeGreaterThanOrEqual(2);
      const inside = TOWN.at(passage.x, passage.z).filter((box) => {
        return (
          Math.abs(box.x - passage.x) * 2 < box.width + passage.width - 0.05 &&
          Math.abs(box.z - passage.z) * 2 < box.depth + passage.depth - 0.05
        );
      });
      expect(
        inside.map((box) => box.kind),
        id,
      ).toEqual(kind === 'window' ? ['sill'] : []);
      // A wall on both sides.
      const along = passage.width > passage.depth;
      for (const side of [-1, 1]) {
        const step = (side * (size + 0.1)) / 2;
        const at = { x: passage.x + (along ? step : 0), z: passage.z + (along ? 0 : step) };
        const free = resolveCircle(at, 0.01);
        expect(Math.hypot(free.x - at.x, free.z - at.z), id).toBeGreaterThan(0);
      }
    }
  });

  it('take as long to break as they are strong', () => {
    const health = (material: string, building?: string): number[] => [
      ...new Set(
        all
          .filter((other) => other.material === material && isStrongOrOther(other, building))
          .map((other) => other.health),
      ),
    ];
    const isStrongOrOther = (other: Opening, building?: string): boolean =>
      other.kind !== 'gap' && (building === undefined || other.building === building);
    expect(health('glass')).toEqual([30]);
    expect(health('bamboo')).toEqual([120]);
    expect(health('steel')).toEqual([720]);
    expect(health('wood').sort()).toEqual([120, 240]);
    expect(health('wood', 'dalisay')).toEqual([120]);
  });
});

describe('a closed door', () => {
  it.each([
    ['closed', {}, false],
    ['closed with boards', { boards: 180 }, false],
    ['open', { open: true }, true],
    ['open with boards', { open: true, boards: 300 }, true],
    ['broken', { health: 0 }, true],
  ] as const)('that is %s lets everyone and everything through: %s', (_, change, free) => {
    for (const door of all.filter(isDoor).filter((_, index) => index % 7 === 0)) {
      const [from, to] = sides(door, 1.2);
      const openings = changed(door.id, change);
      const around = world(openings);
      expect(isClosed(openings, door.id)).toBe(!free);
      for (const [a, b] of [
        [from, to],
        [to, from],
      ] as const) {
        expect(past(door, a, walk(a, b, openings)) > 0, door.id).toBe(free);
        expect(hasLineOfSight(a, b, 1.4, around), door.id).toBe(free);
        expect(canReach(a, b, around), door.id).toBe(free);
      }
      const yaw = yawTo(from, to);
      const direction = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
      const shot = raycastStructures({ ...from, y: 1.4 }, direction, 2, around);
      expect(shot === 2, door.id).toBe(free);
      let flight = throwFrom({ ...from, y: 0 }, yaw, 0);
      let hit = null;
      for (let tick = 0; tick < 3 && !hit; tick += 1) {
        const step = stepFlight(flight, 0.05, around);
        ({ hit } = step);
        flight = step.flight;
      }
      expect(hit === null, door.id).toBe(free);
    }
  });

  it('keeps zombies out, and so do boards, whatever is behind them', () => {
    const door = OPENINGS.get('dalisay.front')!;
    const blocks = (change: Partial<OpeningView>): boolean => {
      const around = zombieSurroundings({
        ...untouched(),
        openings: changed(door.id, change),
      });
      const { x, z } = door.passage;
      return resolveCircle({ x, z: z + 0.3 }, 0.4, around).z > z + 0.31;
    };
    expect(blocks({})).toBe(true);
    expect(blocks({ open: true, boards: 1 })).toBe(true);
    expect(blocks({ health: 0, boards: 60 })).toBe(true);
    expect(blocks({ open: true })).toBe(false);
    expect(blocks({ health: 0 })).toBe(false);
  });
});

describe('a window', () => {
  const windows = all.filter(isWindow).filter((_, index) => index % 5 === 0);

  it('lets light and shots through its glass, but not hands or bottles', () => {
    for (const window of windows) {
      const [from, to] = sides(window, 0.9);
      const around = world(none);
      expect(hasLineOfSight(from, to, 1.4, around), window.id).toBe(true);
      expect(canReach(from, to, around), window.id).toBe(false);
      expect(canReach(from, to, world(changed(window.id, { health: 0 })))).toBe(true);
    }
  });

  it('is a way in for whoever jumps, once the glass is gone', () => {
    const broken = (id: string): Map<string, OpeningView> => changed(id, { health: 0 });
    let through = 0;
    for (const window of windows) {
      const outside = sides(window, 2).find((at) => {
        const building = KNOWN_BUILDINGS.get(window.building)!;
        return distanceToStructure(at, { ...building.area, kind: 'earth', height: 0 }) > 1;
      })!;
      expect(past(window, outside, walk(outside, window.passage, none, true))).toBeLessThan(0);
      const walked = walk(outside, window.passage, broken(window.id));
      expect(past(window, outside, walked), window.id).toBeLessThan(0);
      const jumped = walk(outside, window.passage, broken(window.id), true);
      if (past(window, outside, jumped) > 0) through += 1;
    }
    // Something may stand outside of a few.
    expect(through / windows.length).toBeGreaterThan(0.9);
  });
});

describe('containers', () => {
  const containers = [...CONTAINERS.values()];
  const front = ({ box, facing }: Container, distance: number): Point => {
    const [dx, dz] = (
      [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ] as const
    )[facing];
    return {
      x: box.x + dx * (box.width / 2 + distance),
      z: box.z + dz * (box.depth / 2 + distance),
    };
  };

  it('are about 600, each as large as its kind', () => {
    expect(containers.length).toBeGreaterThan(550);
    expect(containers.length).toBeLessThan(700);
    for (const { kind, box, facing } of containers) {
      const { width, depth } = CONTAINER_SIZES[kind];
      expect([box.width, box.depth]).toEqual(facing % 2 === 1 ? [depth, width] : [width, depth]);
    }
  });

  it('stand with their front to free floor, where they can be opened', () => {
    for (const container of containers) {
      const at = front(container, PLAYER_RADIUS + 0.1);
      const free = resolveCircle(at, PLAYER_RADIUS, undefined, floorHeight(at));
      const moved = Math.hypot(free.x - at.x, free.z - at.z);
      const name = `${container.kind} ${container.id} at ${container.box.x}, ${container.box.z}`;
      expect(moved, name).toBeLessThan(0.35);
      const found = use({ ...free, yaw: yawTo(free, container.box) });
      expect(found, name).toEqual({ type: 'search', id: container.id });
    }
  });
});

interface Setting {
  readonly openings?: Map<string, OpeningView>;
  readonly containers?: Map<string, unknown>;
  readonly locks?: Map<string, string>;
  readonly clues?: Map<string, string>;
  readonly items?: readonly ItemKind[];
}

/** What the interact button does for someone with nothing else around. */
function use(at: Point & { readonly yaw: number }, setting: Setting = {}): Interaction | null {
  const { items = [], openings = none, containers = new Map(), locks, clues } = setting;
  return findInteraction(
    {
      ...{ town: 'dalisay', scrapDelivered: 0, scrapRequired: 0, generatorFuel: 0 },
      ...{ players: new Map(), items: new Map(), vehicles: new Map(), openings, containers },
      ...{ roofs: new Map(), ladders: new Map(), ...untouched() },
      locks: locks ?? new Map<string, string>(),
      clues: clues ?? new Map<string, string>(),
    },
    {
      ...at,
      slots: Array.from({ length: MAX_SLOTS }, (_, slot) => ({
        kind: items[slot] ?? ('' as const),
        quantity: items[slot] ? 1 : 0,
        loaded: 0,
      })),
      ...{ backpack: 'smallBackpack', vest: '', clothing: '', activeSlot: 0 },
      ...{ vehicle: '', seat: 0 },
    },
    'me',
  );
}

describe('using a door', () => {
  const door = all.find((other) => isDoor(other) && other.material === 'wood')!;
  const { id, building, passage } = door;
  const [from] = sides(door, 1);
  const at = { ...from, yaw: yawTo(from, passage) };

  it('opens and closes it, and boards it up with what the player has', () => {
    const wood: ItemKind[] = ['wood'];
    expect(use(at)).toEqual({ type: 'door', id, open: false, board: null });
    expect(use(at, { items: wood })).toEqual({ type: 'door', id, open: false, board: 'wood' });
    const boarded = changed(id, { open: true, boards: 180 });
    expect(use(at, { items: wood, openings: boarded })).toMatchObject({ open: true, board: null });
    const plate = use(at, { items: ['steelPlate'], openings: boarded });
    expect(plate).toMatchObject({ type: 'door', board: 'steelPlate' });
    const broken = changed(id, { health: 0 });
    expect(use(at, { items: wood, openings: broken })).toEqual({
      type: 'board',
      id,
      board: 'wood',
    });
  });

  it('is only for whoever looks at it', () => {
    expect(use({ ...at, yaw: at.yaw + 0.6 })?.type).toBe('door');
    expect(use({ ...at, yaw: at.yaw + Math.PI })?.type).not.toBe('door');
  });

  it('does not close on whoever stands in it', () => {
    const inside = { x: passage.x, z: passage.z, yaw: at.yaw };
    expect(use(inside, { openings: changed(id, { open: true }) })).toBeNull();
  });

  it('that is locked takes a key, a crowbar or a code', () => {
    const locks = new Map([[building, 'key']]);
    expect(use(at, { locks })).toEqual({ type: 'unavailable', reason: 'locked', id: building });
    const crowbar = use(at, { locks, items: ['crowbar'] });
    expect(crowbar).toEqual({ type: 'pry', id: building });
    const clues = new Map([[building, 'key']]);
    expect(use(at, { locks, clues, items: ['crowbar'] })?.type).toBe('openLock');
    const pin = new Map([[building, 'pin']]);
    expect(use(at, { locks: pin, items: ['crowbar'] })?.type).toBe('keypad');
    // Someone broke it down.
    expect(use(at, { locks, openings: changed(id, { health: 0 }) })?.type).toBe('unavailable');
  });
});

describe('locks', () => {
  it('with a code are on eight rooms without windows, each with better finds', () => {
    expect(STRONGROOMS).toHaveLength(8);
    for (const id of STRONGROOMS) {
      const { openings } = KNOWN_BUILDINGS.get(id)!;
      expect(openings.every(({ material }) => material === 'steel')).toBe(true);
      const inside = [...CONTAINERS.values()].filter(({ building }) => building === id);
      expect(inside.length, id).toBeGreaterThan(0);
    }
  });

  it('are on every other weapon case', () => {
    expect(LOCKED_CASES.length).toBeGreaterThan(0);
    for (const id of LOCKED_CASES) expect(CONTAINERS.get(id)?.kind).toBe('weaponCase');
  });
});
