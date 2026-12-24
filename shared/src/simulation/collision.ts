import type { Rectangle } from '../constants/buildings.js';
import { BUNKER, RAMP } from '../constants/bunker.js';
import { BITE_HEIGHT, HAND_HEIGHT, SHEER, WALLS } from '../constants/climbing.js';
import { LOWEST_ROOF, ROOFS, roofHeight, type Roof } from '../constants/roofs.js';
import { PLAYER_RADIUS } from '../constants/player.js';
import { WORLD } from '../constants/island/layout.js';
import type { Point, Structure } from '../constants/world.js';
import { SQUARE_SIZE, TOWN, type Surroundings } from './StructureSet.js';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Low enough for everything that stops walking. In metres above the floor. */
const ANKLE_HEIGHT = 0.3;
/** Lets feet resting on a surface count as above it despite rounding. */
const STEP_TOLERANCE = 0.01;

/**
 * Height of the ground: zero, down the ramp, or the floor of the bunker. Every position has only one, so
 * the heights of zombies and items follow from where they are and are never sent.
 */
export function floorHeight({ x, z }: Point): number {
  if (x > RAMP.fromX) return 0;
  if (x > RAMP.toX) {
    if (Math.abs(z - RAMP.z) > RAMP.width / 2) return 0;
    return (BUNKER.floor * (RAMP.fromX - x)) / (RAMP.fromX - RAMP.toX);
  }
  const inside =
    Math.abs(x - BUNKER.x) <= BUNKER.width / 2 && Math.abs(z - BUNKER.z) <= BUNKER.depth / 2;
  return inside ? BUNKER.floor : 0;
}

/** Whether there is earth overhead. On the ramp there is sky. */
export function isUnderground(point: Point): boolean {
  return point.x <= RAMP.toX && floorHeight(point) < 0;
}

/**
 * Moves a circle out of every structure it overlaps and keeps it inside the world. Structures no
 * higher than `feet` are ignored, because the circle is on top of them, and so is what is overhead. Nobody gets over the sea or a cliff.
 */
export function resolveCircle(
  position: Point,
  radius: number,
  structures: Surroundings = TOWN,
  feet = 0,
): { x: number; z: number } {
  let { x, z } = position;

  // Two passes settle the corner case of being pushed from one box into its neighbour.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const box of structures.at(x, z)) {
      if (box.walkOver || (box.base ?? 0) > feet) continue;
      if (box.height <= feet + STEP_TOLERANCE && !SHEER.has(box.kind)) continue;
      const halfWidth = box.width / 2;
      const halfDepth = box.depth / 2;
      const nearestX = clamp(x, box.x - halfWidth, box.x + halfWidth);
      const nearestZ = clamp(z, box.z - halfDepth, box.z + halfDepth);
      const dx = x - nearestX;
      const dz = z - nearestZ;
      const distanceSquared = dx * dx + dz * dz;
      if (distanceSquared >= radius * radius) continue;

      if (distanceSquared > 1e-9) {
        const distance = Math.sqrt(distanceSquared);
        x = nearestX + (dx / distance) * radius;
        z = nearestZ + (dz / distance) * radius;
      } else {
        // The centre is inside the box: leave through the closest face.
        const overlapX = halfWidth - Math.abs(x - box.x);
        const overlapZ = halfDepth - Math.abs(z - box.z);
        if (overlapX < overlapZ) x = box.x + (x < box.x ? -1 : 1) * (halfWidth + radius);
        else z = box.z + (z < box.z ? -1 : 1) * (halfDepth + radius);
      }
    }
  }

  return limitToWorld({ x, z }, radius);
}

/** Keeps a point so far from the edge of the world. */
export function limitToWorld({ x, z }: Point, margin: number): { x: number; z: number } {
  return {
    x: clamp(x, WORLD.minX + margin, WORLD.maxX - margin),
    z: clamp(z, WORLD.minZ + margin, WORLD.maxZ - margin),
  };
}

/** Something round that people and vehicles go around, such as a part of a vehicle. */
export interface Obstacle extends Point {
  readonly radius: number;
}

/** Moves a circle out of round obstacles, however high its feet are. */
export function pushOut(
  position: Point,
  radius: number,
  obstacles: readonly Obstacle[],
): { x: number; z: number } {
  let { x, z } = position;
  for (const obstacle of obstacles) {
    const reach = radius + obstacle.radius;
    const [dx, dz] = [x - obstacle.x, z - obstacle.z];
    const squared = dx * dx + dz * dz;
    if (squared >= reach * reach) continue;
    const distance = Math.sqrt(squared);
    x = obstacle.x + (distance > 1e-6 ? dx / distance : 1) * reach;
    z = obstacle.z + (distance > 1e-6 ? dz / distance : 0) * reach;
  }
  return { x, z };
}

/**
 * Moves someone who wants to go somewhere out of round obstacles, but never to the other side of a wall. Whoever is
 * squeezed between the two goes through the obstacle instead.
 */
export function pushAside(
  from: Point,
  wanted: Point,
  radius: number,
  obstacles: readonly Obstacle[],
  structures: Surroundings = TOWN,
): Point {
  if (obstacles.length === 0) return wanted;
  // The second time settles being pushed from one into its neighbour.
  const aside = pushOut(pushOut(wanted, radius, obstacles), radius, obstacles);
  const pushed = aside.x !== wanted.x || aside.z !== wanted.z;
  return pushed && !isWayClear(from, aside, structures) ? wanted : aside;
}

/** Height of the highest surface under a circle that its feet are at or above. */
export function groundHeight(
  position: Point,
  radius: number,
  feet: number,
  structures: Surroundings = TOWN,
): number {
  let ground = floorHeight(position);
  // By far the most common case: standing on the ground, where nothing can be underneath.
  if (feet <= ground) return ground;
  for (const box of structures.at(position.x, position.z)) {
    if (box.walkOver || box.height > feet + STEP_TOLERANCE || box.height <= ground) continue;
    if (WALLS.has(box.kind) || SHEER.has(box.kind)) continue;
    if (distanceToStructure(position, box) < radius) ground = box.height;
  }
  const roof = roofUnder(position, feet, structures);
  return roof ? Math.max(ground, roofHeight(roof, position)) : ground;
}

/** Feet stay on a roof up to this far beyond its walls, in metres. */
const ROOF_EDGE = 0.5;
/** Whoever is no further below the top of the walls than this is not in the room under the roof, in metres. */
const ROOF_TOLERANCE = 0.3;

/** The roof that someone with their feet at this height stands on or falls onto, if it is still there. */
export function roofUnder(
  position: Point,
  feet: number,
  structures: Surroundings = TOWN,
): Roof | null {
  if (feet < LOWEST_ROOF - ROOF_TOLERANCE) return null;
  for (const box of structures.at(position.x, position.z)) {
    if (box.roof === undefined || feet < (box.base ?? 0) - ROOF_TOLERANCE) continue;
    if (distanceToStructure(position, box) < ROOF_EDGE) return ROOFS.get(box.roof) ?? null;
  }
  return null;
}

/** Height of the ceiling over someone's head, or infinity under the sky. */
export function ceilingOver(position: Point, feet: number, structures: Surroundings): number {
  if (isUnderground(position)) return BUNKER.ceiling;
  for (const box of structures.at(position.x, position.z)) {
    if (
      (box.kind !== 'roof' && box.kind !== 'builtRoof') ||
      feet >= (box.base ?? 0) - ROOF_TOLERANCE
    )
      continue;
    if (distanceToStructure(position, box) === 0) return box.base ?? 0;
  }
  return Infinity;
}

/** Unit view direction. Yaw 0 faces +z, positive yaw turns towards +x, positive pitch looks down. */
export function directionFromAngles(yaw: number, pitch: number): Vec3 {
  const horizontal = Math.cos(pitch);
  return {
    x: Math.sin(yaw) * horizontal,
    y: -Math.sin(pitch),
    z: Math.cos(yaw) * horizontal,
  };
}

const isSeeThrough = (box: Structure): boolean => box.seeThrough === true;

/**
 * Distance along the ray to the first structure, or `maxDistance` when nothing is in the way. Structures
 * that `passes` accepts are no obstacle; without it, only those one can see through.
 */
export function raycastStructures(
  origin: Vec3,
  direction: Vec3,
  maxDistance: number,
  structures: Surroundings = TOWN,
  passes: (box: Structure) => boolean = isSeeThrough,
): number {
  let nearest = maxDistance;
  // From square to square, until something was hit before the end of the square.
  let travelled = 0;
  while (travelled < nearest) {
    // A little further, so the point is in the next square and not on its edge.
    const inside = travelled + 1e-6;
    const x = origin.x + direction.x * inside;
    const z = origin.z + direction.z * inside;
    for (const box of structures.at(x, z)) {
      if (passes(box)) continue;
      const distance = rayBox(origin, direction, box);
      if (distance !== null && distance < nearest) nearest = distance;
    }
    travelled = inside + Math.min(toNextSquare(x, direction.x), toNextSquare(z, direction.z));
  }
  return nearest;
}

function toNextSquare(position: number, slope: number): number {
  if (Math.abs(slope) < 1e-9) return Infinity;
  const square = Math.floor(position / SQUARE_SIZE) + (slope > 0 ? 1 : 0);
  return Math.max(0, (square * SQUARE_SIZE - position) / slope);
}

/** Distance along a ray to a structure, or null when it passes by. */
export function rayBox(origin: Vec3, direction: Vec3, box: Structure): number | null {
  let enter = 0;
  let exit = Infinity;
  // Zombies cast many of these every tick, so this avoids creating objects.
  for (let axis = 0; axis < 3; axis += 1) {
    const start = axis === 0 ? origin.x : axis === 1 ? origin.y : origin.z;
    const slope = axis === 0 ? direction.x : axis === 1 ? direction.y : direction.z;
    const centre = axis === 0 ? box.x : box.z;
    const half = (axis === 0 ? box.width : box.depth) / 2;
    const min = axis === 1 ? (box.base ?? 0) : centre - half;
    const max = axis === 1 ? box.height : centre + half;
    if (Math.abs(slope) < 1e-9) {
      if (start < min || start > max) return null;
      continue;
    }
    const a = (min - start) / slope;
    const b = (max - start) / slope;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return null;
  }
  return enter;
}

export interface CylinderHit {
  distance: number;
  /** Height of the hit above the floor. */
  height: number;
}

/** Intersects a ray with an upright cylinder standing on a floor at the height `base`. */
export function rayCylinder(
  origin: Vec3,
  direction: Vec3,
  centre: Point,
  radius: number,
  height: number,
  base = 0,
): CylinderHit | null {
  const above = origin.y - base;
  const ox = origin.x - centre.x;
  const oz = origin.z - centre.z;
  const a = direction.x * direction.x + direction.z * direction.z;
  const c = ox * ox + oz * oz - radius * radius;

  const b = ox * direction.x + oz * direction.z;

  // Already touching: a swing or shot at point-blank range connects unless it faces away.
  if (c <= 0) {
    if (b > 0) return null;
    const middle = a < 1e-9 ? above : above - (direction.y * b) / a;
    return { distance: 0, height: clamp(middle, 0, height) };
  }
  if (a < 1e-9) return null;

  const discriminant = b * b - a * c;
  if (discriminant < 0) return null;
  const distance = (-b - Math.sqrt(discriminant)) / a;
  if (distance < 0) return null;
  const hitHeight = above + direction.y * distance;
  if (hitHeight < 0) return null;
  if (hitHeight <= height) return { distance, height: hitHeight };

  // It passes over the near side, but may still come down on the top, as on a dog at one's feet.
  if (direction.y >= 0) return null;
  const down = (height - above) / direction.y;
  if (down > (-b + Math.sqrt(discriminant)) / a) return null;
  // Everything there enters at the top, so the middle tells better what it hits.
  return { distance: down, height: clamp(above - (direction.y * b) / a, 0, height) };
}

/** Hands reach over anything lower than this, but not through walls. In metres above the floor. */
const REACH_HEIGHT = 1.2;

/** A player, whose feet can be on top of something, or anything that is always on the floor. */
export type Standing = Point & { readonly y?: number };

function isOnTop({ x, y, z }: Standing, box: Structure): boolean {
  return (
    y !== undefined &&
    y >= box.height - STEP_TOLERANCE &&
    distanceToStructure({ x, z }, box) < PLAYER_RADIUS
  );
}

/**
 * Whether nothing stands between two points, both at the given height above the floor there. What someone
 * stands on is not in the way, or nobody could reach them up there.
 */
export function hasLineOfSight(
  from: Standing,
  to: Standing,
  height: number,
  structures: Surroundings = TOWN,
  passes: (box: Structure) => boolean = isSeeThrough,
): boolean {
  return !isBlocked(
    from,
    to,
    height,
    structures,
    (box) => passes(box) || isOnTop(from, box) || isOnTop(to, box),
  );
}

/** Whether two people, or someone and a thing on the floor, are about as high as each other. */
export function isLevel(from: Standing, to: Standing): boolean {
  return Math.abs(feetOf(from) - feetOf(to)) <= HAND_HEIGHT;
}

function feetOf(at: Standing): number {
  return at.y ?? floorHeight(at);
}

/** How far above the floor someone stands. */
export function heightAbove(at: Standing): number {
  return feetOf(at) - floorHeight(at);
}

/** Whether hands get there. Nobody reaches through glass, or down from a roof. */
export function canReach(from: Standing, to: Standing, structures: Surroundings): boolean {
  if (!isLevel(from, to)) return false;
  // On a roof there are no walls.
  if (heightAbove(from) > BITE_HEIGHT) return true;
  return hasLineOfSight(
    from,
    to,
    REACH_HEIGHT,
    structures,
    (box) => isSeeThrough(box) && box.kind !== 'window',
  );
}

function isBlocked(
  from: Point,
  to: Point,
  height: number,
  structures: Surroundings,
  passes: (box: Structure) => boolean,
): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const floor = floorHeight(from);
  const dy = floorHeight(to) - floor;
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 1e-6) return false;
  const direction = { x: dx / distance, y: dy / distance, z: dz / distance };
  // Not a spread: room state objects keep their fields on the prototype.
  const origin = { x: from.x, y: floor + height, z: from.z };
  return raycastStructures(origin, direction, distance, structures, passes) < distance;
}

/** Whether one can walk straight from one point to another. Fences and water count here. */
export function isWayClear(from: Point, to: Point, structures: Surroundings = TOWN): boolean {
  return !isBlocked(from, to, ANKLE_HEIGHT, structures, () => false);
}

export function distanceSquared(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

/** Distance from a point to the nearest edge of a structure's footprint. */
export function distanceToStructure(point: Point, box: Rectangle): number {
  const dx = Math.max(0, Math.abs(point.x - box.x) - box.width / 2);
  const dz = Math.max(0, Math.abs(point.z - box.z) - box.depth / 2);
  return Math.hypot(dx, dz);
}

/** The point of a structure closest to someone, just outside it, so it is not in its own way. */
export function nearestEdge(box: Structure, from: Point): Point {
  const clamp = (value: number, middle: number, size: number): number => {
    const reach = size / 2 + 0.01;
    return Math.min(middle + reach, Math.max(middle - reach, value));
  };
  return { x: clamp(from.x, box.x, box.width), z: clamp(from.z, box.z, box.depth) };
}
