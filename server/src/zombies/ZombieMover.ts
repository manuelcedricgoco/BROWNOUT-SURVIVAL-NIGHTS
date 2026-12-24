import {
  distanceSquared,
  floorHeight,
  heartOf,
  distanceToStructure,
  isGeneratorRunning,
  isUnderground,
  isWayClear,
  LIT_AREA_SPEED_FACTOR,
  findOpening,
  openingsNear,
  pushAside,
  resolveCircle,
  ZOMBIES,
  type Point,
  type VehicleKind,
} from '@brownout/shared';
import type { OpeningSystem } from '../objectives/OpeningSystem.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import { BuiltCells } from './BuiltCells.js';
import { cellIndex, FlowField, GRID } from './FlowField.js';

/** Closer than this, zombies walk straight at their goal when nothing is in between. */
const DIRECT_DISTANCE = 4;
/** Fields kept per room. More near ones than zombies, because each that wanders has a goal of its own: 31 KB each. */
const MAX_NEAR_FIELDS = 128;
/** 80 KB each. */
const MAX_FAR_FIELDS = 32;
/** When a door changes, every path through it is searched again, but only so many each tick. Until then the old one will do. */
const RENEWED_PER_TICK = 2;
/**
 * A search takes up to 4 ms, and many begin at once when a whole team turns round. Zombies that find no time left follow the
 * path they had, or go straight ahead, until a later tick.
 */
const SEARCHES_PER_TICK = 5;
/** What a search close by counts for. */
const NEAR_SEARCH = 0.2;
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

/**
 * Extra steps that something to break is worth, per cell: some for stopping at all and one for so much of its strength.
 * Zombies prefer an open way round, and glass to a steel door.
 */
const BREAKING_COST = 5;
const STRENGTH_PER_STEP = 30;
/** Climbing through a window takes a second longer than walking through a door. */
const WINDOW_COST = 3;
const CLIMBING_PACE = 0.4;

/** How a zombie gets along. Only one that hunts breaks doors; others treat them as walls. */
export interface Gait {
  /** Share of its full speed. */
  readonly pace: number;
  readonly hunting: boolean;
}

/** What a zombie has to break before it can go on, or get at someone. */
export type Blocker =
  | { readonly type: 'opening' | 'roof' | 'ladder'; readonly id: string }
  | { readonly type: 'vehicle'; readonly id: VehicleKind };

/** Walks zombies around the town. */
export class ZombieMover {
  /** Least recently used first. */
  private readonly near = new Map<string, FlowField>();
  private readonly far = new Map<string, FlowField>();
  /** Fields from before a door on their way changed. */
  private readonly outdated = new WeakSet<FlowField>();
  private renewed = { at: -1, count: 0 };
  private searched = { at: -1, count: 0 };
  /** What each zombie followed last, by ID. */
  private readonly followed = new Map<string, FlowField>();
  private readonly built: BuiltCells;
  /** Whether there was no way to the goal for the zombie that walked last. */
  foundNoWay = false;

  constructor(
    private readonly world: World,
    private readonly openings: OpeningSystem,
    private readonly vehicles: VehicleSystem,
  ) {
    this.built = new BuiltCells(world.state, GRID);
    openings.watch((id, isNew) => {
      const cells = isNew ? this.built.cellsOf(id) : [];
      for (const fields of [this.near, this.far]) {
        for (const field of fields.values()) {
          if (field.depends(id) || field.crosses(cells)) this.outdated.add(field);
        }
      }
    });
  }

  /** Whether a zombie at one point could walk to another, if it breaks what is in the way. */
  hasWay(from: Point, to: Point): boolean {
    return this.fieldTo(to, from, true, true)?.reaches(from) ?? false;
  }

  /** Forgets a zombie that is gone. */
  forget(id: string): void {
    this.followed.delete(id);
  }

  /** Returns what has to be broken before the zombie can go on, if anything. */
  walk(zombie: ZombieEntity, { pace: share, hunting }: Gait, dt: number): Blocker | null {
    const { state, goal } = zombie;
    const { radius } = ZOMBIES[state.kind];
    const pace = share * (this.isClimbing(state) ? CLIMBING_PACE : 1);
    const direct =
      distanceSquared(state, goal) < DIRECT_DISTANCE ** 2 &&
      isWayClear(state, goal, this.world.zombieSurroundings);
    const known = direct ? null : this.fieldTo(goal, state, hunting);
    if (known) this.followed.set(zombie.id, known);
    this.foundNoWay = known !== null && !known.reaches(state);
    const field = direct ? null : (known ?? this.followed.get(zombie.id) ?? null);
    const next = field?.nextWaypoint(state) ?? goal;

    const blocking = hunting ? this.openings.findBlocking(state, next, radius + 0.35) : null;
    if (blocking !== null) {
      this.face(zombie, next);
      return { type: 'opening', id: blocking };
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
    const opening = this.openings.findBlocking(state, ahead, radius + 0.35);
    if (opening !== null) return { type: 'opening', id: opening };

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
    const { zombieSurroundings: around } = this.world;
    return resolveCircle(
      pushAside(from, wanted, radius, this.vehicles.at(wanted, radius)?.body ?? [], around),
      radius,
      around,
      floorHeight(from),
    );
  }

  private isClimbing(at: Point): boolean {
    return openingsNear(at, this.world.state).some(({ kind, passage }) => {
      return kind === 'window' && distanceToStructure(at, passage) < 0.3;
    });
  }

  private lightFactor(at: Point): number {
    if (!isGeneratorRunning(this.world.state)) return 1;
    const { litArea } = heartOf(this.world.state.town);
    return distanceSquared(at, litArea) < litArea.radius ** 2 ? LIT_AREA_SPEED_FACTOR : 1;
  }

  /** Null when it is not known yet and there is no time left to search for it. `must` takes the time. */
  private fieldTo(goal: Point, from: Point, hunting: boolean, must = false): FlowField | null {
    const costOf = (id: string): number => {
      const climbing = findOpening(this.world.state, id)?.kind === 'window' ? WINDOW_COST : 0;
      if (!this.openings.isBarred(id)) return climbing;
      if (!hunting) return Infinity;
      const strength = this.openings.strengthOf(id);
      return climbing + BREAKING_COST + Math.ceil(strength / STRENGTH_PER_STEP);
    };
    const surroundings = this.world.zombieSurroundings;
    const { built } = this;
    const way = hunting ? '' : 'calm ';
    // Searching the whole map on every step of every player would take most of a tick.
    if (distanceSquared(goal, from) < NEAR_STEPS ** 2) {
      const key = `${way}${cellIndex(goal)}`;
      if (!must && !this.near.has(key) && !this.hasTimeFor(NEAR_SEARCH)) return null;
      const near = this.recall(this.near, MAX_NEAR_FIELDS, key, () => {
        return new FlowField(goal, costOf, { maxSteps: NEAR_STEPS, surroundings, built });
      });
      if (near.reaches(from)) return near;
    }
    // Towards wherever in the square the first zombie was heading. By the time that matters, the exact
    // field takes over. Above and below the ground can be far apart, so they never share.
    const square = [goal.x, goal.z].map((value) => Math.floor(value / FAR_SQUARE)).join();
    const key = `${way}${square}${isUnderground(goal) ? ' below' : ''}`;
    if (!must && !this.far.has(key) && !this.hasTimeFor(1)) return null;
    return this.recall(
      this.far,
      MAX_FAR_FIELDS,
      key,
      () => new FlowField(goal, costOf, { surroundings, built }),
    );
  }

  private hasTimeFor(search: number): boolean {
    if (this.searched.at !== this.world.now) this.searched = { at: this.world.now, count: 0 };
    this.searched.count += search;
    return this.searched.count <= SEARCHES_PER_TICK;
  }

  /** Returns what is stored, or creates it and forgets what was not used for longest. */
  private recall(
    fields: Map<string, FlowField>,
    most: number,
    key: string,
    create: () => FlowField,
  ): FlowField {
    const stored = fields.get(key);
    const field = stored && !this.shouldRenew(stored) ? stored : create();
    fields.delete(key);
    fields.set(key, field);
    if (fields.size > most) {
      for (const oldest of fields.keys()) {
        fields.delete(oldest);
        break;
      }
    }
    return field;
  }

  private shouldRenew(field: FlowField): boolean {
    if (!this.outdated.has(field)) return false;
    if (this.renewed.at !== this.world.now) this.renewed = { at: this.world.now, count: 0 };
    this.renewed.count += 1;
    return this.renewed.count <= RENEWED_PER_TICK;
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
