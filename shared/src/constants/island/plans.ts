import {
  furnish,
  gapsAround,
  wallAlong,
  wallsAround,
  type Box,
  type Gap,
  type Gaps,
  type Rectangle,
} from '../buildings.js';
import { containerBox, type ContainerKind } from '../furniture.js';
import type { Point, Structure, TownArea } from '../world.js';

/**
 * Building plans that all towns share, so a new one costs one model. Seen from above with the front towards +z and the
 * middle at 0, 0. Every way in and every passage is wide enough for all zombies; see OPENING in buildings.ts.
 */

export const PLAN_IDS = [
  'kubo',
  'smallHouse',
  'largeHouse',
  'shop',
  'clinic',
  'workshop',
  'apartments',
  'warehouse',
  'barn',
  'office',
  'tower',
  'chapel',
] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** What doors are made of. */
export type Material = 'bamboo' | 'wood' | 'sheet' | 'steel' | 'glass';

/** A doorway with a door in it, or a window that is large enough to climb through. */
export interface PlannedOpening extends Rectangle {
  readonly kind: 'door' | 'window';
  readonly material: Material;
}

/** Something with finds in it. Its front, where one opens it, looks towards `facing`. */
export interface PlannedContainer extends Point {
  readonly kind: ContainerKind;
  readonly facing: Turn;
}

export interface Plan {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** What is found in it. */
  readonly area: TownArea;
  /** Walls first, then furniture. */
  readonly structures: readonly Structure[];
  readonly openings: readonly PlannedOpening[];
  readonly containers: readonly PlannedContainer[];
  /** Where a weapon case stands when it is a strongroom, for the plans that can be one. */
  readonly strongbox: PlannedContainer | null;
  /** Where supplies lie. */
  readonly spots: readonly Point[];
}

/** Quarter turns clockwise, seen from above. The front of a building that is not turned looks north. */
export type Turn = 0 | 1 | 2 | 3;

export interface PlacedBuilding extends Rectangle {
  readonly plan: PlanId;
  readonly turn: Turn;
  readonly height: number;
  readonly structures: readonly Structure[];
  readonly openings: readonly PlannedOpening[];
  readonly containers: readonly PlannedContainer[];
  readonly spots: readonly Point[];
  /** Only a code opens it. */
  readonly strong: boolean;
}

/** Below a window, in metres. Low enough to jump over. */
export const SILL_HEIGHT = 0.9;

interface Drawing {
  readonly size: readonly [width: number, depth: number, height: number];
  readonly area: TownArea;
  readonly doors: Gaps;
  readonly material: Exclude<Material, 'glass' | 'sheet'>;
  readonly windows?: Gaps;
  /** Inner walls: the axis, the line, from where to where, and their openings. */
  readonly inner?: readonly (readonly [
    axis: 'x' | 'z',
    line: number,
    ends: readonly [number, number],
    openings?: readonly Gap[],
  ])[];
  readonly furniture: Partial<Record<Parameters<typeof furnish>[0], readonly Box[]>>;
  readonly containers: readonly (readonly [
    kind: ContainerKind,
    x: number,
    z: number,
    facing: Turn,
  ])[];
  readonly strongbox?: readonly [x: number, z: number, facing: Turn];
  readonly spots: readonly (readonly [x: number, z: number])[];
}

const [NORTH, EAST, SOUTH, WEST] = [0, 1, 2, 3] as const;

const DRAWINGS: Readonly<Record<PlanId, Drawing>> = {
  kubo: {
    size: [6, 6, 3.6],
    area: 'farm',
    doors: { north: [{ at: 0 }] },
    material: 'bamboo',
    windows: { east: [{ at: 0.6 }] },
    furniture: { bed: [[-2.1, -1.5, 0.9, 2]] },
    containers: [['cabinet', 1.2, -2.3, NORTH]],
    spots: [
      [0, 0.6],
      [-0.6, -1.2],
      [1.6, -0.9],
    ],
  },
  smallHouse: {
    size: [8, 8, 4],
    area: 'home',
    doors: { north: [{ at: 1 }], south: [{ at: -2 }] },
    material: 'wood',
    windows: { east: [{ at: 0.6 }] },
    furniture: {
      bed: [[-3.1, 2.4, 0.9, 2]],
      counter: [[1.4, -3.2, 1, 0.8]],
      faucet: [[3.45, 3.5, 0.6, 0.5]],
    },
    containers: [
      ['freezer', 2.7, -3.2, NORTH],
      ['cabinet', -3.3, -0.6, EAST],
    ],
    spots: [
      [0, 0],
      [2.4, -1.9],
      [-1.6, 2.2],
      [2.7, 1.4],
      [-2, -0.8],
    ],
  },
  largeHouse: {
    size: [12, 9, 4.5],
    area: 'home',
    doors: { north: [{ at: -2 }], south: [{ at: 3 }] },
    material: 'wood',
    windows: { north: [{ at: 3.2 }], west: [{ at: -1.9 }] },
    inner: [['z', 1.2, [-4.1, 4.1], [{ at: 0 }]]],
    furniture: {
      bed: [
        [5.1, 2.9, 0.9, 2],
        [5.1, -2.9, 0.9, 2],
      ],
      counter: [[-3.4, -3.7, 1, 0.8]],
      faucet: [[-2.5, -4, 0.6, 0.5]],
      shelf: [[-5.3, 1.6, 0.6, 1.2]],
    },
    containers: [
      ['freezer', -4.8, -3.7, NORTH],
      ['cabinet', -5.3, 0.2, EAST],
      ['drawers', -0.2, -3.8, NORTH],
      ['cabinet', 5.3, 0, WEST],
    ],
    spots: [
      [-3, 0.5],
      [-4, -2.4],
      [-0.6, -2.3],
      [3.2, 0.2],
      [3.2, 2.8],
      [3.2, -2.2],
      [-4.2, 3],
    ],
  },
  shop: {
    size: [9, 9, 3.8],
    area: 'plaza',
    doors: { north: [{ at: 0, width: 3 }], south: [{ at: 2.4 }] },
    material: 'wood',
    windows: { east: [{ at: 0 }] },
    furniture: {
      shelf: [
        [-3.8, -0.1, 0.6, 2.2],
        [0.6, -0.6, 2, 0.6],
      ],
      counter: [[2.2, 3.5, 1.2, 0.8]],
    },
    containers: [
      ['freezer', -3.7, -2.2, EAST],
      ['drawers', 3.5, 3.6, SOUTH],
      ['crate', -0.6, -3.6, NORTH],
    ],
    spots: [
      [-2.4, -1],
      [-2.4, 1.8],
      [0.6, 0.8],
      [0.6, -2.2],
      [2.9, 1.7],
      [3, -1.6],
    ],
  },
  clinic: {
    size: [9, 7, 4],
    area: 'clinic',
    doors: { north: [{ at: 0 }], south: [{ at: -2.4 }] },
    material: 'wood',
    windows: { north: [{ at: -2.7 }] },
    containers: [
      ['medicineCabinet', -3.8, 0, EAST],
      ['drawers', 0.2, -2.8, NORTH],
      ['medicineCabinet', 1.9, -2.8, NORTH],
    ],
    furniture: {
      bed: [
        [3.6, 1.7, 0.9, 2],
        [3.6, -1.7, 0.9, 2],
      ],
      shelf: [[-3.8, 1.2, 0.6, 1.1]],
      faucet: [[2.4, 3.05, 0.6, 0.5]],
    },
    spots: [
      [0, 0.2],
      [-2.4, 1.2],
      [2, 1.8],
      [1.8, -1.9],
      [-2.4, -1.2],
    ],
  },
  workshop: {
    size: [10, 7, 4.5],
    area: 'garage',
    doors: { north: [{ at: 0, width: 4 }], west: [{ at: 0 }] },
    material: 'steel',
    furniture: {
      shelf: [[3.2, -2.8, 2.4, 0.6]],
      counter: [[4.2, 1.5, 0.8, 1.2]],
    },
    containers: [
      ['crate', 1.3, -2.6, NORTH],
      ['drawers', 4.3, 0.1, WEST],
    ],
    strongbox: [-3.4, -2.8, NORTH],
    spots: [
      [0, 0.2],
      [2.2, -1.4],
      [-2.4, -1.9],
      [2.6, 1.2],
      [-2.8, 1.9],
    ],
  },
  apartments: {
    size: [14, 10, 7.5],
    area: 'home',
    doors: { north: [{ at: 0, width: 3 }], south: [{ at: 0 }] },
    material: 'wood',
    windows: { north: [{ at: 4.2 }], south: [{ at: -4.2 }] },
    containers: [
      ['cabinet', 5.9, 0.5, NORTH],
      ['drawers', 5.9, -0.5, SOUTH],
      ['freezer', -5.9, 0.6, NORTH],
      ['cabinet', -5.9, -0.5, SOUTH],
    ],
    inner: [
      ['z', 2.4, [-4.6, 4.6], [{ at: -2.3 }, { at: 2.3 }]],
      ['z', -2.4, [-4.6, 4.6], [{ at: -2.3 }, { at: 2.3 }]],
      ['x', 0, [2.6, 6.6]],
      ['x', 0, [-6.6, -2.6]],
    ],
    furniture: {
      bed: [
        [6.1, 3.5, 0.9, 2],
        [6.1, -3.5, 0.9, 2],
        [-6.1, 3.5, 0.9, 2],
        [-6.1, -3.5, 0.9, 2],
      ],
      faucet: [[4.4, -4.5, 0.6, 0.5]],
    },
    spots: [
      [4.4, 1.9],
      [4.4, -1.9],
      [-4.4, 1.9],
      [-4.4, -1.9],
      [4, 3.8],
      [-4, -3.8],
      [0, 0],
    ],
  },
  warehouse: {
    size: [20, 12, 6],
    area: 'garage',
    doors: {
      north: [
        { at: -5, width: 4 },
        { at: 5, width: 4 },
      ],
      south: [{ at: 0, width: 3 }],
    },
    material: 'steel',
    furniture: {
      shelf: [
        [-5.5, 0, 5, 0.6],
        [5.5, 0, 5, 0.6],
        [-9.3, -3.7, 0.6, 2.6],
        [9.3, -3.7, 0.6, 2.6],
      ],
    },
    containers: [
      ['crate', -9.1, -1.7, EAST],
      ['crate', 9.1, -1.7, WEST],
      ['crate', -3, -5.1, NORTH],
      ['crate', 3, -5.1, NORTH],
    ],
    strongbox: [8.3, 5.3, SOUTH],
    spots: [
      [-5.5, -1.4],
      [-5.5, 1.4],
      [5.5, -1.4],
      [5.5, 1.4],
      [-7.6, -3.8],
      [7.6, -3.8],
      [0, -2.4],
      [0, 3.4],
    ],
  },
  barn: {
    size: [12, 8, 6],
    area: 'farm',
    doors: { north: [{ at: 0, width: 4 }], south: [{ at: -3 }] },
    material: 'wood',
    containers: [
      ['crate', 1.4, -3.1, NORTH],
      ['crate', 5, 3, SOUTH],
    ],
    furniture: { shelf: [[3.6, -3.3, 3, 0.6]], counter: [[-5, 2.2, 1, 2]] },
    spots: [
      [0, 0],
      [3.5, -2],
      [4, 1.6],
      [-3.4, 1.6],
      [-4.2, -1.4],
    ],
  },
  office: office(12),
  tower: office(20),
  chapel: {
    size: [9, 14, 7],
    area: 'church',
    doors: { north: [{ at: 0, width: 3 }], south: [{ at: 2.6 }] },
    material: 'wood',
    containers: [['cabinet', -3.8, -0.8, EAST]],
    furniture: {
      desk: [[-1.4, -5.6, 2, 0.8]],
      shelf: [
        [-3.8, 0.7, 0.6, 1.6],
        [3.8, 0, 0.6, 3],
      ],
    },
    spots: [
      [0, 4],
      [-2.2, 0.6],
      [2.2, 0.6],
      [0, -2],
      [-2.4, -3.8],
      [2.4, -3.6],
      [-2.4, 4.6],
    ],
  },
};

function office(height: number): Drawing {
  return {
    size: [16, 14, height],
    area: 'plaza',
    doors: { north: [{ at: 0, width: 4 }], south: [{ at: 0, width: 3 }] },
    material: 'steel',
    containers: [
      ['drawers', 5.8, -6.3, NORTH],
      ['drawers', -5.8, 6.3, SOUTH],
      ['cabinet', 7.3, 2.4, WEST],
      ['cabinet', -7.3, -4, EAST],
    ],
    strongbox: [4.15, 0.5, NORTH],
    inner: [
      ['z', 3, [-6.6, 6.6], [{ at: -3.4 }, { at: 3.4 }]],
      ['z', -3, [-6.6, 6.6], [{ at: -3.4 }, { at: 3.4 }]],
      ['x', 0, [3.2, 7.6]],
      ['x', 0, [-7.6, -3.2]],
    ],
    furniture: {
      desk: [
        [5.8, 6.1, 1.6, 0.8],
        [-5.8, -6.1, 1.6, 0.8],
      ],
      faucet: [[4.2, -6.5, 0.6, 0.5]],
      shelf: [
        [7.3, 3.9, 0.6, 1.6],
        [-7.3, -2.5, 0.6, 1.6],
      ],
    },
    spots: [
      [5.4, -4.6],
      [5.4, 4.6],
      [-5.4, 4.6],
      [-5.4, -4.6],
      [5, -1.6],
      [5, 1.6],
      [-5, 1.6],
      [-5, -1.6],
      [0, 0],
    ],
  };
}

function draw(drawing: Drawing): Plan {
  const { size, area, doors, windows = {}, inner = [], furniture, material } = drawing;
  const [width, depth, height] = size;
  const style = { kind: 'planWall', height } as const;
  const outline = { x: 0, z: 0, width, depth };
  const both: Gaps = Object.fromEntries(
    (['north', 'east', 'south', 'west'] as const).map((side) => [
      side,
      [...(doors[side] ?? []), ...(windows[side] ?? [])],
    ]),
  );
  const panes = gapsAround(outline, windows);
  return {
    ...{ width, depth, height, area },
    openings: [
      ...gapsAround(outline, doors).map((gap) => ({ ...gap, kind: 'door', material }) as const),
      ...panes.map((gap) => ({ ...gap, kind: 'window', material: 'glass' }) as const),
    ],
    containers: drawing.containers.map(([kind, x, z, facing]) => ({ kind, x, z, facing })),
    strongbox: drawing.strongbox
      ? {
          kind: 'weaponCase',
          x: drawing.strongbox[0],
          z: drawing.strongbox[1],
          facing: drawing.strongbox[2],
        }
      : null,
    structures: [
      ...wallsAround(outline, style, both),
      ...panes.map((gap) => ({ ...gap, kind: 'sill', height: SILL_HEIGHT }) as const),
      ...inner.flatMap(([axis, line, ends, openings = []]) =>
        wallAlong(axis, line, ends, style, openings),
      ),
      ...Object.entries(furniture).flatMap(([kind, boxes]) =>
        furnish(kind as keyof Drawing['furniture'], boxes),
      ),
      ...drawing.containers.map(([kind, x, z, facing]) => containerBox({ kind, x, z, facing })),
    ],
    spots: drawing.spots.map(([x, z]) => ({ x, z })),
  };
}

export const PLANS: Readonly<Record<PlanId, Plan>> = Object.fromEntries(
  PLAN_IDS.map((id) => [id, draw(DRAWINGS[id])]),
) as Record<PlanId, Plan>;

/** Turns a point around the middle. Whole numbers only, so nothing is off by a rounding error. */
function turned({ x, z }: Point, turn: Turn): Point {
  if (turn === 1) return { x: z, z: -x };
  if (turn === 2) return { x: -x, z: -z };
  if (turn === 3) return { x: -z, z: x };
  return { x, z };
}

/** Puts up a building at a place, with its front towards `turn`. A strong one has a weapon case and opens with a code. */
export function putUp(plan: PlanId, at: Point, turn: Turn, strong = false): PlacedBuilding {
  const { width, depth, height, openings, strongbox, spots } = PLANS[plan];
  const box = strong ? strongbox : null;
  const structures = [...PLANS[plan].structures, ...(box ? [containerBox(box)] : [])];
  const containers = [...PLANS[plan].containers, ...(box ? [box] : [])];
  const move = (point: Point): Point => {
    const { x, z } = turned(point, turn);
    return { x: x + at.x, z: z + at.z };
  };
  const sideways = turn % 2 === 1;
  const place = <T extends Rectangle>(box: T): T => ({
    ...box,
    ...move(box),
    width: sideways ? box.depth : box.width,
    depth: sideways ? box.width : box.depth,
  });
  return {
    ...{ plan, turn, height, strong, x: at.x, z: at.z },
    width: sideways ? depth : width,
    depth: sideways ? width : depth,
    structures: structures.map(place),
    openings: openings.map(place),
    containers: containers.map((container) => ({
      ...container,
      ...move(container),
      facing: ((container.facing + turn) % 4) as Turn,
    })),
    spots: spots.map(move),
  };
}
