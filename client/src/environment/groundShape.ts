import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CELL, isLand, mountainHeight } from '@brownout/shared';
import { withoutHoles } from './interiors';
import { squareOf } from './townPieces';

/** The ground has few details, so larger pieces of it save draw calls. In metres. */
export const GROUND_SIZE = 80;
/** The sea lies a little lower than the land. */
export const SEA_LEVEL = -0.5;

type Cover = 'land' | 'sea' | 'hidden';

function coverAt(x: number, z: number): Cover {
  if (!isLand(x, z)) return 'sea';
  // Nobody sees what lies under a mountain.
  return mountainHeight(x, z) > 0 ? 'hidden' : 'land';
}

/** Whether there is anything but the sea in a square. */
export function hasLand(key: string): boolean {
  const { x, z } = squareOf(key, GROUND_SIZE);
  for (let dx = CELL / 2; dx < GROUND_SIZE; dx += CELL) {
    for (let dz = CELL / 2; dz < GROUND_SIZE; dz += CELL) {
      if (isLand(x - GROUND_SIZE / 2 + dx, z - GROUND_SIZE / 2 + dz)) return true;
    }
  }
  return false;
}

/** One square of flat ground without its holes, the sea beside it, and the bank in between. Its picture covers it once. */
export function groundShape(key: string): VertexData {
  const [positions, normals, uvs, indices]: [number[], number[], number[], number[]] = [
    [],
    [],
    [],
    [],
  ];
  const square = squareOf(key, GROUND_SIZE);
  const [west, south] = [square.x - GROUND_SIZE / 2, square.z - GROUND_SIZE / 2];
  /** Corners run clockwise, seen from the side that is drawn. */
  const face = (
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
  ): void => {
    const first = positions.length / 3;
    for (const [x, y, z] of corners) {
      positions.push(x, y, z);
      normals.push(...normal);
      uvs.push((x - west) / GROUND_SIZE, (z - south) / GROUND_SIZE);
    }
    indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
  };
  const flat = (fromX: number, toX: number, fromZ: number, toZ: number, y: number): void =>
    face(
      [
        [fromX, y, fromZ],
        [fromX, y, toZ],
        [toX, y, toZ],
        [toX, y, fromZ],
      ],
      [0, 1, 0],
    );

  const cells = GROUND_SIZE / CELL;
  const rows = Array.from({ length: cells }, (_, row) =>
    Array.from({ length: cells }, (_none, column) =>
      coverAt(west + (column + 0.5) * CELL, south + (row + 0.5) * CELL),
    ),
  );
  let row = 0;
  while (row < cells) {
    const kinds = rows[row] ?? [];
    let next = row + 1;
    while (next < cells && rows[next]?.every((kind, column) => kind === kinds[column])) next += 1;
    const [fromZ, toZ] = [south + row * CELL, south + next * CELL];
    let column = 0;
    while (column < cells) {
      const kind = kinds[column];
      let end = column + 1;
      while (end < cells && kinds[end] === kind) end += 1;
      const [fromX, toX] = [west + column * CELL, west + end * CELL];
      if (kind === 'sea') flat(fromX, toX, fromZ, toZ, SEA_LEVEL);
      if (kind === 'land') {
        for (const piece of withoutHoles({ fromX, toX, fromZ, toZ })) {
          flat(piece.fromX, piece.toX, piece.fromZ, piece.toZ, 0);
        }
      }
      column = end;
    }
    row = next;
  }
  rows.forEach((kinds, z) =>
    kinds.forEach((kind, x) => {
      if (kind !== 'sea') bank(west + x * CELL, south + z * CELL);
    }),
  );

  /** The sides of a square of land that has the sea beside it. */
  function bank(x: number, z: number): void {
    const [toX, toZ] = [x + CELL, z + CELL];
    const isSea = (dx: number, dz: number): boolean =>
      !isLand(x + CELL / 2 + dx * CELL, z + CELL / 2 + dz * CELL);
    const down = SEA_LEVEL;
    if (isSea(0, 1))
      face(
        [
          [toX, down, toZ],
          [toX, 0, toZ],
          [x, 0, toZ],
          [x, down, toZ],
        ],
        [0, 0, 1],
      );
    if (isSea(0, -1))
      face(
        [
          [x, down, z],
          [x, 0, z],
          [toX, 0, z],
          [toX, down, z],
        ],
        [0, 0, -1],
      );
    if (isSea(1, 0))
      face(
        [
          [toX, down, z],
          [toX, 0, z],
          [toX, 0, toZ],
          [toX, down, toZ],
        ],
        [1, 0, 0],
      );
    if (isSea(-1, 0))
      face(
        [
          [x, down, toZ],
          [x, 0, toZ],
          [x, 0, z],
          [x, down, z],
        ],
        [-1, 0, 0],
      );
  }

  const data = new VertexData();
  Object.assign(data, { positions, normals, uvs, indices });
  return data;
}
