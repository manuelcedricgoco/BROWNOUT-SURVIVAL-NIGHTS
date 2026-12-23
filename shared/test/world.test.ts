import { describe, expect, it } from 'vitest';
import {
  BARRICADE_IDS,
  BARRICADES,
  BOOST_FACTOR,
  directionFromAngles,
  displayNameSchema,
  distanceToStructure,
  findInteraction,
  getNight,
  hasLineOfSight,
  inputSchema,
  ITEM_SPAWNS,
  MAX_PLAYERS_PER_ROOM,
  MAX_SLOTS,
  NIGHTS,
  nightSpeedFactor,
  PLAYER_RADIUS,
  PLAYER_SPAWNS,
  PLAZA_LAMPS,
  raycastStructures,
  rayCylinder,
  resolveCircle,
  SPRINT_SPEED,
  stepMovement,
  strayDogCount,
  STREET_LAMPS,
  STRUCTURES,
  TICK_SECONDS,
  TOTAL_NIGHTS,
  WALK_SPEED,
  WORLD_HALF_SIZE,
  ZOMBIE_KINDS,
  ZOMBIE_SPAWNS,
  ZOMBIES,
  type ItemKind,
  type MovementState,
  type Outfit,
  type PlayerStatus,
  type Point,
  type Structure,
  type ZombieKind,
} from '../src/index';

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
  ])('keeps every %s position clear of structures', (_name, points) => {
    for (const point of points) {
      expect(Math.max(Math.abs(point.x), Math.abs(point.z))).toBeLessThan(WORLD_HALF_SIZE);
      for (const structure of STRUCTURES) {
        expect(
          distanceToStructure(point, structure),
          `${JSON.stringify(point)} is too close to ${JSON.stringify(structure)}`,
        ).toBeGreaterThan(0.75);
      }
    }
  });

  it('does not overlap structures or block a barricade', () => {
    const overlaps = (a: Structure, b: Structure): boolean =>
      Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.45 &&
      Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 0.45;
    STRUCTURES.forEach((a, index) => {
      for (const b of STRUCTURES.slice(index + 1)) {
        expect(overlaps(a, b), `${JSON.stringify(a)} overlaps ${JSON.stringify(b)}`).toBe(false);
      }
    });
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
    scrapDelivered: 0,
    scrapRequired: 2,
    generatorFuel: 0,
    players: new Map<string, { x: number; z: number; status: PlayerStatus }>(),
    items: new Map<string, { x: number; z: number; kind: ItemKind }>(),
    barricades: new Map([['front', 0]]),
  };
  const carrying = (at: Point, ...kinds: ItemKind[]): Outfit & Point => ({
    ...at,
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
  const door = { x: 0, z: -11 };

  it('puts teammates first, then the generator, then supplies', () => {
    const players = new Map([['b', { x: 1, z: 4, status: 'downed' as const }]]);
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

  it('explains what is missing', () => {
    expect(findInteraction(state, carrying(generator), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsScrap',
    });
    expect(findInteraction(state, carrying(door), 'a')).toEqual({
      type: 'unavailable',
      reason: 'needsWood',
    });
    expect(findInteraction(state, carrying(door, 'wood'), 'a')).toEqual({
      type: 'barricade',
      id: 'front',
    });
    expect(findInteraction(state, carrying({ x: 40, z: -2 }), 'a')).toBeNull();
  });

  it('says when an item does not fit', () => {
    const items = new Map([['i', { x: 40, z: -2, kind: 'water' as const }]]);
    const full = carrying({ x: 40, z: -2 }, ...Array<ItemKind>(18).fill('knife'));
    expect(findInteraction({ ...state, items }, full, 'a')).toEqual({
      type: 'unavailable',
      reason: 'noRoom',
    });
  });
});

describe('collision', () => {
  const box: Structure = { kind: 'house', x: 10, z: 10, width: 4, depth: 4, height: 3 };

  it('pushes a circle out of a box, even from its centre', () => {
    expect(resolveCircle({ x: 7.9, z: 10 }, PLAYER_RADIUS, [box]).x).toBeCloseTo(7.6);
    const escaped = resolveCircle({ x: 10, z: 10 }, PLAYER_RADIUS, [box]);
    expect(distanceToStructure(escaped, box)).toBeCloseTo(PLAYER_RADIUS);
  });

  it('keeps everyone inside the world', () => {
    const edge = resolveCircle({ x: 500, z: -500 }, PLAYER_RADIUS, []);
    expect(edge).toEqual({
      x: WORLD_HALF_SIZE - PLAYER_RADIUS,
      z: PLAYER_RADIUS - WORLD_HALF_SIZE,
    });
  });

  it('stops rays at structures and lets them pass over low ones', () => {
    const origin = { x: 0, y: 1.65, z: 10 };
    const east = directionFromAngles(Math.PI / 2, 0);
    expect(raycastStructures(origin, east, 60, [box])).toBeCloseTo(8);
    expect(raycastStructures(origin, east, 60, [{ ...box, height: 1 }])).toBe(60);
  });

  it('hits upright cylinders at the right height', () => {
    const origin = { x: 0, y: 1.65, z: 0 };
    const hit = rayCylinder(origin, directionFromAngles(0, 0), { x: 0, z: 5 }, 0.5, 1.8);
    expect(hit?.distance).toBeCloseTo(4.5);
    expect(hit?.height).toBeCloseTo(1.65);
    const behind = rayCylinder(origin, directionFromAngles(Math.PI, 0), { x: 0, z: 5 }, 0.5, 1.8);
    expect(behind).toBeNull();
  });

  it('hits low bodies from above, through their top', () => {
    const origin = { x: 0, y: 1.65, z: 0 };
    const low = { x: 0, z: 1.5 };
    /** Aims at a height on the middle of the body. */
    const shoot = (aim: number, z = low.z) => {
      const length = Math.hypot(aim - origin.y, z);
      const direction = { x: 0, y: (aim - origin.y) / length, z: z / length };
      return rayCylinder(origin, direction, low, 0.6, 0.75);
    };
    const hit = shoot(0.4);
    // Down to the top of the body, not to the side it passed over.
    expect(hit?.distance).toBeCloseTo((0.9 / 1.25) * Math.hypot(1.25, 1.5));
    // Where it goes through the middle, so a shot at the body is no headshot.
    expect(hit?.height).toBeCloseTo(0.4);
    expect(shoot(0.7)).not.toBeNull();
    // Over the back and behind it, and into the ground in front.
    expect(shoot(0.75, 2.2)).toBeNull();
    expect(shoot(0, 0.8)).toBeNull();
  });
});

describe('line of sight', () => {
  it('is blocked by the church and clear across the plaza', () => {
    expect(hasLineOfSight({ x: 0, z: 22 }, { x: 0, z: 50 }, 1.4)).toBe(false);
    expect(hasLineOfSight({ x: -8, z: -5 }, { x: 8, z: -5 }, 1.4)).toBe(true);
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
