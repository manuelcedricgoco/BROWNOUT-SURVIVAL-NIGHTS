import { describe, expect, it } from 'vitest';
import {
  distanceSquared,
  distanceToStructure,
  floorHeight,
  ITEM_SPAWNS,
  PLACE_IDS,
  PLACES,
  PLAYER_RADIUS,
  PLAYER_SPAWNS,
  resolveCircle,
  SAFEHOUSE,
  TOWN,
  WATER_SOURCES,
  WORLD_HALF_SIZE,
  hasLineOfSight,
  ZOMBIE_SPAWNS,
  ZOMBIES,
  type Point,
  type Structure,
} from '@brownout/shared';
import { FlowField } from '../src/zombies/FlowField.js';

/** A jump reaches this high, so players can stand on anything up to it. */
const CLIMBABLE = 1.2;
const toSafehouse = new FlowField(SAFEHOUSE, () => false);

/** Where a walk along a field ends. */
function follow(field: FlowField, from: Point): Point {
  let at = from;
  for (let next = field.nextWaypoint(at); next; next = field.nextWaypoint(at)) at = next;
  return at;
}

/** Everything a player can get on top of, from the ground or by jumping from one thing to the next. */
function climbable(): Structure[] {
  const found = new Set<Structure>();
  const solid = TOWN.all.filter((box) => !box.walkOver);
  const gap = (a: Structure, b: Structure): number =>
    Math.hypot(
      Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2),
      Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2),
    );
  for (let before = -1; before !== found.size;) {
    before = found.size;
    for (const box of solid) {
      const fromGround = box.height <= floorHeight(box) + CLIMBABLE;
      const fromOther = [...found].some(
        (other) => box.height <= other.height + CLIMBABLE && gap(box, other) < 3,
      );
      if (fromGround || fromOther) found.add(box);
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
    for (const source of WATER_SOURCES) {
      const field = new FlowField(source, () => false);
      const end = follow(field, PLAYER_SPAWNS[0] ?? SAFEHOUSE);
      // Large ones, such as the lake, have no free cell near their middle.
      if (Math.max(source.width, source.depth) > 4) continue;
      expect(distanceToStructure(end, source), source.kind).toBeLessThan(2);
    }
  });

  it.each(PLACE_IDS.filter((id) => id !== 'bunker'))('%s has two ways out', (id) => {
    const place = PLACES[id];
    const { x, z, width, depth } = place;
    const inside = ITEM_SPAWNS.find((spot) => spot.area === id) ?? place;
    // Where walks from all around the place enter it.
    const field = new FlowField(inside, () => false);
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

  // In four parts, which vitest cannot run side by side, but each stays well within its time.
  it.each([
    ['north-west', -1, 1],
    ['north-east', 1, 1],
    ['south-west', -1, -1],
    ['south-east', 1, -1],
  ])('lead within reach of anywhere a player can stand, %s', (_name, sideX, sideZ) => {
    const missed: string[] = [];
    let checked = 0;
    for (let stepX = 0.5; stepX < WORLD_HALF_SIZE; stepX += 0.75) {
      for (let stepZ = 0.5; stepZ < WORLD_HALF_SIZE; stepZ += 0.75) {
        const spot = { x: stepX * sideX, z: stepZ * sideZ };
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
        const field = new FlowField(spot, () => false, 14);
        const meets = [3, 5, 7, 9].some((distance) =>
          Array.from({ length: 12 }, (_, index) => (index / 12) * Math.PI * 2).some((angle) => {
            const from = {
              x: spot.x + Math.sin(angle) * distance,
              z: spot.z + Math.cos(angle) * distance,
            };
            return (
              field.reaches(from) &&
              apart(follow(toSafehouse, from), SAFEHOUSE) < 2 &&
              apart(follow(field, from), spot) <= 2
            );
          }),
        );
        if (!meets) missed.push(`${spot.x}, ${spot.z}`);
      }
    }
    expect(checked).toBeGreaterThan(500);
    expect(missed).toEqual([]);
  });

  it('leave nobody out of reach on top of something', () => {
    const { attackRange, radius } = ZOMBIES.walker;
    const tops = climbable();
    const safe = new Set<string>();
    for (const box of tops) {
      for (let x = box.x - box.width / 2; x <= box.x + box.width / 2; x += 0.3) {
        for (let z = box.z - box.depth / 2; z <= box.z + box.depth / 2; z += 0.3) {
          const player = { x, y: box.height, z };
          const settled = resolveCircle(player, PLAYER_RADIUS, undefined, box.height);
          if (distanceSquared(settled, player) > 1e-6) continue;
          const bitten = Array.from({ length: 24 }, (_, index) => (index / 24) * Math.PI * 2).some(
            (angle) => {
              const reach = attackRange + PLAYER_RADIUS;
              const at = { x: x + Math.sin(angle) * reach, z: z + Math.cos(angle) * reach };
              const stands =
                distanceSquared(resolveCircle(at, radius, undefined, floorHeight(at)), at) < 1e-6;
              return stands && hasLineOfSight(at, player, 1);
            },
          );
          if (!bitten) safe.add(`${box.kind} ${box.height} at ${box.x}, ${box.z}`);
        }
      }
    }
    expect(tops.length).toBeGreaterThan(50);
    expect([...safe]).toEqual([]);
  });
});
