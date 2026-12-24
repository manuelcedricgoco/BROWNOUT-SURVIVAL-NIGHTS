import { describe, expect, it } from 'vitest';
import {
  canReach,
  distanceSquared,
  distanceToStructure,
  floorHeight,
  ITEM_SPAWNS,
  nearestEdge,
  PLACE_IDS,
  PLACES,
  PLAYER_RADIUS,
  resolveCircle,
  SAFEHOUSE,
  TOWN,
  WATER_POINTS,
  TOWN_IDS,
  OUTSIDE_IDS,
  OUTSIDE_SITES,
  hasLineOfSight,
  TOWN_SITES,
  ZOMBIE_SPAWNS,
  ZOMBIES,
  type Point,
  type Rectangle,
  type Structure,
} from '@brownout/shared';
import { FlowField } from '../src/zombies/FlowField.js';

/** A jump reaches this high, so players can stand on anything up to it. */
const CLIMBABLE = 1.2;
/** Cells from the safehouse of San Dalisay to the furthest end of the island. */
const ISLAND = 720;
const toSafehouse = new FlowField(SAFEHOUSE, () => 0, { reach: ISLAND });

/** Where a walk along a field ends. */
function follow(field: FlowField, from: Point): Point {
  let at = from;
  for (let next = field.nextWaypoint(at); next; next = field.nextWaypoint(at)) at = next;
  return at;
}

const joined = new Map<string, boolean>();
/** Whether a walk to the safehouse of San Dalisay gets there. Remembered, because some are 700 metres long. */
function isJoined(from: Point): boolean {
  const passed: string[] = [];
  let result: boolean | undefined;
  for (let at: Point | null = from; at && result === undefined; at = toSafehouse.nextWaypoint(at)) {
    const cell = `${Math.floor(at.x)} ${Math.floor(at.z)}`;
    passed.push(cell);
    result = joined.get(cell) ?? (apart(at, SAFEHOUSE) < 2 ? true : undefined);
  }
  for (const cell of passed) joined.set(cell, result ?? false);
  return result ?? false;
}

/** Everything a player can get on top of, from the ground or by jumping from one thing to the next. */
function climbable(): Structure[] {
  const found = new Set<Structure>();
  const solid = TOWN.all.filter((box) => !box.walkOver && box.kind !== 'sea');
  // From west to east, so that only close ones are compared.
  solid.sort((a, b) => a.x - b.x);
  const widest = Math.max(...solid.map(({ width }) => width));
  const gap = (a: Structure, b: Structure): number =>
    Math.hypot(
      Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2),
      Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2),
    );
  const waiting = solid.filter((box) => box.height <= floorHeight(box) + CLIMBABLE);
  for (const box of waiting) {
    found.add(box);
    const from = box.x - widest - 3;
    for (let index = solid.findIndex(({ x }) => x >= from); index < solid.length; index += 1) {
      const other = solid[index]!;
      if (other.x > box.x + widest + 3) break;
      if (found.has(other) || other.height > box.height + CLIMBABLE) continue;
      if (gap(box, other) < 3) {
        found.add(other);
        waiting.push(other);
      }
    }
  }
  return [...found];
}

const apart = (a: Point, b: Point): number => Math.sqrt(distanceSquared(a, b));

describe('paths', () => {
  it('join the safehouse with every supply, way into town and water source', () => {
    const cutOff = [...ITEM_SPAWNS, ...ZOMBIE_SPAWNS].filter(
      (point) => apart(follow(toSafehouse, point), SAFEHOUSE) > 2,
    );
    expect(cutOff).toEqual([]);
  });

  it('join every tap, pump and well with the safehouse', () => {
    const dry = WATER_POINTS.filter((source) => {
      const { x, z, width, depth } = source;
      // Somewhere beside it, where hands get at it and from where one gets away.
      return !Array.from({ length: 16 }, (_, index) => (index / 16) * Math.PI * 2).some((angle) => {
        const at = {
          x: x + Math.sin(angle) * (width / 2 + 0.8),
          z: z + Math.cos(angle) * (depth / 2 + 0.8),
        };
        const isFree = apart(resolveCircle(at, PLAYER_RADIUS), at) < 1e-6;
        return isFree && canReach(at, nearestEdge(source, at), TOWN) && isJoined(at);
      });
    });
    expect(dry.map(({ kind, x, z }) => `${kind} ${x} ${z}`)).toEqual([]);
  });

  it.each(PLACE_IDS.filter((id) => id !== 'bunker'))('%s has two ways out', (id) => {
    const place = PLACES[id];
    const { x, z, width, depth } = place;
    const inside = ITEM_SPAWNS.find((spot) => spot.area === id) ?? place;
    // Where walks from all around the place enter it.
    const field = new FlowField(inside, () => 0);
    const entrances = new Set<string>();
    for (let step = 0; step < 48; step += 1) {
      const angle = (step / 48) * Math.PI * 2;
      const reach = Math.max(width, depth) / 2 + 6;
      let at: Point = { x: x + Math.sin(angle) * reach, z: z + Math.cos(angle) * reach };
      if (!field.reaches(at)) continue;
      const within = (point: Point): boolean =>
        Math.abs(point.x - x) < width / 2 && Math.abs(point.z - z) < depth / 2;
      for (let next = field.nextWaypoint(at); next && !within(at); next = field.nextWaypoint(at)) {
        at = next;
      }
      entrances.add(`${Math.round(at.x / 4)},${Math.round(at.z / 4)}`);
    }
    expect(entrances.size).toBeGreaterThanOrEqual(2);
  });

  const AREAS: readonly (readonly [string, Rectangle])[] = [
    // In four parts, so that each stays well within its time.
    ['San Dalisay, north-west', { x: -60, z: 60, width: 120, depth: 120 }],
    ['San Dalisay, north-east', { x: 60, z: 60, width: 120, depth: 120 }],
    ['San Dalisay, south-west', { x: -60, z: -60, width: 120, depth: 120 }],
    ['San Dalisay, south-east', { x: 60, z: -60, width: 120, depth: 120 }],
    ...TOWN_IDS.filter((id) => id !== 'dalisay').map((id) => [id, TOWN_SITES[id]] as const),
    ...OUTSIDE_IDS.map((id) => [id, OUTSIDE_SITES[id]] as const),
  ];
  it.each(AREAS)('lead within reach of anywhere a player can stand, %s', (_name, area) => {
    const missed: string[] = [];
    let checked = 0;
    for (let x = area.x - area.width / 2 + 0.5; x < area.x + area.width / 2; x += 0.75) {
      for (let z = area.z - area.depth / 2 + 0.5; z < area.z + area.depth / 2; z += 0.75) {
        const spot = { x, z };
        const floor = floorHeight(spot);
        // Open ground is easy. What matters is standing against something, or on it.
        const touching = TOWN.at(spot.x, spot.z).filter(
          (box) => !box.walkOver && (box.base ?? 0) <= floor && distanceToStructure(spot, box) < 1,
        );
        if (touching.length === 0) continue;
        const tops = touching.map((box) => box.height).filter((top) => top <= floor + CLIMBABLE);
        const feet = Math.max(floor, ...tops);
        const settled = resolveCircle(spot, PLAYER_RADIUS, undefined, feet);
        if (distanceSquared(settled, spot) > 1e-6) continue;
        checked += 1;

        // A short search around the spot has to meet the paths that lead everywhere.
        const field = new FlowField(spot, () => 0, { maxSteps: 14 });
        const meets = [3, 5, 7, 9].some((distance) =>
          Array.from({ length: 12 }, (_, index) => (index / 12) * Math.PI * 2).some((angle) => {
            const from = {
              x: spot.x + Math.sin(angle) * distance,
              z: spot.z + Math.cos(angle) * distance,
            };
            return (
              field.reaches(from) &&
              isJoined(from) &&
              // Over a desk or a bed it can be a little more.
              apart(follow(field, from), spot) <= 2.2
            );
          }),
        );
        if (!meets) missed.push(`${spot.x}, ${spot.z}`);
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(missed).toEqual([]);
  });

  const PARTS = 4;
  it.each(Array.from({ length: PARTS }, (_, part) => part))(
    'leave nobody out of reach on top of something, part %i',
    (part) => {
      const { attackRange, radius } = ZOMBIES.walker;
      const tops = climbable().filter((_, index) => index % PARTS === part);
      const safe = new Set<string>();
      for (const box of tops) {
        for (let x = box.x - box.width / 2; x <= box.x + box.width / 2; x += 0.3) {
          for (let z = box.z - box.depth / 2; z <= box.z + box.depth / 2; z += 0.3) {
            const player = { x, y: box.height, z };
            const settled = resolveCircle(player, PLAYER_RADIUS, undefined, box.height);
            if (distanceSquared(settled, player) > 1e-6) continue;
            const bitten = Array.from(
              { length: 24 },
              (_, index) => (index / 24) * Math.PI * 2,
            ).some((angle) => {
              const reach = attackRange + PLAYER_RADIUS;
              const at = { x: x + Math.sin(angle) * reach, z: z + Math.cos(angle) * reach };
              const stands =
                distanceSquared(resolveCircle(at, radius, undefined, floorHeight(at)), at) < 1e-6;
              return stands && hasLineOfSight(at, player, 1);
            });
            if (!bitten) safe.add(`${box.kind} ${box.height} at ${box.x}, ${box.z}`);
          }
        }
      }
      expect(tops.length).toBeGreaterThan(50);
      expect([...safe]).toEqual([]);
    },
  );
});
