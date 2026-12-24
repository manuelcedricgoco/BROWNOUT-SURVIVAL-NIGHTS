import {
  distanceSquared,
  distanceToStructure,
  DRIVABLE,
  isLand,
  isPaved,
  parkedAt,
  ROADS,
  stepVehicle,
  WORLD,
  type Obstacle,
  type Point,
  type VehicleKind,
  type VehicleMotion,
} from '../src/index';

interface Controls {
  readonly throttle: number;
  readonly steer: number;
  /** For how many ticks. Turning round takes longer, or it would only rock back and forth. */
  readonly hold: number;
}

const CHOICES: readonly Controls[] = [1, 0.4, -1].flatMap((throttle) =>
  [-1, -0.5, 0, 0.5, 1].map((steer) => ({ throttle, steer, hold: 4 })),
);
/** Ticks looked ahead. */
const AHEAD = 24;

/** How far a point is off the way a vehicle faces, in radians. */
function bearing({ x, z, yaw }: VehicleMotion, to: Point): number {
  const angle = Math.atan2(to.x - x, to.z - z) - yaw;
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Steers towards a point by trying out what each choice would lead to. */
export function steerTo(
  kind: VehicleKind,
  from: VehicleMotion,
  to: Point,
  others: readonly Obstacle[] = [],
): Controls {
  const behind = Math.abs(bearing(from, to)) > 1.2;
  let best: Controls = { throttle: 0, steer: 0, hold: 4 };
  let bestScore = Infinity;
  for (const choice of CHOICES) {
    let motion = from;
    let bumps = 0;
    // The closest it gets on the way, so that racing past the point is no reason to turn it down.
    let score = Infinity;
    for (let tick = 0; tick < AHEAD; tick += 1) {
      const next = stepVehicle(kind, motion, choice, { running: true, others });
      bumps += next.impact;
      motion = next.motion;
      const distance = Math.sqrt(distanceSquared(motion, to));
      const facing =
        ((to.x - motion.x) * Math.sin(motion.yaw) + (to.z - motion.z) * Math.cos(motion.yaw)) /
        Math.max(distance, 0.1);
      const offRoad = isPaved(motion) ? 0 : 1;
      score = Math.min(score, distance - Math.min(distance, 4) * facing + bumps + offRoad);
    }
    // Turning round comes first, forwards or backwards, whichever turns further.
    if (behind) score = 20 * Math.abs(bearing(motion, to)) + bumps;
    if (score < bestScore) [best, bestScore] = [choice, score];
  }
  return behind ? { ...best, hold: 16 } : best;
}

const SIZE = WORLD.maxX - WORLD.minX;
const ROWS = WORLD.maxZ - WORLD.minZ;
const cellOf = ({ x, z }: Point): number =>
  Math.floor(z - WORLD.minZ) * SIZE + Math.floor(x - WORLD.minX);
const middleOf = (cell: number): Point => ({
  x: (cell % SIZE) + 0.5 + WORLD.minX,
  z: Math.floor(cell / SIZE) + 0.5 + WORLD.minZ,
});
/** What each square metre costs to cross. Roads are preferred, and tight spots left alone. */
const costs = new Float32Array(SIZE * ROWS);
function costOf(cell: number): number {
  return (costs[cell] ||= findCost(cell));
}

function findCost(cell: number): number {
  const point = middleOf(cell);
  if (!isLand(point.x, point.z)) return Infinity;
  const room = Math.min(
    Infinity,
    ...DRIVABLE.at(point.x, point.z).map((box) => distanceToStructure(point, box)),
  );
  return room < 1.25 ? Infinity : isPaved(point) ? 1 : 3;
}

/** Distances over roads, as far as possible, from every square metre to one of them. */
export function roadsTo(to: Point, from?: Point): Float32Array {
  const distances = new Float32Array(SIZE * ROWS).fill(Infinity);
  // Far enough around the start for a driver who looks for the way.
  let enough = Infinity;
  distances[cellOf(to)] = 0;
  const waiting: number[][] = [[cellOf(to)]];
  for (let distance = 0; distance < Math.min(enough, waiting.length); distance += 1) {
    if (from && enough === Infinity && distances[cellOf(from)] !== Infinity) enough = distance + 60;
    for (const cell of waiting[distance] ?? []) {
      if (distances[cell] !== distance) continue;
      for (const next of [cell + 1, cell - 1, cell + SIZE, cell - SIZE]) {
        const total = distance + costOf(next);
        if (total === Infinity || total >= (distances[next] ?? 0)) continue;
        distances[next] = total;
        (waiting[total] ??= []).push(next);
      }
    }
  }
  return distances;
}

/** The point some metres further on the way, for a driver to look at. */
export function lookAhead(distances: Float32Array, from: Point, metres = 7): Point {
  /** The square around a square from which the rest of the way is shortest. */
  const best = (cell: number, reach: number): number => {
    let result = cell;
    for (let dx = -reach; dx <= reach; dx += 1) {
      for (let dz = -reach; dz <= reach; dz += 1) {
        const next = cell + dx + dz * SIZE;
        if ((distances[next] ?? Infinity) < (distances[result] ?? Infinity)) result = next;
      }
    }
    return result;
  };
  let cell = cellOf(from);
  if (distances[cell] === Infinity) cell = best(cell, 2);
  for (let step = 0; step < metres; step += 1) cell = best(cell, 1);
  return middleOf(cell);
}

/** The point on a road nearest to a place. */
export function roadBy({ x, z }: Point): Point {
  const points = ROADS.map((road) => ({
    x: Math.max(road.x - road.width / 2 + 2, Math.min(road.x + road.width / 2 - 2, x)),
    z: Math.max(road.z - road.depth / 2 + 2, Math.min(road.z + road.depth / 2 - 2, z)),
  }));
  return points.reduce((best, point) =>
    distanceSquared(point, { x, z }) < distanceSquared(best, { x, z }) ? point : best,
  );
}

/** Ten minutes, enough to cross the whole island in the slowest one. */
const MOST_TICKS = 12_000;

/** Ticks without getting any closer before trying something else. */
const PATIENCE = 300;

/** Drives along the roads. Returns where it ended and how long it took, or null when it got stuck. */
export function driveTo(
  kind: VehicleKind,
  start: VehicleMotion,
  place: Point,
): { motion: VehicleMotion; seconds: number } | null {
  const to = roadBy(place);
  const distances = roadsTo(to, start);
  let motion = start;
  let ticks = 0;
  let [closest, since, tries] = [Infinity, 0, 0];
  while (ticks < MOST_TICKS) {
    if (distanceSquared(motion, to) < 4 ** 2) return { motion, seconds: ticks / 20 };
    const left = distances[cellOf(motion)] ?? Infinity;
    if (left < closest) [closest, since] = [left, ticks];
    let choice = steerTo(kind, motion, lookAhead(distances, motion));
    if (ticks - since > PATIENCE) {
      // Rocking back and forth on the spot. Anyone would back up and come at it again.
      choice = { throttle: -1, steer: [0, 1, -1][tries % 3] ?? 0, hold: 30 };
      [closest, since, tries] = [Infinity, ticks, tries + 1];
    }
    for (let held = 0; held < choice.hold; held += 1) {
      motion = stepVehicle(kind, motion, choice, { running: true, others: [] }).motion;
      ticks += 1;
    }
  }
  return null;
}

/** Drives from one place to the next, the nearest first. Returns the names of those it did not get to. */
export function tour(kind: VehicleKind, goals: ReadonlyMap<string, Point>): string[] {
  const missed: string[] = [];
  const left = new Map(goals);
  let motion = parked(kind);
  while (left.size > 0) {
    const [name, goal] = [...left].reduce((a, b) =>
      distanceSquared(b[1], motion) < distanceSquared(a[1], motion) ? b : a,
    );
    left.delete(name);
    const there = driveTo(kind, motion, goal);
    if (there && distanceSquared(there.motion, goal) < 40 ** 2) motion = there.motion;
    else missed.push(name);
  }
  return missed;
}

export function parked(kind: VehicleKind): VehicleMotion {
  return { ...parkedAt(kind, 'dalisay'), speed: 0 };
}
