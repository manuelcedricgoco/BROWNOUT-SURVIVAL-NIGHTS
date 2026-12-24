import type { ContainerKind } from '@brownout/shared';
import { CONTAINER_SIZES } from '@brownout/shared';
import type { MeshSketch } from './MeshSketch';

/**
 * Doors, windows, boards and containers in simple shapes, until their models are here. All have their front at +z and stand on
 * the floor. A leaf of a door begins at its hinge, at x = 0.
 */

/** Of a leaf as it is drawn. Each door stretches it to its own size. */
export const LEAF = { width: 1.2, height: 2.4 } as const;
/** Of a window as it is drawn, from the sill up. */
export const WINDOW = { width: 2.4, height: 1.3 } as const;
/** How long boards are drawn. */
export const BOARD_LENGTH = 2.8;

/** How long a ladder is drawn. It is stretched to reach a little over its roof. */
export const LADDER_LENGTH = 4.4;

export type DoorMaterial = 'bamboo' | 'wood' | 'steel';

const DOOR_COLORS: Readonly<Record<DoorMaterial, readonly [string, string]>> = {
  bamboo: ['#b89a62', '#8a7146'],
  wood: ['#7b5637', '#59402a'],
  steel: ['#76838a', '#4f5a60'],
};

function box(
  sketch: MeshSketch,
  color: string,
  [width, height, depth]: readonly [number, number, number],
  [x, y, z]: readonly [number, number, number],
  turn = 0,
): void {
  sketch.box(color, width, height, depth, { x, y, z, rotateZ: turn });
}

function leaf(sketch: MeshSketch, material: DoorMaterial): void {
  const [color, dark] = DOOR_COLORS[material];
  const { width, height } = LEAF;
  const middle = width / 2;
  box(sketch, color, [width - 0.02, height - 0.04, 0.07], [middle, height / 2, 0]);
  for (const y of [0.35, height / 2, height - 0.3]) {
    box(sketch, dark, [width - 0.06, 0.12, 0.1], [middle, y, 0]);
  }
  box(sketch, '#c9b36a', [0.06, 0.16, 0.18], [width - 0.14, 1.05, 0]);
}

/** What still hangs on the hinges of a broken door. */
function remains(sketch: MeshSketch, material: DoorMaterial): void {
  const [color, dark] = DOOR_COLORS[material];
  box(sketch, color, [0.16, 1.1, 0.07], [0.08, 0.6, 0], 0.05);
  box(sketch, dark, [0.24, 0.34, 0.08], [0.1, 2.1, 0], -0.3);
  box(sketch, color, [0.8, 0.05, 0.16], [0.5, 0.03, -0.35]);
}

function windowFrame(sketch: MeshSketch): void {
  const { width, height } = WINDOW;
  for (const y of [0.04, height - 0.04]) {
    box(sketch, '#d8cfb8', [width, 0.08, 0.12], [0, y, 0]);
  }
  for (const x of [-width / 2 + 0.04, 0, width / 2 - 0.04]) {
    box(sketch, '#cbbfa6', [0.08, height, 0.1], [x, height / 2, 0]);
  }
}

function shards(sketch: MeshSketch): void {
  const { width, height } = WINDOW;
  for (const [x, y, size, turn] of [
    [-width / 2 + 0.16, 0.16, 0.24, 0.5],
    [-0.2, 0.13, 0.18, 0.9],
    [0.24, height - 0.16, 0.24, 0.4],
    [width / 2 - 0.16, 0.2, 0.28, 0.2],
  ] as const) {
    box(sketch, '#a9c4c9', [size, size, 0.02], [x, y, 0], turn);
  }
}

/** Middle of each board, in the order in which they are nailed on. */
const PLANK_HEIGHTS = [0.95, 1.65, 0.4] as const;
export const PLATE_HEIGHT = 1.1;
export const PLANKS = PLANK_HEIGHTS.length;

export function placeOfPlank(index: number): { y: number; z: number; tilt: number } {
  return { y: PLANK_HEIGHTS[index] ?? 0, z: index * 0.04, tilt: (index - 1) * 0.09 };
}

function plate(sketch: MeshSketch): void {
  box(sketch, '#7f898f', [BOARD_LENGTH - 0.2, 1.3, 0.04], [0, PLATE_HEIGHT, 0]);
  for (const side of [-1, 1]) {
    for (const y of [0.6, 1.1, 1.6]) {
      box(sketch, '#c9d0d4', [0.08, 0.08, 0.07], [side * (BOARD_LENGTH / 2 - 0.22), y, 0]);
    }
  }
}

const BODIES: Readonly<Record<ContainerKind, readonly [string, string]>> = {
  cabinet: ['#7a5c3c', '#5c432b'],
  drawers: ['#8a6a48', '#644a30'],
  freezer: ['#d5dad8', '#a8b1b1'],
  medicineCabinet: ['#dfe6e0', '#8fb3a4'],
  weaponCase: ['#4c5a3c', '#333d29'],
  crate: ['#7a5c36', '#94724a'],
};

function container(sketch: MeshSketch, kind: ContainerKind, open: boolean): void {
  const { width, depth, height } = CONTAINER_SIZES[kind];
  const [color, trim] = BODIES[kind];
  const front = depth / 2;
  const lidded = kind === 'freezer' || kind === 'weaponCase' || kind === 'crate';
  if (lidded) {
    box(sketch, color, [width - 0.04, height - 0.1, depth - 0.04], [0, (height - 0.1) / 2, 0]);
    box(sketch, trim, [width, 0.12, depth], [0, 0.06, 0]);
    if (open) {
      box(sketch, '#17140f', [width - 0.16, 0.02, depth - 0.16], [0, height - 0.09, 0]);
      // The lid leans against what is behind.
      box(sketch, trim, [width, depth * 0.8, 0.07], [0, height + depth * 0.3, 0.05 - front]);
    } else {
      box(sketch, trim, [width, 0.1, depth], [0, height - 0.05, 0]);
      box(sketch, '#c9b36a', [0.12, 0.12, 0.04], [0, height - 0.14, front]);
    }
    return;
  }
  box(sketch, color, [width, height, depth - 0.06], [0, height / 2, -0.03]);
  if (kind === 'drawers') {
    for (const [index, y] of [0.2, 0.48, 0.76].entries()) {
      const out = open && index > 0 ? 0.12 * index : 0;
      box(sketch, trim, [width - 0.1, 0.24, 0.05 + out], [0, y, front - 0.03 + out / 2]);
      box(sketch, '#c9b36a', [0.24, 0.04, 0.03], [0, y, front + out]);
    }
    return;
  }
  if (open) {
    box(sketch, '#17140f', [width - 0.14, height - 0.2, 0.02], [0, height / 2, front - 0.055]);
    for (const y of [0.7, 1.25, 1.8]) {
      box(sketch, trim, [width - 0.14, 0.04, 0.06], [0, y, front - 0.05]);
    }
    for (const side of [-1, 1]) {
      box(sketch, trim, [0.05, height - 0.1, 0.3], [side * (width / 2 - 0.02), height / 2, front]);
    }
    return;
  }
  for (const side of [-1, 1]) {
    const x = (side * width) / 4;
    box(sketch, trim, [width / 2 - 0.05, height - 0.12, 0.05], [x, height / 2, front - 0.025]);
    box(sketch, '#c9b36a', [0.04, 0.2, 0.04], [side * 0.08, height / 2, front]);
  }
  if (kind === 'medicineCabinet') {
    box(sketch, '#c23a2e', [0.34, 0.1, 0.03], [0, height - 0.45, front + 0.015]);
    box(sketch, '#c23a2e', [0.1, 0.34, 0.03], [0, height - 0.45, front + 0.02]);
  }
}

function ladder(sketch: MeshSketch): void {
  for (const side of [-1, 1]) {
    box(sketch, '#a07a48', [0.07, LADDER_LENGTH, 0.08], [side * 0.26, LADDER_LENGTH / 2, 0]);
  }
  for (let y = 0.3; y < LADDER_LENGTH; y += 0.36) {
    box(sketch, '#c49a62', [0.5, 0.06, 0.06], [0, y, 0]);
  }
}

function padlock(sketch: MeshSketch): void {
  box(sketch, '#5b6468', [0.9, 0.09, 0.05], [0, 0, 0]);
  box(sketch, '#d0a640', [0.2, 0.2, 0.09], [0, -0.13, 0.05]);
  box(sketch, '#aeb6ba', [0.04, 0.12, 0.05], [-0.06, 0.0, 0.05]);
  box(sketch, '#aeb6ba', [0.04, 0.12, 0.05], [0.06, 0.0, 0.05]);
}

function keypad(sketch: MeshSketch, light: string): void {
  box(sketch, '#2d3336', [0.26, 0.4, 0.07], [0, 0, 0]);
  sketch.glow(light, 0.16, 0.06, 0.02, { y: 0.13, z: 0.04 });
  for (let key = 0; key < 9; key += 1) {
    const [column, row] = [(key % 3) - 1, Math.floor(key / 3)];
    box(sketch, '#aeb6ba', [0.05, 0.05, 0.02], [column * 0.07, 0.04 - row * 0.07, 0.04]);
  }
}

const boards = Object.fromEntries(
  PLANK_HEIGHTS.map((_, index) => [
    `plank-${index}`,
    (sketch: MeshSketch) => {
      const { y, z, tilt } = placeOfPlank(index);
      box(sketch, index % 2 ? '#8a6a40' : '#7a5b35', [BOARD_LENGTH, 0.34, 0.09], [0, y, z], tilt);
    },
  ]),
);

const doors = Object.fromEntries(
  (['bamboo', 'wood', 'steel'] as const).flatMap((material) => [
    [`leaf-${material}`, (sketch: MeshSketch) => leaf(sketch, material)],
    [`remains-${material}`, (sketch: MeshSketch) => remains(sketch, material)],
  ]),
);

const containers = Object.fromEntries(
  (Object.keys(CONTAINER_SIZES) as ContainerKind[]).flatMap((kind) => [
    [kind, (sketch: MeshSketch) => container(sketch, kind, false)],
    [`${kind}-open`, (sketch: MeshSketch) => container(sketch, kind, true)],
  ]),
);

/** Everything that is drawn many times, by the name of its model. */
export const FITTING_SHAPES: Readonly<Record<string, (sketch: MeshSketch) => void>> = {
  ...doors,
  ...boards,
  ...containers,
  plate,
  windowFrame,
  shards,
  ladder,
  padlock,
  'keypad-locked': (sketch) => keypad(sketch, '#ff3a26'),
  'keypad-open': (sketch) => keypad(sketch, '#3dff6a'),
};

/** Drawn with a material that lets light through. */
export function drawPane(sketch: MeshSketch): void {
  const { width, height } = WINDOW;
  box(sketch, '#9fc3cc', [width - 0.1, height - 0.1, 0.02], [0, height / 2, 0]);
}
