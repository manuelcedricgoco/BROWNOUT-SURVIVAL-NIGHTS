import {
  BUILDINGS,
  BULWARK,
  isLand,
  mountainHeight,
  ROADS,
  SHAPE_STRUCTURES,
  WORLD,
  type Point,
  type Rectangle,
} from '@brownout/shared';
import { biomeAt, isShore, type Biome } from '../environment/biomes';

/** One pixel of the map is this many metres. Roads would disappear on a coarser one. */
const METRES = 4;
export const MAP_SIZE = {
  width: (WORLD.maxX - WORLD.minX) / METRES,
  height: (WORLD.maxZ - WORLD.minZ) / METRES,
} as const;

type Colour = readonly [red: number, green: number, blue: number];

const SEA: Colour = [28, 47, 54];
const SHALLOWS: Colour = [42, 68, 73];
const LAND: Readonly<Record<Biome, Colour>> = {
  plains: [92, 112, 66],
  highland: [68, 92, 66],
  city: [112, 72, 58],
  ash: [104, 100, 94],
};
const BEACH: Colour = [158, 143, 104];
const ROCK: Colour = [118, 112, 98];
const ROAD: Colour = [196, 182, 146];
const HOUSE: Colour = [52, 48, 42];
const WALL: Colour = [214, 92, 66];

/** Where something lies on the map, as shares of its width and height. North is up. */
export function onMap({ x, z }: Point): { readonly left: number; readonly top: number } {
  return {
    left: (x - WORLD.minX) / (WORLD.maxX - WORLD.minX),
    top: (WORLD.maxZ - z) / (WORLD.maxZ - WORLD.minZ),
  };
}

function colourAt(x: number, z: number): Colour {
  if (!isLand(x, z)) return isShore(x, z, 8) || isLand(x + 8, z + 8) ? SHALLOWS : SEA;
  const height = mountainHeight(x, z);
  if (height > 0) {
    // Higher rock is lighter.
    const light = 0.62 + height / 45;
    return [ROCK[0] * light, ROCK[1] * light, ROCK[2] * light];
  }
  return isShore(x, z, METRES) ? BEACH : LAND[biomeAt(x, z)];
}

/** The picture of the island, row by row from the northwest, four bytes to a pixel. */
export function paintMap(): Uint8ClampedArray<ArrayBuffer> {
  const { width, height } = MAP_SIZE;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const set = (column: number, row: number, [red, green, blue]: Colour): void => {
    pixels.set([red, green, blue, 255], (row * width + column) * 4);
  };
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const x = WORLD.minX + (column + 0.5) * METRES;
      const z = WORLD.maxZ - (row + 0.5) * METRES;
      set(column, row, colourAt(x, z));
    }
  }
  const fill = (area: Rectangle, colour: Colour): void => {
    const west = Math.round((area.x - area.width / 2 - WORLD.minX) / METRES);
    const north = Math.round((WORLD.maxZ - area.z - area.depth / 2) / METRES);
    const across = Math.max(1, Math.round(area.width / METRES));
    const down = Math.max(1, Math.round(area.depth / METRES));
    for (let row = Math.max(0, north); row < Math.min(height, north + down); row += 1) {
      for (let column = Math.max(0, west); column < Math.min(width, west + across); column += 1) {
        set(column, row, colour);
      }
    }
  };
  for (const road of ROADS) fill(road, ROAD);
  for (const building of BUILDINGS) fill(building, HOUSE);
  for (const wall of SHAPE_STRUCTURES) {
    if (wall.kind === 'bulwark') fill({ ...wall, depth: BULWARK.thickness }, WALL);
  }
  return pixels;
}

let painted: Uint8ClampedArray<ArrayBuffer> | null = null;

export function drawMap(canvas: HTMLCanvasElement): void {
  const { width, height } = MAP_SIZE;
  Object.assign(canvas, { width, height });
  painted ??= paintMap();
  canvas.getContext('2d')?.putImageData(new ImageData(painted, width, height), 0, 0);
}
