import {
  BUILDINGS,
  BUNKER,
  CONTAINER_KINDS,
  distanceToStructure,
  DOORWAY,
  HEARTS,
  LAYER,
  mountainHeight,
  noise,
  PLAN_BUILDINGS,
  PLANS,
  placeAt,
  RAMP,
  ROADS,
  START_TOWN_IDS,
  STREET_LAMPS,
  STRUCTURES,
  SALVAGE,
  TOWN,
  TOWN_IDS,
  TOWN_SITES,
  TREES_BY_ID,
  VOLCANO,
  WIDE_DOORWAY,
  WINDOW_TOP,
  WORLD,
  CELL,
  isLand,
  ROOFS,
  type Building,
  type Heart,
  type PlacedBuilding,
  type PlanId,
  type Point,
  type Rectangle,
  type Roof,
  type Structure,
  type StructureKind,
  type TownId,
} from '@brownout/shared';
import { biomeAt, isOpenLand, isShore, type Biome } from './biomes';

/**
 * What the island is made of: which models stand where, district by district. `npm run assets` gives this list to Blender,
 * which makes one model for every name in it, so the drawing always fits the boxes that the server collides with.
 */

/** The island is cut into square districts of this many metres, which are drawn while someone is near. */
export const DISTRICT_SIZE = 40;

export type PieceKind =
  | Exclude<StructureKind, Exclude<Special, 'tree' | 'scrapHeap'>>
  | `${PlanId}Plan`
  | `${PlanId}Roof`
  | 'buildingRoof'
  | 'safehouseRoof'
  | 'ruin'
  | 'stump'
  | 'emptyHeap'
  | 'palm'
  | 'pine'
  | 'deadTree'
  | 'boulder'
  | 'cliffTop'
  | 'cliffFace'
  | 'bulwarkPanel'
  | 'fencePanel'
  | 'bambooPanel'
  | 'boardPanel'
  | 'mound'
  | 'bunkerFloor'
  | 'buildingTop'
  | 'lintel'
  | 'pane'
  | 'safehouseTop'
  | 'lampPole'
  | 'wire'
  | 'wayPost'
  | 'wayBoard'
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

export type Layer = 'town' | 'plants' | 'bunker';

export interface PlacedPiece {
  readonly piece: Piece;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Around the vertical axis, in radians. The front of a model looks to +z. */
  readonly turn: number;
  readonly stretch: readonly [number, number, number];
  /** Plants are left out far away, and rooms underground are lit by their own lamps. */
  readonly layer: Layer;
}

/** Muddy paddies between the houses, clear of roads and walls. */
const DALISAY_FIELDS: readonly Rectangle[] = [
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

/** Which lamp poles of San Dalisay are joined by a power line. */
const DALISAY_LINES = chains(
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

/** Poles along the streets of the other towns, from their middles. Those on the plaza belong to its heart. */
const TOWN_POLES = [
  [-44, 1.3],
  [-26, 1.3],
  [26, 1.3],
  [44, 1.3],
  [13, 34],
  [13, -40],
] as const;
const TOWN_LINES = chains(
  [
    [-44, 1.3],
    [-26, 1.3],
    [-8, 11],
  ],
  [
    [8, -6],
    [26, 1.3],
    [44, 1.3],
  ],
);
/** Where the lines hang on their poles, and how far they sag. */
const LINE_HEIGHT = 6.4;
const LINE_APART = 0.6;
const SAG = 0.7;

export interface Lamp extends Point {
  /** The arm reaches over the street, which is always towards the middle of town: 1 is east, -1 is west. */
  readonly inward: number;
}

const lampFrom =
  (middle: number) =>
  ({ x, z }: Point): Lamp => ({ x, z, inward: x > middle ? -1 : 1 });

export const LAMPS: readonly Lamp[] = [
  ...START_TOWN_IDS.flatMap((id) => HEARTS[id].lamps.map(lampFrom(TOWN_SITES[id].x))),
  ...STREET_LAMPS.map(lampFrom(0)),
  ...START_TOWN_IDS.filter((id) => id !== 'dalisay').flatMap((id) =>
    TOWN_POLES.map(([x, z]) => ({ x: TOWN_SITES[id].x + x, z: TOWN_SITES[id].z + z })).map(
      lampFrom(TOWN_SITES[id].x),
    ),
  ),
];

const WIRES: readonly (readonly [Point, Point])[] = [
  ...DALISAY_LINES,
  ...START_TOWN_IDS.filter((id) => id !== 'dalisay').flatMap((id) => {
    const move = ({ x, z }: Point): Point => ({ x: TOWN_SITES[id].x + x, z: TOWN_SITES[id].z + z });
    return TOWN_LINES.map(([from, to]) => [move(from), move(to)] as const);
  }),
];

type Way = 'north' | 'east' | 'south' | 'west';
export interface WaySign extends Point {
  readonly boards: readonly (readonly [town: TownId, way: Way])[];
}

/** Boards at the crossroads. They have no collision, so they stand beside the road. */
export const WAY_SIGNS: readonly WaySign[] = [
  {
    ...{ x: -30, z: 236 },
    boards: [
      ['habagat', 'north'],
      ['ulap', 'east'],
      ['dalisay', 'south'],
    ],
  },
  {
    ...{ x: 198, z: 236 },
    boards: [
      ['hiraya', 'north'],
      ['ulap', 'west'],
      ['dalisay', 'south'],
    ],
  },
  {
    ...{ x: 16.8, z: 132 },
    boards: [
      ['dalisay', 'south'],
      ['habagat', 'west'],
      ['hiraya', 'east'],
    ],
  },
  {
    ...{ x: 198, z: 132 },
    boards: [
      ['hiraya', 'north'],
      ['dalisay', 'west'],
    ],
  },
  {
    ...{ x: 198, z: 454 },
    boards: [
      ['habagat', 'west'],
      ['hiraya', 'south'],
    ],
  },
  {
    ...{ x: 13.2, z: -118 },
    boards: [
      ['dalisay', 'north'],
      ['kalawang', 'south'],
    ],
  },
  {
    ...{ x: 78, z: -280.4 },
    boards: [
      ['kalawang', 'north'],
      ['tanglaw', 'west'],
      ['abuhan', 'east'],
    ],
  },
  {
    ...{ x: 353.6, z: -298.4 },
    boards: [
      ['kalawang', 'west'],
      ['abuhan', 'south'],
    ],
  },
  { ...{ x: 503.8, z: -386 }, boards: [['abuhan', 'west']] },
];
/** Boards point to +x before they are turned. */
const WAYS: Readonly<Record<Way, number>> = {
  east: 0,
  south: Math.PI / 2,
  west: Math.PI,
  north: -Math.PI / 2,
};

/** Heights that the models of trees were made with. They are stretched to the right one. */
const PALM_HEIGHT = 8;
const TREE_HEIGHT = 7;
const PINE_HEIGHT = 9;
const DEAD_TREE_HEIGHT = 6;
/** Shelves of other lengths are a little shorter or longer ones, stretched. */
const SHELF_LENGTHS = [1.2, 1.6, 2, 2.6, 3.2, 4, 5] as const;
const PANEL_LENGTH = 3;
const YARD_PANEL_LENGTH = 2.5;
const BULWARK_LENGTH = 4;
const BOULDER = [3, 3.3, 3] as const;
const STUMP = [0.7, 0.35, 0.7] as const;

/** How many looks a kind has. One where it is not listed. */
const LOOKS: Partial<Record<StructureKind, number>> = {
  sariSari: 2,
  car: 3,
  jeepney: 2,
  tricycle: 2,
  shelf: 2,
  bed: 3,
  counter: 3,
  tent: 2,
  boat: 2,
};
/** How many looks each plan has in ordinary towns. The next one is burnt, for Kalawang. */
export const PLAN_LOOKS: Readonly<Record<PlanId, number>> = {
  kubo: 2,
  smallHouse: 3,
  largeHouse: 2,
  shop: 2,
  clinic: 1,
  workshop: 1,
  apartments: 1,
  warehouse: 1,
  barn: 2,
  office: 0,
  tower: 0,
  chapel: 1,
};

/** Buildings with a front, which looks towards the middle of town. */
const FACING: ReadonlySet<StructureKind> = new Set(['sariSari', 'municipalHall']);
const WRECKS: ReadonlySet<StructureKind> = new Set(['jeepney', 'truck', 'car', 'tricycle']);
/** Drawn another way than one model for each box: those that can open by Fittings. */
const SPECIAL = [
  ...([
    'sea',
    'mountain',
    'planWall',
    'sill',
    'tree',
    'fence',
    'bambooFence',
    'boardFence',
    'roof',
    'earth',
    'bulwark',
    'rock',
  ] as const),
  // Of what players build, nothing is there from the start.
  ...(['stump', 'scrapHeap', 'builtWall', 'builtRoof', 'barricade'] as const),
  ...(['door', 'window'] as const),
  ...CONTAINER_KINDS,
] as const;
type Special = (typeof SPECIAL)[number];
const isOrdinary = (kind: StructureKind): kind is Exclude<StructureKind, Special> =>
  !(SPECIAL as readonly StructureKind[]).includes(kind);

/** How to turn a building of San Dalisay so its front faces the middle of town. */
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

/** Everything that stands in one district. */
export interface Content {
  /** With its number among those of the same kind, by which looks alternate. */
  readonly structures: { readonly box: Structure; readonly index: number }[];
  /** Numbers in BUILDINGS. */
  readonly buildings: number[];
  readonly lintels: ReturnType<typeof lintels>[number][];
  readonly plans: PlacedBuilding[];
  readonly hearts: Heart[];
  readonly lamps: Lamp[];
  readonly wires: (readonly [Point, Point])[];
  readonly signs: WaySign[];
  readonly fields: Rectangle[];
  /** Houses that reach into this district, where nothing grows. */
  readonly roofs: Rectangle[];
}

export function keyOf({ x, z }: Point, size = DISTRICT_SIZE): string {
  return `${Math.floor(x / size + 0.5)},${Math.floor(z / size + 0.5)}`;
}

/** The ground of a district, or of a larger square. */
export function squareOf(key: string, size = DISTRICT_SIZE): Rectangle {
  const [column = 0, row = 0] = key.split(',').map(Number);
  return { x: column * size, z: row * size, width: size, depth: size };
}

let sorted: ReadonlyMap<string, Content> | null = null;

/** Every district with something in it. Sorted once, when the first is drawn. */
export function districts(): ReadonlyMap<string, Content> {
  return (sorted ??= sortDistricts());
}

function sortDistricts(): ReadonlyMap<string, Content> {
  const found = new Map<string, Content>();
  const named = (key: string): Content => {
    let content = found.get(key);
    if (!content) {
      content = {
        ...{ structures: [], buildings: [], lintels: [], plans: [], hearts: [] },
        ...{ lamps: [], wires: [], signs: [], fields: [], roofs: [] },
      };
      found.set(key, content);
    }
    return content;
  };
  const at = (point: Point): Content => named(keyOf(point));
  for (let x = WORLD.minX + CELL / 2; x < WORLD.maxX; x += CELL) {
    for (let z = WORLD.minZ + CELL / 2; z < WORLD.maxZ; z += CELL) if (isLand(x, z)) at({ x, z });
  }
  const counts = new Map<StructureKind, number>();
  for (const box of STRUCTURES) {
    if (box.kind === 'sea') continue;
    const index = counts.get(box.kind) ?? 0;
    counts.set(box.kind, index + 1);
    at(box).structures.push({ box, index });
  }
  BUILDINGS.forEach((building, index) => at(building).buildings.push(index));
  for (const lintel of lintels(STRUCTURES.filter(({ kind }) => kind === 'buildingWall'))) {
    at(lintel.at).lintels.push(lintel);
  }
  for (const plan of PLAN_BUILDINGS) at(plan).plans.push(plan);
  for (const id of START_TOWN_IDS) at(HEARTS[id].safehouse).hearts.push(HEARTS[id]);
  for (const lamp of LAMPS) at(lamp).lamps.push(lamp);
  for (const wire of WIRES) at(wire[0]).wires.push(wire);
  for (const sign of WAY_SIGNS) at(sign).signs.push(sign);
  for (const field of fields()) at(field).fields.push(field);
  const safehouses = START_TOWN_IDS.map((id) => HEARTS[id].safehouse);
  for (const roof of [...BUILDINGS, ...PLAN_BUILDINGS, ...safehouses]) {
    const corners = [-1, 1].flatMap((x) =>
      [-1, 1].map((z) => ({ x: roof.x + (x * roof.width) / 2, z: roof.z + (z * roof.depth) / 2 })),
    );
    for (const key of new Set(corners.map((corner) => keyOf(corner)))) named(key).roofs.push(roof);
  }
  return found;
}

/** What is left of something that is gone. */
const LEFTOVERS: ReadonlySet<PieceKind> = new Set(['ruin', 'stump', 'emptyHeap']);

/** Everything of the island that never moves, and what is left where something is gone. In the same order every time. */
export function townPieces(): PlacedPiece[] {
  const all = new Set([...ROOFS.keys(), ...TREES_BY_ID.keys(), ...HEAP_IDS.values()]);
  return [...districts()].flatMap(([key, content]) => [
    ...piecesIn(key),
    ...[...structures(content, all), ...roofs(content, all)].filter(({ piece }) => {
      return LEFTOVERS.has(piece.kind);
    }),
  ]);
}

const spot = ({ x, z }: Point): string => `${x} ${z}`;
/** The heaps that can be taken apart, by where they are. */
const HEAP_IDS: ReadonlyMap<string, string> = new Map(
  [...SALVAGE.values()].filter(({ kind }) => kind === 'heap').map(({ id, box }) => [spot(box), id]),
);

/** A tree by itself, as it stands there. */
export function treeOf(id: string): { readonly box: Structure; readonly index: number } | null {
  const box = TREES_BY_ID.get(id);
  const found =
    box &&
    districts()
      .get(keyOf(box))
      ?.structures.find((other) => other.box === box);
  return found ?? null;
}

const NONE: ReadonlySet<string> = new Set();

/** Everything of one district, or only what grows there and does not grow there. `gone` are roofs, trees and heaps. */
export function* piecesIn(
  key: string,
  part?: 'buildings' | 'plants',
  gone = NONE,
): Generator<PlacedPiece> {
  const content = districts().get(key);
  if (!content) return;
  if (part !== 'plants') {
    yield* structures(content, gone);
    yield* buildingParts(content);
    yield* roofs(content, gone);
    yield* surroundings(content);
    yield* cliffs(key);
  }
  if (part !== 'buildings') yield* plants(key, content);
}

function* structures(content: Content, gone: ReadonlySet<string>): Generator<PlacedPiece> {
  for (const { box, index } of content.structures) {
    const { kind, x, z, width, depth, height, base = 0 } = box;
    if (kind === 'tree') {
      if (box.tree === undefined || !gone.has(box.tree)) yield tree({ x, y: 0, z }, height, index);
      else {
        const variant = biomeAt(x, z) === 'plains' ? 0 : 1;
        yield place('stump', STUMP, { x, y: 0, z }, { variant, turn: index * 1.1 });
      }
    } else if (kind === 'scrapHeap') {
      const isEmpty = gone.has(HEAP_IDS.get(spot(box)) ?? '');
      const options = { variant: index % 2, turn: turnOf(box, index) + (index % 2) * Math.PI };
      yield place(isEmpty ? 'emptyHeap' : kind, [width, height, depth], { x, y: 0, z }, options);
    }
    if (kind === 'fence') yield* fence(box, 'fencePanel', PANEL_LENGTH);
    else if (kind === 'bambooFence') yield* fence(box, 'bambooPanel', YARD_PANEL_LENGTH);
    else if (kind === 'boardFence') yield* fence(box, 'boardPanel', YARD_PANEL_LENGTH);
    else if (kind === 'bulwark') yield* bulwark(box);
    else if (kind === 'rock') {
      const wide = width / BOULDER[0];
      yield place(
        'boulder',
        BOULDER,
        { x, y: 0, z },
        {
          variant: biomeAt(x, z) === 'ash' ? 1 : 0,
          turn: (index % 4) * (Math.PI / 2),
          stretch: [wide, height / BOULDER[1], wide],
        },
      );
    } else if (kind === 'earth') {
      // The soil in front of the ramp lies under the grass, where nobody sees it.
      if (!box.walkOver) yield place('mound', [width, height, depth], { x, y: 0, z });
    } else if (isOrdinary(kind)) {
      const turn = turnOf(box, index);
      const sideways = Math.abs(Math.sin(turn)) > 0.5;
      const size = [sideways ? depth : width, height - base, sideways ? width : depth] as const;
      const variant =
        kind === 'buildingWall' ? BUILDINGS.findIndex(holds(box)) : index % (LOOKS[kind] ?? 1);
      const layer = base === BUNKER.floor ? 'bunker' : 'town';
      const options = { variant, turn, layer } as const;
      if (kind === 'shelf') {
        const [length, high, deep] = size;
        const off = (other: number): number => Math.abs(other - length);
        const made = SHELF_LENGTHS.reduce((a, b) => (off(b) < off(a) ? b : a));
        const stretch = [length / made, 1, 1] as const;
        yield place(kind, [made, high, deep], { x, y: base, z }, { ...options, stretch });
        continue;
      }
      yield place(kind, size, { x, y: base, z }, options);
      if (kind === 'buildingWall') yield* panes(box, index);
    }
  }
}

type Spot = Point & { readonly y: number };

export function treePiece({ box, index }: { box: Structure; index: number }): PlacedPiece {
  return tree({ x: box.x, y: 0, z: box.z }, box.height, index);
}

/** What grows depends on the land: palms by the sea, pines in the highlands, and nothing alive in the ash. */
function tree(at: Spot, height: number, index: number): PlacedPiece {
  const biome = biomeAt(at.x, at.z);
  const turn = (index % 4) * (Math.PI / 2) + (index % 5) * 0.12;
  const variant = index % 2;
  if (biome === 'highland') {
    const scale = (height + 2 + (index % 3)) / PINE_HEIGHT;
    const stretch = [scale, scale, scale] as const;
    return place('pine', [4, PINE_HEIGHT, 4], at, { variant, turn, stretch });
  }
  if (biome !== 'plains') {
    const scale = height / 7;
    const stretch = [scale, scale, scale] as const;
    return place('deadTree', [3, DEAD_TREE_HEIGHT, 3], at, { variant, turn, stretch });
  }
  if (index % 3 === 0 || isShore(at.x, at.z, 18)) return palm(at, height + 1.5, index);
  const scale = height / TREE_HEIGHT;
  const stretch = [scale, scale * (0.92 + (index % 4) * 0.05), scale] as const;
  return place('tree', [4.4, TREE_HEIGHT, 4.4], at, { variant: index % 3 || 1, turn, stretch });
}

function palm(at: Spot, height: number, index: number): PlacedPiece {
  return place('palm', [6, PALM_HEIGHT, 6], at, {
    variant: index % 2,
    turn: index * 1.3,
    stretch: [1, height / PALM_HEIGHT, 1],
  });
}

function* fence(
  { x, z, width, depth, height }: Structure,
  kind: 'fencePanel' | 'bambooPanel' | 'boardPanel',
  panel: number,
): Generator<PlacedPiece> {
  const alongX = width > depth;
  const length = alongX ? width : depth;
  const count = Math.max(1, Math.round(length / panel));
  for (let index = 0; index < count; index += 1) {
    const along = ((index + 0.5) / count - 0.5) * length;
    yield place(
      kind,
      [panel, height, alongX ? depth : width],
      { x: x + (alongX ? along : 0), y: 0, z: z + (alongX ? 0 : along) },
      { turn: alongX ? 0 : Math.PI / 2, stretch: [length / count / panel, 1, 1] },
    );
  }
}

function* bulwark({ x, z, width, height, depth }: Structure): Generator<PlacedPiece> {
  const count = Math.max(1, Math.round(width / BULWARK_LENGTH));
  for (let index = 0; index < count; index += 1) {
    yield place(
      'bulwarkPanel',
      [BULWARK_LENGTH, height, depth],
      { x: x + ((index + 0.5) / count - 0.5) * width, y: 0, z },
      { variant: index % 2, stretch: [width / count / BULWARK_LENGTH, 1, 1] },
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

function* buildingParts(content: Content): Generator<PlacedPiece> {
  for (const variant of content.buildings) {
    const building = BUILDINGS[variant];
    if (!building) continue;
    const { x, z, width, depth, height } = building;
    yield place('buildingTop', [width, height, depth], { x, y: 0, z }, { variant });
  }
  for (const { at, width, depth, height, bottom } of content.lintels) {
    const sideways = depth > width;
    const size = [sideways ? depth : width, height - bottom, sideways ? width : depth] as const;
    const variant = BUILDINGS.findIndex(holds(at));
    const turn = sideways ? Math.PI / 2 : 0;
    yield place('lintel', size, { ...at, y: bottom }, { variant, turn });
  }
  for (const building of content.plans) {
    const { plan, x, z, turn } = building;
    const { width, height, depth } = PLANS[plan];
    const options = { variant: lookOfPlan(building), turn: (turn * Math.PI) / 2 };
    yield place(`${plan}Plan`, [width, height, depth], { x, y: 0, z }, options);
  }
  for (const { safehouse } of content.hearts) {
    const { x, z, width, height, depth } = safehouse;
    yield place('safehouseTop', [width, height, depth], { x, y: 0, z });
  }
  if (content.structures.some(({ box }) => box.kind === 'earth' && !box.walkOver)) {
    const size = [BUNKER.width, BUNKER.ceiling - BUNKER.floor, BUNKER.depth] as const;
    yield place('bunkerFloor', size, { x: BUNKER.x, y: 0, z: BUNKER.z }, { layer: 'bunker' });
  }
}

/** The roofs that can come down, by the building below. The three stores share theirs. */
const ROOF_OVER: ReadonlyMap<Rectangle, Roof> = new Map(
  [
    ...PLAN_BUILDINGS.map((plan, index) => [plan, ROOFS.get(`p${index}`)] as const),
    ...START_TOWN_IDS.map((id) => [HEARTS[id].safehouse, ROOFS.get(id)] as const),
    ...BUILDINGS.map((building) => {
      const over = [...ROOFS.values()].find(({ area: { x, z, width, depth } }) => {
        return Math.abs(building.x - x) < width / 2 && Math.abs(building.z - z) < depth / 2;
      });
      return [building, over] as const;
    }),
  ].flatMap(([building, roof]) => (roof ? [[building, roof]] : [])),
);

export function roofOver(building: Rectangle): Roof | undefined {
  return ROOF_OVER.get(building);
}

/** The district in which a roof, a tree or a heap is drawn, and more than one for the roof of the stores. */
export function districtsOf(thing: string): string[] {
  const single = TREES_BY_ID.get(thing) ?? SALVAGE.get(thing)?.box;
  if (single) return [keyOf(single)];
  const over = [...ROOF_OVER].filter(([, { id }]) => id === thing);
  return [...new Set(over.map(([building]) => keyOf(building)))];
}

/** What is left of a roof depends on what it was made of. */
const RUINS = { thatch: 0, sheets: 1, concrete: 2 } as const;

/** Roofs that can come down, or their beams and what lies on the floor. */
function* roofs(content: Content, fallen: ReadonlySet<string>): Generator<PlacedPiece> {
  const one = (
    building: Rectangle & { readonly height: number },
    kind: PieceKind,
    variant: number,
    ruin: number,
    turned = 0,
  ): PlacedPiece | null => {
    const roof = ROOF_OVER.get(building);
    if (!roof) return null;
    const { x, z, width, depth, height } = building;
    const size = turned % 2 ? ([depth, height, width] as const) : ([width, height, depth] as const);
    const turn = (turned * Math.PI) / 2;
    if (!fallen.has(roof.id)) return place(kind, size, { x, y: 0, z }, { variant, turn });
    return place('ruin', size, { x, y: 0, z }, { variant: ruin, turn });
  };
  const found = [
    ...content.buildings.map((variant) => {
      const building = BUILDINGS[variant];
      if (!building) return null;
      const flat = ROOF_OVER.get(building)?.shape.kind === 'flat';
      return one(building, 'buildingRoof', variant, flat ? RUINS.concrete : RUINS.sheets);
    }),
    ...content.plans.map((building) => {
      const { plan, turn } = building;
      const flat = ROOF_OVER.get(building)?.shape.kind === 'flat';
      const ruin = plan === 'kubo' ? RUINS.thatch : flat ? RUINS.concrete : RUINS.sheets;
      return one(building, `${plan}Roof`, lookOfPlan(building), ruin, turn);
    }),
    ...content.hearts.map(({ safehouse }) => one(safehouse, 'safehouseRoof', 0, RUINS.sheets)),
  ];
  for (const piece of found) if (piece) yield piece;
}

/** Which look a building has. In the red zone everything has burnt. */
export function lookOfPlan({ plan, x, z }: PlacedBuilding): number {
  const looks = PLAN_LOOKS[plan];
  if (looks === 0 || biomeAt(x, z) === 'city') return looks;
  return Math.floor(noise(x, z) * looks);
}

/**
 * What closes the gaps between two pieces of the same wall, above whoever walks through. `sills` tells the windows from the
 * doorways.
 */
export function lintels(walls: readonly Structure[], sills: readonly Structure[] = []) {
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
      const at = alongX ? { x: middle, z: from.z } : { x: from.x, z: middle };
      const isWindow = sills.some((sill) => Math.hypot(sill.x - at.x, sill.z - at.z) < 0.1);
      return {
        at,
        width: alongX ? stop - start : from.width,
        depth: alongX ? from.depth : stop - start,
        height: from.height,
        bottom: isWindow ? WINDOW_TOP : stop - start > 3.5 ? WIDE_DOORWAY : DOORWAY,
      };
    });
  });
}

function* surroundings(content: Content): Generator<PlacedPiece> {
  for (const { x, z, inward } of content.lamps) {
    yield place('lampPole', [1.2, 6.6, 1.2], { x, y: 0, z }, { turn: (inward * Math.PI) / 2 });
  }
  for (const [from, to] of content.wires) {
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
  for (const { x, z, boards } of content.signs) {
    yield place('wayPost', [0.16, 2.8, 0.16], { x, y: 0, z });
    for (const [index, [town, way]] of boards.entries()) {
      yield place(
        'wayBoard',
        [1.9, 0.38, 0.08],
        { x, y: 2.5 - index * 0.44, z },
        { variant: TOWN_IDS.indexOf(town), turn: WAYS[way] },
      );
    }
  }
}

/** Rocks of the plains, of the highlands and of the volcano. */
const ROCKS: Readonly<Record<Biome, number>> = { plains: 0, city: 0, highland: 1, ash: 2 };
const CRATER = 3;
const SIDES = [
  { x: 0, z: 1, turn: 0 },
  { x: 1, z: 0, turn: Math.PI / 2 },
  { x: 0, z: -1, turn: Math.PI },
  { x: -1, z: 0, turn: -Math.PI / 2 },
] as const;

/** Mountains, square by square: the top of each, and its sides where they can be seen. */
function* cliffs(key: string): Generator<PlacedPiece> {
  const { x: middleX, z: middleZ } = squareOf(key);
  const first = (low: number, from: number): number =>
    from + CELL * Math.ceil((low - from) / CELL - 1e-9);
  const [fromX, fromZ] = [middleX - DISTRICT_SIZE / 2, middleZ - DISTRICT_SIZE / 2];
  for (let x = first(fromX, WORLD.minX + CELL / 2); x < fromX + DISTRICT_SIZE; x += CELL) {
    for (let z = first(fromZ, WORLD.minZ + CELL / 2); z < fromZ + DISTRICT_SIZE; z += CELL) {
      const height = mountainHeight(x, z);
      if (height === 0) continue;
      const biome = biomeAt(x, z);
      const look = ROCKS[biome];
      const isCrater = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < CELL;
      const size = [CELL, 1, CELL] as const;
      yield place(
        'cliffTop',
        size,
        { x, y: height, z },
        { variant: isCrater ? CRATER : look, turn: Math.floor(noise(x, z) * 4) * (Math.PI / 2) },
      );
      for (const side of SIDES) {
        const beside = mountainHeight(x + side.x * CELL, z + side.z * CELL);
        for (let y = beside; y < height; y += LAYER) {
          yield place(
            'cliffFace',
            [CELL, LAYER, 1],
            { x: x + (side.x * CELL) / 2, y, z: z + (side.z * CELL) / 2 },
            { variant: look * 2 + (y === 0 ? 0 : 1), turn: side.turn },
          );
        }
      }
      // Nobody gets up there, so what grows there has no collision.
      const roll = noise(x + 5, z);
      if (isCrater || roll > (biome === 'highland' ? 0.7 : biome === 'ash' ? 0.12 : 0.45)) continue;
      const at = {
        x: x + (noise(x, z + 3) - 0.5) * 4,
        y: height,
        z: z + (noise(x + 9, z) - 0.5) * 4,
      };
      yield tree(at, 5.5 + roll * 3, Math.floor(roll * 997));
    }
  }
}

function* plants(key: string, content: Content): Generator<PlacedPiece> {
  for (const { x, z, width, depth } of content.fields) {
    yield place('paddy', [width, 0.4, depth], { x, y: 0, z }, { layer: 'plants' });
  }
  for (const { x, z, size, index } of undergrowth(key)) {
    const alive = !['ash', 'city'].includes(biomeAt(x, z)) || index % 5 === 0;
    const kind = !alive || index % 17 === 0 ? 'rock' : index % 3 === 0 ? 'shrub' : 'grass';
    yield place(
      kind,
      [1, 1, 1],
      { x, y: 0, z },
      { variant: index % 2, turn: index * 1.7, stretch: [size, size, size], layer: 'plants' },
    );
  }
}

/** Sizes of fields outside San Dalisay, the largest that fits first. */
const FIELD_SIZES = [
  [26, 14],
  [14, 26],
  [18, 12],
  [12, 18],
  [14, 8],
  [8, 14],
] as const;
const FIELD_STEP = 28;

let known: readonly Rectangle[] | null = null;

/** Rice paddies: those of San Dalisay, and wherever there is room on the plains. */
export function fields(): readonly Rectangle[] {
  if (known) return known;
  const found = [...DALISAY_FIELDS];
  const { dalisay } = TOWN_SITES;
  const solid = STRUCTURES.filter(({ kind }) => kind !== 'sea' && kind !== 'mountain');
  const taken: readonly Rectangle[] = [...solid, ...PLAN_BUILDINGS, ...HEARTS_AND_SIGNS];
  for (let x = WORLD.minX; x < WORLD.maxX; x += FIELD_STEP) {
    for (let z = WORLD.minZ; z < WORLD.maxZ; z += FIELD_STEP) {
      const at = {
        x: Math.round(x + noise(x, z + 1) * 14),
        z: Math.round(z + noise(x + 1, z) * 14),
      };
      if (
        isInside(at, dalisay, 14) ||
        biomeAt(at.x, at.z) !== 'plains' ||
        !isOpenLand(at.x, at.z)
      ) {
        continue;
      }
      const near = [...taken, ...ROADS, ...found].filter((box) => touches(at, 30, 30, box, 0));
      const size = FIELD_SIZES.find(([width, depth]) => {
        if (near.some((box) => touches(at, width, depth, box, 1.2))) return false;
        for (let dx = -width / 2 - 2; dx <= width / 2 + 2; dx += 2) {
          for (let dz = -depth / 2 - 2; dz <= depth / 2 + 2; dz += 2) {
            const [px, pz] = [at.x + dx, at.z + dz];
            if (!isOpenLand(px, pz) || placeAt({ x: px, z: pz })) return false;
          }
        }
        return true;
      });
      if (size) found.push({ ...at, width: size[0], depth: size[1] });
    }
  }
  return (known = found);
}

const HEARTS_AND_SIGNS: readonly Rectangle[] = [
  ...START_TOWN_IDS.flatMap((id) => [HEARTS[id].safehouse, HEARTS[id].plaza]),
  ...[...WAY_SIGNS, ...LAMPS].map(({ x, z }) => ({ x, z, width: 0.4, depth: 0.4 })),
];

/** Fields that reach into an area. */
export function fieldsIn({ x, z, width, depth }: Rectangle): readonly Rectangle[] {
  return fields().filter((field) => touches({ x, z }, width, depth, field, 0));
}

function touches(at: Point, width: number, depth: number, box: Rectangle, room: number): boolean {
  return (
    Math.abs(at.x - box.x) < (width + box.width) / 2 + room &&
    Math.abs(at.z - box.z) < (depth + box.depth) / 2 + room
  );
}

/** The ramp to the bunker, where the ground is open. */
const WAY_DOWN = {
  x: (RAMP.fromX + RAMP.toX) / 2,
  z: RAMP.z,
  width: Math.abs(RAMP.fromX - RAMP.toX),
  depth: RAMP.width,
};
const PLAZAS = START_TOWN_IDS.map((id) => HEARTS[id].plaza);
/** Tries for each district. */
const PLANTS = 42;

/** Shrubs and tall grass without collision, so they stay low and clear of paths. */
export function* undergrowth(key: string): Generator<Point & { size: number; index: number }> {
  const square = squareOf(key);
  const roofs = districts().get(key)?.roofs ?? [];
  const paved = [...ROADS, ...PLAZAS].filter((road) =>
    touches(square, square.width, square.depth, road, 1),
  );
  const seed = Math.floor(noise(square.x, square.z) * 1000);
  for (let count = 0; count < PLANTS; count += 1) {
    const index = seed + count;
    const x = square.x + (fraction(index * 0.754877) - 0.5) * square.width;
    const z = square.z + (fraction(index * 0.569841) - 0.5) * square.depth;
    const point = { x, z };
    if (!isOpenLand(x, z)) continue;
    if (paved.some((road) => isInside(point, road, 0.6))) continue;
    if (roofs.some((roof) => isInside(point, roof, 1)) || placeAt(point)) continue;
    if (isInside(point, WAY_DOWN, 1)) continue;
    if (TOWN.at(x, z).some((structure) => distanceToStructure(point, structure) < 0.4)) continue;
    yield { x, z, size: 0.5 + fraction(index * 0.37) * 0.7, index };
  }
}

function place(
  kind: PieceKind,
  size: Piece['size'],
  at: Spot,
  {
    variant = 0,
    turn = 0,
    stretch = [1, 1, 1],
    layer = 'town',
  }: Partial<Omit<PlacedPiece, 'piece'>> & { variant?: number } = {},
): PlacedPiece {
  const rounded = size.map((value) => Math.round(value * 100) / 100) as [number, number, number];
  const name = `${kind}-${rounded.join('x')}-${variant}`;
  const { x, y, z } = at;
  return { piece: { name, kind, size: rounded, variant }, x, y, z, turn, stretch, layer };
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
