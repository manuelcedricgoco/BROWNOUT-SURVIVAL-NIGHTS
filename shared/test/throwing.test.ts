import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  BUNKER,
  directionFromAngles,
  distanceToStructure,
  floorHeight,
  ITEM_SPAWNS,
  landingSpot,
  MAX_PITCH,
  THROW,
  PLAYER_RADIUS,
  PLAN_BUILDINGS,
  PLAN_IDS,
  PLANS,
  PLAYER_SPAWNS,
  RAMP,
  ROOF_SLABS,
  SAFEHOUSE,
  resolveCircle,
  stepFlight,
  throwFrom,
  TOWN,
  WATER_SOURCES,
  TOWN_HALF_SIZE,
  type Point,
  type Vec3,
} from '../src/index';

/** With all doors open. */
const ISLAND = TOWN.with(ROOF_SLABS);

/** Where a bottle breaks, where its fire burns, and how long it was in the air. */
function thrown(from: Point & { y?: number }, yaw: number, pitch: number, step = 1 / 20) {
  let flight = throwFrom({ x: from.x, y: from.y ?? floorHeight(from), z: from.z }, yaw, pitch);
  for (let seconds = step; seconds < 5; seconds += step) {
    const next = stepFlight(flight, step, ISLAND);
    flight = next.flight;
    if (next.hit) return { hit: next.hit, fire: landingSpot(from, next.hit, ISLAND), seconds };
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

  // Nobody can throw as high as the others are.
  const low = PLAN_IDS.filter((id) => PLANS[id].height < 5);
  const planned = low.map((id) => PLAN_BUILDINGS.find(({ plan }) => plan === id)!);
  it.each(
    [SAFEHOUSE, ...BUILDINGS, ...planned].map((building, index) => [index, building] as const),
  )(
    'does not go through the roof of building %i, up or down',
    (_, { x, z, width, depth, height }) => {
      const isInside = (at: Point, room = 0): boolean =>
        Math.abs(at.x - x) < width / 2 + room && Math.abs(at.z - z) < depth / 2 + room;
      const inside = [...ITEM_SPAWNS, { x, z }].filter((at) => isInside(at, -1));
      let ceilings = 0;
      let roofs = 0;
      for (let turn = 0; turn < 16; turn += 1) {
        const yaw = (turn / 8) * Math.PI;
        for (const from of inside) {
          for (const pitch of [-1.5, -1.3, -1.1]) {
            const { hit, fire } = thrown(from, yaw, pitch);
            expect(hit.y, JSON.stringify({ from, yaw, pitch })).toBeLessThanOrEqual(height + 1e-6);
            if (hit.y < height - 1e-6) continue;
            ceilings += 1;
            expect(isInside(fire), JSON.stringify({ from, yaw, pitch, fire })).toBe(true);
          }
        }
        // Three metres in front of the wall in this direction.
        const away =
          3 +
          Math.min(
            width / 2 / Math.max(1e-6, Math.abs(Math.sin(yaw))),
            depth / 2 / Math.max(1e-6, Math.abs(Math.cos(yaw))),
          );
        const from = { x: x - Math.sin(yaw) * away, z: z - Math.cos(yaw) * away };
        const free = resolveCircle(from, PLAYER_RADIUS, TOWN, floorHeight(from));
        for (const pitch of [-0.5, -0.7, -0.9, -1.1]) {
          const { hit, fire } = thrown(free, yaw, pitch);
          if (!isInside(hit) || hit.y < height) continue;
          roofs += 1;
          expect(isInside(fire), JSON.stringify({ free, yaw, pitch, hit, fire })).toBe(false);
        }
      }
      expect(ceilings).toBeGreaterThan(20);
      expect(roofs).toBeGreaterThan(5);
    },
  );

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
    const lake = WATER_SOURCES.filter(({ x, kind }) => kind === 'water' && x === 88)[0]!;
    const south = lake.z - lake.depth / 2;
    const ashore = thrown({ x: lake.x, z: south - 3 }, 0, -0.4).fire;
    expect(ashore.z).toBeLessThan(south - 0.25);
    expect(ashore.z).toBeGreaterThan(south - 1);
    // And at the sea.
    const coast = TOWN.all.filter(({ kind, z }) => kind === 'sea' && Math.abs(z) < 60);
    const sea = coast.reduce((a, b) => (b.x > a.x ? b : a));
    const shore = sea.x - sea.width / 2;
    const { fire } = thrown({ x: shore - 2, z: sea.z }, Math.PI / 2, -0.6);
    expect(fire.x).toBeGreaterThan(shore - 1);
    expect(fire.x).toBeLessThan(shore);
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
        x: (random() * 2 - 1) * (TOWN_HALF_SIZE - 1),
        z: (random() * 2 - 1) * (TOWN_HALF_SIZE - 1),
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
      // Between whoever threw it and where it broke.
      const forward = directionFromAngles(yaw, 0);
      const along = (fire.x - from.x) * forward.x + (fire.z - from.z) * forward.z;
      if (along < -0.8 || along > apart(from, hit) + 0.01) throw new Error(name);
    }
  });

  it('is thrown from the eyes', () => {
    const start: Vec3 = { x: 1, y: 2, z: 3 };
    const flight = throwFrom(start, 0, 0);
    expect(flight).toMatchObject({ x: 1, y: 3.65, z: 3, velocityZ: THROW.speed });
  });
});
