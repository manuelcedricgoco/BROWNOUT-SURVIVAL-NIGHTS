import { expect, it } from 'vitest';
import { distanceSquared, PLACES, SAFEHOUSE, TOWN_PLACE_IDS, VEHICLE_KINDS } from '../src/index';
import { driveTo } from './driver';

/** Around the plaza and at the filling station. */
const STARTS = {
  tricycle: { x: 4, z: -4, yaw: Math.PI / 2 },
  motorcycle: { x: 17, z: 5, yaw: Math.PI },
  policeCar: { x: -18, z: 7, yaw: Math.PI },
  sportsCar: { x: 18, z: 88.5, yaw: -Math.PI / 2 },
};

/** Apart from driving.test.ts, so both run at the same time. */
it.each(VEHICLE_KINDS)(
  'a %s can follow the roads to the safehouse and every place in San Dalisay, and turn round there',
  (kind) => {
    for (const goal of [SAFEHOUSE, ...TOWN_PLACE_IDS.map((id) => PLACES[id])]) {
      const there = driveTo(kind, { ...STARTS[kind], speed: 0 }, goal);
      expect(there, `to ${goal.x}, ${goal.z}`).not.toBeNull();
      if (!there) continue;
      expect(distanceSquared(there.motion, goal)).toBeLessThan(32 ** 2);
      const back = driveTo(kind, there.motion, SAFEHOUSE);
      expect(back, `back from ${goal.x}, ${goal.z}`).not.toBeNull();
    }
  },
  30_000,
);
