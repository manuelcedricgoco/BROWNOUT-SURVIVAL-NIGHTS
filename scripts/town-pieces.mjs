// Writes down for Blender what the island is made of. Runs through tsx: see scripts/assets.mjs.
import { writeFileSync } from 'node:fs';
import { BUNKER, PLANS, RAMP } from '@brownout/shared';
import { lintels, townPieces } from '../client/src/environment/townPieces.ts';

const placed = townPieces();
const pieces = [...new Map(placed.map(({ piece }) => [piece.name, piece])).values()];
/** Seen from above, without the noise of adding up fractions. */
const box = ({ x, z, width, depth }) =>
  Object.fromEntries(
    Object.entries({ x, z, width, depth }).map(([key, value]) => [
      key,
      Math.round(value * 1e4) / 1e4,
    ]),
  );
const plans = Object.fromEntries(
  Object.entries(PLANS).map(([id, { structures }]) => {
    const [walls, sills] = ['planWall', 'sill'].map((wanted) =>
      structures.filter(({ kind }) => kind === wanted),
    );
    const gaps = lintels(walls, sills).map(({ at, bottom, ...size }) => ({
      ...box({ ...at, ...size }),
      bottom,
    }));
    return [id, { walls: walls.map(box), sills: sills.map(box), lintels: gaps }];
  }),
);
writeFileSync(
  new URL('../assets-src/blender/town.json', import.meta.url),
  `${JSON.stringify({ pieces, plans, bunker: BUNKER, ramp: RAMP }, null, 1)}\n`,
);
console.log(`${pieces.length} pieces, ${placed.length} places`);
