import { describe, expect, it } from 'vitest';
import {
  CLIMB,
  FALL,
  fallDamage,
  findLadderSpot,
  groundHeight,
  HEARTS,
  JUMP_STAMINA,
  LADDER,
  LadderState,
  PLAYER_RADIUS,
  ROOFS,
  roofHeight,
  stepMovement,
  STRUCTURES,
  StructureSet,
  surroundings,
  TICK_RATE,
  TICK_SECONDS,
  type Changes,
  type LadderView,
  type MovementState,
  type Roof,
  TOWARDS,
  type Structure,
  type StructureKind,
  type Surroundings,
} from '../src/index.js';
import { untouched } from './untouched';

const standing = (x: number, z: number, y = 0): MovementState => ({
  ...{ x, y, z, velocityY: 0, stamina: 100, exhausted: false },
  ...{ weakened: false, boosted: false, slowed: false, climbing: false, gripping: false },
});
interface Keys {
  readonly forward?: number;
  readonly jump?: boolean;
  readonly yaw?: number;
  readonly sprint?: boolean;
}
function step(state: MovementState, keys: Keys, around: Surroundings): MovementState {
  const { forward = 1, jump = false, yaw = 0, sprint = false } = keys;
  return stepMovement(state, { moveX: 0, moveZ: forward, yaw, sprint, jump }, [], around);
}
/** Goes on for some seconds and returns every state on the way. */
function go(from: MovementState, seconds: number, keys: Keys, around: Surroundings) {
  const states = [from];
  for (let tick = 0; tick < Math.round(seconds * TICK_RATE); tick += 1) {
    states.push(step(states.at(-1)!, keys, around));
  }
  return states;
}
const highest = (states: readonly MovementState[]): number => Math.max(...states.map(({ y }) => y));

/** An empty field with one thing on it, a metre to the north of the player. */
function field(kind: StructureKind, height: number, depth = 0.2): StructureSet {
  const box: Structure = { kind, x: -61, z: -63 + 1.4 + depth / 2, width: 8, depth, height };
  return new StructureSet([box]);
}
const start = standing(-61, -63);

describe('climbing by hand', () => {
  it.each([1.5, 2.6])('gets over a fence of %f m while jump is held', (height) => {
    const around = field('fence', height);
    const states = go(start, 2.5, { jump: true }, around);
    const over = states.findIndex(({ z }) => z > start.z + 2.2);
    expect(over).toBeGreaterThan(0);
    // No jump from the top, although the button is still down.
    expect(highest(states)).toBeCloseTo(height, 5);
    const climbing = states.filter((state) => state.climbing).length / TICK_RATE;
    expect(climbing).toBeCloseTo((height - 1) / CLIMB.speed, 0);
    expect(states.at(-1)).toMatchObject({ y: 0, climbing: false });
  });

  it('is no more than a jump after a tap', () => {
    const around = field('fence', 1.5);
    let state = go(start, 0.4, {}, around).at(-1)!;
    state = go(state, 0.1, { jump: true }, around).at(-1)!;
    const states = go(state, 1.5, {}, around);
    expect(highest(states)).toBeLessThan(1.25);
    expect(states.some(({ climbing }) => climbing)).toBe(false);
    expect(states.at(-1)!.z).toBeLessThan(-61.9);
  });

  it('jumps again once the button was let go', () => {
    const around = field('fence', 1.5);
    const over = go(start, 2.5, { jump: true }, around).at(-1)!;
    expect(over).toMatchObject({ y: 0, gripping: true });
    const free = step(over, {}, around);
    expect(step(free, { jump: true }, around).y).toBeGreaterThan(0);
  });

  it('takes stamina, and the exhausted slip', () => {
    const around = field('fence', 2.6);
    const top = go(start, 2.5, { jump: true }, around).find(({ y }) => y > 2.59)!;
    const spent = 100 - top.stamina;
    expect(spent).toBeGreaterThan(JUMP_STAMINA + 1.5 * CLIMB.staminaPerMetre - 6);
    const tired = go({ ...start, stamina: 20 }, 3, { jump: true }, around);
    expect(tired.at(-1)!.z).toBeLessThan(-61.9);
    expect(tired.some(({ exhausted }) => exhausted)).toBe(true);
  });

  it.each([
    ['planWall', 2.4],
    ['shelf', 2.3],
    ['rock', 2.5],
    ['fence', 2.8],
    ['sea', 2],
  ] as const)('does not get up a %s of %f m', (kind, height) => {
    const states = go(start, 3, { jump: true }, field(kind, height));
    expect(states.at(-1)!.z).toBeLessThan(-61.9);
  });

  it('gets from a car onto a truck, but not onto it from the ground', () => {
    const truck: Structure = { kind: 'truck', x: -61, z: -57.9, width: 6, depth: 2, height: 2.9 };
    const car: Structure = { kind: 'car', x: -61, z: -60, width: 6, depth: 2, height: 1.5 };
    const alone = go(standing(-61, -60), 4, { jump: true }, new StructureSet([truck]));
    expect(highest(alone)).toBeLessThan(1.25);
    const both = go(start, 4, { jump: true }, new StructureSet([car, truck]));
    expect(highest(both)).toBeGreaterThan(2.89);
  });
});

describe('sheer cliffs and water', () => {
  it.each(['sea', 'water', 'mountain', 'bulwark'] as const)('stop someone above the %s', (kind) => {
    const around = field(kind, 3, 10);
    expect(go({ ...start, y: 6 }, 2, {}, around).at(-1)!.z).toBeLessThan(-61.9);
  });
});

const none = (): Changes & { roofs: Map<string, number>; ladders: Map<string, LadderView> } => ({
  ...untouched(),
  openings: new Map(),
  roofs: new Map(),
  ladders: new Map(),
});
const roofs = [...ROOFS.values()];
const oneOf = (kind: Roof['shape']['kind']): Roof =>
  roofs.find(({ shape }) => shape.kind === kind)!;
const YAW = { north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 };

describe('roofs', () => {
  it('that a ladder reaches are two hundred and one, with the three stores as one', () => {
    expect(ROOFS.size).toBe(201);
    expect(Math.min(...roofs.map(({ base }) => base))).toBe(3.2);
  });

  it.each(['flat', 'gable', 'hip'] as const)('carry whoever walks over a %s one', (kind) => {
    const roof = oneOf(kind);
    const { area } = roof;
    const around = surroundings(none());
    const from = standing(area.x, area.z - area.depth / 2 + 0.2, roof.base);
    const seconds = (area.depth - 0.6) / 3.4;
    const states = go(from, seconds, {}, around);
    for (const state of states.slice(1)) {
      expect(state.y).toBeCloseTo(roofHeight(roof, state), 5);
      expect(state.velocityY).toBe(0);
    }
    expect(highest(states)).toBeGreaterThan(roof.base + roof.shape.rise - 0.25);
    // And off the other edge.
    expect(go(states.at(-1)!, 2, {}, around).at(-1)!.y).toBe(0);
  });

  it('are gone once they have fallen, and nobody is left on a wall', () => {
    for (const roof of roofs.slice(0, 40)) {
      const state = none();
      const around = surroundings(state);
      const { x, z, width, depth } = roof.area;
      for (const [dx, dz] of [
        [0, 0],
        [0.5, 0],
        [-0.49, 0.3],
        [0.2, 0.49],
        [0.5, 0.5],
      ] as const) {
        const at = standing(x + dx * width, z + dz * depth, 0);
        at.y = roofHeight(roof, at);
        state.roofs.delete(roof.id);
        expect(go(at, 0.5, { forward: 0 }, around).at(-1)!.y).toBeCloseTo(at.y, 5);
        state.roofs.set(roof.id, 0);
        const end = go(at, 1.5, { forward: 0 }, around).at(-1)!;
        // On the floor, or on a table there.
        expect(end.y, `${roof.id} ${dx} ${dz} ${end.x} ${end.z}`).toBeLessThan(2.5);
        expect(end.velocityY).toBe(0);
      }
    }
  });

  it('are ceilings for whoever jumps under them', () => {
    const { safehouse } = HEARTS.dalisay;
    const around = surroundings(none());
    const inside = standing(safehouse.x, safehouse.z);
    expect(highest(go(inside, 1, { forward: 0, jump: true }, around))).toBeLessThan(1.46);
    expect(groundHeight(inside, PLAYER_RADIUS, 1, around)).toBe(0);
  });
});

/** Every place for a ladder at the four sides of a roof. */
function spotsOf(roof: Roof, around: Surroundings): LadderView[] {
  const { x, z, width, depth } = roof.area;
  const sides = [
    { yaw: YAW.north, dx: 0, dz: -1 },
    { yaw: YAW.east, dx: -1, dz: 0 },
    { yaw: YAW.south, dx: 0, dz: 1 },
    { yaw: YAW.west, dx: 1, dz: 0 },
  ];
  const spots: LadderView[] = [];
  for (const { yaw, dx, dz } of sides) {
    for (let along = -0.45; along <= 0.45; along += 0.05) {
      const at = {
        x: x + dx * (width / 2 + 0.9) + (dx === 0 ? along * width : 0),
        z: z + dz * (depth / 2 + 0.9) + (dz === 0 ? along * depth : 0),
      };
      const spot = findLadderSpot({ ...at, yaw }, around);
      if (spot && spot !== 'tooHigh') spots.push(spot);
    }
  }
  return spots;
}

describe('ladders', () => {
  it('find a place at every one of those roofs', () => {
    const around = surroundings(none());
    for (const roof of roofs) {
      expect(spotsOf(roof, around).length, roof.id).toBeGreaterThan(0);
    }
  });

  it.each(['flat', 'gable', 'hip'] as const)('lead onto a %s roof and down again', (kind) => {
    const roof = oneOf(kind);
    const state = none();
    const around = surroundings(state);
    for (const spot of spotsOf(roof, around).filter((_, index) => index % 4 === 0)) {
      state.ladders.set('one', spot);
      const yaw = [YAW.north, YAW.east, YAW.south, YAW.west][spot.side]!;
      const back = { x: spot.x - Math.sin(yaw) * 0.7, z: spot.z - Math.cos(yaw) * 0.7 };
      const up = go(standing(back.x, back.z), spot.height / LADDER.speed + 1.2, { yaw }, around);
      const top = up.at(-1)!;
      expect(top.climbing).toBe(false);
      expect(top.y).toBeGreaterThanOrEqual(spot.height - 0.01);
      // Halfway one can wait...
      const half = up.find(({ y }) => y > spot.height / 2)!;
      expect(go(half, 1, { forward: 0 }, around).at(-1)).toMatchObject({
        y: half.y,
        climbing: true,
      });
      // ...let go...
      expect(go(half, 1.2, { forward: 0, jump: true }, around).slice(0, 8).at(-1)!.y).toBeLessThan(
        half.y,
      );
      // ...or come back down.
      const edge = up.find(({ climbing, y }) => !climbing && y > 1)!;
      const down = go(edge, spot.height / LADDER.speed + 1.5, { yaw: yaw + Math.PI }, around);
      expect(
        down.some(({ climbing }) => climbing),
        'takes hold',
      ).toBe(true);
      expect(Math.min(...down.map(({ velocityY }) => velocityY))).toBeGreaterThan(-3);
      expect(down.at(-1)!.y).toBe(0);
    }
  });

  it('never pull back whoever steps off, however they look and also when they limp', () => {
    for (const roof of [oneOf('gable'), oneOf('hip'), oneOf('flat')]) {
      const state = none();
      const around = surroundings(state);
      for (const spot of spotsOf(roof, around).filter((_, index) => index % 5 === 0)) {
        state.ladders.set('one', spot);
        const [dx, dz] = TOWARDS[spot.side]!;
        const from = { ...standing(spot.x, spot.z, spot.height - 0.3), climbing: true };
        for (const aside of [-0.6, -0.02, 0.02, 0.6]) {
          for (const slowed of [false, true]) {
            const yaw = Math.atan2(dx, dz) + aside;
            const way = go({ ...from, slowed }, 1, { yaw }, around);
            const ahead = way.map(({ x, z }) => x * dx + z * dz);
            const name = `${roof.id} ${aside} ${slowed}`;
            expect(
              ahead.every((at, index) => index === 0 || at >= ahead[index - 1]! - 1e-6),
              name,
            ).toBe(true);
            expect(ahead.at(-1)! - ahead[0]!, name).toBeGreaterThan(1);
          }
        }
      }
    }
  });

  it('do not stand in front of doors, beside each other, or at walls that are too high', () => {
    const state = none();
    const around = surroundings(state);
    const [spot] = spotsOf(oneOf('gable'), around);
    state.ladders.set('one', new LadderState(spot));
    const [dx, dz] = (
      [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ] as const
    )[spot!.side];
    const at = { x: spot!.x - dx * 0.5, z: spot!.z - dz * 0.5, yaw: Math.atan2(dx, dz) };
    expect(findLadderSpot(at, around)).toBeNull();
    const { safehouse } = HEARTS.dalisay;
    const door = { x: 0, z: safehouse.z + safehouse.depth / 2 + 1, yaw: YAW.south };
    expect(findLadderSpot(door, around)).toBeNull();
    expect(findLadderSpot({ ...door, x: -3.5 }, around)).toMatchObject({
      roof: 'dalisay',
      side: 2,
    });
    // The gable of the safehouse is too high in the middle.
    const gable = { x: safehouse.x + 6.2 + 0.9, z: safehouse.z, yaw: YAW.west };
    expect(findLadderSpot(gable, around)).toBe('tooHigh');
  });
});

describe('falling', () => {
  it('hurts from more than 2.7 m', () => {
    expect([1, FALL.harmless].map(fallDamage)).toEqual([0, 0]);
    expect([3.6, 4, 4.5].map((height) => Math.round(fallDamage(height)))).toEqual([13, 19, 27]);
  });
});

it('nothing on the island but roofs is out of reach of the dead', () => {
  // Whatever can be stood on counts as reached from anything next to it that hands get up from.
  const things = STRUCTURES.filter(({ kind, walkOver, base = 0 }) => {
    const never: readonly StructureKind[] = ['sea', 'water', 'mountain', 'bulwark', 'tree'];
    return !walkOver && base >= 0 && !never.includes(kind) && !/Wall$/.test(kind);
  });
  const set = new StructureSet(things);
  const reached = new Map<Structure, number>();
  const climbs = (box: Structure, from: number): boolean => {
    const states = go(
      { ...standing(box.x, box.z - box.depth / 2 - 0.5), y: from, stamina: 100 },
      0.05,
      { jump: true },
      new StructureSet([box]),
    );
    return states.length > 0 && box.height - from <= 1.06;
  };
  const byHand = (box: Structure, from: number): boolean =>
    climbs(box, from) ||
    (box.height - from <= CLIMB.reach &&
      highest(
        go(
          standing(box.x, box.z - box.depth / 2 - 0.5),
          3,
          { jump: true },
          new StructureSet([{ ...box, height: Math.min(box.height, CLIMB.reach) }]),
        ),
      ) >
        Math.min(box.height, CLIMB.reach) - 0.01);
  for (const box of things) if (box.height <= CLIMB.reach && byHand(box, 0)) reached.set(box, 0);
  for (let round = 0; round < 4; round += 1) {
    for (const [from] of [...reached]) {
      for (const box of set.at(from.x, from.z)) {
        const gapX = Math.abs(box.x - from.x) - (box.width + from.width) / 2;
        const gapZ = Math.abs(box.z - from.z) - (box.depth + from.depth) / 2;
        if (reached.has(box) || Math.max(gapX, gapZ) > 3) continue;
        if (byHand(box, from.height)) reached.set(box, 0);
      }
    }
  }
  const tooHigh = [...reached.keys()].filter(({ height }) => height > 3);
  expect(tooHigh.map(({ kind, x, z, height }) => ({ kind, x, z, height }))).toEqual([]);
  expect(TICK_SECONDS).toBe(1 / TICK_RATE);
});
