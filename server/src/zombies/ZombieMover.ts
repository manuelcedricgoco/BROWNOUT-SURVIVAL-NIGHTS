import {
  distanceSquared,
  floorHeight,
  hasLineOfSight,
  isGeneratorRunning,
  isUnderground,
  LIT_AREA,
  LIT_AREA_SPEED_FACTOR,
  resolveCircle,
  ZOMBIES,
  type BarricadeId,
  type Point,
} from '@brownout/shared';
import type { BarricadeSystem } from '../objectives/BarricadeSystem.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import { cellIndex, FlowField } from './FlowField.js';

/** Closer than this, zombies walk straight at their goal when nothing is in between. */
const DIRECT_DISTANCE = 4;
/** Fields kept per room of each sort, about 115 KB each. */
const MAX_FIELDS = 32;
/** Zombies within this many steps walk to the exact place. */
const NEAR_STEPS = 60;
/** The others head for a place in the same square of this many metres, so they can share a field. */
const FAR_SQUARE = 8;

/** What ended a charge, other than a player. */
export type Obstacle = { readonly barricade: BarricadeId | null };

/** Walks zombies around the town. */
export class ZombieMover {
  /** Least recently used first. */
  private readonly near = new Map<number, FlowField>();
  private readonly far = new Map<string, FlowField>();
  private fieldsVersion = 0;

  constructor(
    private readonly world: World,
    private readonly barricades: BarricadeSystem,
  ) {}

  /** Returns the barricade that has to be broken before the zombie can go on, if any. */
  walk(zombie: ZombieEntity, pace: number, dt: number): BarricadeId | null {
    const { state, goal } = zombie;
    const { radius } = ZOMBIES[state.kind];
    const direct =
      distanceSquared(state, goal) < DIRECT_DISTANCE ** 2 &&
      hasLineOfSight(state, goal, 0.3, this.barricades.colliders);
    const next = direct ? goal : (this.fieldTo(goal, state).nextWaypoint(state) ?? goal);

    const blocking = this.barricades.findBlocking(state, next, radius + 0.35);
    if (blocking !== null) {
      this.face(zombie, next);
      return blocking;
    }

    const dx = next.x - state.x;
    const dz = next.z - state.z;
    const distance = Math.hypot(dx, dz);
    const step = Math.min(distance, zombie.speed * pace * this.lightFactor(state) * dt);
    const push = this.separation(zombie, radius);
    const scale = distance > 1e-6 ? step / distance : 0;
    const position = resolveCircle(
      { x: state.x + dx * scale + push.x * dt, z: state.z + dz * scale + push.z * dt },
      radius,
      this.barricades.colliders,
      floorHeight(state),
    );
    state.x = position.x;
    state.z = position.z;
    this.face(zombie, next);
    return null;
  }

  /** One tick straight ahead at `speed`. Returns the wall or barricade it ran into, if any. */
  charge(zombie: ZombieEntity, speed: number, dt: number): Obstacle | null {
    const { state } = zombie;
    const { radius } = ZOMBIES[state.kind];
    const forwardX = Math.sin(state.yaw);
    const forwardZ = Math.cos(state.yaw);
    const ahead = { x: state.x + forwardX, z: state.z + forwardZ };
    const barricade = this.barricades.findBlocking(state, ahead, radius + 0.35);
    if (barricade !== null) return { barricade };

    const step = speed * this.lightFactor(state) * dt;
    const position = resolveCircle(
      { x: state.x + forwardX * step, z: state.z + forwardZ * step },
      radius,
      this.barricades.colliders,
      floorHeight(state),
    );
    const progress = (position.x - state.x) * forwardX + (position.z - state.z) * forwardZ;
    state.x = position.x;
    state.z = position.z;
    return progress < step / 2 ? { barricade: null } : null;
  }

  face(zombie: ZombieEntity, point: Point): void {
    const dx = point.x - zombie.state.x;
    const dz = point.z - zombie.state.z;
    if (dx * dx + dz * dz > 1e-4) zombie.state.yaw = Math.atan2(dx, dz);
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
