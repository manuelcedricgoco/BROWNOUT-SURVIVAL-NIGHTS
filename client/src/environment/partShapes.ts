import {
  BUILD,
  DOORWAY,
  OPENING,
  PART_IDS,
  PARTS,
  SILL_HEIGHT,
  WINDOW_TOP,
  type PartId,
} from '@brownout/shared';
import type { MeshSketch } from './MeshSketch';

/**
 * What players build, in simple shapes, until the models are here. Walls stand on the floor along x with their middle at x = 0. A roof
 * lies over a square, with the floor of the room at y = 0.
 */

const LONG = BUILD.square + BUILD.thickness;
const { height: HIGH, thickness: THICK } = BUILD;

type Paint = (
  color: string,
  size: readonly [number, number, number],
  at: readonly [number, number, number],
  tilt?: number,
) => void;

/** The solid pieces of a wall with a hole in the middle, or without: width, bottom, top and middle of each. */
function piecesOf(
  shape: string,
): (readonly [width: number, bottom: number, top: number, x: number])[] {
  if (shape !== 'door' && shape !== 'window') return [[LONG, 0, HIGH, 0]];
  const side = (LONG - OPENING) / 2;
  const top = shape === 'door' ? DOORWAY : WINDOW_TOP;
  const pieces: (readonly [number, number, number, number])[] = [
    [side, 0, HIGH, -(LONG - side) / 2],
    [side, 0, HIGH, (LONG - side) / 2],
    [OPENING, top, HIGH, 0],
  ];
  if (shape === 'window') pieces.push([OPENING, 0, SILL_HEIGHT, 0]);
  return pieces;
}

function paintWall(paint: Paint, shape: string, isWood: boolean): void {
  const [color, dark, frame] = isWood
    ? (['#96744a', '#7d5e3a', '#5f4629'] as const)
    : (['#8b989c', '#728086', '#5f4629'] as const);
  for (const [width, bottom, top, x] of piecesOf(shape)) {
    const [tall, y] = [top - bottom, (top + bottom) / 2];
    paint(color, [width, tall, THICK * 0.5], [x, y, 0]);
    if (isWood) {
      // Boards lie across, with gaps between them.
      for (let line = Math.ceil(bottom / 0.32) * 0.32; line < top - 0.05; line += 0.32) {
        if (line > bottom + 0.05) paint(dark, [width, 0.04, THICK * 0.6], [x, line, 0]);
      }
    } else {
      // Ribs of the sheets stand upright.
      for (let rib = -width / 2 + 0.12; rib < width / 2; rib += 0.24) {
        paint(dark, [0.08, tall, THICK * 0.7], [x + rib, y, 0]);
      }
    }
  }
  for (const side of [-1, 1])
    paint(frame, [0.14, HIGH, THICK], [side * (LONG / 2 - 0.07), HIGH / 2, 0]);
}

function paintRoof(paint: Paint, isWood: boolean): void {
  const { square } = BUILD;
  const [color, dark] = isWood
    ? (['#8a6a42', '#6d5030'] as const)
    : (['#8d5f48', '#74492f'] as const);
  paint(color, [square, 0.1, square], [0, HIGH + 0.07, 0]);
  for (let line = -square / 2 + 0.2; line < square / 2; line += 0.4) {
    paint(
      dark,
      [isWood ? square : 0.1, 0.05, isWood ? 0.05 : square],
      isWood ? [0, HIGH + 0.13, line] : [line, HIGH + 0.13, 0],
    );
  }
  for (const side of [-1, 1]) paint('#5f4629', [square, 0.12, 0.1], [0, HIGH - 0.03, side * 0.8]);
}

function paintBarricade(paint: Paint): void {
  const { barricade: high } = BUILD;
  for (const x of [-1.2, 0, 1.2]) paint('#5f4629', [0.12, high, 0.14], [x, high / 2, 0]);
  paint('#96744a', [LONG, 0.26, 0.06], [0, 0.32, 0.08]);
  paint('#8a6a42', [LONG, 0.26, 0.06], [0, 0.66, 0.08]);
  paint('#a5814f', [LONG, 0.2, 0.06], [0, high - 0.12, 0.08]);
  paint('#7d5e3a', [LONG * 0.8, 0.16, 0.06], [0, 0.5, -0.08], 0.3);
}

export function drawPart(sketch: MeshSketch, id: PartId, only?: string): void {
  const { shape, material } = PARTS[id];
  const paint: Paint = (color, [width, height, depth], [x, y, z], tilt = 0) => {
    sketch.box(only ?? color, width, height, depth, { x, y, z, rotateZ: tilt });
  };
  if (shape === 'roof') paintRoof(paint, material === 'wood');
  else if (shape === 'barricade') paintBarricade(paint);
  else paintWall(paint, shape, material === 'wood');
}

/** The same without any detail, for the outline of what is about to be built. */
export function drawOutline(sketch: MeshSketch, id: PartId): void {
  const { shape } = PARTS[id];
  const white = '#ffffff';
  if (shape === 'roof')
    sketch.box(white, BUILD.square - 0.1, 0.12, BUILD.square - 0.1, { y: HIGH + 0.06 });
  else if (shape === 'barricade')
    sketch.box(white, LONG, BUILD.barricade, 0.16, { y: BUILD.barricade / 2 });
  else {
    for (const [width, bottom, top, x] of piecesOf(shape)) {
      sketch.box(white, width - 0.02, top - bottom - 0.02, THICK, { x, y: (top + bottom) / 2 });
    }
  }
}

export const PART_SHAPES = Object.fromEntries(
  PART_IDS.map((id) => [id, (sketch: MeshSketch) => drawPart(sketch, id)]),
) as Readonly<Record<PartId, (sketch: MeshSketch) => void>>;
