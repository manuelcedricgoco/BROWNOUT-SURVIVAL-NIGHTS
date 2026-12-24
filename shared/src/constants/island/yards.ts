import type { Rectangle } from '../buildings.js';
import type { Point, Structure } from '../world.js';
import type { PlacedBuilding, PlanId } from './plans.js';

/**
 * Fenced yards behind homes. People climb in and out anywhere; the dead have to find the gate. A fence is low enough to see and to bite
 * over, so a yard holds nobody up for long, and only at a run.
 */

export const YARD = {
  /** From the house to the far fence, in metres. */
  depth: 5,
  height: 1.5,
  thickness: 0.14,
  gate: 2.4,
} as const;

export interface Yard extends Rectangle {
  /** The house it belongs to. */
  readonly home: PlacedBuilding;
  readonly gate: Point;
  readonly fences: readonly Structure[];
}

const HOMES: ReadonlySet<PlanId> = new Set<PlanId>(['kubo', 'smallHouse', 'largeHouse']);

/** Room for the dead to walk around a yard, and for people to leave it, in metres. */
const AROUND = 1.3;
/** And in front of its gate. */
const BEFORE_GATE = 3;
const ROOM = { road: 1, point: 1.5 } as const;

function gap(a: Rectangle, b: Rectangle): number {
  return Math.max(
    Math.abs(a.x - b.x) - (a.width + b.width) / 2,
    Math.abs(a.z - b.z) - (a.depth + b.depth) / 2,
  );
}

const asArea = ({ x, z }: Point): Rectangle => ({ x, z, width: 0, depth: 0 });

/** The way from the house to its yard. */
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** Of all homes, as long as there is room. */
const SHARE = 2 / 3;

/** A yard for most homes, wherever it touches nothing else. */
export function layYards(
  buildings: readonly PlacedBuilding[],
  others: readonly Structure[],
  roads: readonly Rectangle[],
  clear: readonly Point[],
): Yard[] {
  const yards: Yard[] = [];
  const homes = buildings.filter(({ plan }) => HOMES.has(plan));
  homes.forEach((home, index) => {
    if (yards.length >= SHARE * (index + 1)) return;
    const own = new Set(home.structures);
    const near = others.filter((box) => !own.has(box) && gap(home, box) < YARD.depth + BEFORE_GATE);
    for (let turn = 0; turn < SIDES.length; turn += 1) {
      const side = SIDES[(index + turn) % SIDES.length] ?? SIDES[0];
      const area = areaBehind(home, side);
      if (
        home.openings.some((opening) => opening.kind === 'door' && gap(opening, area) < 0.5) ||
        isTooClose(area, side, near) ||
        isTooClose(area, side, yards) ||
        roads.some((road) => gap(area, road) < ROOM.road) ||
        clear.some((point) => gap(area, asArea(point)) < ROOM.point)
      ) {
        continue;
      }
      yards.push({ home, ...area, ...enclose(home, area, side, index) });
      return;
    }
  });
  return yards;
}

function isTooClose(
  area: Rectangle,
  [dx, dz]: (typeof SIDES)[number],
  others: readonly Rectangle[],
): boolean {
  const front = {
    x: area.x + dx * (YARD.depth / 2 + BEFORE_GATE / 2),
    z: area.z + dz * (YARD.depth / 2 + BEFORE_GATE / 2),
    width: dx === 0 ? area.width : BEFORE_GATE,
    depth: dx === 0 ? BEFORE_GATE : area.depth,
  };
  return others.some((other) => gap(area, other) < AROUND || gap(front, other) < 0);
}

function areaBehind(home: Rectangle, [dx, dz]: (typeof SIDES)[number]): Rectangle {
  return {
    x: home.x + (dx * (home.width + YARD.depth)) / 2,
    z: home.z + (dz * (home.depth + YARD.depth)) / 2,
    width: dx === 0 ? home.width : YARD.depth,
    depth: dx === 0 ? YARD.depth : home.depth,
  };
}

/** Three sides, with a gate somewhere in the far one. */
function enclose(
  { plan }: PlacedBuilding,
  { x, z, width, depth }: Rectangle,
  [dx, dz]: (typeof SIDES)[number],
  index: number,
): Pick<Yard, 'gate' | 'fences'> {
  const { thickness, gate: opening, height } = YARD;
  const kind = plan === 'kubo' ? 'bambooFence' : 'boardFence';
  const alongX = dx === 0;
  const long = alongX ? width : depth;
  /** A stretch of fence, from the middle of the yard: along the house, and away from it. */
  const fence = (along: number, away: number, length: number, isFar: boolean): Structure => {
    const [across, deep] = isFar ? [length, thickness] : [thickness, length];
    return {
      kind,
      x: x + (alongX ? along : dx * away),
      z: z + (alongX ? dz * away : along),
      width: alongX ? across : deep,
      depth: alongX ? deep : across,
      height,
      seeThrough: true,
    };
  };
  const inset = thickness / 2;
  const far = YARD.depth / 2 - inset;
  const middle = ((index % 3) - 1) * Math.max(0, long / 2 - opening / 2 - 1);
  const [left, right] = [middle - opening / 2 + long / 2, long / 2 - middle - opening / 2];
  return {
    gate: alongX ? { x: x + middle, z: z + dz * far } : { x: x + dx * far, z: z + middle },
    fences: [
      fence(inset - long / 2, 0, YARD.depth, false),
      fence(long / 2 - inset, 0, YARD.depth, false),
      fence(-long / 2 + left / 2, far, left, true),
      fence(long / 2 - right / 2, far, right, true),
    ],
  };
}
