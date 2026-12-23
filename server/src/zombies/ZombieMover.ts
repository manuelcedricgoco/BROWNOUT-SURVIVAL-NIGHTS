import {
  distanceSquared,
  floorHeight,
  isGeneratorRunning,
  isUnderground,
  isWayClear,
  LIT_AREA,
  LIT_AREA_SPEED_FACTOR,
  pushAside,
  resolveCircle,
  ZOMBIES,
  type BarricadeId,
  type Point,
  type VehicleKind,
} from '@brownout/shared';
import type { BarricadeSystem } from '../objectives/BarricadeSystem.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import { cellIndex, FlowField } from './FlowField.js';

/** Closer than this, zombies walk straight at their goal when nothing is in between. */
const DIRECT_DISTANCE = 4;
/** Fields kept per room of each sort, about 115 KB each. */
const MAX_FIELDS = 32;
/** Zombies within this many steps walk to the exact place. */
const NEAR_STEPS = 60;
/** The others head for a place in the same square of this many metres, so they can share a field. */
const FAR_SQUARE = 8;

/** For this long a zombie tries to get round a vehicle, in seconds. */
const BLOCKED_SECONDS = 1;
/** Getting less than this share of the way in that time means there is no way round. */
const BLOCKED_PROGRESS = 0.4;
/** How far ahead to look for the better way round a vehicle, in steps. */
const ROUND_STEPS = 6;

/** What a zombie has to break before it can go on. */
export type Blocker =
  | { readonly type: 'barricade'; readonly id: BarricadeId }
  | { readonly type: 'vehicle'; readonly id: VehicleKind };

/** Walks zombies around the town. */
export class ZombieMover {
  /** Least recently used first. */
  private readonly near = new Map<number, FlowField>();
  private readonly far = new Map<string, FlowField>();
  private fieldsVersion = 0;

  constructor(
    private readonly world: World,
    private readonly barricades: BarricadeSystem,
    private readonly vehicles: VehicleSystem,
  ) {}

  /** Returns what has to be broken before the zombie can go on, if anything. */
  walk(zombie: ZombieEntity, pace: number, dt: number): Blocker | null {
    const { state, goal } = zombie;
    const { radius } = ZOMBIES[state.kind];
    const direct =
      distanceSquared(state, goal) < DIRECT_DISTANCE ** 2 &&
      isWayClear(state, goal, this.barricades.colliders);
    const field = direct ? null : this.fieldTo(goal, state);
    const next = field?.nextWaypoint(state) ?? goal;

    const blocking = this.barricades.findBlocking(state, next, radius + 0.35);
    if (blocking !== null) {
      this.face(zombie, next);
      return { type: 'barricade', id: blocking };
    }

    const dx = next.x - state.x;
    const dz = next.z - state.z;
    const distance = Math.hypot(dx, dz);
    const step = Math.min(distance, zombie.speed * pace * this.lightFactor(state) * dt);
    const push = this.separation(zombie, radius);
    const scale = distance > 1e-6 ? step / distance : 0;
    let wanted = { x: state.x + dx * scale + push.x * dt, z: state.z + dz * scale + push.z * dt };
    const vehicle = this.vehicles.at(wanted, radius);
    if (!vehicle) zombie.blockedFor = Math.max(0, zombie.blockedFor - dt / 2);
    else {
      let ahead = next;
      for (let count = 0; field && count < ROUND_STEPS; count += 1) {
        ahead = field.nextWaypoint(ahead) ?? goal;
      }
      const way = vehicle.wayRound(state, ahead, radius);
      wanted = { x: state.x + way.x * step, z: state.z + way.z * step };
    }
    const position = this.settle(state, wanted, radius);
    state.x = position.x;
    state.z = position.z;
    this.face(zombie, next);
    if (!vehicle || !this.isStuck(zombie, zombie.speed * pace, dt)) return null;
    this.face(zombie, vehicle.pose);
    return { type: 'vehicle', id: vehicle.kind };
  }

  /** Whether it has been at a vehicle for a while without getting round it. */
  private isStuck(zombie: ZombieEntity, speed: number, dt: number): boolean {
    const { x, z } = zombie.state;
    if (zombie.blockedFor === 0) zombie.blockedFrom = { x, z };
    zombie.blockedFor += dt;
    if (zombie.blockedFor < BLOCKED_SECONDS) return false;
    const progress = speed * BLOCKED_SECONDS * BLOCKED_PROGRESS;
    if (distanceSquared(zombie.state, zombie.blockedFrom) < progress ** 2) return true;
    zombie.blockedFor = 0;
    return false;
  }

  /** One tick straight ahead at `speed`. Returns what it ran into, if anything. */
  charge(zombie: ZombieEntity, speed: number, dt: number): Blocker | 'wall' | null {
    const { state } = zombie;
    const { radius } = ZOMBIES[state.kind];
    const forwardX = Math.sin(state.yaw);
    const forwardZ = Math.cos(state.yaw);
    const ahead = { x: state.x + forwardX, z: state.z + forwardZ };
    const barricade = this.barricades.findBlocking(state, ahead, radius + 0.35);
    if (barricade !== null) return { type: 'barricade', id: barricade };

    const step = speed * this.lightFactor(state) * dt;
    const wanted = { x: state.x + forwardX * step, z: state.z + forwardZ * step };
    const vehicle = this.vehicles.at(wanted, radius);
    const position = this.settle(state, wanted, radius);
    const progress = (position.x - state.x) * forwardX + (position.z - state.z) * forwardZ;
    state.x = position.x;
    state.z = position.z;
    if (progress >= step / 2) return null;
    return vehicle ? { type: 'vehicle', id: vehicle.kind } : 'wall';
  }

  face(zombie: ZombieEntity, point: Point): void {
    const dx = point.x - zombie.state.x;
    const dz = point.z - zombie.state.z;
    if (dx * dx + dz * dz > 1e-4) zombie.state.yaw = Math.atan2(dx, dz);
  }

  /** Out of vehicles first and walls last, so nobody ends up in a wall. */
  private settle(from: Point, wanted: Point, radius: number): Point {
    const { colliders } = this.barricades;
    return resolveCircle(
      pushAside(from, wanted, radius, this.vehicles.at(wanted, radius)?.body ?? [], colliders),
      radius,
      colliders,
      floorHeight(from),
    );
  }

  private lightFactor(at: Point): number {
    if (!isGeneratorRunning(this.world.state)) return 1;
    return distanceSquared(at, LIT_AREA) < LIT_AREA.radius ** 2 ? LIT_AREA_SPEED_FACTOR : 1;
  }

  private fieldTo(goal: Point, from: Point): FlowField {
    if (this.fieldsVersion !== this.barricades.version) {
      this.near.clear();
      this.far.clear();
      this.fieldsVersion = this.barricades.version;
    }
    const isStanding = (id: BarricadeId): boolean => this.barricades.isStanding(id);
    // Searching the whole map on every step of every player would take most of a tick.
    if (distanceSquared(goal, from) < NEAR_STEPS ** 2) {
      const near = recall(this.near, cellIndex(goal), () => {
        return new FlowField(goal, isStanding, NEAR_STEPS);
      });
      if (near.reaches(from)) return near;
    }
    // Towards wherever in the square the first zombie was heading. By the time that matters, the exact
    // field takes over. Above and below the ground can be far apart, so they never share.
    const square = [goal.x, goal.z].map((value) => Math.floor(value / FAR_SQUARE)).join();
    return recall(this.far, isUnderground(goal) ? `${square} below` : square, () => {
      return new FlowField(goal, isStanding);
    });
  }

  /** Keeps a horde from collapsing into a single point. */
  private separation(zombie: ZombieEntity, radius: number): Point {
    let x = 0;
    let z = 0;
    for (const other of this.world.zombies.values()) {
      if (other === zombie) continue;
      const dx = zombie.state.x - other.state.x;
      const dz = zombie.state.z - other.state.z;
      const spacing = radius + ZOMBIES[other.state.kind].radius;
      const squared = dx * dx + dz * dz;
      if (squared >= spacing * spacing || squared < 1e-8) continue;
      const distance = Math.sqrt(squared);
      const strength = ((spacing - distance) / spacing) * 3;
      x += (dx / distance) * strength;
      z += (dz / distance) * strength;
    }
    return { x, z };
  }
}

/** Returns what is stored, or creates it and forgets what was not used for longest. */
function recall<Key>(fields: Map<Key, FlowField>, key: Key, create: () => FlowField): FlowField {
  const field = fields.get(key) ?? create();
  fields.delete(key);
  fields.set(key, field);
  if (fields.size > MAX_FIELDS) {
    for (const oldest of fields.keys()) {
      fields.delete(oldest);
      break;
    }
  }
  return field;
}
