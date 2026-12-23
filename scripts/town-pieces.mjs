// Writes down for Blender what the town is made of. Runs through tsx: see scripts/assets.mjs.
import { writeFileSync } from 'node:fs';
import {
  BUILDINGS,
  BUNKER,
  PLACES,
  PLAZA,
  RAMP,
  ROADS,
  SAFEHOUSE,
  WATER_SOURCES,
} from '@brownout/shared';
import { PADDIES, townPieces } from '../client/src/environment/townPieces.ts';

const placed = townPieces();
const pieces = [...new Map(placed.map(({ piece }) => [piece.name, piece])).values()];
const box = ({ x, z, width, depth }) => ({ x, z, width, depth });
const town = {
  pieces,
  buildings: BUILDINGS.map(({ place, ...building }) => ({ place, ...box(building) })),
  bunker: BUNKER,
  ramp: RAMP,
  ground: {
    roads: ROADS.map(box),
    plaza: box(PLAZA),
    paddies: PADDIES,
    lakes: WATER_SOURCES.filter(({ kind }) => kind === 'water').map(box),
    base: box(PLACES.base),
    yards: [
      box(SAFEHOUSE),
      ...placed
        .filter(({ piece }) =>
          [
            'house',
            'bahayKubo',
            'sariSari',
            'church',
            'municipalHall',
            'clinic',
            'garage',
            'fillingStation',
          ].includes(piece.kind),
        )
        .map(({ piece, x, z, turn }) => {
          const sideways = Math.abs(Math.sin(turn)) > 0.5;
          return { x, z, width: piece.size[sideways ? 2 : 0], depth: piece.size[sideways ? 0 : 2] };
        }),
      ...BUILDINGS.map(box),
    ],
  },
};
writeFileSync(
  new URL('../assets-src/blender/town.json', import.meta.url),
  `${JSON.stringify(town, null, 1)}\n`,
);
console.log(`${pieces.length} pieces, ${placed.length} places`);
