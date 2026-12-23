import {
  BARRICADE_IDS,
  BARRICADES,
  distanceSquared,
  distanceToStructure,
  floorHeight,
  hasLineOfSight,
  StructureSet,
  TOWN,
  WORLD_HALF_SIZE,
  type BarricadeId,
  type Point,
} from '@brownout/shared';

/** One metre, so the safehouse openings are at least one cell wide. */
const CELL_SIZE = 1;
const GRID_SIZE = Math.ceil((WORLD_HALF_SIZE * 2) / CELL_SIZE);
const CELL_COUNT = GRID_SIZE * GRID_SIZE;
const CLEARANCE = 0.6;
const UNREACHED = 0xffff;
/** Extra steps a standing barricade is worth, per cell. Zombies prefer an open way round. */
const BARRICADE_COST = 8;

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

function toCell(value: number): number {
  const cell = Math.floor((value + WORLD_HALF_SIZE) / CELL_SIZE);
  return Math.min(GRID_SIZE - 1, Math.max(0, cell));
}

function toWorld(cell: number): number {
  return (cell + 0.5) * CELL_SIZE - WORLD_HALF_SIZE;
}

export function cellIndex(point: Point): number {
  return toCell(point.z) * GRID_SIZE + toCell(point.x);
}

function cellCentre(index: number): Point {
  return { x: toWorld(index % GRID_SIZE), z: toWorld(Math.floor(index / GRID_SIZE)) };
}

/** Cells too close to a structure to walk through. The town is static, so this is built once. */
const BLOCKED: readonly boolean[] = Array.from({ length: CELL_COUNT }, (_, index) => {
  const point = cellCentre(index);
  const floor = floorHeight(point);
  return TOWN.at(point.x, point.z).some(
    (structure) =>
      !structure.walkOver &&
      (structure.base ?? 0) <= floor &&
      distanceToStructure(point, structure) < CLEARANCE,
  );
});

const BARRICADE_CELLS: ReadonlyMap<number, BarricadeId> = new Map(
  BARRICADE_IDS.flatMap((id) =>
    Array.from({ length: CELL_COUNT }, (_, index) => index)
      .filter((index) => !BLOCKED[index])
      .filter((index) => distanceToStructure(cellCentre(index), BARRICADES[id]) < CLEARANCE)
      .map((index) => [index, id] as const),
  ),
);

/** Scratch space. Fields are built one at a time, so they can share it. */
const queue = new Uint16Array(CELL_COUNT);

/** Free cells to start from when the target itself hugs a wall or stands on something. */
function cellsAround(target: Point): number[] {
  const others = new StructureSet(
    TOWN.at(target.x, target.z).filter(
      (structure) => distanceToStructure(target, structure) > 1e-6,
    ),
  );
  const cells = new Map<number, number>();
  for (let dz = -2; dz <= 2; dz += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const index = cellIndex({ x: target.x + dx, z: target.z + dz });
      const centre = cellCentre(index);
      if (BLOCKED[index] || !hasLineOfSight(target, centre, 0.3, others)) continue;
      cells.set(index, distanceSquared(target, centre));
    }
  }
  // Only the closest, so whoever arrives is within arm's reach.
  const nearest = Math.min(...cells.values());
  return [...cells].filter(([, distance]) => distance < nearest + 0.5).map(([index]) => index);
}

/**
 * Walking distances from every cell to one target. Any number of zombies heading for the same
 * place share a field, which is much cheaper than searching a path for each of them.
 */
export class FlowField {
  private readonly distances = new Uint16Array(CELL_COUNT);

  /** The search ends after `maxSteps`. Without a limit it covers the whole map. */
  constructor(target: Point, isStanding: (id: BarricadeId) => boolean, maxSteps = Infinity) {
    const { distances } = this;
    distances.fill(UNREACHED);
    const start = cellIndex(target);
    let head = 0;
    let tail = 0;
    for (const cell of BLOCKED[start] ? cellsAround(target) : [start]) {
      distances[cell] = 0;
      queue[tail++] = cell;
    }

    // A breadth-first search in which barricade cells wait until the search has caught up with
    // their extra cost. Both queues stay sorted, so the nearest cell is always at a front.
    const waiting: number[] = [];
    for (;;) {
      const queued = head < tail ? (distances[queue[head] ?? 0] ?? 0) : Infinity;
      const barricade = waiting[0];
      let cell: number;
      if (barricade !== undefined && (distances[barricade] ?? 0) <= queued) {
        cell = barricade;
        waiting.shift();
      } else if (head < tail) {
        cell = queue[head++] ?? 0;
      } else {
        break;
      }
      const distance = (distances[cell] ?? 0) + 1;
      if (distance > maxSteps) break;
      const column = cell % GRID_SIZE;
      const row = Math.floor(cell / GRID_SIZE);
      // The first four neighbours are the straight ones.
      for (let side = 0; side < 4; side += 1) {
        const [dx, dz] = NEIGHBOURS[side] ?? [0, 0];
        const nextColumn = column + dx;
        const nextRow = row + dz;
        if (nextColumn < 0 || nextRow < 0 || nextColumn >= GRID_SIZE || nextRow >= GRID_SIZE) {
          continue;
        }
        const next = nextRow * GRID_SIZE + nextColumn;
        if (distances[next] !== UNREACHED || BLOCKED[next]) continue;
        const id = BARRICADE_CELLS.get(next);
        if (id !== undefined && isStanding(id)) {
          distances[next] = distance + BARRICADE_COST;
          waiting.push(next);
        } else {
          distances[next] = distance;
          queue[tail++] = next;
        }
      }
    }
  }

  /** Whether the search got to this point, or right next to it. */
  reaches(from: Point): boolean {
    const column = toCell(from.x);
    const row = toCell(from.z);
    if (this.distanceAt(column, row) !== UNREACHED) return true;
    return NEIGHBOURS.some(([dx, dz]) => this.distanceAt(column + dx, row + dz) !== UNREACHED);
  }

  /** The point to walk towards next, or null when already there or when there is no way. */
  nextWaypoint(from: Point): Point | null {
    const column = toCell(from.x);
    const row = toCell(from.z);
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
        waypoint = { x: toWorld(column + dx), z: toWorld(row + dz) };
      }
    }
    return waypoint;
  }

  private distanceAt(column: number, row: number): number {
    if (column < 0 || row < 0 || column >= GRID_SIZE || row >= GRID_SIZE) return UNREACHED;
    return this.distances[row * GRID_SIZE + column] ?? UNREACHED;
  }
}
