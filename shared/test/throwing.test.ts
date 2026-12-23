import { describe, expect, it } from 'vitest';
import {
  BUNKER,
  directionFromAngles,
  distanceToStructure,
  floorHeight,
  ITEM_SPAWNS,
  landingSpot,
  MAX_PITCH,
  MOLOTOV,
  PLAYER_RADIUS,
  PLAYER_SPAWNS,
  RAMP,
  resolveCircle,
  stepFlight,
  throwFrom,
  TOWN,
  WATER_SOURCES,
  WORLD_HALF_SIZE,
  type Point,
  type Vec3,
} from '../src/index';

/** Where a bottle breaks, where its fire burns, and how long it was in the air. */
function thrown(from: Point & { y?: number }, yaw: number, pitch: number, step = 1 / 20) {
  let flight = throwFrom({ x: from.x, y: from.y ?? floorHeight(from), z: from.z }, yaw, pitch);
  for (let seconds = step; seconds < 5; seconds += step) {
    const next = stepFlight(flight, step);
    flight = next.flight;
    if (next.hit) return { hit: next.hit, fire: landingSpot(from, next.hit), seconds };
  }
  throw new Error('Still in the air');
}

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/** An open field in the north-west, so nothing is in the way. */
const FIELD = { x: 5, z: 0 };

describe('a thrown bottle', () => {
  it('flies up to 14 metres on level ground, whatever the angle', () => {
    let furthest = 0;
    for (let degrees = -87; degrees <= 87; degrees += 1) {
      const { hit } = thrown(FIELD, -Math.PI / 2, (degrees / 180) * Math.PI);
      furthest = Math.max(furthest, apart(FIELD, hit));
    }
    expect(furthest).toBeGreaterThan(13);
    expect(furthest).toBeLessThan(14);
  });

  it('takes the same way in long and in short steps', () => {
    for (let degrees = -60; degrees <= 30; degrees += 10) {
      const pitch = (degrees / 180) * Math.PI;
      const [long, short] = [
        thrown(FIELD, -Math.PI / 2, pitch, 1 / 20),
        thrown(FIELD, -Math.PI / 2, pitch, 1 / 60),
      ];
      expect(apart(long.hit, short.hit), `${degrees}`).toBeLessThan(0.1);
    }
  });

  it('breaks on walls and stays on this side of them', () => {
    // From the middle of the safehouse at its east wall.
    const { hit, fire } = thrown({ x: 0, z: -14 }, Math.PI / 2, -0.2);
    expect(hit.x).toBeCloseTo(5.8, 1);
    expect(hit.y).toBeGreaterThan(1);
    expect(fire.x).toBeLessThan(5.6);
    expect(fire.x).toBeGreaterThan(5.2);
  });

  it('runs down in front of what it lands on', () => {
    // From the plaza onto the stall at 9, 2: a jeepney 2.4 metres high.
    const box = TOWN.all.find(({ kind, x }) => kind === 'jeepney' && x === 9)!;
    const from = { x: box.x, z: box.z - 8 };
    const onTop = Array.from({ length: 60 }, (_, index) => thrown(from, 0, -1.4 + index / 50)).find(
      ({ hit }) => Math.abs(hit.y - box.height) < 0.01,
    );
    expect(onTop).toBeDefined();
    expect(onTop!.fire.z).toBeLessThan(box.z - box.depth / 2 - 0.25);
    expect(onTop!.fire.z).toBeGreaterThan(box.z - box.depth / 2 - 0.6);
  });

  it('does not get into the bunker through the earth above it', () => {
    const north = { x: BUNKER.x, z: BUNKER.z + BUNKER.depth / 2 + 4 };
    for (let pitch = -1.4; pitch < 0.6; pitch += 0.05) {
      const { fire } = thrown(north, Math.PI, pitch);
      expect(floorHeight(fire), `${pitch}`).toBe(0);
    }
    // But down the ramp it does.
    const { fire } = thrown({ x: RAMP.fromX - 4, z: RAMP.z }, -Math.PI / 2, -0.2);
    expect(floorHeight(fire)).toBeLessThan(-2);
  });

  it('breaks at the edge of water and of the world', () => {
    // The southernmost part of the lake.
    const lake = WATER_SOURCES.reduce((a, b) => (b.z < a.z ? b : a));
    const south = lake.z - lake.depth / 2;
    const ashore = thrown({ x: lake.x, z: south - 3 }, 0, -0.4).fire;
    expect(ashore.z).toBeLessThan(south - 0.25);
    expect(ashore.z).toBeGreaterThan(south - 1);
    const { fire } = thrown({ x: 117, z: 20 }, Math.PI / 2, -0.6);
    expect(fire.x).toBeGreaterThan(116);
    expect(fire.x).toBeLessThan(WORLD_HALF_SIZE);
  });

  it('always lands where a fire can burn', () => {
    let seed = 5;
    const random = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const places: Point[] = [...ITEM_SPAWNS, ...PLAYER_SPAWNS];
    while (places.length < 1000) {
      const spot = {
        x: (random() * 2 - 1) * (WORLD_HALF_SIZE - 1),
        z: (random() * 2 - 1) * (WORLD_HALF_SIZE - 1),
      };
      const free = resolveCircle(spot, PLAYER_RADIUS, TOWN, floorHeight(spot));
      // Pushed back and forth, it was in a gap too narrow to stand in.
      const floor = floorHeight(free);
      const stuck = TOWN.at(free.x, free.z).some((box) => {
        const beside = !box.walkOver && box.height > floor && (box.base ?? 0) <= floor;
        return beside && distanceToStructure(free, box) < PLAYER_RADIUS - 1e-6;
      });
      if (!stuck) places.push(free);
    }
    for (let index = 0; index < 5000; index += 1) {
      const from = places[index % places.length]!;
      const yaw = random() * Math.PI * 2;
      const pitch = (random() * 2 - 1) * MAX_PITCH;
      const { hit, fire } = thrown(from, yaw, pitch);
      const name = JSON.stringify({ from, yaw, pitch, hit, fire });
      const settled = resolveCircle(fire, 0.25, TOWN, floorHeight(fire));
      if (apart(settled, fire) > 1e-6) throw new Error(`Inside something: ${name}`);
      if (Math.max(Math.abs(fire.x), Math.abs(fire.z)) > WORLD_HALF_SIZE) throw new Error(name);
      // Between whoever threw it and where it broke.
      const forward = directionFromAngles(yaw, 0);
      const along = (fire.x - from.x) * forward.x + (fire.z - from.z) * forward.z;
      if (along < -0.8 || along > apart(from, hit) + 0.01) throw new Error(name);
    }
  });

  it('is thrown from the eyes', () => {
    const start: Vec3 = { x: 1, y: 2, z: 3 };
    const flight = throwFrom(start, 0, 0);
    expect(flight).toMatchObject({ x: 1, y: 3.65, z: 3, velocityZ: MOLOTOV.speed });
  });
});
