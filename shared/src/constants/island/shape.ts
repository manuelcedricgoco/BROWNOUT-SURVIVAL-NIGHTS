import type { Rectangle } from '../buildings.js';
import type { Structure } from '../world.js';
import { BULWARK, ISLAND_ROADS, OUTSIDE_SITES, TOWN_SITES, VOLCANO, WORLD } from './layout.js';

/** The coast and the mountains follow squares of this many metres. */
export const CELL = 8;

type Line = readonly (readonly [x: number, z: number])[];

/** Clockwise from the northwest. Land also reaches out to whatever layout.ts puts beyond it. */
const COAST: Line = [
  [-66, 594],
  [-2, 623],
  [72, 574],
  [145, 565],
  [218, 594],
  [255, 565],
  [228, 458],
  [237, 361],
  [292, 303],
  [273, 206],
  [200, 128],
  [136, 70],
  [127, -26],
  [154, -94],
  [154, -181],
  [154, -240],
  [209, -255],
  [264, -240],
  [328, -211],
  [383, -240],
  [448, -259],
  [548, -288],
  [558, -337],
  [521, -385],
  [594, -434],
  [603, -501],
  [576, -569],
  [530, -531],
  [493, -482],
  [429, -472],
  [374, -405],
  [310, -346],
  [328, -434],
  [292, -443],
  [255, -366],
  [191, -327],
  [99, -352],
  [26, -356],
  [-48, -327],
  [-57, -249],
  [-11, -197],
  [7, -143],
  [-39, -127],
  [-57, -201],
  [-97, -197],
  [-130, -123],
  [-167, -85],
  [-194, 12],
  [-213, 148],
  [-176, 186],
  [-148, 119],
  [-103, 124],
  [-112, 225],
  [-93, 342],
  [-103, 439],
];

/** The middle lines of the mountains. */
const RIDGES: readonly Line[] = [
  [
    [4, 516],
    [14, 346],
    [4, 286],
    [4, 156],
  ],
  [
    [100, 346],
    [90, 300],
  ],
  [
    [160, 214],
    [150, 176],
  ],
  [
    [36, 184],
    [36, 164],
  ],
  [
    [120, 520],
    [160, 500],
  ],
  [
    [256, 456],
    [252, 356],
    [270, 266],
    [240, 186],
    [230, 76],
  ],
  [
    [150, 36],
    [160, -74],
  ],
  [
    [-172, 146],
    [-180, 116],
  ],
  [
    [-136, 40],
    [-136, 16],
  ],
  [
    [-140, -30],
    [-138, -104],
  ],
  [
    [230, -262],
    [320, -240],
    [390, -314],
  ],
];
/** Mountains are made of layers this high, so that a few models are enough for all of them. */
export const LAYER = 4;
/** Height of the steps of a mountain from the middle outwards, and how far from the middle line each reaches. */
const STEPS = [
  { within: 13, height: 5 * LAYER },
  { within: 22, height: 3 * LAYER },
  { within: 31, height: 2 * LAYER },
] as const;
/** Free ground beside roads and around towns and places. */
const VERGE = { road: 9, town: 6, place: 9 } as const;
/** Land beside roads and around towns and places, where the outline is narrower than that. */
const SHORE = { road: 13, town: 8, place: 8 } as const;

/** The same pattern on every device. From 0 to 1. */
export function noise(x: number, z: number): number {
  const value = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function isInside(x: number, z: number, line: Line): boolean {
  let inside = false;
  let [previousX, previousZ] = line[line.length - 1] ?? [0, 0];
  for (const [nextX, nextZ] of line) {
    const crosses = nextZ > z !== previousZ > z;
    if (crosses && x < ((previousX - nextX) * (z - nextZ)) / (previousZ - nextZ) + nextX) {
      inside = !inside;
    }
    [previousX, previousZ] = [nextX, nextZ];
  }
  return inside;
}

/** Distance from a point to a rectangle, 0 inside it. Along the longer axis, which keeps corners square. */
function beyond(x: number, z: number, area: Rectangle): number {
  return Math.max(0, Math.abs(x - area.x) - area.width / 2, Math.abs(z - area.z) - area.depth / 2);
}

function distanceToLine(x: number, z: number, line: Line): number {
  let nearest = Infinity;
  for (let index = 1; index < line.length; index += 1) {
    const [fromX, fromZ] = line[index - 1] ?? [0, 0];
    const [toX, toZ] = line[index] ?? [0, 0];
    const [dx, dz] = [toX - fromX, toZ - fromZ];
    const along = ((x - fromX) * dx + (z - fromZ) * dz) / (dx * dx + dz * dz);
    const share = Math.max(0, Math.min(1, along));
    nearest = Math.min(nearest, Math.hypot(x - fromX - share * dx, z - fromZ - share * dz));
  }
  return nearest;
}

const TOWNS = Object.values(TOWN_SITES);
const PLACES = Object.values(OUTSIDE_SITES);

function isWithin(x: number, z: number, room: typeof VERGE | typeof SHORE): boolean {
  return (
    ISLAND_ROADS.some((road) => beyond(x, z, road) < room.road) ||
    TOWNS.some((town) => beyond(x, z, town) < room.town) ||
    PLACES.some((place) => beyond(x, z, place) < room.place)
  );
}

/** Height of the mountain at the middle of a square of land, or 0 where one can walk. */
function raise(x: number, z: number): number {
  if (isWithin(x, z, VERGE)) return 0;
  const crater = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (crater < VOLCANO.radius)
    return crater < 8 ? 4 * LAYER : Math.max(2, 6 - Math.floor(crater / 9)) * LAYER;
  // Both sides of the Bulwark stay open, or its smaller gaps would lead nowhere.
  if (Math.abs(z - BULWARK.z) < 14) return 0;
  const middle = Math.min(...RIDGES.map((ridge) => distanceToLine(x, z, ridge)));
  const rough = middle + noise(Math.floor(x / 16), Math.floor(z / 16)) * 11;
  return STEPS.find(({ within }) => rough < within)?.height ?? 0;
}

const COLUMNS = (WORLD.maxX - WORLD.minX) / CELL;
const ROWS = (WORLD.maxZ - WORLD.minZ) / CELL;
const SEA = -1;

/** Height of the mountain in every square, 0 for open land and SEA for the sea. */
const SQUARES: readonly number[] = Array.from({ length: COLUMNS * ROWS }, (_, index) => {
  const x = WORLD.minX + ((index % COLUMNS) + 0.5) * CELL;
  const z = WORLD.minZ + (Math.floor(index / COLUMNS) + 0.5) * CELL;
  if (!isInside(x, z, COAST) && !isWithin(x, z, SHORE)) return SEA;
  return raise(x, z);
});

function squareAt(column: number, row: number): number {
  if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) return SEA;
  return SQUARES[row * COLUMNS + column] ?? SEA;
}

function heightAt(x: number, z: number): number {
  return squareAt(Math.floor((x - WORLD.minX) / CELL), Math.floor((z - WORLD.minZ) / CELL));
}

export function isLand(x: number, z: number): boolean {
  return heightAt(x, z) !== SEA;
}

/** Height of the mountain at a point, 0 where one can walk and at sea. */
export function mountainHeight(x: number, z: number): number {
  return Math.max(0, heightAt(x, z));
}

/** Only the sea along the coast. Nobody gets any further out. */
function isCoast(column: number, row: number): boolean {
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (squareAt(column + dx, row + dz) !== SEA) return true;
    }
  }
  return false;
}

/** Joins squares of the same height into as few boxes as is easy. */
function boxes(): Structure[] {
  const found: Structure[] = [];
  const done = new Set<number>();
  const kindOf = (column: number, row: number): number => {
    const height = squareAt(column, row);
    return height === SEA && !isCoast(column, row) ? 0 : height;
  };
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const height = kindOf(column, row);
      if (height === 0 || done.has(row * COLUMNS + column)) continue;
      const fits = (x: number, z: number): boolean =>
        x < COLUMNS && z < ROWS && kindOf(x, z) === height && !done.has(z * COLUMNS + x);
      let width = 1;
      // Long boxes would lie in many squares of a StructureSet, and reach far out of their district.
      while (width < 5 && fits(column + width, row)) width += 1;
      let depth = 1;
      const isRowFree = (z: number): boolean =>
        Array.from({ length: width }, (_, x) => fits(column + x, z)).every(Boolean);
      while (depth < 5 && isRowFree(row + depth)) depth += 1;
      for (let z = row; z < row + depth; z += 1) {
        for (let x = column; x < column + width; x += 1) done.add(z * COLUMNS + x);
      }
      const box = {
        x: WORLD.minX + (column + width / 2) * CELL,
        z: WORLD.minZ + (row + depth / 2) * CELL,
        width: width * CELL,
        depth: depth * CELL,
      };
      found.push(
        height === SEA
          ? { kind: 'sea', ...box, height: 3, seeThrough: true }
          : { kind: 'mountain', ...box, height },
      );
    }
  }
  return found;
}

/** The Bulwark from coast to coast, without its gaps. */
function bulwark(): Structure[] {
  const { z, thickness, height, gaps } = BULWARK;
  const parts: Structure[] = [];
  const add = (from: number, to: number): void => {
    if (to - from < 0.5) return;
    parts.push({
      kind: 'bulwark',
      x: (from + to) / 2,
      z,
      width: to - from,
      depth: thickness,
      height,
    });
  };
  const ends = gaps.flatMap(({ at, width }) => [at - width / 2, at + width / 2]);
  let start: number | null = null;
  for (let x: number = WORLD.minX; x < WORLD.maxX; x += CELL) {
    if (!isLand(x + CELL / 2, z)) {
      if (start !== null) add(start, x);
      start = null;
      continue;
    }
    start ??= x;
    const cuts = ends.filter((end) => end > x && end <= x + CELL).sort((a, b) => a - b);
    for (const cut of cuts) {
      const opens = gaps.some(({ at, width }) => at - width / 2 === cut);
      if (opens) add(start, cut);
      start = cut;
    }
    // Pieces no longer than a district.
    const inGap = gaps.some(({ at, width }) => Math.abs(x + CELL - at) < width / 2);
    if (!inGap && x + CELL - start >= 24) {
      add(start, x + CELL);
      start = x + CELL;
    }
  }
  return parts;
}

/** The sea along the coast, the mountains and the Bulwark. */
export const SHAPE_STRUCTURES: readonly Structure[] = [...boxes(), ...bulwark()];
