import { describe, expect, it } from 'vitest';
import {
  BARRICADE_IDS,
  BARRICADES,
  BOOST_FACTOR,
  displayNameSchema,
  distanceToStructure,
  findInteraction,
  floorHeight,
  getNight,
  inputSchema,
  ITEM_SPAWNS,
  MAX_PLAYERS_PER_ROOM,
  MAX_SLOTS,
  NIGHTS,
  nightSpeedFactor,
  PLACES,
  PLAYER_RADIUS,
  PLAYER_SPAWNS,
  PLAZA_LAMPS,
  refuelProblem,
  residentCount,
  resolveCircle,
  SPRINT_SPEED,
  stepMovement,
  strayDogCount,
  STREET_LAMPS,
  STRUCTURES,
  TICK_SECONDS,
  TOTAL_NIGHTS,
  VEHICLES,
  WALK_SPEED,
  WATER_POINTS,
  limitToWorld,
  TOWN,
  ZOMBIE_KINDS,
  ZOMBIE_SPAWNS,
  ZOMBIES,
  type GamePhase,
  type ItemKind,
  type Looking,
  type LadderView,
  type OpeningView,
  type MovementState,
  type Outfit,
  type PlayerStatus,
  type Point,
  type Rider,
  type Structure,
  type VehicleKind,
  type VehicleView,
  type ZombieKind,
} from '../src/index';
import { untouched } from './untouched';

const idle = { moveX: 0, moveZ: 0, yaw: 0, sprint: false, jump: false };
const start: MovementState = {
  x: 0,
  y: 0,
  z: -4,
  velocityY: 0,
  stamina: 100,
  exhausted: false,
  weakened: false,
  boosted: false,
  slowed: false,
  climbing: false,
  gripping: false,
};

describe('world data', () => {
  it('has a spawn point for every player', () => {
    expect(PLAYER_SPAWNS).toHaveLength(MAX_PLAYERS_PER_ROOM);
  });

  it.each([
    ['player', PLAYER_SPAWNS],
    ['zombie', ZOMBIE_SPAWNS],
    ['item', ITEM_SPAWNS],
    ['lamp', [...PLAZA_LAMPS, ...STREET_LAMPS]],
  ])('keeps every %s position clear of structures', (name, points) => {
    const wrong: string[] = [];
    for (const point of points) {
      const { x, z } = limitToWorld(point, 2);
      if (x !== point.x || z !== point.z) wrong.push(`${JSON.stringify(point)} is off the map`);
      for (const structure of TOWN.at(point.x, point.z)) {
        // What is on the other level, above or below, is not in the way.
        const floor = floorHeight(point);
        if (structure.walkOver || (structure.base ?? 0) > floor) continue;
        // Shelves and beds may be close, but there has to be room to stand.
        if (distanceToStructure(point, structure) > (name === 'item' ? 0.5 : 0.75)) continue;
        wrong.push(`${JSON.stringify(point)} is too close to ${JSON.stringify(structure)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('does not overlap structures or block a barricade', () => {
    const overlaps = (a: Structure, b: Structure): boolean =>
      Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.45 &&
      Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 0.45 &&
      Math.max(a.base ?? 0, b.base ?? 0) < Math.min(a.height, b.height);
    // From west to east, so each is compared only with those that begin before it ends.
    const sorted = [...STRUCTURES].sort((a, b) => a.x - a.width / 2 - (b.x - b.width / 2));
    const wrong: string[] = [];
    sorted.forEach((a, index) => {
      for (let next = index + 1; next < sorted.length; next += 1) {
        const b = sorted[next]!;
        if (b.x - b.width / 2 >= a.x + a.width / 2) break;
        if (overlaps(a, b)) wrong.push(`${JSON.stringify(a)} overlaps ${JSON.stringify(b)}`);
      }
    });
    expect(wrong).toEqual([]);
    for (const id of BARRICADE_IDS) {
      const { x, z } = BARRICADES[id];
      expect(resolveCircle({ x, z }, 0.7)).toEqual({ x, z });
    }
  });
});

describe('nights', () => {
  it('defines seven nights that keep getting harder', () => {
    expect(NIGHTS).toHaveLength(TOTAL_NIGHTS);
    NIGHTS.forEach((night, index) => {
      expect(night.night).toBe(index + 1);
      const total = Object.values(night.weights).reduce((sum, weight) => sum + weight, 0);
      expect(total).toBeCloseTo(1);
      const previous = NIGHTS[index - 1];
      if (!previous) return;
      expect(night.spawnTotal).toBeGreaterThan(previous.spawnTotal);
      expect(night.maxAlive).toBeGreaterThan(previous.maxAlive);
      expect(night.durationSeconds).toBeGreaterThan(previous.durationSeconds);
      expect(night.healthMultiplier).toBeGreaterThanOrEqual(previous.healthMultiplier);
    });
  });

  it('rejects nights outside the campaign', () => {
    expect(() => getNight(0)).toThrow(RangeError);
    expect(() => getNight(8)).toThrow(RangeError);
  });
});

describe('zombie kinds', () => {
  it('fit through the safehouse openings', () => {
    for (const kind of ZOMBIE_KINDS) expect(ZOMBIES[kind].radius, kind).toBeLessThanOrEqual(0.7);
  });

  it('never outrun a sprinting player on the last night, unless they charge', () => {
    for (const kind of ZOMBIE_KINDS) {
      expect(ZOMBIES[kind].speed * nightSpeedFactor(TOTAL_NIGHTS), kind).toBeLessThan(SPRINT_SPEED);
    }
  });

  it('appear from the night the design says', () => {
    const first = (kind: ZombieKind) => NIGHTS.find(({ weights }) => weights[kind] > 0)?.night;
    expect((['dog', 'mushroom', 'root', 'carabao'] as const).map(first)).toEqual([2, 3, 4, 5]);
    expect(first('mutation')).toBeUndefined();
    expect(NIGHTS.filter(({ mutation }) => mutation).map(({ night }) => night)).toEqual([6, 7]);
  });

  it('leave time to step out of the way of a charge', () => {
    const chargers = ZOMBIE_KINDS.filter((kind) => ZOMBIES[kind].charge);
    expect(chargers).toEqual(['carabao', 'mutation']);
    for (const kind of chargers) {
      const { charge, radius } = ZOMBIES[kind];
      const steps = ((charge?.from ?? 0) / (charge?.speed ?? 1)) * WALK_SPEED;
      expect(steps, kind).toBeGreaterThan(radius + PLAYER_RADIUS);
    }
  });

  it('wait inside places in larger numbers later on and for larger teams', () => {
    const counts = [1, 3, 6].map((night) => residentCount(PLACES.hospital, night, 1));
    expect(counts).toEqual([2, 3, 4]);
    expect(residentCount(PLACES.bunker, 7, 8)).toBe(8);
  });

  it('include a dog among every four strays from day 2', () => {
    expect([strayDogCount(1, 8), strayDogCount(2, 3), strayDogCount(2, 5)]).toEqual([0, 0, 1]);
    expect(strayDogCount(7, 13)).toBe(3);
  });
});

describe('movement', () => {
  it('is slowed by roots, also when sprinting after an energy drink', () => {
    const slowed = { ...start, slowed: true };
    const walked = stepMovement(slowed, { ...idle, moveZ: 1 });
    expect(walked.z - start.z).toBeCloseTo(WALK_SPEED * 0.55 * TICK_SECONDS);
    const both = stepMovement({ ...slowed, boosted: true }, { ...idle, moveZ: 1, sprint: true });
    expect(both.z - start.z).toBeCloseTo(SPRINT_SPEED * 0.55 * 1.25 * TICK_SECONDS);
    expect(both.slowed).toBe(true);
  });

  it('is a quarter faster after an energy drink, walking and sprinting', () => {
    const boosted = { ...start, boosted: true };
    const walked = stepMovement(boosted, { ...idle, moveZ: 1 });
    expect(walked.z - start.z).toBeCloseTo(WALK_SPEED * 1.25 * TICK_SECONDS);
    expect(walked.boosted).toBe(true);
    const sprinted = stepMovement(boosted, { ...idle, moveZ: 1, sprint: true });
    expect(sprinted.z - start.z).toBeCloseTo(SPRINT_SPEED * BOOST_FACTOR * TICK_SECONDS);
  });

  it('walks in the direction the player faces', () => {
    const north = stepMovement(start, { ...idle, moveZ: 1 });
    expect(north.z - start.z).toBeCloseTo(WALK_SPEED * TICK_SECONDS);
    const east = stepMovement(start, { ...idle, moveZ: 1, yaw: Math.PI / 2 });
    expect(east.x - start.x).toBeCloseTo(WALK_SPEED * TICK_SECONDS);
    const strafe = stepMovement(start, { ...idle, moveX: 1 });
    expect(strafe.x - start.x).toBeCloseTo(WALK_SPEED * TICK_SECONDS);
  });

  it('is not faster diagonally', () => {
    const next = stepMovement(start, { ...idle, moveX: 1, moveZ: 1 });
    expect(Math.hypot(next.x - start.x, next.z - start.z)).toBeCloseTo(WALK_SPEED * TICK_SECONDS);
  });

  it('stops sprinting when exhausted until stamina recovers', () => {
    const sprint = { ...idle, moveZ: 1, yaw: Math.PI, sprint: true };
    let state: MovementState = { ...start, z: -10, stamina: 1 };
    state = stepMovement(state, sprint);
    expect(state.exhausted).toBe(true);
    const next = stepMovement(state, sprint);
    expect(Math.abs(next.z - state.z)).toBeCloseTo(WALK_SPEED * TICK_SECONDS);

    const rested = stepMovement({ ...state, stamina: 26, exhausted: true }, idle);
    expect(rested.exhausted).toBe(false);
    const again = stepMovement(rested, sprint);
    expect(Math.abs(again.z - rested.z)).toBeCloseTo(SPRINT_SPEED * TICK_SECONDS);
  });
});

describe('jumping', () => {
  const jump = { ...idle, jump: true };

  function leap(from: MovementState, input: typeof idle): MovementState[] {
    const path = [stepMovement(from, input)];
    while (path.length < 40) {
      const last = path.at(-1);
      if (last) path.push(stepMovement(last, { ...input, jump: false }));
    }
    return path;
  }

  it('rises about a metre, lands again and costs stamina', () => {
    const path = leap(start, jump);
    const peak = Math.max(...path.map((state) => state.y));
    expect(peak).toBeGreaterThan(0.9);
    expect(peak).toBeLessThan(1.3);
    expect(path.at(-1)).toMatchObject({ y: 0, velocityY: 0 });
    expect(path[0]?.stamina).toBeLessThan(start.stamina);
  });

  it('cannot jump again in the air or when exhausted', () => {
    const first = stepMovement(start, jump);
    const second = stepMovement(first, jump);
    expect(second.velocityY).toBeLessThan(first.velocityY);
    expect(stepMovement({ ...start, exhausted: true, stamina: 5 }, jump).y).toBe(0);
  });

  it('climbs onto a crate but not onto a car', () => {
    const crate = STRUCTURES.find((structure) => structure.kind === 'crate');
    if (!crate) throw new Error('no crate');
    const before = { ...start, x: crate.x - 1.4, z: crate.z };
    const east = { ...jump, moveZ: 1, yaw: Math.PI / 2 };
    const path = leap(before, east);
    expect(path.some((state) => state.y === crate.height && state.velocityY === 0)).toBe(true);

    const car = STRUCTURES.find((structure) => structure.kind === 'car');
    if (!car) throw new Error('no car');
    const beside = { ...start, x: car.x - car.width / 2 - 0.6, z: car.z };
    for (const state of leap(beside, east)) {
      expect(state.x).toBeLessThanOrEqual(car.x - car.width / 2 - PLAYER_RADIUS + 1e-6);
    }
  });
});

describe('findInteraction', () => {
  const state = {
    town: 'dalisay' as const,
    scrapDelivered: 0,
    scrapRequired: 2,
    generatorFuel: 0,
    players: new Map<string, Point & Rider & { status: PlayerStatus }>(),
    items: new Map<string, { x: number; z: number; kind: ItemKind }>(),
    ...untouched(),
    openings: new Map<string, OpeningView>(),
    roofs: new Map<string, number>(),
    ladders: new Map<string, LadderView>(),
    containers: new Map<string, unknown>(),
    locks: new Map<string, string>(),
    clues: new Map<string, string>(),
    vehicles: new Map<VehicleKind, VehicleView>(),
  };
  /** Looks north, unless told otherwise. */
  const carrying = (
    at: Point & { readonly yaw?: number },
    ...kinds: ItemKind[]
  ): Outfit & Looking & Rider => ({
    yaw: 0,
    ...at,
    vehicle: '',
    seat: 0,
    slots: Array.from({ length: MAX_SLOTS }, (_, slot) => {
      const kind = kinds[slot];
      return kind ? { kind, quantity: 1, loaded: 0 } : { kind: '', quantity: 0, loaded: 0 };
    }),
    backpack: 'smallBackpack',
    vest: '',
    clothing: '',
    activeSlot: 0,
  });
  const generator = { x: 0, z: 4 };
  /** In front of the broken wall of the safehouse, and looking at it. */
  const hole = { x: -7, z: -17, yaw: Math.PI / 2 };

  it('puts teammates first, then the generator, then supplies', () => {
    const players = new Map([['b', { ...carrying({ x: 1, z: 4 }), status: 'downed' as const }]]);
    const items = new Map([['i', { x: 0, z: 3.5, kind: 'sardines' as const }]]);
    const supplier = carrying(generator, 'scrap', 'fuel');
    const everything = { ...state, players, items };
    expect(findInteraction(everything, supplier, 'a')).toEqual({ type: 'revive', id: 'b' });
    expect(findInteraction({ ...state, items }, supplier, 'a')).toEqual({ type: 'repair' });
    const repaired = { ...state, items, scrapDelivered: 2 };
    expect(findInteraction(repaired, supplier, 'a')).toEqual({ type: 'refuel' });
    expect(findInteraction({ ...state, items }, carrying(generator), 'a')).toEqual({
      type: 'pickUp',
      id: 'i',
    });
  });

  it('does not reach through walls, but over a counter', () => {
    // On both sides of the safehouse's east wall.
    const [inside, outside] = [
      { x: 5.2, z: -13.4 },
      { x: 6.8, z: -13.4 },
    ];
    const items = new Map([['i', { ...outside, kind: 'sardines' as const }]]);
    const players = new Map([['b', { ...carrying(outside), status: 'downed' as const }]]);
    expect(findInteraction({ ...state, items, players }, carrying(inside), 'a')).toBeNull();
    const beside = carrying({ x: 6.8, z: -14.9 });
    expect(findInteraction({ ...state, items }, beside, 'a')).toEqual({ type: 'pickUp', id: 'i' });
    expect(findInteraction({ ...state, players }, beside, 'a')).toEqual({
      type: 'revive',
      id: 'b',
    });
    // The crate on the plaza is only 0.8 metres high.
    const behind = new Map([['i', { x: -4, z: 10.4, kind: 'sardines' as const }]]);
    const front = carrying({ x: -4, z: 8.6 });
    expect(findInteraction({ ...state, items: behind }, front, 'a')).toEqual({
      type: 'pickUp',
      id: 'i',
    });
  });

  /** On the road, away from everything. */
  const EMPTY = { x: 0, z: 14 };

  it('explains what is missing', () => {
    expect(findInteraction(state, carrying(generator), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsScrap',
    });
    expect(findInteraction(state, carrying(hole), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsWood',
    });
    expect(findInteraction(state, carrying(hole, 'wood'), 'a')).toEqual({
      type: 'board',
      id: 'dalisay.side',
      board: 'wood',
    });
    expect(findInteraction(state, carrying(EMPTY), 'a')).toBeNull();
  });

  const FOUNTAIN = { x: -8.5, z: -2.6 };

  it('refills bottles at every water source, but only with an empty one', () => {
    for (const source of WATER_POINTS) {
      const { x, z, width, depth, kind } = source;
      const around = [
        { x: x - width / 2 - 0.6, z },
        { x: x + width / 2 + 0.6, z },
        { x, z: z - depth / 2 - 0.6 },
        { x, z: z + depth / 2 + 0.6 },
      ];
      const found = around.map((at) => findInteraction(state, carrying(at, 'emptyBottle'), 'a'));
      expect(found, kind).toContainEqual({ type: 'refill' });
    }
    expect(findInteraction(state, carrying(FOUNTAIN), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsBottle',
    });
    expect(findInteraction(state, carrying(FOUNTAIN, 'water'), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsBottle',
    });
  });

  it('refills after picking up, and does not speak of bottles when something else is wrong', () => {
    const items = new Map([['i', { ...FOUNTAIN, kind: 'sardines' as const }]]);
    const thirsty = carrying(FOUNTAIN, 'emptyBottle');
    expect(findInteraction({ ...state, items }, thirsty, 'a')).toEqual({ type: 'pickUp', id: 'i' });
    const full = carrying(FOUNTAIN, ...Array<ItemKind>(18).fill('knife'));
    expect(findInteraction({ ...state, items }, full, 'a')).toEqual({
      type: 'unavailable',
      reason: 'noRoom',
    });
  });

  it('does not refill through a wall', () => {
    // On the classroom's side of the wall that the faucet of the school hangs on.
    const classroom = carrying({ x: 33.2, z: -29.8 }, 'emptyBottle');
    expect(findInteraction(state, classroom, 'a')).toBeNull();
    const hallway = carrying({ x: 33.2, z: -27.8 }, 'emptyBottle');
    expect(findInteraction(state, hallway, 'a')).toEqual({ type: 'refill' });
  });

  it('says when an item does not fit', () => {
    const items = new Map([['i', { ...EMPTY, kind: 'water' as const }]]);
    const full = carrying(EMPTY, ...Array<ItemKind>(18).fill('knife'));
    expect(findInteraction({ ...state, items }, full, 'a')).toEqual({
      type: 'unavailable',
      reason: 'noRoom',
    });
  });
});

describe('using a vehicle', () => {
  const car: VehicleView = {
    kind: 'policeCar',
    x: -20,
    z: 60,
    yaw: Math.PI / 2,
    speed: 0,
    health: 400,
    fuel: 45,
    locked: false,
  };
  const at = (x: number, z: number, more: Partial<Outfit & Rider> = {}) => ({
    x,
    z,
    slots: [{ kind: 'scrap' as const, quantity: 1, loaded: 0 }],
    backpack: 'smallBackpack' as const,
    vest: '' as const,
    clothing: '' as const,
    activeSlot: 0,
    vehicle: '' as const,
    seat: 0,
    yaw: 0,
    ...more,
  });
  const state = (vehicle: VehicleView, riders = 0) => ({
    town: 'dalisay' as const,
    scrapDelivered: 0,
    scrapRequired: 0,
    generatorFuel: 0,
    items: new Map<string, { x: number; z: number; kind: ItemKind }>(),
    ...untouched(),
    openings: new Map<string, OpeningView>(),
    roofs: new Map<string, number>(),
    ladders: new Map<string, LadderView>(),
    containers: new Map<string, unknown>(),
    locks: new Map<string, string>(),
    clues: new Map<string, string>(),
    vehicles: new Map([[vehicle.kind, vehicle]]),
    players: new Map(
      Array.from({ length: riders }, (_, seat) => [
        `r${seat}`,
        { x: 0, z: 0, status: 'alive' as const, vehicle: vehicle.kind, seat },
      ]),
    ),
  });
  // It faces east.
  const [front, side, back] = [at(-17.2, 60), at(-20, 58.4), at(-22.8, 60)];
  const empty = { slots: [] };

  it('depends on which end one stands at', () => {
    const id = 'policeCar';
    expect(findInteraction(state(car), front, 'a')).toEqual({ type: 'mend', id });
    expect(findInteraction(state(car), { ...front, ...empty }, 'a')).toEqual({ type: 'enter', id });
    expect(findInteraction(state({ ...car, health: 500 }), front, 'a')).toEqual({
      type: 'enter',
      id,
    });
    expect(findInteraction(state(car), side, 'a')).toEqual({ type: 'enter', id });
    expect(findInteraction(state(car), back, 'a')).toEqual({ type: 'trunk', id });
    expect(findInteraction(state(car), at(-20, 56), 'a')).toBeNull();
  });

  it('needs its key, a free seat and more than a wreck', () => {
    const id = 'policeCar';
    const locked = state({ ...car, locked: true });
    for (const place of [front, side, back]) {
      expect(findInteraction(locked, place, 'a')).toEqual({
        type: 'unavailable',
        reason: 'needsKey',
        id,
      });
    }
    const key = { slots: [{ kind: 'policeKey' as const, quantity: 1, loaded: 0 }] };
    expect(findInteraction(locked, { ...side, ...key }, 'a')).toEqual({ type: 'unlock', id });
    expect(findInteraction(state(car, 3), side, 'a')?.type).toBe('enter');
    expect(findInteraction(state(car, 4), side, 'a')).toMatchObject({ reason: 'noSeat', id });
    const wreck = state({ ...car, health: 0 });
    expect(findInteraction(wreck, side, 'a')).toEqual({ type: 'mend', id });
    expect(findInteraction(wreck, { ...side, ...empty }, 'a')).toMatchObject({
      reason: 'wrecked',
      id,
    });
    expect(findInteraction(wreck, back, 'a')).toEqual({ type: 'trunk', id });
  });

  it('lets riders only get out, and not too fast', () => {
    const rider = at(-20, 60, { vehicle: 'policeCar', seat: 1 });
    expect(findInteraction(state(car), rider, 'a')).toEqual({ type: 'exit' });
    for (const speed of [3.1, -3.1]) {
      expect(findInteraction(state({ ...car, speed }), rider, 'a')).toEqual({
        type: 'unavailable',
        reason: 'tooFast',
      });
    }
  });
});

describe('validation', () => {
  const input = { ...idle, seq: 1, pitch: 0, interact: false };

  it('accepts ordinary input and rejects cheating or broken values', () => {
    expect(inputSchema.safeParse(input).success).toBe(true);
    for (const bad of [
      { ...input, moveX: 5 },
      { ...input, moveZ: Number.NaN },
      { ...input, yaw: Number.POSITIVE_INFINITY },
      { ...input, seq: -1 },
      { ...input, sprint: 'yes' },
      null,
    ]) {
      expect(inputSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('trims display names and rejects markup and bad lengths', () => {
    expect(displayNameSchema.parse('  Juan_Cruz 7 ')).toBe('Juan_Cruz 7');
    for (const bad of ['ab', 'x'.repeat(21), '<b>hi</b>', '   ']) {
      expect(displayNameSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('pouring fuel into a tank', () => {
  const can = [{ kind: 'fuel' as const, quantity: 1, loaded: 0 }];
  function problem(
    { phase = 'day' as GamePhase, speed = 0, fuel = 10, trunk = [] as [string, number][] },
    slots: Outfit['slots'] = can,
  ) {
    const tricycle = {
      ...VEHICLES.tricycle.parked,
      kind: 'tricycle' as const,
      health: 250,
      fuel,
      speed,
    };
    const vehicles = new Map([['tricycle', { ...tricycle, locked: false, trunk: new Map(trunk) }]]);
    return refuelProblem({ phase, vehicles }, { slots, vehicle: 'tricycle', seat: 0 });
  }

  it('works standing, with a can in the bag or in the trunk', () => {
    expect(problem({})).toBeNull();
    expect(problem({}, [])).toBe('noFuel');
    expect(problem({ trunk: [['fuel', 1]] }, [])).toBeNull();
    expect(problem({ speed: 2 })).toBe('moving');
    expect(problem({ fuel: 86 })).toBe('full');
  });

  it('never works in the dark', () => {
    expect(problem({ phase: 'night' })).toBe('dark');
    expect(problem({ phase: 'dusk' })).toBeNull();
    expect(problem({ phase: 'dawn' })).toBeNull();
  });
});
