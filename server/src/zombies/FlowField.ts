import {
  distanceSquared,
  distanceToStructure,
  floorHeight,
  hasLineOfSight,
  isWayClear,
  OPENINGS,
  StructureSet,
  WORLD,
  ZOMBIE_TOWN,
  type Point,
  type Structure,
  type Surroundings,
} from '@brownout/shared';
import type { BuiltCells, Grid } from './BuiltCells.js';

/** Cells are one metre, so every doorway is at least one cell wide. */
const COLUMNS = WORLD.maxX - WORLD.minX;
const ROWS = WORLD.maxZ - WORLD.minZ;
/** A field covers this many cells each way around its target. Zombies start at most 90 m from their prey. */
const REACH = 100;
const CLEARANCE = 0.6;
const UNREACHED = 0xffff;
/** Zombies bite over what is lower than this, in metres. */
const REACH_OVER = 1;

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

function limited(value: number, count: number): number {
  return Math.min(count - 1, Math.max(0, value));
}

const columnOf = (x: number): number => limited(Math.floor(x - WORLD.minX), COLUMNS);
const rowOf = (z: number): number => limited(Math.floor(z - WORLD.minZ), ROWS);

/** One number for each cell of the whole world. */
export function cellIndex(point: Point): number {
  return rowOf(point.z) * COLUMNS + columnOf(point.x);
}

function centreOf(column: number, row: number): Point {
  return { x: WORLD.minX + column + 0.5, z: WORLD.minZ + row + 0.5 };
}

/** Calls back for every cell whose middle is so close to a box. */
function eachNear(box: Structure, clearance: number, found: (cell: number) => void): void {
  const [reachX, reachZ] = [box.width / 2 + clearance, box.depth / 2 + clearance];
  for (let row = rowOf(box.z - reachZ); row <= rowOf(box.z + reachZ); row += 1) {
    for (let column = columnOf(box.x - reachX); column <= columnOf(box.x + reachX); column += 1) {
      if (distanceToStructure(centreOf(column, row), box) >= clearance) continue;
      found(row * COLUMNS + column);
    }
  }
}

export const GRID: Grid = { cells: COLUMNS * ROWS, clearance: CLEARANCE, eachNear };

/** Whether each cell is too close to a structure to walk through. The island is static, so all rooms share this. */
const blocked = new Uint8Array(COLUMNS * ROWS);

// Going through the structures is far quicker than asking for each of a million cells what is near it.
for (const box of ZOMBIE_TOWN.all) {
  if (box.walkOver) continue;
  const [reachX, reachZ] = [box.width / 2 + CLEARANCE, box.depth / 2 + CLEARANCE];
  for (let row = rowOf(box.z - reachZ); row <= rowOf(box.z + reachZ); row += 1) {
    for (let column = columnOf(box.x - reachX); column <= columnOf(box.x + reachX); column += 1) {
      const cell = row * COLUMNS + column;
      if (blocked[cell] === 1) continue;
      const centre = centreOf(column, row);
      if (distanceToStructure(centre, box) >= CLEARANCE) continue;
      if ((box.base ?? 0) <= floorHeight(centre)) blocked[cell] = 1;
    }
  }
}

function isBlocked(column: number, row: number): boolean {
  if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) return true;
  return blocked[row * COLUMNS + column] === 1;
}

const IDS = [...OPENINGS.keys()];
/** For each cell in a doorway or a window: one more than the place of its opening among all of them. */
const openingOf = new Uint16Array(COLUMNS * ROWS);

IDS.forEach((id, index) => {
  const box = OPENINGS.get(id)?.passage;
  if (!box) return;
  for (let row = rowOf(box.z) - 3; row <= rowOf(box.z) + 3; row += 1) {
    for (let column = columnOf(box.x) - 3; column <= columnOf(box.x) + 3; column += 1) {
      if (isBlocked(column, row)) continue;
      if (distanceToStructure(centreOf(column, row), box) >= CLEARANCE) continue;
      openingOf[row * COLUMNS + column] = index + 1;
    }
  }
});

/** Scratch space. Fields are built one at a time, so they can share it. */
let queue = new Uint32Array((2 * REACH) ** 2);

/** Cells that the search comes to later, by their distance. */
class Waiting {
  nearest = Infinity;
  private furthest = 0;
  private readonly cells: (number[] | undefined)[] = [];

  add(cell: number, distance: number): void {
    const others = this.cells[distance];
    if (others) others.push(cell);
    else this.cells[distance] = [cell];
    this.nearest = Math.min(this.nearest, distance);
    this.furthest = Math.max(this.furthest, distance);
  }

  /** One of the nearest. */
  take(): number {
    const cell = this.cells[this.nearest]?.pop() ?? 0;
    while (this.nearest <= this.furthest && !this.cells[this.nearest]?.length) this.nearest += 1;
    if (this.nearest > this.furthest) this.nearest = Infinity;
    return cell;
  }
}

interface FieldOptions {
  /** The search ends after this many. */
  readonly maxSteps?: number;
  /** What is in the way right now, for the first steps. */
  readonly surroundings?: Surroundings;
  /** What players built. */
  readonly built?: BuiltCells;
  /** How many cells each way around the target can be reached at all. */
  readonly reach?: number;
}

/** Free cells to start from when the target itself hugs a wall or stands on something. */
function cellsAround(
  target: Point,
  surroundings: Surroundings,
): (readonly [column: number, row: number])[] {
  const others = new StructureSet(
    surroundings
      .at(target.x, target.z)
      .filter((structure) => distanceToStructure(target, structure) > 1e-6),
  );
  const free: { readonly cell: readonly [number, number]; readonly centre: Point }[] = [];
  for (let dz = -2; dz <= 2; dz += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const cell = [columnOf(target.x) + dx, rowOf(target.z) + dz] as const;
      if (!isBlocked(...cell)) free.push({ cell, centre: centreOf(...cell) });
    }
  }
  const clear = free.filter(({ centre }) => isWayClear(target, centre, others));
  // In a corner behind a desk there is none, but they can reach over it.
  const cells = (
    clear.length > 0
      ? clear
      : free.filter(({ centre }) => hasLineOfSight(centre, target, REACH_OVER, surroundings))
  ).map(({ cell, centre }) => ({ cell, distance: distanceSquared(target, centre) }));
  // Only the closest, so whoever arrives is within arm's reach.
  const nearest = Math.min(...cells.map(({ distance }) => distance));
  return cells.filter(({ distance }) => distance < nearest + 0.5).map(({ cell }) => cell);
}

/**
 * Walking distances to one target from everywhere around it. Any number of zombies heading for the same
 * place share a field, which is much cheaper than searching a path for each of them.
 */
export class FlowField {
  private readonly size: number;
  private readonly firstColumn: number;
  private readonly firstRow: number;
  private readonly distances: Uint16Array;
  /** Every opening the search came to. Paths change when one of these does. */
  private readonly met = new Set<number>();
  /** The same for what players built. */
  private readonly metBuilt = new Set<string>();

  /** `costOf` tells how many extra steps a closed way is worth. Zero is open, infinity a wall. */
  constructor(
    target: Point,
    costOf: (id: string) => number,
    { maxSteps = Infinity, surroundings = ZOMBIE_TOWN, reach = REACH, built }: FieldOptions = {},
  ) {
    this.size = 2 * Math.min(reach, maxSteps + 3);
    if (queue.length < this.size ** 2) queue = new Uint32Array(this.size ** 2);
    this.firstColumn = columnOf(target.x) - Math.floor(this.size / 2);
    this.firstRow = rowOf(target.z) - Math.floor(this.size / 2);
    const { size, firstColumn, firstRow } = this;
    const distances = new Uint16Array(size * size).fill(UNREACHED);
    this.distances = distances;
    const costs = new Map<number, number>();
    const costIn = (opening: number): number => {
      const cost = costs.get(opening) ?? costOf(IDS[opening - 1] ?? '');
      costs.set(opening, cost);
      this.met.add(opening);
      return cost;
    };

    const parts = built?.now() ?? null;
    const covered = parts?.covered;
    const costOfParts = (cell: number): number => {
      const part = parts?.at.get(cell);
      if (!part) return 0;
      for (const id of part.ids) this.metBuilt.add(id);
      for (const id of part.frames) this.metBuilt.add(id);
      if (part.frames.length > 0) return Infinity;
      return part.ids.reduce((sum, id) => sum + costOf(id), 0);
    };

    let head = 0;
    let tail = 0;
    const start = [columnOf(target.x), rowOf(target.z)] as const;
    for (const [column, row] of isBlocked(...start) ? cellsAround(target, surroundings) : [start]) {
      const cell = (row - firstRow) * size + column - firstColumn;
      distances[cell] = 0;
      queue[tail++] = cell;
    }

    // A breadth-first search in which cells with an extra cost wait until the search has caught up with it.
    const waiting = new Waiting();
    for (;;) {
      const queued = head < tail ? (distances[queue[head] ?? 0] ?? 0) : Infinity;
      let cell: number;
      if (waiting.nearest <= queued && waiting.nearest !== Infinity) {
        cell = waiting.take();
      } else if (head < tail) {
        cell = queue[head++] ?? 0;
      } else {
        break;
      }
      const distance = (distances[cell] ?? 0) + 1;
      if (distance > maxSteps) break;
      const column = cell % size;
      const row = Math.floor(cell / size);
      // Tens of thousands of cells for each field, so this creates nothing.
      for (let side = 0; side < 4; side += 1) {
        const nextColumn = column + (side === 0 ? 1 : side === 1 ? -1 : 0);
        const nextRow = row + (side === 2 ? 1 : side === 3 ? -1 : 0);
        if (nextColumn < 0 || nextRow < 0 || nextColumn >= size || nextRow >= size) continue;
        const next = nextRow * size + nextColumn;
        if (distances[next] !== UNREACHED) continue;
        const worldColumn = nextColumn + firstColumn;
        const worldRow = nextRow + firstRow;
        if (worldColumn < 0 || worldRow < 0 || worldColumn >= COLUMNS || worldRow >= ROWS) continue;
        const cellInWorld = worldRow * COLUMNS + worldColumn;
        if (blocked[cellInWorld] === 1) continue;
        const opening = openingOf[cellInWorld] ?? 0;
        let cost = opening === 0 ? 0 : costIn(opening);
        if (covered !== undefined && covered[cellInWorld] === 1) cost += costOfParts(cellInWorld);
        if (cost === Infinity) continue;
        if (cost > 0) {
          distances[next] = distance + cost;
          waiting.add(next, distance + cost);
        } else {
          distances[next] = distance;
          queue[tail++] = next;
        }
      }
    }
  }

  /** Whether its paths depend on an opening. */
  depends(id: string): boolean {
    if (this.metBuilt.has(id)) return true;
    return this.met.has(IDS.indexOf(id) + 1);
  }

  /** Whether its paths come through any of these cells of the world. */
  crosses(cells: readonly number[]): boolean {
    return cells.some((cell) => {
      return this.distanceAt(cell % COLUMNS, Math.floor(cell / COLUMNS)) !== UNREACHED;
    });
  }

  /** Whether the search got to this point, or right next to it. */
  reaches(from: Point): boolean {
    const column = columnOf(from.x);
    const row = rowOf(from.z);
    if (this.distanceAt(column, row) !== UNREACHED) return true;
    return NEIGHBOURS.some(([dx, dz]) => this.distanceAt(column + dx, row + dz) !== UNREACHED);
  }

  /** The point to walk towards next, or null when already there or when there is no way. */
  nextWaypoint(from: Point): Point | null {
    const column = columnOf(from.x);
    const row = rowOf(from.z);
    let best = this.distanceAt(column, row);
    let waypoint: Point | null = null;
    for (const [dx, dz] of NEIGHBOURS) {
      // Do not cut corners between two blocked cells.
      const diagonal = dx !== 0 && dz !== 0;
      if (
        diagonal &&
        (this.distanceAt(column + dx, row) === UNREACHED ||
          this.distanceAt(column, row + dz) === UNREACHED)
      ) {
        continue;
      }
      const distance = this.distanceAt(column + dx, row + dz);
      if (distance < best) {
        best = distance;
        waypoint = centreOf(column + dx, row + dz);
      }
    }
    return waypoint;
  }

  private distanceAt(worldColumn: number, worldRow: number): number {
    const column = worldColumn - this.firstColumn;
    const row = worldRow - this.firstRow;
    if (column < 0 || row < 0 || column >= this.size || row >= this.size) return UNREACHED;
    return this.distances[row * this.size + column] ?? UNREACHED;
  }
}
