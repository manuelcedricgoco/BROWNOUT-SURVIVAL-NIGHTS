import { STRUCTURES, type Structure } from '../constants/world.js';
import type { LadderView } from './ladders.js';
import type { ReadableMap } from './vehicles.js';

/** Width of a square in metres. Larger than most structures, smaller than most distances. */
export const SQUARE_SIZE = 8;
/** Structures this close to a square also count as in it, so one look is enough for a wide body. */
const MARGIN = 2;
const NONE: readonly Structure[] = [];

type Squares = Map<number, readonly Structure[]>;

function squareKey(x: number, z: number): number {
  return (Math.floor(x / SQUARE_SIZE) + 512) * 1024 + Math.floor(z / SQUARE_SIZE) + 512;
}

function add(squares: Squares, structures: readonly Structure[]): void {
  for (const box of structures) {
    const reachX = box.width / 2 + MARGIN;
    const reachZ = box.depth / 2 + MARGIN;
    const firstX = Math.floor((box.x - reachX) / SQUARE_SIZE) * SQUARE_SIZE;
    const firstZ = Math.floor((box.z - reachZ) / SQUARE_SIZE) * SQUARE_SIZE;
    for (let x = firstX; x <= box.x + reachX; x += SQUARE_SIZE) {
      for (let z = firstZ; z <= box.z + reachZ; z += SQUARE_SIZE) {
        const key = squareKey(x, z);
        squares.set(key, [...(squares.get(key) ?? NONE), box]);
      }
    }
  }
}

/** Anything that knows what stands around a point. */
export interface Surroundings {
  /** Everything within 2 m of the square that holds the point. */
  at(x: number, z: number): readonly Structure[];
  /** What leans against the walls at the moment. */
  readonly ladders?: Pick<ReadableMap<LadderView>, 'forEach'>;
}

/** Structures sorted into squares, so nobody has to compare with the whole town. Never changes. */
export class StructureSet implements Surroundings {
  readonly all: readonly Structure[];
  private readonly squares: Squares;

  constructor(structures: readonly Structure[], squares?: Squares) {
    this.all = structures;
    this.squares = squares ?? new Map<number, readonly Structure[]>();
    if (!squares) add(this.squares, structures);
  }

  /** Everything within 2 m of the square that holds the point. */
  at(x: number, z: number): readonly Structure[] {
    return this.squares.get(squareKey(x, z)) ?? NONE;
  }

  /** The same structures and a few more. */
  with(extra: readonly Structure[]): StructureSet {
    const squares = new Map(this.squares);
    add(squares, extra);
    return new StructureSet([...this.all, ...extra], squares);
  }
}

/** Everything that stands on the island all the time. Doors come and go; see surroundings.ts. */
export const TOWN = new StructureSet(STRUCTURES);
