import {
  distanceSquared,
  hasLineOfSight,
  isWayClear,
  ITEM_SPAWNS,
  placeAt,
  PLAYER_RADIUS,
  ZOMBIES,
  type Point,
  type ZombieMode,
} from '@brownout/shared';
import type { BarricadeSystem } from '../objectives/BarricadeSystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import { findVisiblePlayer } from './senses.js';
import type { Blocker, ZombieMover } from './ZombieMover.js';

/** Zombies look around four times a second. Spawn times spread this over different ticks. */
const THINK_MS = 250;
const HEAR_MS = 1000;
/** For this long after losing sight, a hunter still knows where its target is. */
const MEMORY_MS = 1500;
const GIVE_UP_CHASE_MS = 12_000;
const SEARCH_MS = 9000;
const SEARCH_RADIUS = 6;
/** Gives up on places it cannot reach. */
const WALK_TIMEOUT_MS = 45_000;
const PATROL_RADIUS = 22;
const ARRIVED = 1.2;
/** A charge hits players this much further away than touching, in metres. */
const RAM_MARGIN = 0.15;
/** Arms reach a rider from anywhere this close to the vehicle, in metres from touching it. */
const VEHICLE_MARGIN = 0.3;

interface BrainSystems {
  readonly barricades: BarricadeSystem;
  readonly survival: SurvivalSystem;
  readonly vehicles: VehicleSystem;
}

/** Fraction of full speed in each state that walks. */
const PACE = { patrol: 0.4, investigate: 0.75, chase: 1, search: 0.55, return: 0.5 } as const;

/** While it winds up a hit it throws itself at its target, at this multiple of its speed. */
const LUNGE_PACE = 1.5;
/** A hunter runs for where someone who travels is going to be, this far ahead in seconds... */
const LEAD_SECONDS = 1;
/** ...and less than that once it is this close, in metres. */
const LEAD_DISTANCE = 4;

/** Nothing distracts a zombie from these. */
const COMMITTED: ReadonlySet<ZombieMode> = new Set(['aim', 'charge', 'recover']);

/**
 * The state machine behind every zombie:
 *
 *   idle <-> patrol
 *   hears something:        investigate -> search -> return -> idle
 *   sees someone:           detect -> chase <-> attack
 *   loses them:             chase -> search -> return -> idle
 *   a barricade or vehicle in the way: attack it, then carry on
 *   some kinds, from afar:  chase -> aim -> charge -> recover -> chase
 */
export class ZombieBrain {
  /** What each attacking zombie is breaking, and what it was doing before. */
  private readonly breaking = new Map<string, { blocker: Blocker; resume: ZombieMode }>();

  constructor(
    private readonly world: World,
    private readonly mover: ZombieMover,
    private readonly systems: BrainSystems,
  ) {}

  update(zombie: ZombieEntity, players: readonly PlayerSession[], dt: number): void {
    const { now } = this.world;
    if (now >= zombie.nextThinkAt) {
      zombie.nextThinkAt = now + THINK_MS;
      this.look(zombie, players);
    }
    switch (zombie.state.mode) {
      case 'idle':
        if (now >= zombie.modeUntil) this.startPatrol(zombie);
        break;
      case 'patrol':
      case 'return':
        this.walk(zombie, PACE[zombie.state.mode], dt);
        if (this.hasArrived(zombie) || now >= zombie.modeUntil) this.startIdle(zombie);
        break;
      case 'investigate':
        this.walk(zombie, PACE.investigate, dt);
        if (this.hasArrived(zombie) || now >= zombie.modeUntil) this.startSearch(zombie);
        break;
      case 'detect':
        this.mover.face(zombie, zombie.goal);
        if (now >= zombie.modeUntil) this.finishDetecting(zombie);
        break;
      case 'chase':
        this.chase(zombie, dt);
        break;
      case 'attack':
        this.attack(zombie, dt);
        break;
      case 'search':
        this.search(zombie, dt);
        break;
      case 'aim':
        this.aim(zombie);
        break;
      case 'charge':
        this.charge(zombie, players, dt);
        break;
      case 'recover':
        if (now >= zombie.modeUntil) this.finishRecovering(zombie);
        break;
      case 'dead':
        break;
    }
  }

  /** Reacts to a noise, unless it is busy hunting. */
  hear(zombie: ZombieEntity, at: Point): void {
    const { mode } = zombie.state;
    if (mode === 'detect' || mode === 'chase' || mode === 'attack' || COMMITTED.has(mode)) return;
    if (this.world.now < zombie.nextHearAt) return;
    zombie.nextHearAt = this.world.now + HEAR_MS;
    this.investigate(zombie, at);
  }

  investigate(zombie: ZombieEntity, at: Point): void {
    zombie.goal = { x: at.x, z: at.z };
    this.enter(zombie, 'investigate', WALK_TIMEOUT_MS);
  }

  /** Being hurt always gives the attacker away. */
  provoke(zombie: ZombieEntity, attacker: PlayerSession): void {
    const { mode } = zombie.state;
    if (mode === 'chase' || mode === 'attack' || COMMITTED.has(mode)) return;
    this.startChase(zombie, attacker);
  }

  forget(id: string): void {
    this.breaking.delete(id);
  }

  private look(zombie: ZombieEntity, players: readonly PlayerSession[]): void {
    const { mode } = zombie.state;
    if (mode === 'attack') return;
    const seen = findVisiblePlayer(this.world, zombie, players);
    if (!seen) return;
    zombie.target = seen.sessionId;
    zombie.lastSeenAt = this.world.now;
    zombie.goal = { x: seen.state.x, z: seen.state.z };
    if (mode === 'chase' || mode === 'detect' || COMMITTED.has(mode)) return;
    // Someone it was just looking for does not surprise it.
    if (mode === 'search') this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
    else this.enter(zombie, 'detect', ZOMBIES[zombie.state.kind].reactionMs);
  }

  private finishDetecting(zombie: ZombieEntity): void {
    if (this.world.now - zombie.lastSeenAt <= THINK_MS * 2) {
      this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
    } else {
      this.investigate(zombie, zombie.goal);
    }
  }

  private chase(zombie: ZombieEntity, dt: number): void {
    const { now } = this.world;
    const target = this.targetOf(zombie);
    if (!target) {
      this.startSearch(zombie);
      return;
    }
    const sinceSeen = now - zombie.lastSeenAt;
    if (sinceSeen <= MEMORY_MS) zombie.goal = this.interception(zombie, target);

    if (this.canReach(zombie, target)) {
      this.mover.face(zombie, target.state);
      if (now >= zombie.nextAttackAt) this.startAttack(zombie);
      return;
    }
    if (this.canCharge(zombie, target, sinceSeen)) {
      this.enter(zombie, 'aim', ZOMBIES[zombie.state.kind].charge?.aimMs ?? 0);
      return;
    }
    this.walk(zombie, PACE.chase, dt);
    if (sinceSeen > GIVE_UP_CHASE_MS || (sinceSeen > MEMORY_MS && this.hasArrived(zombie))) {
      this.startSearch(zombie);
    }
  }

  private canCharge(zombie: ZombieEntity, target: PlayerSession, sinceSeen: number): boolean {
    const { charge } = ZOMBIES[zombie.state.kind];
    if (!charge || this.world.now < zombie.nextChargeAt || sinceSeen > THINK_MS * 2) return false;
    const squared = distanceSquared(zombie.state, target.state);
    return squared >= charge.from ** 2 && squared <= charge.to ** 2;
  }

  /** The warning. Once it runs it no longer turns, so players can step aside. */
  private aim(zombie: ZombieEntity): void {
    const target = this.targetOf(zombie);
    const { charge } = ZOMBIES[zombie.state.kind];
    if (target && charge) {
      const distance = Math.sqrt(distanceSquared(zombie.state, target.state));
      this.mover.face(zombie, this.ahead(target, distance / charge.speed));
    }
    if (this.world.now < zombie.modeUntil) return;
    this.enter(zombie, 'charge', charge?.maxMs ?? 0);
  }

  private charge(zombie: ZombieEntity, players: readonly PlayerSession[], dt: number): void {
    const { kind } = zombie.state;
    const { charge } = ZOMBIES[kind];
    if (!charge) return;
    const obstacle = this.mover.charge(zombie, charge.speed, dt);
    const victim = players.find((session) => this.runsInto(zombie, session));
    if (victim) this.systems.survival.ram(victim, kind);
    else if (obstacle && obstacle !== 'wall') this.break(obstacle, charge.barricadeDamage);
    else if (!obstacle && this.world.now < zombie.modeUntil) return;
    this.enter(zombie, 'recover', charge.recoverMs);
  }

  private runsInto({ state }: ZombieEntity, { state: player }: PlayerSession): boolean {
    const { radius } = ZOMBIES[state.kind];
    if (this.systems.vehicles.isRiderNear(player, state, radius + RAM_MARGIN)) return true;
    const reach = radius + PLAYER_RADIUS + RAM_MARGIN;
    const ahead =
      Math.sin(state.yaw) * (player.x - state.x) + Math.cos(state.yaw) * (player.z - state.z);
    return (
      ahead > 0 &&
      distanceSquared(state, player) <= reach * reach &&
      hasLineOfSight(state, player, 1, this.systems.barricades.colliders)
    );
  }

  private finishRecovering(zombie: ZombieEntity): void {
    const { charge } = ZOMBIES[zombie.state.kind];
    zombie.nextChargeAt = this.world.now + (charge?.cooldownMs ?? 0);
    this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
  }

  private attack(zombie: ZombieEntity, dt: number): void {
    const { now } = this.world;
    const breaking = this.breaking.get(zombie.id);
    const target = this.targetOf(zombie);
    if (!breaking && target) this.lunge(zombie, target, dt);
    if (now < zombie.strikeAt) return;

    const { kind } = zombie.state;
    const { barricadeDamage, attackCooldownMs } = ZOMBIES[kind];
    zombie.nextAttackAt = now + attackCooldownMs;
    if (breaking) {
      this.breaking.delete(zombie.id);
      this.break(breaking.blocker, barricadeDamage);
      this.enter(zombie, breaking.resume, WALK_TIMEOUT_MS);
      return;
    }
    // The wind-up gives the player time to step back.
    if (target && this.canReach(zombie, target)) this.systems.survival.bite(target, kind);
    this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
  }

  /** Standing still would never reach anyone who walks past. */
  private lunge(zombie: ZombieEntity, { state: player }: PlayerSession, dt: number): void {
    const { state } = zombie;
    const touching = ZOMBIES[state.kind].radius + PLAYER_RADIUS;
    if (player.vehicle === '' && distanceSquared(state, player) > touching ** 2) {
      zombie.goal = { x: player.x, z: player.z };
      this.mover.walk(zombie, LUNGE_PACE, dt);
    }
    this.mover.face(zombie, player);
  }

  /** Where to run to get in someone's way. Everyone who hunts them shares this place, and so its path. */
  private interception(zombie: ZombieEntity, target: PlayerSession): Point {
    const distance = Math.sqrt(distanceSquared(zombie.state, target.state));
    return this.ahead(target, LEAD_SECONDS * Math.min(1, distance / LEAD_DISTANCE));
  }

  /** Where someone will be in so many seconds if they go on as they do. */
  private ahead({ sessionId, state }: PlayerSession, lead: number): Point {
    const { x, z } = state;
    const velocity = this.world.travel.of(sessionId);
    if (!velocity) return { x, z };
    const ahead = { x: x + velocity.x * lead, z: z + velocity.z * lead };
    return isWayClear(state, ahead, this.systems.barricades.colliders) ? ahead : { x, z };
  }

  private break(blocker: Blocker, damage: number): void {
    const { barricades, vehicles } = this.systems;
    if (blocker.type === 'barricade') barricades.damage(blocker.id, damage);
    else vehicles.damage(blocker.id, damage);
  }

  private search(zombie: ZombieEntity, dt: number): void {
    const { now, random } = this.world;
    if (now >= zombie.modeUntil) {
      zombie.goal = zombie.home;
      zombie.target = null;
      this.enter(zombie, 'return', WALK_TIMEOUT_MS);
      return;
    }
    this.walk(zombie, PACE.search, dt);
    if (this.hasArrived(zombie)) {
      const angle = random() * Math.PI * 2;
      const distance = (0.4 + 0.6 * random()) * SEARCH_RADIUS;
      const { x, z } = zombie.state;
      zombie.goal = { x: x + Math.sin(angle) * distance, z: z + Math.cos(angle) * distance };
    }
  }

  private walk(zombie: ZombieEntity, pace: number, dt: number): void {
    const { state } = zombie;
    const blocking = this.mover.walk(zombie, pace, dt);
    if (blocking === null || this.world.now < zombie.nextAttackAt) return;
    this.breaking.set(zombie.id, { blocker: blocking, resume: state.mode });
    this.startAttack(zombie);
  }

  private startIdle(zombie: ZombieEntity): void {
    this.enter(zombie, 'idle', 2000 + this.world.random() * 5000);
  }

  private startPatrol(zombie: ZombieEntity): void {
    const nearby = ITEM_SPAWNS.filter(
      (point) =>
        distanceSquared(point, zombie.home) < PATROL_RADIUS ** 2 &&
        placeAt(point) === placeAt(zombie.home),
    );
    zombie.goal = nearby.length > 0 ? this.world.pick(nearby) : zombie.home;
    this.enter(zombie, 'patrol', WALK_TIMEOUT_MS);
  }

  private startSearch(zombie: ZombieEntity): void {
    this.enter(zombie, 'search', SEARCH_MS);
  }

  private startChase(zombie: ZombieEntity, target: PlayerSession): void {
    zombie.target = target.sessionId;
    zombie.lastSeenAt = this.world.now;
    zombie.goal = { x: target.state.x, z: target.state.z };
    this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
  }

  private startAttack(zombie: ZombieEntity): void {
    zombie.strikeAt = this.world.now + ZOMBIES[zombie.state.kind].windupMs;
    this.enter(zombie, 'attack', 0);
  }

  private enter(zombie: ZombieEntity, mode: ZombieMode, durationMs: number): void {
    zombie.state.mode = mode;
    zombie.modeUntil = this.world.now + durationMs;
  }

  /** The hunted player, while they can still be attacked. */
  private targetOf(zombie: ZombieEntity): PlayerSession | null {
    const session = zombie.target === null ? undefined : this.world.sessions.get(zombie.target);
    return session?.state.connected && session.state.status === 'alive' ? session : null;
  }

  private canReach({ state }: ZombieEntity, target: PlayerSession): boolean {
    const { attackRange, radius } = ZOMBIES[state.kind];
    const { barricades, vehicles } = this.systems;
    const reach = attackRange + PLAYER_RADIUS;
    return (
      (distanceSquared(state, target.state) <= reach * reach ||
        vehicles.isRiderNear(target.state, state, radius + VEHICLE_MARGIN)) &&
      hasLineOfSight(state, target.state, 1, barricades.colliders)
    );
  }

  private hasArrived(zombie: ZombieEntity): boolean {
    return distanceSquared(zombie.state, zombie.goal) < ARRIVED ** 2;
  }
}
