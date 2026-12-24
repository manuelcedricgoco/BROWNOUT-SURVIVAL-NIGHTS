import {
  biteHeight,
  distanceSquared,
  distanceToStructure,
  hasLineOfSight,
  heightAbove,
  isBlinding,
  isWayClear,
  ITEM_SPAWNS,
  ladderAt,
  LISTEN_SECONDS,
  placeAt,
  PLAYER_RADIUS,
  ROOFS,
  SCREAM_DISTANCE,
  SILENCE_SECONDS,
  ZOMBIES,
  type Point,
  type Standing,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import type { LadderSystem } from '../objectives/LadderSystem.js';
import type { OpeningSystem } from '../objectives/OpeningSystem.js';
import type { RoofSystem } from '../objectives/RoofSystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { Noise, World, ZombieEntity } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import { findVisiblePlayer } from './senses.js';
import type { Blocker, ZombieMover } from './ZombieMover.js';

/** Zombies look around four times a second. Spawn times spread this over different ticks. */
const THINK_MS = 250;
const HEAR_MS = 1000;
/** For this long after noticing it last, a hunter still knows where its target is. */
const MEMORY_MS = 1500;
const GIVE_UP_CHASE_MS = 12_000;
const SEARCH_MS = LISTEN_SECONDS * 1000;
/** A blind hunter waits this long for the next noise before it begins to lose interest. */
const SILENCE_MS = SILENCE_SECONDS * 1000;
const SEARCH_RADIUS = 6;
/** Gives up on places it cannot reach. */
const WALK_TIMEOUT_MS = 45_000;
const PATROL_RADIUS = 22;
const ARRIVED = 1.2;
/** A charge hits players this much further away than touching, in metres. */
const RAM_MARGIN = 0.15;
/** Arms reach a rider from anywhere this close to the vehicle, in metres from touching it. */
const VEHICLE_MARGIN = 0.3;

export interface BrainSystems {
  readonly ladders: LadderSystem;
  readonly openings: OpeningSystem;
  readonly roofs: RoofSystem;
  readonly survival: SurvivalSystem;
  readonly vehicles: VehicleSystem;
}

/** Fraction of full speed in each state that walks. */
const PACE = { patrol: 0.4, investigate: 0.75, chase: 1, search: 0.55, return: 0.5 } as const;

/** Whoever it hunts is behind this door if they are no further than this, so it goes on breaking it. In metres. */
const BEHIND_DOOR = 12;

/** While it winds up a hit it throws itself at its target, at this multiple of its speed. */
const LUNGE_PACE = 1.5;
/** A hunter runs for where someone who travels is going to be, this far ahead in seconds... */
const LEAD_SECONDS = 1;
/** ...and less than that once it is this close, in metres. */
const LEAD_DISTANCE = 4;

/** States that walk somewhere without having to get there. */
const WANDERING: ReadonlySet<ZombieMode> = new Set(['patrol', 'investigate', 'return']);
/** Before the night these leave closed doors alone. At night the horde knows where it wants to go. */
const CALM: ReadonlySet<ZombieMode> = new Set([...WANDERING, 'search']);

/** What it is doing while a scream can still call it. */
const CALLABLE: ReadonlySet<ZombieMode> = new Set(['idle', ...CALM]);

/** Nothing distracts a zombie from these. */
const COMMITTED: ReadonlySet<ZombieMode> = new Set(['aim', 'charge', 'recover']);

function isWithinBite(kind: ZombieKind, player: Standing): boolean {
  return heightAbove(player) <= biteHeight(kind);
}

/**
 * The state machine behind every zombie:
 *
 *   idle <-> patrol
 *   hears something:        investigate -> search -> return -> idle
 *   sees someone:           detect -> chase <-> attack
 *   loses them:             chase -> search -> return -> idle
 *   daylight blinds it, so whatever it hears it hunts:
 *                           detect -> chase <-> attack, and after a silence -> search -> idle
 *   a door, boards or a vehicle in the way: attack it, then carry on
 *   someone on a roof:      attack that, or the ladder, until they come down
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

  /** Reacts to a noise within earshot. */
  hear(zombie: ZombieEntity, noise: Noise): void {
    const { mode } = zombie.state;
    if (mode === 'attack' || COMMITTED.has(mode)) return;
    if (this.isBlind(zombie)) this.follow(zombie, noise);
    else if (mode === 'chase') this.pickUpTrail(zombie, noise);
    else this.lure(zombie, noise);
  }

  /** Lets it look around somewhere, unless it is busy hunting. */
  lure(zombie: ZombieEntity, at: Point): void {
    const { mode } = zombie.state;
    if (mode === 'detect' || mode === 'chase' || mode === 'attack' || COMMITTED.has(mode)) return;
    if (this.listens(zombie)) this.investigate(zombie, at);
  }

  /** The ears of the blind: each noise is the new goal of their hunt. */
  private follow(zombie: ZombieEntity, noise: Noise): void {
    if (!this.listens(zombie)) return;
    zombie.goal = { x: noise.x, z: noise.z };
    zombie.target = noise.by;
    zombie.lastSeenAt = this.world.now;
    this.notice(zombie);
  }

  /** Someone it lost gives themselves away. It knows where they were, and not where they go. */
  private pickUpTrail(zombie: ZombieEntity, noise: Noise): void {
    const forgotten = this.world.now - MEMORY_MS - 1;
    if (noise.by === null || zombie.lastSeenAt > forgotten || !this.listens(zombie)) return;
    zombie.goal = { x: noise.x, z: noise.z };
    zombie.target = noise.by;
    zombie.lastSeenAt = forgotten;
  }

  /** Not every step of someone who runs is news. */
  private listens(zombie: ZombieEntity): boolean {
    if (this.world.now < zombie.nextHearAt) return false;
    zombie.nextHearAt = this.world.now + HEAR_MS;
    return true;
  }

  private isBlind({ state }: ZombieEntity): boolean {
    return isBlinding(this.world.state.phase, state);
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
    this.mover.forget(id);
  }

  private look(zombie: ZombieEntity, players: readonly PlayerSession[]): void {
    const { mode } = zombie.state;
    if (mode === 'attack') return;
    const seen = findVisiblePlayer(this.world, zombie, players);
    if (!seen) return;
    zombie.target = seen.sessionId;
    zombie.lastSeenAt = this.world.now;
    zombie.goal = { x: seen.state.x, z: seen.state.z };
    this.notice(zombie);
    if (zombie.state.mode !== mode && zombie.state.mode === 'detect') this.scream(zombie, seen);
  }

  /** Begins the hunt for what it just saw or heard, unless it is at it already. */
  private notice(zombie: ZombieEntity): void {
    const { mode, kind } = zombie.state;
    if (mode === 'chase' || mode === 'detect' || COMMITTED.has(mode)) return;
    // Someone it was just looking for does not surprise it.
    if (mode === 'search') this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
    else this.enter(zombie, 'detect', ZOMBIES[kind].reactionMs);
  }

  /** At night it calls the others. They come at once and call nobody, or one scream would wake a whole town. */
  private scream(zombie: ZombieEntity, seen: PlayerSession): void {
    if (this.world.state.phase !== 'night') return;
    for (const other of this.world.zombies.values()) {
      if (other === zombie || !CALLABLE.has(other.state.mode)) continue;
      if (distanceSquared(other.state, zombie.state) > SCREAM_DISTANCE ** 2) continue;
      this.startChase(other, seen);
    }
  }

  private finishDetecting(zombie: ZombieEntity): void {
    if (this.isBlind(zombie) || this.world.now - zombie.lastSeenAt <= THINK_MS * 2) {
      this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
    } else {
      this.investigate(zombie, zombie.goal);
    }
  }

  private chase(zombie: ZombieEntity, dt: number): void {
    const { now } = this.world;
    const target = this.targetOf(zombie);
    const blind = this.isBlind(zombie);
    if (!target && !blind) {
      this.startSearch(zombie);
      return;
    }
    const sinceSeen = now - zombie.lastSeenAt;
    const isSure = sinceSeen <= MEMORY_MS;
    if (target && isSure && !blind) zombie.goal = this.interception(zombie, target);

    // Whoever stands still beside a blind one is safe.
    if (target && (isSure || !blind) && this.canReach(zombie, target)) {
      this.mover.face(zombie, target.state);
      if (now >= zombie.nextAttackAt) this.startAttack(zombie);
      return;
    }
    const support = target && (isSure || !blind) ? this.supportOf(zombie, target) : null;
    if (support) {
      if (now >= zombie.nextAttackAt) this.startBreaking(zombie, support);
      return;
    }
    if (target && !blind && this.canCharge(zombie, target, sinceSeen)) {
      this.enter(zombie, 'aim', ZOMBIES[zombie.state.kind].charge?.aimMs ?? 0);
      return;
    }
    this.walk(zombie, this.chasePace(zombie), dt);
    if (zombie.state.mode !== 'chase') return;
    const lost = blind && this.mover.foundNoWay;
    if ((!isSure && this.hasArrived(zombie)) || sinceSeen > this.patience(blind) || lost) {
      this.startSearch(zombie);
    }
  }

  /** What someone out of its reach is on, if it can strike at that from here. */
  private supportOf({ state }: ZombieEntity, { state: player }: PlayerSession): Blocker | null {
    if (isWithinBite(state.kind, player)) return null;
    const { ladders, roofs } = this.systems;
    const { attackRange } = ZOMBIES[state.kind];
    const id = player.climbing
      ? ladderAt(player, this.world.surroundings)?.roof
      : roofs.under(player)?.id;
    const roof = id === undefined ? undefined : ROOFS.get(id);
    if (!roof) return null;
    const ladder = ladders.leadingTo(roof.id, state, attackRange);
    if (ladder !== null) return { type: 'ladder', id: ladder };
    if (player.climbing || distanceToStructure(state, roof.area) > attackRange) return null;
    return { type: 'roof', id: roof.id };
  }

  /** At night they run. */
  private chasePace({ state, speed }: ZombieEntity): number {
    const isNight = this.world.state.phase === 'night';
    return isNight ? ZOMBIES[state.kind].nightSpeed / speed : PACE.chase;
  }

  /** How long it goes on without noticing anybody, in milliseconds. Whoever is blind goes and looks where the noise was. */
  private patience(blind: boolean): number {
    if (blind) return WALK_TIMEOUT_MS;
    return this.world.state.phase === 'night' ? Infinity : GIVE_UP_CHASE_MS;
  }

  private canCharge(zombie: ZombieEntity, target: PlayerSession, sinceSeen: number): boolean {
    const { charge } = ZOMBIES[zombie.state.kind];
    if (!charge || this.world.now < zombie.nextChargeAt || sinceSeen > THINK_MS * 2) return false;
    if (!isWithinBite(zombie.state.kind, target.state)) return false;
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
      isWithinBite(state.kind, player) &&
      distanceSquared(state, player) <= reach * reach &&
      hasLineOfSight(state, player, 1, this.world.zombieSurroundings)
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
      const isClose = target && distanceSquared(zombie.state, target.state) < BEHIND_DOOR ** 2;
      // It still knows they are in there. By day it has to hear them.
      if (isClose && breaking.resume === 'chase' && !this.isBlind(zombie)) zombie.lastSeenAt = now;
      this.enter(zombie, breaking.resume, WALK_TIMEOUT_MS);
      return;
    }
    // The wind-up gives the player time to step back.
    if (target && this.canReach(zombie, target)) {
      this.systems.survival.bite(target, kind);
      zombie.lastSeenAt = now;
    }
    this.enter(zombie, 'chase', GIVE_UP_CHASE_MS);
  }

  /** Standing still would never reach anyone who walks past. */
  private lunge(zombie: ZombieEntity, { state: player }: PlayerSession, dt: number): void {
    const { state } = zombie;
    const touching = ZOMBIES[state.kind].radius + PLAYER_RADIUS;
    if (player.vehicle === '' && distanceSquared(state, player) > touching ** 2) {
      zombie.goal = { x: player.x, z: player.z };
      this.mover.walk(zombie, { pace: LUNGE_PACE, hunting: true }, dt);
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
    return isWayClear(state, ahead, this.world.zombieSurroundings) ? ahead : { x, z };
  }

  private break(blocker: Blocker, damage: number): void {
    const { openings, vehicles, roofs, ladders } = this.systems;
    if (blocker.type === 'vehicle') vehicles.damage(blocker.id, damage);
    else if (blocker.type === 'roof') roofs.damage(blocker.id, damage);
    else if (blocker.type === 'ladder') ladders.damage(blocker.id, damage);
    else openings.damage(blocker.id, damage);
  }

  private search(zombie: ZombieEntity, dt: number): void {
    const { now, random } = this.world;
    if (now >= zombie.modeUntil) {
      zombie.target = null;
      if (this.isBlind(zombie)) {
        this.settle(zombie);
        return;
      }
      zombie.goal = zombie.home;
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
    const hunting = this.world.state.phase === 'night' || !CALM.has(state.mode);
    const blocking = this.mover.walk(zombie, { pace, hunting }, dt);
    if (this.mover.foundNoWay && WANDERING.has(state.mode)) {
      // Paths only reach so far. It settles where it is instead of pushing against the next wall.
      this.settle(zombie);
      return;
    }
    if (blocking === null) return;
    // Nobody breaks a door for a silence.
    if (this.isBlind(zombie) && this.world.now - zombie.lastSeenAt > SILENCE_MS) {
      this.startSearch(zombie);
      return;
    }
    if (this.world.now < zombie.nextAttackAt) return;
    this.startBreaking(zombie, blocking);
  }

  private startBreaking(zombie: ZombieEntity, blocker: Blocker): void {
    this.breaking.set(zombie.id, { blocker, resume: zombie.state.mode });
    this.startAttack(zombie);
  }

  /** From now on this is where it belongs. */
  private settle(zombie: ZombieEntity): void {
    zombie.home = { x: zombie.state.x, z: zombie.state.z };
    this.startIdle(zombie);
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

  /** The blind listen first, wherever the noise was. */
  private startSearch(zombie: ZombieEntity): void {
    const silence = this.world.now - zombie.lastSeenAt;
    const listening = this.isBlind(zombie) ? Math.max(0, SILENCE_MS - silence) : 0;
    this.enter(zombie, 'search', listening + SEARCH_MS);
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
    const { vehicles } = this.systems;
    const reach = attackRange + PLAYER_RADIUS;
    return (
      isWithinBite(state.kind, target.state) &&
      (distanceSquared(state, target.state) <= reach * reach ||
        vehicles.isRiderNear(target.state, state, radius + VEHICLE_MARGIN)) &&
      hasLineOfSight(state, target.state, 1, this.world.zombieSurroundings)
    );
  }

  private hasArrived(zombie: ZombieEntity): boolean {
    return distanceSquared(zombie.state, zombie.goal) < ARRIVED ** 2;
  }
}
