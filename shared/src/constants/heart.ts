import type { Rectangle } from './buildings.js';
import { START_TOWN_IDS, TOWN_SITES, type StartTownId } from './island/layout.js';
import type { Point, Structure, StructureKind } from './world.js';

/**
 * What every start town has in the same arrangement: the barangay hall south of the plaza, which is the safehouse of a match
 * that begins there, and the generator on the plaza. Only those of the chosen town work.
 */

/** Gaps in the safehouse walls. Players can board them up; zombies have to break through. */
export const BARRICADE_IDS = ['front', 'back', 'side'] as const;
export type BarricadeId = (typeof BARRICADE_IDS)[number];
export type Barricade = Structure & { readonly name: string };

export interface Heart {
  readonly town: StartTownId;
  readonly safehouse: Rectangle & { readonly height: number };
  readonly barricades: Readonly<Record<BarricadeId, Barricade>>;
  /** Shared storage inside the safehouse. */
  readonly stash: Structure;
  /** Where things are made, inside the safehouse opposite the broken wall. */
  readonly table: Structure;
  readonly generator: Structure;
  /** Inside the safehouse. */
  readonly playerSpawns: readonly Point[];
  /** The paved square in the middle of town. */
  readonly plaza: Rectangle;
  /** Street lamps that really light the ground. Kept few, because each one costs every pixel. */
  readonly lamps: readonly Point[];
  /** While the generator runs, this area is lit and slows the dead. */
  readonly litArea: Point & { readonly radius: number };
  /** Everything of it that stands there all the time. */
  readonly structures: readonly Structure[];
}

const HEIGHT = 3.2;
const WALL = 0.4;
const OPENING = 2.4;

function build(town: StartTownId): Heart {
  const middle = TOWN_SITES[town];
  const at = ([x, z]: readonly [number, number]): Point => ({ x: middle.x + x, z: middle.z + z });
  const box = (
    kind: StructureKind,
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
  ): Structure => ({ kind, ...at([x, z]), width, depth, height });
  const wall = (x: number, z: number, width: number, depth: number): Structure =>
    box('safehouseWall', x, z, width, depth, HEIGHT);

  const stash = box('stash', -4.4, -20.8, 1.8, 0.8, 0.9);
  const table = box('craftingTable', 5.3, -17, 0.9, 2, 0.9);
  const generator = box('generator', 0, 6, 2.4, 1.6, 1.5);
  return {
    town,
    safehouse: { ...at([0, -17]), width: 12, depth: 10, height: HEIGHT },
    barricades: {
      front: { ...box('safehouseWall', 0, -12, OPENING, WALL, 2.2), name: 'front door' },
      back: { ...box('safehouseWall', 3.5, -22, OPENING, WALL, 2.2), name: 'back door' },
      side: { ...box('safehouseWall', -6, -17, WALL, OPENING, 2.2), name: 'broken wall' },
    },
    ...{ stash, table, generator },
    playerSpawns: [-15, -18].flatMap((z) => [-3, -1, 1, 3].map((x) => at([x, z]))),
    plaza: { ...at([0, 4]), width: 26, depth: 26 },
    lamps: [at([-8, 11]), at([8, -6])],
    litArea: { ...at([0, -5]), radius: 20 },
    structures: [
      ...[generator, stash, table],
      // North wall, either side of the front door.
      wall(-3.7, -12, 5, WALL),
      wall(3.7, -12, 5, WALL),
      // South wall, either side of the back door.
      wall(-1.95, -22, 8.5, WALL),
      wall(5.45, -22, 1.5, WALL),
      // West wall, either side of the hole.
      wall(-6, -14, WALL, 3.6),
      wall(-6, -20, WALL, 3.6),
      // East wall.
      wall(6, -17, WALL, 9.6),
    ],
  };
}

export const HEARTS: Readonly<Record<StartTownId, Heart>> = Object.fromEntries(
  START_TOWN_IDS.map((id) => [id, build(id)]),
) as Record<StartTownId, Heart>;

export function heartOf(town: StartTownId): Heart {
  return HEARTS[town];
}
