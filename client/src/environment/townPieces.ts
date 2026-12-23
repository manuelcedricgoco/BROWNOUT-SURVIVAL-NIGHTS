import {
  BUILDINGS,
  BUNKER,
  distanceToStructure,
  placeAt,
  PLAZA,
  PLAZA_LAMPS,
  RAMP,
  ROADS,
  SAFEHOUSE,
  STREET_LAMPS,
  STRUCTURES,
  TOWN,
  WORLD_HALF_SIZE,
  type Building,
  type Point,
  type Rectangle,
  type Structure,
  type StructureKind,
} from '@brownout/shared';

/**
 * What the town is made of: which models stand where. `npm run assets` gives this list to Blender, which makes
 * one model for every name in it, so the drawing always fits the boxes that the server collides with.
 */

export type PieceKind =
  | Exclude<StructureKind, 'tree' | 'fence' | 'earth'>
  | 'tree'
  | 'palm'
  | 'fencePanel'
  | 'mound'
  | 'bunkerFloor'
  | 'buildingTop'
  | 'lintel'
  | 'pane'
  | 'safehouseTop'
  | 'lampPole'
  | 'wire'
  | 'paddy'
  | 'grass'
  | 'shrub'
  | 'rock';

export interface Piece {
  readonly name: string;
  readonly kind: PieceKind;
  /** Width along x, height, and depth along z, before it is turned. */
  readonly size: readonly [number, number, number];
  /** Which of several looks. For parts of a building it is the number of the building. */
  readonly variant: number;
}

export interface PlacedPiece {
  readonly piece: Piece;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Around the vertical axis, in radians. The front of a model looks to +z. */
  readonly turn: number;
  readonly stretch: readonly [number, number, number];
  /** Plants are left out far away, and rooms underground are lit by their own lamps. */
  readonly layer: 'town' | 'plants' | 'bunker';
}

/** Muddy paddies between the houses, clear of roads and walls. */
export const PADDIES: readonly Rectangle[] = [
  { x: -51, z: -31.5, width: 16, depth: 9 },
  { x: 27.5, z: -52, width: 29, depth: 12 },
  { x: 53, z: 18, width: 10, depth: 14 },
  { x: 36, z: 49, width: 28, depth: 8 },
  { x: -40, z: 53, width: 30, depth: 8 },
  { x: -4.5, z: -56, width: 7, depth: 7 },
  { x: -104, z: -46, width: 26, depth: 14 },
  { x: -102, z: 36, width: 26, depth: 14 },
  { x: -66, z: 30, width: 26, depth: 14 },
  { x: -60, z: -108, width: 26, depth: 14 },
  { x: -42, z: -64, width: 26, depth: 14 },
  { x: -36, z: 104, width: 26, depth: 14 },
  { x: -26, z: -88, width: 26, depth: 14 },
  { x: -24, z: 80, width: 26, depth: 14 },
  { x: 36, z: -108, width: 26, depth: 14 },
  { x: 62, z: -52, width: 26, depth: 14 },
  { x: 102, z: 46, width: 26, depth: 14 },
  { x: 46, z: 92, width: 14, depth: 26 },
  { x: -104, z: -2, width: 20, depth: 12 },
  { x: -72, z: 54, width: 20, depth: 12 },
  { x: 66, z: -18, width: 20, depth: 12 },
  { x: 98, z: -60, width: 20, depth: 12 },
  { x: 104, z: 16, width: 20, depth: 12 },
  { x: 40, z: -86, width: 12, depth: 18 },
];

/** Which lamp poles are joined by a power line. */
const POWER_LINES: readonly (readonly [Point, Point])[] = chains(
  [
    [-48, -7.8],
    [-25, -7.8],
    [-8, -8],
    [8, -6],
    [25, -0.2],
    [47, -0.2],
  ],
  [
    [-8, -8],
    [-13.4, -33],
    [-13.4, -50],
  ],
  [
    [8, -6],
    [11.5, 12],
    [11, 33],
    [18, 50],
  ],
  [
    [11.5, 12],
    [-8, 11],
  ],
);
/** Where the lines hang on their poles, and how far they sag. */
const LINE_HEIGHT = 6.4;
const LINE_APART = 0.6;
const SAG = 0.7;

/** Heights that the models of trees were made with. They are stretched to the right one. */
const PALM_HEIGHT = 8;
const TREE_HEIGHT = 7;
const PANEL_LENGTH = 3;

/** How many looks a kind has. One where it is not listed. */
const LOOKS: Partial<Record<PieceKind, number>> = {
  house: 4,
  bahayKubo: 3,
  sariSari: 2,
  car: 3,
  jeepney: 2,
  tricycle: 2,
  shelf: 2,
  bed: 3,
  counter: 3,
  tent: 2,
};

/** Buildings with a front, which looks towards the middle of town. */
const FACING: ReadonlySet<StructureKind> = new Set([
  'house',
  'bahayKubo',
  'sariSari',
  'municipalHall',
  'clinic',
]);
const WRECKS: ReadonlySet<StructureKind> = new Set(['jeepney', 'truck', 'car', 'tricycle']);

/** How to turn a building so its front faces the middle of town. */
export function facing({ x, z }: Point): number {
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return z > 0 ? Math.PI : 0;
}

function turnOf(box: Structure, index: number): number {
  const { kind, width, depth } = box;
  if (FACING.has(kind)) return facing(box);
  // The church has its tower and its door at the near end.
  if (kind === 'church') return Math.PI;
  if (WRECKS.has(kind)) return (width > depth ? Math.PI / 2 : 0) + (index % 2 ? Math.PI : 0);
  // The long side of everything else is its width. The tap of a sink is at the wall.
  if (width < depth) return Math.PI / 2;
  return kind === 'faucet' ? Math.PI : 0;
}

/** Everything that never moves, in the same order every time. */
export function townPieces(): PlacedPiece[] {
  return [...structures(), ...buildingParts(), ...surroundings(), ...plants()];
}

function* structures(): Generator<PlacedPiece> {
  const counts = new Map<StructureKind, number>();
  for (const box of STRUCTURES) {
    const index = counts.get(box.kind) ?? 0;
    counts.set(box.kind, index + 1);
    const { kind, x, z, width, depth, height, base = 0 } = box;
    const below = base === BUNKER.floor;
    if (kind === 'tree') {
      yield tree(x, z, height, index);
    } else if (kind === 'fence') {
      yield* fence(box);
    } else if (kind === 'earth') {
      // The soil in front of the ramp lies under the grass, where nobody sees it.
      if (!box.walkOver) yield place('mound', [width, height, depth], { x, y: 0, z });
    } else {
      const turn = turnOf(box, index);
      const sideways = Math.abs(Math.sin(turn)) > 0.5;
      const size = [sideways ? depth : width, height - base, sideways ? width : depth] as const;
      const variant =
        kind === 'buildingWall' ? BUILDINGS.findIndex(holds(box)) : index % (LOOKS[kind] ?? 1);
      const layer = below ? 'bunker' : 'town';
      yield place(kind, size, { x, y: base, z }, { variant, turn, layer });
      if (kind === 'buildingWall') yield* panes(box, index);
    }
  }
}

function tree(x: number, z: number, height: number, index: number): PlacedPiece {
  if (index % 3 === 0) return palm(x, z, height + 1.5, index);
  const turn = (index % 4) * (Math.PI / 2) + (index % 5) * 0.12;
  const scale = height / TREE_HEIGHT;
  return place(
    'tree',
    [4.4, TREE_HEIGHT, 4.4],
    { x, y: 0, z },
    { variant: index % 3, turn, stretch: [scale, scale * (0.92 + (index % 4) * 0.05), scale] },
  );
}

function palm(x: number, z: number, height: number, index: number): PlacedPiece {
  return place(
    'palm',
    [6, PALM_HEIGHT, 6],
    { x, y: 0, z },
    { variant: index % 2, turn: index * 1.3, stretch: [1, height / PALM_HEIGHT, 1] },
  );
}

function* fence({ x, z, width, depth, height }: Structure): Generator<PlacedPiece> {
  const alongX = width > depth;
  const length = alongX ? width : depth;
  const count = Math.max(1, Math.round(length / PANEL_LENGTH));
  for (let index = 0; index < count; index += 1) {
    const along = ((index + 0.5) / count - 0.5) * length;
    yield place(
      'fencePanel',
      [PANEL_LENGTH, height, 0.2],
      { x: x + (alongX ? along : 0), y: 0, z: z + (alongX ? 0 : along) },
      { turn: alongX ? 0 : Math.PI / 2, stretch: [length / count / PANEL_LENGTH, 1, 1] },
    );
  }
}

const holds =
  ({ x, z }: Point) =>
  (building: Building): boolean =>
    Math.abs(x - building.x) <= building.width / 2 &&
    Math.abs(z - building.z) <= building.depth / 2;

/** Buildings whose outer walls have no windows. */
const isWindowless = ({ place: name, depth }: Building): boolean =>
  name === 'market' || (name === 'base' && depth === 9);

/** Every window has a pane at both sides of the wall. A third of them is lit while there is power. */
function* panes(wall: Structure, index: number): Generator<PlacedPiece> {
  const building = BUILDINGS.find(holds(wall));
  if (!building || isWindowless(building)) return;
  const { x, z, width, depth } = wall;
  const alongX = width > depth;
  const across = alongX ? Math.abs(z - building.z) : Math.abs(x - building.x);
  // The shops stand wall to wall.
  if (building.place === 'stores' && alongX) return;
  if ((alongX ? building.depth : building.width) / 2 - across >= 0.5) return;
  const count = Math.floor((Math.max(width, depth) - 0.6) / 3);
  for (let pane = 0; pane < count; pane += 1) {
    const along = (pane - (count - 1) / 2) * 3;
    yield place(
      'pane',
      [1.4, 1.1, Math.min(width, depth)],
      { x: x + (alongX ? along : 0), y: 1.9, z: z + (alongX ? 0 : along) },
      { variant: (index + pane) % 3, turn: alongX ? 0 : Math.PI / 2 },
    );
  }
}

function* buildingParts(): Generator<PlacedPiece> {
  for (const [variant, { x, z, width, depth, height }] of BUILDINGS.entries()) {
    yield place('buildingTop', [width, height, depth], { x, y: 0, z }, { variant });
  }
  for (const { at, width, depth, height, bottom } of lintels(STRUCTURES)) {
    const sideways = depth > width;
    const size = [sideways ? depth : width, height - bottom, sideways ? width : depth] as const;
    const variant = BUILDINGS.findIndex(holds(at));
    const turn = sideways ? Math.PI / 2 : 0;
    yield place('lintel', size, { ...at, y: bottom }, { variant, turn });
  }
  const { width, height, depth } = SAFEHOUSE;
  yield place('safehouseTop', [width, height, depth], { x: SAFEHOUSE.x, y: 0, z: SAFEHOUSE.z });
  const size = [BUNKER.width, BUNKER.ceiling - BUNKER.floor, BUNKER.depth] as const;
  yield place('bunkerFloor', size, { x: BUNKER.x, y: 0, z: BUNKER.z }, { layer: 'bunker' });
}

/** Doorways are this high; above them the wall goes on. */
const DOORWAY = 2.4;
const WIDE_DOORWAY = 3.2;

/** What closes the gaps between two pieces of the same wall, above whoever walks through. */
export function lintels(boxes: readonly Structure[]) {
  const walls = boxes.filter(({ kind }) => kind === 'buildingWall');
  return walls.flatMap((from) => {
    const alongX = from.width > from.depth;
    const end = (box: Structure, side: number): number =>
      alongX ? box.x + (side * box.width) / 2 : box.z + (side * box.depth) / 2;
    const next = walls.filter((to) => {
      const inLine = alongX
        ? to.z === from.z && to.width > to.depth
        : to.x === from.x && to.depth > to.width;
      return inLine && end(to, -1) - end(from, 1) > 2 && end(to, -1) - end(from, 1) < 5;
    });
    return next.map((to) => {
      const [start, stop] = [end(from, 1), end(to, -1)];
      const middle = (start + stop) / 2;
      return {
        at: alongX ? { x: middle, z: from.z } : { x: from.x, z: middle },
        width: alongX ? stop - start : from.width,
        depth: alongX ? from.depth : stop - start,
        height: from.height,
        bottom: stop - start > 3.5 ? WIDE_DOORWAY : DOORWAY,
      };
    });
  });
}

function* surroundings(): Generator<PlacedPiece> {
  for (const { x, z } of [...PLAZA_LAMPS, ...STREET_LAMPS]) {
    // The arm reaches over the street, which is always towards the middle.
    const turn = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    yield place('lampPole', [1.2, 6.6, 1.2], { x, y: 0, z }, { turn });
  }
  for (const [from, to] of POWER_LINES) {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const length = Math.hypot(dx, dz);
    for (const side of [-1, 1]) {
      const at = {
        x: (from.x + to.x) / 2 - (dz / length) * side * LINE_APART,
        y: LINE_HEIGHT,
        z: (from.z + to.z) / 2 + (dx / length) * side * LINE_APART,
      };
      yield place('wire', [1, 1, 0.03], at, {
        turn: Math.atan2(-dz, dx),
        stretch: [length, SAG, 1],
      });
    }
  }
  for (const { x, z, height, index } of skyline()) yield palm(x, z, height, index);
}

/** Coconut palms outside the playable area. They have no collision, so none may stand inside it. */
export function* skyline(): Generator<Point & { height: number; index: number }> {
  const count = 170;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    // A fixed pattern instead of random numbers, so every player sees the same skyline.
    const variation = Math.abs(Math.sin(index * 12.9898));
    const distance = WORLD_HALF_SIZE + 3 + variation * 9;
    // Projects the circle onto the square edge of the world.
    const edge = distance / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    const at = { x: Math.cos(angle) * edge, z: Math.sin(angle) * edge };
    yield { ...at, height: 7 + variation * 4, index };
  }
}

function* plants(): Generator<PlacedPiece> {
  for (const { x, z, width, depth } of PADDIES) {
    yield place('paddy', [width, 0.4, depth], { x, y: 0, z }, { layer: 'plants' });
  }
  for (const { x, z, size, index } of undergrowth()) {
    const kind = index % 3 === 0 ? 'shrub' : index % 17 === 0 ? 'rock' : 'grass';
    yield place(
      kind,
      [1, 1, 1],
      { x, y: 0, z },
      { variant: index % 2, turn: index * 1.7, stretch: [size, size, size], layer: 'plants' },
    );
  }
}

/** The ramp to the bunker, where the ground is open. */
const WAY_DOWN = {
  x: (RAMP.fromX + RAMP.toX) / 2,
  z: RAMP.z,
  width: Math.abs(RAMP.fromX - RAMP.toX),
  depth: RAMP.width,
};

/** Shrubs and tall grass without collision, so they stay low and clear of paths. */
export function* undergrowth(): Generator<Point & { size: number; index: number }> {
  for (let index = 0; index < 1500; index += 1) {
    const x = (fraction(index * 0.754877) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const z = (fraction(index * 0.569841) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const point = { x, z };
    if ([...ROADS, PLAZA].some((road) => isInside(point, road, 0.6))) continue;
    if (isInside(point, SAFEHOUSE, 1) || placeAt(point)) continue;
    if (isInside(point, WAY_DOWN, 1)) continue;
    if (TOWN.at(x, z).some((structure) => distanceToStructure(point, structure) < 0.4)) continue;
    yield { x, z, size: 0.5 + fraction(index * 0.37) * 0.7, index };
  }
}

function place(
  kind: PieceKind,
  size: Piece['size'],
  at: { readonly x: number; readonly y: number; readonly z: number },
  {
    variant = 0,
    turn = 0,
    stretch = [1, 1, 1],
    layer = 'town',
  }: Partial<Omit<PlacedPiece, 'piece'>> & { variant?: number } = {},
): PlacedPiece {
  const rounded = size.map((value) => Math.round(value * 100) / 100) as [number, number, number];
  const name = `${kind}-${rounded.join('x')}-${variant}`;
  return { piece: { name, kind, size: rounded, variant }, ...at, turn, stretch, layer };
}

function chains(...lines: readonly (readonly (readonly [number, number])[])[]) {
  return lines.flatMap((line) =>
    line.slice(1).map((to, index): readonly [Point, Point] => {
      const [x, z] = line[index] ?? to;
      return [
        { x, z },
        { x: to[0], z: to[1] },
      ];
    }),
  );
}

function isInside(point: Point, road: Rectangle, margin: number): boolean {
  return (
    Math.abs(point.x - road.x) < road.width / 2 + margin &&
    Math.abs(point.z - road.z) < road.depth / 2 + margin
  );
}

export function fraction(value: number): number {
  return value - Math.floor(value);
}
