import {
  BUILD,
  BUILD_NEEDS,
  HOUSES,
  isHouse,
  partFor,
  PARTS,
  type BuildId,
  type PartId,
} from '../constants/building.js';
import type { Rectangle } from '../constants/buildings.js';
import { heartOf } from '../constants/heart.js';
import type { StartTownId } from '../constants/island/layout.js';
import type { Turn } from '../constants/island/plans.js';
import { PLAYER_RADIUS } from '../constants/player.js';
import type { Ingredient } from '../constants/recipes.js';
import { parkedAt, VEHICLE_KINDS } from '../constants/vehicles.js';
import { ITEM_SPAWNS, ZOMBIE_SPAWNS, type Point } from '../constants/world.js';
import { ZOMBIES, type ZombieKind } from '../constants/zombies.js';
import {
  directionFromAngles,
  distanceSquared,
  distanceToStructure,
  floorHeight,
  isUnderground,
  rayBox,
  type Standing,
} from './collision.js';
import {
  areaOfBuilt,
  builtId,
  constructions,
  placeOfBuilt,
  ROOF_SUPPORTS,
  squaresBeside,
  wallsBeside,
  type Built,
  type BuiltPlace,
} from './construction.js';
import { countOf, type Bag } from './slots.js';
import { TOWN } from './StructureSet.js';
import { buildingsNear, knownOpeningsNear, type Changes } from './surroundings.js';
import { bodyOf } from './driving.js';
import type { ReadableMap, VehicleView } from './vehicles.js';

/**
 * Where something goes that a player builds, and whether it may. The server decides with this, and the client draws the outline with it.
 */

/** A part and the place it is meant for. */
export interface PlacedPart {
  readonly id: string;
  readonly part: PartId;
}

/** Metres ahead of a player at which a wall or the front of a house stands, and at which a roof does. */
const AHEAD = { wall: 3, roof: 1.5 } as const;

/** A part of a drawing, in squares: `u` to the right and `v` away from the front. Walls lie along one of them. */
interface Piece {
  readonly part: PartId;
  readonly u: number;
  readonly v: number;
  readonly along: 'u' | 'v' | null;
}

interface Drawing {
  readonly width: number;
  readonly depth: number;
  readonly pieces: readonly Piece[];
}

function drawingOf(what: BuildId): Drawing {
  if (!isHouse(what)) {
    if (PARTS[what].shape === 'roof') {
      return { width: 1, depth: 1, pieces: [{ part: what, u: 0.5, v: 0.5, along: null }] };
    }
    return { width: 1, depth: 0, pieces: [{ part: what, u: 0.5, v: 0, along: 'u' }] };
  }
  const { sides, material } = HOUSES[what];
  const [front, left, back, right] = sides;
  const [width, depth] = [front.length, left.length];
  const pieces: Piece[] = [];
  const add = (
    shapes: (typeof sides)[number],
    place: (index: number) => Omit<Piece, 'part'>,
  ): void => {
    shapes.forEach((shape, index) => {
      pieces.push({ part: partFor(material, shape), ...place(index + 0.5) });
    });
  };
  // From left to right for someone who looks at that side from outside.
  add(front, (at) => ({ u: at, v: 0, along: 'u' }));
  add(left, (at) => ({ u: 0, v: depth - at, along: 'v' }));
  add(back, (at) => ({ u: width - at, v: depth, along: 'u' }));
  add(right, (at) => ({ u: width, v: at, along: 'v' }));
  // The roof last, which needs the walls.
  for (let u = 0.5; u < width; u += 1) {
    for (let v = 0.5; v < depth; v += 1) {
      pieces.push({ part: partFor(material, 'roof'), u, v, along: null });
    }
  }
  return { width, depth, pieces };
}

/** Clockwise around its middle, seen from above. */
function turned({ width, depth, pieces }: Drawing): Drawing {
  return {
    width: depth,
    depth: width,
    pieces: pieces.map(({ part, u, v, along }) => ({
      part,
      u: v,
      v: width - u,
      along: along === 'u' ? 'v' : along === 'v' ? 'u' : null,
    })),
  };
}

/** Which way one looks, in quarter turns: 0 towards +z, 1 towards +x. */
function quarterOf(yaw: number): number {
  return ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
}

/** Everything that would be built for someone who stands and looks like this. `turn` turns it further. */
export function spotAhead(
  player: Point & { readonly yaw: number },
  what: BuildId,
  turn: Turn,
): readonly PlacedPart[] {
  let drawing = drawingOf(what);
  for (let count = 0; count < turn; count += 1) drawing = turned(drawing);
  const { square } = BUILD;
  const quarter = quarterOf(player.yaw);
  // From the front left corner of the drawing: which way is right, and which way is ahead.
  const [aheadX, aheadZ] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[quarter as Turn]; // prettier-ignore
  const [rightX, rightZ] = [aheadZ, -aheadX];
  const away = !isHouse(what) && PARTS[what].shape === 'roof' ? AHEAD.roof : AHEAD.wall;
  const middle = {
    x: player.x / square + (aheadX * away) / square - (rightX * drawing.width) / 2,
    z: player.z / square + (aheadZ * away) / square - (rightZ * drawing.width) / 2,
  };
  const [cornerX, cornerZ] = [Math.round(middle.x), Math.round(middle.z)];
  return drawing.pieces.map(({ part, u, v, along }) => {
    const x = cornerX + rightX * u + aheadX * v;
    const z = cornerZ + rightZ * u + aheadZ * v;
    const alongX = along !== null && (along === 'u') === (rightX !== 0);
    const axis = along === null ? 'r' : alongX ? 'x' : 'z';
    // One of the two is on a line between squares and the other in the middle of one.
    return { id: builtId({ axis, column: Math.floor(x + 1e-6), row: Math.floor(z + 1e-6) }), part };
  });
}

/** Why something cannot be built there. */
export type BuildProblem =
  | 'tooMany'
  | 'taken'
  | 'uneven'
  | 'water'
  | 'building'
  | 'door'
  | 'base'
  | 'blocked'
  | 'parking'
  | 'someone'
  | 'noWalls';

interface BuildState extends Built, Pick<Changes, 'felled'> {
  readonly town: StartTownId;
  readonly players: ReadableMap<Standing & { readonly status: string; readonly vehicle: string }>;
  readonly zombies: ReadableMap<Point & { readonly kind: ZombieKind; readonly mode: string }>;
  readonly items: ReadableMap<Point>;
  readonly vehicles: ReadableMap<VehicleView>;
}

const LEVEL = 0.3;
/** How far it stays away, in metres. */
const ROOM = { building: 0.6, door: 3, base: 3, spawn: 1, item: 0.5, parking: 2 } as const;

function gap(a: Rectangle, b: Rectangle): number {
  return Math.max(
    Math.abs(a.x - b.x) - (a.width + b.width) / 2,
    Math.abs(a.z - b.z) - (a.depth + b.depth) / 2,
  );
}

/** What is in the way of these parts, or null when they can be built, apart from what they need. */
export function whyNot(state: BuildState, parts: readonly PlacedPart[]): BuildProblem | null {
  if (state.built.size + parts.length > BUILD.most) return 'tooMany';
  const planned = new Map(parts.map(({ id, part }) => [id, part]));
  for (const { id, part } of parts) {
    const place = placeOfBuilt(id);
    if (!place || state.built.get(id) !== undefined) return 'taken';
    const problem = problemAt(state, place);
    if (problem) return problem;
    const isRoof = PARTS[part].shape === 'roof';
    if (isRoof && !isSupported(place, (other) => planned.get(other) ?? partOf(state, other))) {
      return 'noWalls';
    }
  }
  return null;
}

type PartAt = (id: string) => PartId | undefined;
const partOf = ({ built }: Built, id: string): PartId | undefined =>
  built.get(id) as PartId | undefined;

function isWall(part: PartId | undefined): boolean {
  return part !== undefined && !['barricade', 'roof'].includes(PARTS[part].shape);
}

/** Whether a roof lies on enough walls of its own. Others can lean on it then. */
function liesOnWalls(square: BuiltPlace, partAt: PartAt): boolean {
  const walls = wallsBeside(square).filter((wall) => isWall(partAt(builtId(wall))));
  return walls.length >= ROOF_SUPPORTS;
}

/** On each side a roof is held by a wall, or by the roof next to it if that lies on walls. */
function isSupported(square: BuiltPlace, partAt: PartAt): boolean {
  const held = wallsBeside(square).filter((wall) => {
    if (isWall(partAt(builtId(wall)))) return true;
    return squaresBeside(wall).some((next) => {
      if (builtId(next) === builtId(square)) return false;
      return partAt(builtId(next)) !== undefined && liesOnWalls(next, partAt);
    });
  });
  return held.length >= ROOF_SUPPORTS;
}

function problemAt(state: BuildState, place: BuiltPlace): BuildProblem | null {
  const area = areaOfBuilt(place);
  const [left, right] = [area.x - area.width / 2, area.x + area.width / 2];
  const [low, high] = [area.z - area.depth / 2, area.z + area.depth / 2];
  const floors = [
    ...[left, area.x, right].flatMap((x) => [low, area.z, high].map((z) => ({ x, z }))),
  ];
  if (floors.some(isUnderground)) return 'uneven';
  const heights = floors.map(floorHeight);
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return 'uneven';

  const near = TOWN.at(area.x, area.z).filter((box) => gap(area, box) < 0);
  if (near.some(({ kind }) => kind === 'sea' || kind === 'water')) return 'water';
  if (buildingsNear(area).some((building) => gap(area, building.area) < ROOM.building)) {
    return 'building';
  }
  // A roof is nobody's obstacle.
  const isRoof = place.axis === 'r';
  const { generator, stash } = heartOf(state.town);
  if (!isRoof && [generator, stash].some((box) => gap(area, box) < ROOM.base)) return 'base';
  const stands = near.some((box) => {
    return !box.walkOver && (box.tree === undefined || state.felled.get(box.tree) === undefined);
  });
  if (stands) return 'blocked';
  if (isRoof) return null;

  const isAtDoor = knownOpeningsNear(area).some(({ kind, passage }) => {
    return kind !== 'window' && gap(area, passage) < ROOM.door;
  });
  if (isAtDoor) return 'door';
  const isNear = (at: Point, room: number): boolean => distanceToStructure(at, area) < room;
  if (spawnsNear(area).some(({ at, room }) => isNear(at, room))) return 'blocked';
  const isParking = VEHICLE_KINDS.some((kind) => {
    return bodyOf(kind, parkedAt(kind, state.town)).some((at) => isNear(at, at.radius));
  });
  if (isParking) return 'parking';
  return isSomeoneIn(state, isNear) ? 'someone' : null;
}

function isSomeoneIn(
  { players, zombies, items, vehicles }: BuildState,
  isNear: (at: Point, room: number) => boolean,
): boolean {
  let found = false;
  players.forEach((player) => {
    if (player.status !== 'dead' && player.vehicle === '') found ||= isNear(player, PLAYER_RADIUS);
  });
  zombies.forEach((zombie) => {
    if (zombie.mode !== 'dead') found ||= isNear(zombie, ZOMBIES[zombie.kind].radius);
  });
  vehicles.forEach((vehicle) => {
    found ||= bodyOf(vehicle.kind, vehicle).some((at) => isNear(at, at.radius));
  });
  // Nobody could pick up what is in a wall.
  items.forEach((item) => (found ||= isNear(item, 0.1)));
  return found;
}

const SPAWNS: readonly { readonly at: Point; readonly room: number }[] = [
  ...ITEM_SPAWNS.map((at) => ({ at, room: ROOM.item })),
  ...ZOMBIE_SPAWNS.map((at) => ({ at, room: ROOM.spawn })),
];
const SPAWN_SQUARE = 16;
const spawnSquares = new Map<string, typeof SPAWNS>();
const squareOf = (x: number, z: number): string =>
  `${Math.floor(x / SPAWN_SQUARE)} ${Math.floor(z / SPAWN_SQUARE)}`;
for (const spawn of SPAWNS) {
  const key = squareOf(spawn.at.x, spawn.at.z);
  spawnSquares.set(key, [...(spawnSquares.get(key) ?? []), spawn]);
}

function spawnsNear({ x, z }: Point): typeof SPAWNS {
  return [-1, 0, 1].flatMap((dx) =>
    [-1, 0, 1].flatMap((dz) => {
      return spawnSquares.get(squareOf(x + dx * SPAWN_SQUARE, z + dz * SPAWN_SQUARE)) ?? [];
    }),
  );
}

/** Whether the things of the team help out here. */
export function usesStash(town: StartTownId, player: Point): boolean {
  return distanceSquared(player, heartOf(town).safehouse) <= BUILD.stashWithin ** 2;
}

/** What is still needed to build something. Empty when there is enough. */
export function missingForBuild(
  what: BuildId,
  { town, stash }: { readonly town: StartTownId; readonly stash: ReadableMap<number> },
  player: Point & Pick<Bag, 'slots'>,
): Ingredient[] {
  const shared = usesStash(town, player);
  return BUILD_NEEDS[what]
    .map(({ kind, quantity }) => {
      const there = countOf(player, kind) + (shared ? (stash.get(kind) ?? 0) : 0);
      return { kind, quantity: quantity - there };
    })
    .filter(({ quantity }) => quantity > 0);
}

/** Hands are this high when they take something down, in metres. */
const LOOK_HEIGHT = 1;

/** The part someone looks at, or else the roof over their head. Null when there is none. */
export function partAhead(
  state: Built,
  player: Standing & { readonly yaw: number },
): PlacedPart | null {
  if (state.built.size === 0) return null;
  const direction = directionFromAngles(player.yaw, 0);
  const origin = { x: player.x, y: LOOK_HEIGHT, z: player.z };
  const { forPlayers, openings } = constructions(state);
  let best: string | null = null;
  let nearest: number = BUILD.reach;
  for (const { id, passage } of openings.values()) {
    if (distanceToStructure(player, passage) > BUILD.reach) continue;
    const place = placeOfBuilt(id);
    if (!place) continue;
    // All of the wall, not only the door in it.
    const hit = rayBox(origin, direction, { ...passage, ...areaOfBuilt(place) });
    if (hit === null || hit > nearest) continue;
    nearest = hit;
    best = id;
  }
  if (best === null) {
    const slab = forPlayers.at(player.x, player.z).find((box) => {
      return box.kind === 'builtRoof' && distanceToStructure(player, box) === 0;
    });
    const { square } = BUILD;
    const [column, row] = [Math.floor(player.x / square), Math.floor(player.z / square)];
    if (slab) best = builtId({ axis: 'r', column, row });
  }
  const part = best === null ? undefined : state.built.get(best);
  return best !== null && part !== undefined ? { id: best, part: part as PartId } : null;
}

/** Roofs that have too little left to lie on once this is gone. */
export function unsupportedBy(state: Built, id: string): string[] {
  const place = placeOfBuilt(id);
  if (!place) return [];
  const next = (square: BuiltPlace): BuiltPlace[] => wallsBeside(square).flatMap(squaresBeside);
  const near = place.axis === 'r' ? next(place) : squaresBeside(place).flatMap(next);
  const partAt: PartAt = (other) => partOf(state, other);
  const squares = new Map(near.map((square) => [builtId(square), square]));
  return [...squares]
    .filter(([roof, square]) => partAt(roof) !== undefined && !isSupported(square, partAt))
    .map(([roof]) => roof);
}
