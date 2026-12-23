import type { Structure, StructureKind } from './world.js';

/** x and z are the centre. */
export interface Rectangle {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

/** Narrowest gap every kind of zombie fits through, wherever it falls on the grid of their paths. */
export const OPENING = 2.4;
const THICKNESS = 0.4;

/** A gap in a wall. `at` is where its middle lies along the wall, in world coordinates. */
export interface Opening {
  readonly at: number;
  readonly width?: number;
}

type Side = 'north' | 'east' | 'south' | 'west';

interface WallStyle {
  readonly kind: StructureKind;
  readonly height: number;
  readonly thickness?: number;
}

/** A straight wall from one point to another along an axis, with gaps. `line` is its other coordinate. */
export function wallAlong(
  axis: 'x' | 'z',
  line: number,
  [from, to]: readonly [number, number],
  { kind, height, thickness = THICKNESS }: WallStyle,
  openings: readonly Opening[] = [],
): Structure[] {
  const walls: Structure[] = [];
  const add = (start: number, end: number): void => {
    const length = end - start;
    if (length < 0.05) return;
    const middle = (start + end) / 2;
    const seeThrough = kind === 'fence' ? { seeThrough: true } : {};
    walls.push(
      axis === 'x'
        ? { kind, x: middle, z: line, width: length, depth: thickness, height, ...seeThrough }
        : { kind, x: line, z: middle, width: thickness, depth: length, height, ...seeThrough },
    );
  };
  let start = from;
  for (const { at, width = OPENING } of [...openings].sort((a, b) => a.at - b.at)) {
    add(start, at - width / 2);
    start = at + width / 2;
  }
  add(start, to);
  return walls;
}

/** The four outer walls of a building, inside its rectangle. */
export function wallsAround(
  { x, z, width, depth }: Rectangle,
  style: WallStyle,
  openings: Partial<Record<Side, readonly Opening[]>>,
): Structure[] {
  const half = (style.thickness ?? THICKNESS) / 2;
  const [west, east] = [x - width / 2 + half, x + width / 2 - half];
  const [south, north] = [z - depth / 2 + half, z + depth / 2 - half];
  const alongX = [x - width / 2, x + width / 2] as const;
  // Between the other two, so the corners do not overlap.
  const alongZ = [south + half, north - half] as const;
  return [
    ...wallAlong('x', north, alongX, style, openings.north),
    ...wallAlong('x', south, alongX, style, openings.south),
    ...wallAlong('z', west, alongZ, style, openings.west),
    ...wallAlong('z', east, alongZ, style, openings.east),
  ];
}
