import { expect, it } from 'vitest';
import { distanceSquared, PLACE_IDS, PLACES, SAFEHOUSE, VEHICLE_KINDS } from '../src/index';
import { driveTo, parked } from './driver';

/** Apart from driving.test.ts, so both run at the same time. */
it.each(VEHICLE_KINDS)(
  'a %s can follow the roads to the safehouse and every place, and turn round there',
  (kind) => {
    for (const goal of [SAFEHOUSE, ...PLACE_IDS.map((id) => PLACES[id])]) {
      const there = driveTo(kind, parked(kind), goal);
      expect(there, `to ${goal.x}, ${goal.z}`).not.toBeNull();
      if (!there) continue;
      expect(distanceSquared(there.motion, goal)).toBeLessThan(32 ** 2);
      const back = driveTo(kind, there.motion, SAFEHOUSE);
      expect(back, `back from ${goal.x}, ${goal.z}`).not.toBeNull();
    }
  },
  30_000,
);
