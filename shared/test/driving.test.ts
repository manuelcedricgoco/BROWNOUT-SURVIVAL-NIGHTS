import { describe, expect, it } from 'vitest';
import {
  bodyOf,
  BUILDINGS,
  distanceSquared,
  distanceToStructure,
  DRIVABLE,
  floorHeight,
  isPaved,
  isWayClear,
  ITEM_SPAWNS,
  PLAYER_RADIUS,
  RAMP,
  resolveCircle,
  ROADS,
  SAFEHOUSE,
  seatPosition,
  stepMovement,
  stepVehicle,
  STRUCTURES,
  VEHICLE_KINDS,
  VEHICLES,
  WORLD_HALF_SIZE,
  type MovementState,
  type Point,
  type VehicleKind,
  type VehicleMotion,
} from '../src/index';
import { parked } from './driver';

const alone = { running: true, others: [] };
const straight = { throttle: 1, steer: 0 };
/** A long straight piece of road without wrecks. */
const ON_ROAD: VehicleMotion = { x: -63, z: -85, yaw: 0, speed: 0 };

function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** How deep a vehicle stands in something, or how far it is from anything when negative. */
function overlap(kind: VehicleKind, motion: VehicleMotion): number {
  let deepest = -Infinity;
  for (const { x, z, radius } of bodyOf(kind, motion)) {
    deepest = Math.max(deepest, Math.max(Math.abs(x), Math.abs(z)) + radius - WORLD_HALF_SIZE);
    for (const box of DRIVABLE.at(x, z)) {
      if (box.walkOver || (box.base ?? 0) > 0) continue;
      deepest = Math.max(deepest, radius - distanceToStructure({ x, z }, box));
    }
  }
  return deepest;
}

/** Wild driving from places all over the map. */
function wildDrive(kind: VehicleKind, seed: number, ticks: number): VehicleMotion[] {
  const random = randomFrom(seed * 7919 + VEHICLE_KINDS.indexOf(kind));
  const road = ROADS[Math.floor(random() * ROADS.length)] ?? { x: 0, z: 0, width: 4, depth: 4 };
  let motion: VehicleMotion = parked(kind);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const start = {
      x: road.x + (random() - 0.5) * road.width,
      z: road.z + (random() - 0.5) * road.depth,
      yaw: (random() - 0.5) * Math.PI * 2,
      speed: 0,
    };
    if (overlap(kind, start) > -0.05) continue;
    motion = start;
    break;
  }
  const poses: VehicleMotion[] = [];
  let input = { throttle: 1, steer: 0 };
  for (let tick = 0; tick < ticks; tick += 1) {
    if (tick % 15 === 0) {
      input = { throttle: random() < 0.8 ? 1 : -1, steer: Math.round(random() * 4 - 2) / 2 };
    }
    motion = stepVehicle(kind, motion, input, alone).motion;
    poses.push(motion);
  }
  return poses;
}

describe.each(VEHICLE_KINDS)('a %s', (kind) => {
  const { topSpeed, offRoad } = VEHICLES[kind];

  it('reaches its speed on a road, and less beside it', () => {
    let motion = ON_ROAD;
    for (let tick = 0; tick < 70; tick += 1) {
      motion = stepVehicle(kind, motion, straight, alone).motion;
    }
    expect(isPaved(motion)).toBe(true);
    expect(motion.speed).toBeGreaterThan(topSpeed * 0.98);
    expect(motion.speed).toBeLessThanOrEqual(topSpeed);

    let beside: VehicleMotion = { x: -46, z: 100, yaw: Math.PI / 2, speed: 0 };
    for (let tick = 0; tick < 60; tick += 1) {
      beside = stepVehicle(kind, beside, straight, alone).motion;
    }
    expect(isPaved(beside)).toBe(false);
    expect(beside.speed).toBeCloseTo(topSpeed * offRoad, 1);
  });

  it('reverses slowly', () => {
    let motion: VehicleMotion = { ...ON_ROAD, z: -30 };
    for (let tick = 0; tick < 60; tick += 1) {
      motion = stepVehicle(kind, motion, { throttle: -1, steer: 0 }, alone).motion;
    }
    expect(motion.speed).toBeCloseTo(-4, 1);
    expect(motion.z).toBeLessThan(-30);
  });

  it('turns in a curve and never on the spot', () => {
    const still = stepVehicle(kind, ON_ROAD, { throttle: 0, steer: 1 }, alone).motion;
    expect(still).toEqual(ON_ROAD);
    let motion = ON_ROAD;
    let length = 0;
    while (motion.yaw < Math.PI / 2) {
      const next = stepVehicle(kind, motion, { throttle: 0.3, steer: 1 }, alone).motion;
      length += Math.sqrt(distanceSquared(motion, next));
      motion = next;
    }
    expect(motion.x).toBeGreaterThan(ON_ROAD.x + 1);
    expect(length).toBeGreaterThan(3);
  });

  it('rolls to a stop without a driver or fuel', () => {
    let motion: VehicleMotion = { ...ON_ROAD, speed: topSpeed };
    const off = { running: false, others: [] };
    for (let tick = 0; tick < 120; tick += 1) {
      motion = stepVehicle(kind, motion, straight, off).motion;
    }
    expect(motion.speed).toBe(0);
    expect(stepVehicle(kind, motion, straight, off).motion).toEqual(motion);
  });

  it('never ends up inside anything, and can always get away', () => {
    let deepest = -Infinity;
    let stuck = 0;
    for (let seed = 0; seed < 200; seed += 1) {
      const poses = wildDrive(kind, seed, 600);
      for (const pose of poses) deepest = Math.max(deepest, overlap(kind, pose));
      const end = { ...(poses.at(-1) ?? ON_ROAD), speed: 0 };
      const furthest = Math.max(
        ...[1, -1].flatMap((throttle) =>
          [-1, 0, 1].map((steer) => {
            let motion: VehicleMotion = end;
            let best = 0;
            for (let tick = 0; tick < 60; tick += 1) {
              motion = stepVehicle(kind, motion, { throttle, steer }, alone).motion;
              best = Math.max(best, distanceSquared(motion, end));
            }
            return Math.sqrt(best);
          }),
        ),
      );
      if (furthest < 1) stuck += 1;
    }
    expect(deepest).toBeLessThan(0.01);
    expect(stuck).toBe(0);
  }, 30_000);

  it('stays out of buildings and the bunker', () => {
    const targets: Point[] = [
      ...BUILDINGS,
      SAFEHOUSE,
      { x: RAMP.toX, z: RAMP.z },
      { x: 90, z: -88 },
    ];
    for (const target of targets) {
      for (let side = 0; side < 16; side += 1) {
        const angle = (side / 16) * Math.PI * 2;
        const from = { x: target.x - Math.sin(angle) * 26, z: target.z - Math.cos(angle) * 26 };
        let motion: VehicleMotion = { ...from, yaw: angle, speed: topSpeed };
        if (overlap(kind, motion) > 0) continue;
        for (let tick = 0; tick < 100; tick += 1) {
          motion = stepVehicle(kind, motion, straight, alone).motion;
          if (floorHeight(motion) !== 0)
            throw new Error(`Below ground at ${motion.x}, ${motion.z}`);
        }
        for (const building of [...BUILDINGS, SAFEHOUSE]) {
          for (const circle of bodyOf(kind, motion)) {
            const inside =
              Math.abs(circle.x - building.x) < building.width / 2 &&
              Math.abs(circle.z - building.z) < building.depth / 2;
            expect(inside).toBe(false);
          }
        }
      }
    }
  });

  it('is told how hard it hit a wall, and does not go through a fence', () => {
    // The southern fence of the camp, from outside.
    let motion: VehicleMotion = { x: 95, z: 59.9 - 6, yaw: 0, speed: topSpeed };
    let hardest = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      const next = stepVehicle(kind, motion, straight, alone);
      hardest = Math.max(hardest, next.impact);
      motion = next.motion;
    }
    expect(hardest).toBeGreaterThan(5);
    expect(motion.z).toBeLessThan(62);
  });

  it('does not drive through another vehicle', () => {
    const others = bodyOf('policeCar', { x: -63, z: -60, yaw: 0.4 });
    let motion = ON_ROAD;
    for (let tick = 0; tick < 100; tick += 1) {
      motion = stepVehicle(kind, motion, straight, { running: true, others }).motion;
      for (const circle of bodyOf(kind, motion)) {
        for (const other of others) {
          const distance = Math.sqrt(distanceSquared(circle, other));
          expect(distance).toBeGreaterThan(circle.radius + other.radius - 0.01);
        }
      }
    }
  });

  it('stands in the open, on nothing and away from supplies', () => {
    const start = parked(kind);
    expect(overlap(kind, start)).toBeLessThan(-0.8);
    for (const spot of ITEM_SPAWNS) {
      for (const circle of bodyOf(kind, start)) {
        expect(Math.sqrt(distanceSquared(circle, spot))).toBeGreaterThan(circle.radius + 0.9);
      }
    }
  });

  it('has its seats inside its body', () => {
    const { seats, length, width } = VEHICLES[kind];
    for (const seat of seats) {
      expect(Math.abs(seat.x)).toBeLessThan(width / 2);
      expect(Math.abs(seat.z)).toBeLessThan(length / 2);
    }
    const pose = { x: 10, z: 20, yaw: Math.PI / 2 };
    const driver = seatPosition(kind, pose, 0);
    const [first] = seats;
    // Facing east, its front is towards +x and its right side towards -z.
    expect(driver.x).toBeCloseTo(10 + (first?.z ?? 0));
    expect(driver.z).toBeCloseTo(20 - (first?.x ?? 0));
    expect(driver.y).toBe(first?.y);
  });
});

describe('people on foot', () => {
  const walker = (x: number, z: number): MovementState => ({
    x,
    y: 0,
    z,
    velocityY: 0,
    stamina: 100,
    exhausted: false,
    weakened: false,
    boosted: true,
    slowed: false,
  });

  it.each(VEHICLE_KINDS)('cannot walk through a parked %s', (kind) => {
    const pose = { x: -63, z: -60, yaw: 0.3 };
    const obstacles = bodyOf(kind, pose);
    for (let side = 0; side < 16; side += 1) {
      const yaw = (side / 16) * Math.PI * 2;
      let state = walker(pose.x - Math.sin(yaw) * 5, pose.z - Math.cos(yaw) * 5);
      for (let tick = 0; tick < 60; tick += 1) {
        const input = { moveX: 0, moveZ: 1, yaw, sprint: true, jump: tick % 7 === 0 };
        state = { ...stepMovement(state, input, obstacles), stamina: 100 };
        for (const { x, z, radius } of obstacles) {
          const distance = Math.sqrt(distanceSquared(state, { x, z }));
          expect(distance).toBeGreaterThan(radius + PLAYER_RADIUS - 0.02);
        }
      }
    }
  });

  it('are never pushed into a wall by one, and can walk out of one', () => {
    // Parked right in front of the safehouse's front door.
    const obstacles = bodyOf('policeCar', { x: 0, z: -10.8, yaw: Math.PI / 2 });
    for (let side = 0; side < 16; side += 1) {
      const yaw = (side / 16) * Math.PI * 2;
      let state = walker(0.3, -10.8);
      for (let tick = 0; tick < 40; tick += 1) {
        state = stepMovement(
          state,
          { moveX: 0, moveZ: 1, yaw, sprint: false, jump: false },
          obstacles,
        );
        const free = resolveCircle(state, PLAYER_RADIUS);
        expect(Math.sqrt(distanceSquared(free, state))).toBeLessThan(0.01);
      }
      expect(Math.sqrt(distanceSquared(state, { x: 0, z: -10.8 }))).toBeGreaterThan(1);
    }
  });

  it('are never pushed through a wall by one', () => {
    // Its driver got out while someone stood between it and the safehouse.
    const obstacles = bodyOf('policeCar', { x: -7.25, z: -20, yaw: 0 });
    for (const z of [-21.5, -20.5, -20, -19.5]) {
      for (let side = 0; side < 16; side += 1) {
        const yaw = (side / 16) * Math.PI * 2;
        let state = walker(-6.6, z);
        for (let tick = 0; tick < 40; tick += 1) {
          const input = { moveX: 0, moveZ: 1, yaw, sprint: false, jump: false };
          const before = state;
          state = stepMovement(state, input, obstacles);
          expect(isWayClear(before, state), `from ${z}, turned ${yaw}`).toBe(true);
        }
      }
      // Nor are they stuck there.
      let state = walker(-6.6, z);
      for (let tick = 0; tick < 60; tick += 1) {
        const yaw = -Math.PI / 2;
        state = stepMovement(
          state,
          { moveX: 0, moveZ: 1, yaw, sprint: false, jump: false },
          obstacles,
        );
      }
      expect(state.x).toBeLessThan(-8.4);
    }
  });

  it('does not change how anyone walks where no vehicle is', () => {
    const input = { moveX: 0.3, moveZ: 1, yaw: 1, sprint: true, jump: false };
    const start = walker(2, 2);
    expect(stepMovement(start, input, [])).toEqual(stepMovement(start, input));
  });
});

it('closes every opening for vehicles without changing the town', () => {
  expect(DRIVABLE.all.length).toBeGreaterThan(STRUCTURES.length);
  expect(DRIVABLE.all.slice(0, STRUCTURES.length)).toEqual(STRUCTURES);
});
