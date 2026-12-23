import {
  distanceSquared,
  ITEM_SPAWNS,
  PLACE_IDS,
  placeAt,
  PLACES,
  playerScale,
  residentCount,
  SAFEHOUSE,
  spawnIntervalFactor,
  strayCount,
  strayDogCount,
  ZOMBIES,
  ZOMBIE_KINDS,
  ZOMBIE_SPAWNS,
  type NightDefinition,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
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

/** Leaves a few zombies around by day and feeds in each night's zombies, faster towards sunrise. */
export class SpawnDirector {
  private night: NightDefinition | null = null;
  private remaining = 0;
  private maxAlive = 0;
  private untilNext = 0;
  private untilDraw = 0;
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
    this.mutationDue = night.mutation;
    // They would never get here, and only take up room in the horde.
    this.zombies.removeBeyond(SPAWN_DISTANCE.to);
  }

  stop(): void {
    this.night = null;
    this.remaining = 0;
  }

  update(dt: number): void {
    if (!this.night) return;
    this.draw(dt);
    const { phaseRemaining, phaseLength } = this.world.state;
    const progress = phaseLength > 0 ? 1 - phaseRemaining / phaseLength : 0;
    if (this.mutationDue && progress >= MUTATION_PROGRESS) this.sendMutation(this.night);

    this.untilNext -= dt;
    if (this.untilNext > 0 || this.remaining === 0) return;
    if (this.world.zombies.size >= this.maxAlive) return;

    const zombie = this.zombies.spawn(
      this.chooseKind(this.night),
      this.chooseSpawn(),
      this.night.healthMultiplier,
    );
    this.lureToPlayer(zombie);
    this.remaining -= 1;
    this.untilNext =
      (this.night.spawnIntervalSeconds * spawnIntervalFactor(progress)) /
      playerScale(this.world.sessions.size);
  }

  /** Comes on top of the night's total, however full the town is. More players make it tougher. */
  private sendMutation(night: NightDefinition): void {
    this.mutationDue = false;
    const health = night.healthMultiplier * playerScale(this.world.sessions.size);
    this.lureToPlayer(this.zombies.spawn('mutation', this.chooseSpawn(), health));
  }

  private draw(dt: number): void {
    this.untilDraw -= dt;
    if (this.untilDraw > 0) return;
    this.untilDraw = DRAW_SECONDS;
    for (const zombie of this.world.zombies.values()) {
      if (zombie.state.mode !== 'investigate') this.lureToPlayer(zombie);
    }
  }

  private lureToPlayer(zombie: ZombieEntity): void {
    const players = this.world.activeSessions();
    if (players.length > 0) this.zombies.lure(zombie, this.world.pick(players).state);
  }

  private chooseSpawn(): Point {
    const players = this.world.livingPlayers();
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

/** Distance from a point to the player nearest to it. */
function nearest(point: Point, players: readonly Point[]): number {
  return Math.sqrt(Math.min(...players.map((player) => distanceSquared(point, player))));
}
