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
/** Doorways are this high, in metres; above them the wall goes on. */
export const DOORWAY = 2.4;
/** Those wider than 3.5 m, as for a truck. */
export const WIDE_DOORWAY = 3.2;
const THICKNESS = 0.4;

/** A gap in a wall. `at` is where its middle lies along the wall, in world coordinates. */
export interface Gap {
  readonly at: number;
  readonly width?: number;
}

export type Side = 'north' | 'east' | 'south' | 'west';
export type Gaps = Partial<Record<Side, readonly Gap[]>>;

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
  openings: readonly Gap[] = [],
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
  openings: Gaps,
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

/** What fills the gaps in a wall, as wide as the wall is thick. */
export function gapsAlong(
  axis: 'x' | 'z',
  line: number,
  openings: readonly Gap[],
  thickness = THICKNESS,
): Rectangle[] {
  return openings.map(({ at, width = OPENING }) =>
    axis === 'x'
      ? { x: at, z: line, width, depth: thickness }
      : { x: line, z: at, width: thickness, depth: width },
  );
}

/** The same for the four outer walls of a building. */
export function gapsAround(
  { x, z, width, depth }: Rectangle,
  openings: Gaps,
  thickness = THICKNESS,
): Rectangle[] {
  const half = thickness / 2;
  return [
    ...gapsAlong('x', z + depth / 2 - half, openings.north ?? [], thickness),
    ...gapsAlong('x', z - depth / 2 + half, openings.south ?? [], thickness),
    ...gapsAlong('z', x - width / 2 + half, openings.west ?? [], thickness),
    ...gapsAlong('z', x + width / 2 - half, openings.east ?? [], thickness),
  ];
}

export type Box = readonly [x: number, z: number, width: number, depth: number];

/** Too high to climb, also from a counter, or small enough for zombies to reach whoever stands on it. */
const HEIGHTS = { bed: 0.6, desk: 0.8, counter: 0.95, faucet: 0.95, shelf: 2.3 } as const;

export function furnish(kind: keyof typeof HEIGHTS, boxes: readonly Box[], floor = 0): Structure[] {
  return boxes.map(([x, z, width, depth]) => {
    const box = { kind, x, z, width, depth, height: floor + HEIGHTS[kind] };
    return floor === 0 ? box : { ...box, base: floor };
  });
}
