import {
  distanceSquared,
  floorHeight,
  ITEM_SPAWNS,
  PLACE_IDS,
  placeAt,
  PLACES,
  playerScale,
  residentCount,
  resolveCircle,
  SAFEHOUSE,
  spawnIntervalFactor,
  strayCount,
  strayDogCount,
  TOWN,
  WORLD_HALF_SIZE,
  ZOMBIES,
  ZOMBIE_KINDS,
  ZOMBIE_SPAWNS,
  type NightDefinition,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { ZombieSystem } from './ZombieSystem.js';

/** At night, zombies with nothing to do are drawn towards the living this often. */
const DRAW_SECONDS = 9;
/** Share of the night that has passed when the mutation comes. */
const MUTATION_PROGRESS = 0.4;
/** Strays keep at least this far from the safehouse, in metres. */
const STRAY_DISTANCE = 26;
const STRAY_SPAWNS = ITEM_SPAWNS.filter(
  (point) => distanceSquared(point, SAFEHOUSE) > STRAY_DISTANCE ** 2 && placeAt(point) === null,
);
/** Residents keep at least this far from someone who is already in their place, in metres. */
const RESIDENT_DISTANCE = 10;
/**
 * The horde comes from at least `from` metres away from every living player, so nobody sees it appear,
 * and at most `to` from one, so it arrives before sunrise.
 */
const SPAWN_DISTANCE = { from: 35, to: 90 } as const;
/** For someone who travels, it comes from ahead of them, at most this far away... */
const AHEAD_DISTANCE = 60;
/** ...and at most this far off their way. */
const AHEAD_COSINE = Math.cos(Math.PI / 3);
/** Where it waits for them, in seconds of their travel at most. */
const LEAD_SECONDS = 20;
/** Out of sight behind someone who travels, this far from everyone, a zombie only takes up room. */
const LEFT_BEHIND = 38;
const GET_AHEAD_SECONDS = 2;
/** Against someone who travels the horde gathers first: this share of those alive at once, or as many as came in time. */
const PACK_SHARE = 1 / 2;
const PACK_SECONDS = 10;
/** How far around their meeting place a pack comes from, in metres. */
const PACK_SPREAD = 4;
/** The horde also comes out of the fields and yards between its usual places. */
const AHEAD_SPAWNS: readonly Point[] = [
  ...ZOMBIE_SPAWNS,
  ...ITEM_SPAWNS.filter((point) => placeAt(point) === null),
];

/** Leaves a few zombies around by day and feeds in each night's zombies, faster towards sunrise. */
export class SpawnDirector {
  private night: NightDefinition | null = null;
  private remaining = 0;
  private maxAlive = 0;
  private untilNext = 0;
  private untilDraw = 0;
  private untilGetAhead = 0;
  /** Those who gather for whoever travels, and for how long the first has been waiting. */
  private pack: { readonly kind: ZombieKind; readonly health: number }[] = [];
  private packSeconds = 0;
  private mutationDue = false;

  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
  ) {}

  /** Walkers, and from the second day a few dogs. */
  placeStrays(night: NightDefinition): void {
    const count = strayCount(night.night, this.world.sessions.size);
    const dogs = strayDogCount(night.night, count);
    for (let index = 0; index < count; index += 1) {
      const kind = index < dogs ? 'dog' : 'walker';
      this.zombies.spawn(kind, this.world.pick(STRAY_SPAWNS), night.healthMultiplier);
    }
  }

  /** Zombies of the coming night that wait where the best supplies are. */
  placeResidents(night: NightDefinition): void {
    for (const id of PLACE_IDS) {
      const spots = ITEM_SPAWNS.filter(
        (spot) => spot.area === id && nearest(spot, this.world.livingPlayers()) > RESIDENT_DISTANCE,
      );
      for (
        let left = residentCount(PLACES[id], night.night, this.world.sessions.size);
        left > 0 && spots.length > 0;
        left -= 1
      ) {
        const spot = this.world.pick(spots);
        spots.splice(spots.indexOf(spot), 1);
        const kind = this.chooseKind(night, (other) => !ZOMBIES[other].charge);
        this.zombies.spawn(kind, spot, night.healthMultiplier);
      }
    }
  }

  begin(night: NightDefinition): void {
    const scale = playerScale(this.world.sessions.size);
    this.night = night;
    this.remaining = Math.round(night.spawnTotal * scale);
    this.maxAlive = Math.round(night.maxAlive * scale);
    this.untilNext = 0;
    this.untilDraw = 0;
    this.untilGetAhead = 0;
    this.pack = [];
    this.mutationDue = night.mutation;
    // They would never get here, and only take up room in the horde.
    this.zombies.removeBeyond(SPAWN_DISTANCE.to);
  }

  stop(): void {
    this.night = null;
    this.remaining = 0;
    this.pack = [];
  }

  update(dt: number): void {
    if (!this.night) return;
    this.draw(dt);
    this.getAhead(dt);
    this.gather(dt);
    const { phaseRemaining, phaseLength } = this.world.state;
    const progress = phaseLength > 0 ? 1 - phaseRemaining / phaseLength : 0;
    if (this.mutationDue && progress >= MUTATION_PROGRESS) this.sendMutation(this.night);

    this.untilNext -= dt;
    if (this.untilNext > 0 || this.remaining === 0) return;
    if (this.world.zombies.size + this.pack.length >= this.maxAlive) return;

    const kind = this.chooseKind(this.night);
    const health = ZOMBIES[kind].health * this.night.healthMultiplier;
    if (this.travellers().length > 0) this.pack.push({ kind, health });
    else this.send(kind, this.night.healthMultiplier);
    this.remaining -= 1;
    this.untilNext =
      (this.night.spawnIntervalSeconds * spawnIntervalFactor(progress)) /
      playerScale(this.world.sessions.size);
  }

  /** Comes on top of the night's total, however full the town is. More players make it tougher. */
  private sendMutation(night: NightDefinition): void {
    this.mutationDue = false;
    const health = night.healthMultiplier * playerScale(this.world.sessions.size);
    this.send('mutation', health);
  }

  /** Lets a zombie come for one of the players. */
  private send(kind: ZombieKind, health: number): ZombieEntity {
    const players = this.world.activeSessions();
    const prey = players.length > 0 ? this.world.pick(players) : null;
    const zombie = this.zombies.spawn(kind, this.chooseSpawn(prey), health);
    if (prey) this.lureTo(zombie, prey);
    return zombie;
  }

  private draw(dt: number): void {
    this.untilDraw -= dt;
    if (this.untilDraw > 0) return;
    this.untilDraw = DRAW_SECONDS;
    const players = this.world.activeSessions();
    if (players.length === 0) return;
    for (const zombie of this.world.zombies.values()) {
      const prey = this.world.pick(players);
      // Whoever travels is somewhere else by now.
      const travels = this.world.travel.of(prey.sessionId) !== null;
      if (travels || zombie.state.mode !== 'investigate') this.lureTo(zombie, prey);
    }
  }

  /** Lets those who were left behind come again from ahead, as they are. */
  private getAhead(dt: number): void {
    this.untilGetAhead -= dt;
    if (this.untilGetAhead > 0) return;
    this.untilGetAhead = GET_AHEAD_SECONDS;
    if (this.world.activeSessions().length === 0) return;
    for (const zombie of [...this.world.zombies.values()]) {
      if (!this.isLeftBehind(zombie)) continue;
      this.zombies.recall(zombie);
      this.pack.push({ kind: zombie.state.kind, health: zombie.health });
    }
  }

  /** Lets a pack go once it is large enough, all from the same side. */
  private gather(dt: number): void {
    if (this.pack.length === 0) {
      this.packSeconds = 0;
      return;
    }
    this.packSeconds += dt;
    const travellers = this.travellers();
    const wanted = Math.max(2, Math.round(this.maxAlive * PACK_SHARE));
    const ready = this.pack.length >= wanted || this.packSeconds >= PACK_SECONDS;
    if (travellers.length > 0 && !ready) return;

    const prey = travellers.length > 0 ? this.world.pick(travellers) : null;
    const origin = prey && this.chooseSpawn(prey);
    for (const { kind, health } of this.pack.splice(0)) {
      const zombie = origin ? this.zombies.spawn(kind, this.around(origin, kind), 1) : null;
      if (zombie && prey) this.lureTo(zombie, prey);
      // Nobody is on the way any more, so everyone comes from a side of their own again.
      (zombie ?? this.send(kind, 1)).health = health;
    }
  }

  private around({ x, z }: Point, kind: ZombieKind): Point {
    const { random } = this.world;
    const spot = {
      x: x + (random() * 2 - 1) * PACK_SPREAD,
      z: z + (random() * 2 - 1) * PACK_SPREAD,
    };
    const free = resolveCircle(spot, ZOMBIES[kind].radius, TOWN, floorHeight(spot));
    return nearest(free, this.world.livingPlayers()) < SPAWN_DISTANCE.from ? { x, z } : free;
  }

  private travellers(): PlayerSession[] {
    const { travel } = this.world;
    return this.world.activeSessions().filter(({ sessionId }) => travel.of(sessionId) !== null);
  }

  /** To where a player is, or to where the two meet when the player travels. */
  private lureTo(zombie: ZombieEntity, { sessionId, state }: PlayerSession): void {
    const velocity = this.world.travel.of(sessionId);
    if (!velocity) {
      this.zombies.lure(zombie, state);
      return;
    }
    const closing = zombie.speed + Math.hypot(velocity.x, velocity.z);
    const distance = Math.sqrt(distanceSquared(zombie.state, state));
    const lead = Math.min(LEAD_SECONDS, distance / closing);
    const limit = (value: number): number =>
      Math.max(2 - WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE - 2, value));
    const meeting = {
      x: limit(state.x + velocity.x * lead),
      z: limit(state.z + velocity.z * lead),
    };
    const { radius } = ZOMBIES[zombie.state.kind];
    this.zombies.lure(zombie, resolveCircle(meeting, radius, TOWN, floorHeight(meeting)));
  }

  /** Behind someone who travels, with nobody else near. The mutation comes only once, so it stays. */
  private isLeftBehind(zombie: ZombieEntity): boolean {
    const { state } = zombie;
    if (state.kind === 'mutation' || this.zombies.isHunting(zombie)) return false;
    if (nearest(state, this.world.livingPlayers()) < LEFT_BEHIND) return false;
    const closest = this.world
      .activeSessions()
      .reduce((a, b) =>
        distanceSquared(b.state, state) < distanceSquared(a.state, state) ? b : a,
      );
    const velocity = this.world.travel.of(closest.sessionId);
    return velocity !== null && cosine(velocity, closest.state, state) < 0;
  }

  private chooseSpawn(prey: PlayerSession | null): Point {
    const players = this.world.livingPlayers();
    const velocity = prey && this.world.travel.of(prey.sessionId);
    if (velocity) {
      const ahead = AHEAD_SPAWNS.filter(
        (point) =>
          distanceSquared(point, prey.state) <= AHEAD_DISTANCE ** 2 &&
          cosine(velocity, prey.state, point) >= AHEAD_COSINE &&
          nearest(point, players) >= SPAWN_DISTANCE.from,
      );
      if (ahead.length > 0) return this.world.pick(ahead);
    }
    const spawns = ZOMBIE_SPAWNS.map((point) => ({ point, distance: nearest(point, players) }));
    const fitting = spawns.filter(
      ({ distance }) => distance >= SPAWN_DISTANCE.from && distance <= SPAWN_DISTANCE.to,
    );
    if (fitting.length > 0) return this.world.pick(fitting).point;
    return spawns.reduce((best, spawn) => (spawn.distance > best.distance ? spawn : best)).point;
  }

  private chooseKind(
    night: NightDefinition,
    allowed: (kind: ZombieKind) => boolean = () => true,
  ): ZombieKind {
    const kinds = ZOMBIE_KINDS.filter(allowed);
    let roll = this.world.random() * kinds.reduce((sum, kind) => sum + night.weights[kind], 0);
    for (const kind of kinds) {
      roll -= night.weights[kind];
      if (roll < 0) return kind;
    }
    return 'walker';
  }
}

/** 1 for a point straight ahead, -1 for one straight behind. */
function cosine(velocity: Point, from: Point, to: Point): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const length = Math.hypot(dx, dz) * Math.hypot(velocity.x, velocity.z);
  return length < 1e-9 ? 0 : (dx * velocity.x + dz * velocity.z) / length;
}

/** Distance from a point to the player nearest to it. */
function nearest(point: Point, players: readonly Point[]): number {
  return Math.sqrt(Math.min(...players.map((player) => distanceSquared(point, player))));
}
