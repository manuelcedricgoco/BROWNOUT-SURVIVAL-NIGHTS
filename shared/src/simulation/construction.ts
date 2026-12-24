import {
  BUILD,
  PART_HEALTH,
  PARTS,
  type BuildMaterial,
  type PartId,
  type PartShape,
} from '../constants/building.js';
import { DOORWAY, OPENING, type Rectangle } from '../constants/buildings.js';
import { SILL_HEIGHT } from '../constants/island/plans.js';
import { WINDOW_TOP, type Opening } from '../constants/openings.js';
import type { Structure } from '../constants/world.js';
import { StructureSet } from './StructureSet.js';
import type { ReadableMap } from './vehicles.js';

/**
 * Where everything stands that players built. IDs say it: `x3.-2` is a wall along x on the southern edge of the square 3, -2;
 * `z3.-2` one along z on its western edge; and `r3.-2` the roof over it.
 */
export type BuiltAxis = 'x' | 'z' | 'r';
export interface BuiltPlace {
  readonly axis: BuiltAxis;
  readonly column: number;
  readonly row: number;
}

export function builtId({ axis, column, row }: BuiltPlace): string {
  // No minus zero.
  return `${axis}${column + 0}.${row + 0}`;
}

const PATTERN = /^([xzr])(-?\d+)\.(-?\d+)$/;

/** Null for whatever nobody built, such as the doors of the towns. */
export function placeOfBuilt(id: string): BuiltPlace | null {
  const [, axis, column, row] = PATTERN.exec(id) ?? [];
  if (axis === undefined) return null;
  return { axis: axis as BuiltAxis, column: Number(column), row: Number(row) };
}

/** Everything a part covers, seen from above. Walls reach a little into their corners. */
export function areaOfBuilt({ axis, column, row }: BuiltPlace): Rectangle {
  const { square, thickness } = BUILD;
  const long = square + thickness;
  const middle = (at: number): number => (at + 0.5) * square;
  if (axis === 'x') return { x: middle(column), z: row * square, width: long, depth: thickness };
  if (axis === 'z') return { x: column * square, z: middle(row), width: thickness, depth: long };
  return { x: middle(column), z: middle(row), width: square, depth: square };
}

/** The squares on both sides of a wall. */
export function squaresBeside({ axis, column, row }: BuiltPlace): BuiltPlace[] {
  const other = axis === 'x' ? { column, row: row - 1 } : { column: column - 1, row };
  return [
    { axis: 'r', column, row },
    { axis: 'r', ...other },
  ];
}

/** The four walls around a square. */
export function wallsBeside({ column, row }: BuiltPlace): BuiltPlace[] {
  return [
    { axis: 'x', column, row },
    { axis: 'x', column, row: row + 1 },
    { axis: 'z', column, row },
    { axis: 'z', column: column + 1, row },
  ];
}

const NAMES: Readonly<Record<PartShape, string>> = {
  ...{ wall: 'wall', window: 'window', door: 'door', roof: 'roof', barricade: 'barricade' },
};

/** A wall as something that opens and breaks. Null for a roof. */
export function openingOfBuilt(id: string, part: PartId): Opening | null {
  const place = placeOfBuilt(id);
  const { shape, material, health } = PARTS[part];
  if (!place || place.axis === 'r' || shape === 'roof') return null;
  const area = areaOfBuilt(place);
  const solid = shape === 'wall' || shape === 'barricade';
  // The way through is as wide as those of all buildings.
  const gap = solid ? area : narrow(area, place.axis, 0, OPENING);
  const kind = shape === 'wall' ? 'builtWall' : shape === 'barricade' ? 'barricade' : shape;
  const top = shape === 'wall' ? BUILD.height : shape === 'barricade' ? BUILD.barricade : DOORWAY;
  const passage: Structure = {
    ...{ ...gap, kind: shape === 'window' ? 'door' : kind, height: top, opening: id },
  };
  return {
    ...{ id, kind: shape, health, passage, building: id, name: NAMES[shape] },
    material: shape === 'window' ? 'glass' : material,
    box:
      shape === 'window'
        ? { ...passage, kind: 'window', base: SILL_HEIGHT, height: WINDOW_TOP, seeThrough: true }
        : passage,
  };
}

/** What stays around a door or a window, whatever becomes of it. */
export function frameOfBuilt(id: string, part: PartId): Structure[] {
  const place = placeOfBuilt(id);
  const { shape } = PARTS[part];
  if (!place || (shape !== 'door' && shape !== 'window')) return [];
  const area = areaOfBuilt(place);
  const long = BUILD.square + BUILD.thickness;
  const side = (long - OPENING) / 2;
  const wall = { kind: 'builtWall', height: BUILD.height } as const;
  const above = shape === 'door' ? DOORWAY : WINDOW_TOP;
  const { axis } = place;
  return [
    { ...wall, ...narrow(area, axis, -(long - side) / 2, side) },
    { ...wall, ...narrow(area, axis, (long - side) / 2, side) },
    { ...wall, ...narrow(area, axis, 0, OPENING), base: above },
    ...(shape === 'window'
      ? [{ ...narrow(area, axis, 0, OPENING), kind: 'sill', height: SILL_HEIGHT } as const]
      : []),
  ];
}

/** A piece of a wall: how far its middle is along it, and how long it is. */
function narrow(area: Rectangle, axis: BuiltAxis, along: number, length: number): Rectangle {
  const { x, z, width, depth } = area;
  return axis === 'x'
    ? { x: x + along, z, width: length, depth }
    : { x, z: z + along, width, depth: length };
}

function slabOfBuilt(id: string): Structure[] {
  const place = placeOfBuilt(id);
  if (place?.axis !== 'r') return [];
  const { height } = BUILD;
  return [
    {
      ...areaOfBuilt(place),
      kind: 'builtRoof',
      base: height,
      height: height + 0.15,
      walkOver: true,
    },
  ];
}

/** The parts of the room state about what players built. */
export interface Built {
  readonly built: ReadableMap<string> & { readonly size: number };
  /** Goes up whenever something is built or gone, so everyone notices. */
  readonly builtVersion: number;
}

/** What stands there now, sorted for those who ask what is near. */
export interface Constructions {
  readonly version: number;
  readonly openings: ReadonlyMap<string, Opening>;
  /** As people meet it, and as the dead do. */
  readonly forPlayers: StructureSet;
  readonly forZombies: StructureSet;
}

const NOTHING: Constructions = {
  version: -1,
  openings: new Map(),
  forPlayers: new StructureSet([]),
  forZombies: new StructureSet([]),
};
const known = new WeakMap<object, Constructions>();

export function constructions({ built, builtVersion }: Built): Constructions {
  if (built.size === 0) return NOTHING;
  const before = known.get(built);
  if (before?.version === builtVersion) return before;
  const openings = new Map<string, Opening>();
  const frames: Structure[] = [];
  const slabs: Structure[] = [];
  built.forEach((value, id) => {
    const part = value as PartId;
    const opening = openingOfBuilt(id, part);
    if (opening) openings.set(id, opening);
    frames.push(...frameOfBuilt(id, part));
    slabs.push(...slabOfBuilt(id));
  });
  const all = [...openings.values()];
  const now: Constructions = {
    version: builtVersion,
    openings,
    forPlayers: new StructureSet([...frames, ...slabs, ...all.map(({ box }) => box)]),
    forZombies: new StructureSet([
      ...frames.filter(({ kind }) => kind !== 'sill'),
      ...all.map(({ passage }) => passage),
    ]),
  };
  known.set(built, now);
  return now;
}

/** Sides on which a roof has to be held. */
export const ROOF_SUPPORTS = 2;

/** What mends a wall. */
export function mendsWith(material: BuildMaterial): 'wood' | 'scrap' {
  return material === 'wood' ? 'wood' : 'scrap';
}

/** Health of a door that someone hung where the old one was. */
export const HUNG_HEALTH = { woodenDoor: PART_HEALTH.wood, metalDoor: PART_HEALTH.sheet } as const;
export type HungDoor = keyof typeof HUNG_HEALTH;
