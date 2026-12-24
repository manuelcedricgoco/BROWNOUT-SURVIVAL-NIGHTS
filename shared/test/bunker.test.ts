import { describe, expect, it } from 'vitest';
import {
  BUNKER,
  floorHeight,
  JUMP_SPEED,
  RAMP,
  raycastStructures,
  stepMovement,
  STRUCTURES,
  type MovementState,
} from '../src/index';

const idle = { moveX: 0, moveZ: 0, yaw: 0, sprint: false, jump: false };
const [EAST, WEST, NORTH, SOUTH] = [Math.PI / 2, -Math.PI / 2, 0, Math.PI];

function standingAt(x: number, z: number, more: Partial<MovementState> = {}): MovementState {
  return {
    x,
    y: floorHeight({ x, z }),
    z,
    velocityY: 0,
    stamina: 100,
    exhausted: false,
    weakened: false,
    boosted: false,
    slowed: false,
    climbing: false,
    gripping: false,
    ...more,
  };
}

describe('the ramp', () => {
  it('leads evenly from the ground to the floor of the bunker', () => {
    const middle = (RAMP.fromX + RAMP.toX) / 2;
    expect(floorHeight({ x: RAMP.fromX + 1, z: RAMP.z })).toBe(0);
    expect(floorHeight({ x: middle, z: RAMP.z })).toBeCloseTo(BUNKER.floor / 2);
    expect(floorHeight({ x: RAMP.toX - 1, z: RAMP.z })).toBe(-3);
    expect(floorHeight(BUNKER)).toBe(-3);
    expect(floorHeight({ x: 0, z: 0 })).toBe(0);
  });

  it.each([
    ['walking', { sprint: false, boosted: false }],
    ['sprinting', { sprint: true, boosted: false }],
    ['sprinting after an energy drink', { sprint: true, boosted: true }],
  ])('is walked down and up without leaving the ground, %s', (_name, { sprint, boosted }) => {
    for (const [from, yaw] of [
      [RAMP.fromX + 3, WEST],
      [RAMP.toX - 3, EAST],
    ] as const) {
      let state = standingAt(from, RAMP.z, { boosted });
      const heights = new Set<number>();
      for (let tick = 0; tick < 140; tick += 1) {
        state = { ...stepMovement(state, { ...idle, moveZ: 1, yaw, sprint }), stamina: 100 };
        expect(state.y).toBeCloseTo(floorHeight(state), 9);
        expect(state.velocityY).toBe(0);
        heights.add(state.y);
      }
      expect(heights.has(0) && heights.has(-3)).toBe(true);
    }
  });

  it('allows jumping, also while walking down, and catches whoever lands', () => {
    let state = standingAt(RAMP.fromX - 2, RAMP.z);
    state = stepMovement(state, { ...idle, moveZ: 1, yaw: WEST });
    state = stepMovement(state, { ...idle, moveZ: 1, yaw: WEST, jump: true });
    expect(state.velocityY).toBe(JUMP_SPEED);
    let highest = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      state = stepMovement(state, { ...idle, moveZ: 1, yaw: WEST });
      expect(state.y).toBeGreaterThanOrEqual(floorHeight(state) - 1e-9);
      highest = Math.max(highest, state.y - floorHeight(state));
    }
    expect(highest).toBeGreaterThan(0.9);
    expect(state.y).toBeCloseTo(floorHeight(state));
  });
});

describe('the bunker', () => {
  it('keeps heads below its ceiling', () => {
    let state = standingAt(BUNKER.x + 5, BUNKER.z);
    const { x, z } = state;
    let highest = -Infinity;
    for (let tick = 0; tick < 60; tick += 1) {
      state = { ...stepMovement(state, { ...idle, jump: true }), stamina: 100 };
      highest = Math.max(highest, state.y);
    }
    expect(highest).toBeGreaterThan(-2.2);
    expect(highest + 1.7).toBeLessThan(BUNKER.ceiling);
    expect(state).toMatchObject({ x, z });
  });

  it('cannot be entered except by the ramp', () => {
    const { x, z, width, depth } = BUNKER;
    const starts: MovementState[] = [];
    for (let along = -0.5; along <= 0.5; along += 0.1) {
      starts.push(
        standingAt(x + along * width, z + depth / 2 + 2),
        standingAt(x + along * width, z - depth / 2 - 2),
        standingAt(x - width / 2 - 2, z + along * depth),
      );
      const ramp = (RAMP.fromX + RAMP.toX) / 2 + along * (RAMP.fromX - RAMP.toX);
      starts.push(standingAt(ramp, RAMP.z + 4), standingAt(ramp, RAMP.z - 4));
    }
    for (const start of starts) {
      // Straight at the nearest side of the earth, jumping all the way.
      const towards =
        Math.abs(start.z - z) > depth / 2 || start.x > x + width / 2
          ? start.z > RAMP.z
            ? SOUTH
            : NORTH
          : EAST;
      let state = start;
      for (let tick = 0; tick < 100; tick += 1) {
        const input = { ...idle, moveZ: 1, moveX: (tick % 20) / 40, yaw: towards };
        state = { ...stepMovement(state, { ...input, sprint: true, jump: true }), stamina: 100 };
        // Whoever slides along to the front of the ramp may walk down, so stop there.
        if (state.x > RAMP.fromX - 0.5) break;
        expect(state.y, `${start.x}, ${start.z}`).toBeGreaterThanOrEqual(0);
        expect(state.y).toBeLessThan(1.3);
      }
    }
  });

  it('is separated from what is above by earth', () => {
    const eye = { x: BUNKER.x, y: 1.65, z: BUNKER.z + BUNKER.depth / 2 + 3 };
    const target = { x: BUNKER.x, y: -2, z: BUNKER.z + 5 };
    const length = Math.hypot(target.y - eye.y, target.z - eye.z);
    const direction = {
      x: 0,
      y: (target.y - eye.y) / length,
      z: (target.z - eye.z) / length,
    };
    expect(raycastStructures(eye, direction, length)).toBeLessThan(length);
  });

  it('has nothing in town that hangs or stands lower than its floor', () => {
    for (const box of STRUCTURES) {
      const { base = 0 } = box;
      expect(base).toBeLessThan(box.height);
      if (base === 0) expect(floorHeight(box), JSON.stringify(box)).toBe(0);
    }
  });
});
