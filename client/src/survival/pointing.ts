import {
  bodyOf,
  containersNear,
  floorHeight,
  heartOf,
  isClosed,
  KNOWN_BUILDINGS,
  OPENING_REACH,
  openingAt,
  openingsNear,
  rayBox,
  raycastStructures,
  rayCylinder,
  SALVAGE,
  surroundings,
  WATER_POINTS,
  ZOMBIES,
  type Opening,
  type Point,
  type Structure,
  type SurvivalState,
  type Target,
  type Vec3,
} from '@brownout/shared';

/** From the eye through a point of the picture. */
export interface Ray {
  readonly from: Vec3;
  readonly direction: Vec3;
}

export interface Pointed {
  readonly target: Target;
  /** Along the ground, in metres. */
  readonly distance: number;
}

/** What is further away says nothing, in metres. */
const FAR = 7;
/** A finger is wider than what it points at. So much is added on every side, in metres. */
const FINGER = 0.12;
/** Things may stand this far inside or in front of the wall that ends the view. */
const DEPTH = 0.35;
/** Between two looks for doors along the way. */
const STRIDE = 1.5;
/** Of an item on the ground, someone lying there and a vehicle: width and height. */
const ITEM = [0.6, 0.5] as const;
const DOWNED = [1.5, 0.7] as const;
const VEHICLE_HEIGHT = 1.8;
/** How far the leaves of an open door stand out from the wall, and how thick to take them. */
const LEAF = [0.9, 0.3] as const;
/** The keypad of a strongroom hangs this far beside its door. */
const KEYPAD = 0.6;

/** The way through a point of the picture, x and y from -1 to 1 to the right and up. */
export function directionThrough(
  { yaw, pitch }: { readonly yaw: number; readonly pitch: number },
  { x, y }: { readonly x: number; readonly y: number },
  lens: { readonly fov: number; readonly aspect: number },
): Vec3 {
  const high = Math.tan(lens.fov / 2);
  const [right, up] = [x * high * lens.aspect, y * high];
  const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
  const ahead = up * sin + cos;
  const length = Math.hypot(right, up, 1);
  return {
    x: (right * Math.cos(yaw) + ahead * Math.sin(yaw)) / length,
    y: (up * cos - sin) / length,
    z: (ahead * Math.cos(yaw) - right * Math.sin(yaw)) / length,
  };
}

/**
 * The first thing along a ray that can be used, whether or not hands get there. A finger is not
 * exact and may also mean what is open: a doorway, or a window without glass. A crosshair passes
 * through those, because someone may be shooting there.
 */
export function pointedAt(
  state: SurvivalState,
  sessionId: string,
  { from, direction }: Ray,
  finger: boolean,
): Pointed | null {
  const extra = finger ? FINGER : 0;
  const end = raycastStructures(from, direction, FAR, surroundings(state)) + DEPTH;
  const flat = Math.hypot(direction.x, direction.z);
  let best: Target | null = null;
  let distance = end;
  const consider = (hit: number | null, target: Target | null): void => {
    if (hit === null || hit >= distance) return;
    distance = hit;
    best = target;
  };
  const box = (structure: Structure, target: Target): void =>
    consider(rayBox(from, direction, widened(structure, extra)), target);
  const pile = (at: Point, [width, height]: readonly [number, number], target: Target): void => {
    const base = floorHeight(at);
    const { x, z } = at;
    box({ kind: 'crate', x, z, width, depth: width, base, height: base + height }, target);
  };

  const { generator, stash, table } = heartOf(state.town);
  box(generator, { kind: 'generator', id: '' });
  box(stash, { kind: 'stash', id: '' });
  box(table, { kind: 'table', id: '' });
  for (const source of WATER_POINTS) box(source, { kind: 'water', id: '' });
  for (const { id, box: heap } of SALVAGE.values()) {
    if (state.stripped.get(id) === undefined) box(heap, { kind: 'salvage', id });
  }
  state.items.forEach((item, id) => pile(item, ITEM, { kind: 'item', id }));
  state.players.forEach((player, id) => {
    if (id !== sessionId && player.status === 'downed')
      pile(player, DOWNED, { kind: 'player', id });
  });
  state.vehicles.forEach((vehicle) => {
    for (const { x, z, radius } of bodyOf(vehicle.kind, vehicle)) {
      const at = { x, z };
      const hit = rayCylinder(from, direction, at, radius, VEHICLE_HEIGHT, floorHeight(at));
      consider(hit?.distance ?? null, { kind: 'vehicle', id: vehicle.kind });
    }
  });

  // Doors and containers are only known near a point, so it looks along the way.
  let loose: { hit: number; target: Target } | null = null;
  for (let along = 0; along < end; along += STRIDE) {
    const at = { x: from.x + direction.x * along, z: from.z + direction.z * along };
    for (const { id, box: container } of containersNear(at)) {
      box(container, { kind: 'container', id });
    }
    for (const opening of openingsNear(at, state)) {
      const { id, kind, passage } = opening;
      const target: Target = { kind: 'opening', id };
      const isWhole = openingAt(state.openings, id).health > 0;
      const isDoor = kind === 'door' && isWhole;
      if (isDoor && isClosed(state.openings, id)) {
        box(withKeypad(opening), target);
        continue;
      }
      if (isDoor) for (const leaf of leavesOf(passage)) box(leaf, target);
      if (!finger) continue;
      const hit = rayBox(from, direction, widened(passage, extra));
      // Nobody walks up to a window or a hole just to be told what it needs.
      if (hit === null || (!isDoor && hit * flat > OPENING_REACH)) continue;
      if (kind !== 'gap' && isClosed(state.openings, id)) consider(hit, target);
      else if (!loose || hit < loose.hit) loose = { hit, target };
    }
  }
  // Whatever stands there hides what is behind it.
  state.zombies.forEach((zombie) => {
    const { radius, height } = ZOMBIES[zombie.kind];
    const hit = rayCylinder(from, direction, zombie, radius, height, floorHeight(zombie));
    consider(hit?.distance ?? null, null);
    if (loose && hit && hit.distance < loose.hit) loose = null;
  });

  if (best) return { target: best, distance: distance * flat };
  // Through an open doorway one may mean anything behind it. Only then it is the doorway.
  return loose && distance >= end ? { target: loose.target, distance: loose.hit * flat } : null;
}

function widened(box: Structure, extra: number): Structure {
  if (extra === 0) return box;
  const { width, depth, height, base = 0 } = box;
  return {
    ...box,
    ...{ width: width + 2 * extra, depth: depth + 2 * extra },
    ...{ base: base - extra, height: height + extra },
  };
}

/** A closed door, and what hangs beside it on a strongroom. */
function withKeypad({ passage, building }: Opening): Structure {
  if (!KNOWN_BUILDINGS.get(building)?.strong) return passage;
  return passage.width > passage.depth
    ? { ...passage, width: passage.width + 2 * KEYPAD }
    : { ...passage, depth: passage.depth + 2 * KEYPAD };
}

/** Where the two halves of an open door stand: at both ends of the doorway. */
function leavesOf(passage: Structure): Structure[] {
  const { x, z, width, depth } = passage;
  const isWide = width > depth;
  const [out, thick] = LEAF;
  return [-1, 1].map((side) =>
    isWide
      ? { ...passage, x: x + (side * width) / 2, width: thick, depth: depth + 2 * out }
      : { ...passage, z: z + (side * depth) / 2, depth: thick, width: width + 2 * out },
  );
}
