import {
  distanceToStructure,
  HEARTS,
  spotAhead,
  TOWN,
  whyNot,
  type Point,
  type StartTownId,
} from '../src/index';
import { untouched } from './untouched';

/** Somewhere near the safehouse where even the largest house fits, whichever way it is turned. */
export function findField(town: StartTownId = 'dalisay'): Point {
  const { x, z } = HEARTS[town].safehouse;
  const now = {
    ...untouched(),
    town,
    players: new Map(),
    zombies: new Map(),
    items: new Map(),
    vehicles: new Map(),
  };
  for (let ring = 6; ring < 90; ring += 1.5) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.15) {
      const at = { x: x + Math.sin(angle) * ring, z: z + Math.cos(angle) * ring };
      // Nobody is pushed out of a wall there.
      if (TOWN.at(at.x, at.z).some((box) => distanceToStructure(at, box) < 0.6)) continue;
      const fits = ([0, 1, 2, 3] as const).every((turn) => {
        return whyNot(now, spotAhead({ ...at, yaw: 0 }, 'ironHouse', turn)) === null;
      });
      if (fits) return at;
    }
  }
  throw new Error('There is no room for a house around the safehouse.');
}
