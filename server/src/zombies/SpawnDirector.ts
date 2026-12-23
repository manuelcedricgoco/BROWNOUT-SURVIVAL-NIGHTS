import {
  distanceSquared,
  ITEM_SPAWNS,
  playerScale,
  SAFEHOUSE,
  spawnIntervalFactor,
  strayCount,
  strayDogCount,
  ZOMBIE_KINDS,
  ZOMBIE_SPAWNS,
  type NightDefinition,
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
  (point) => distanceSquared(point, SAFEHOUSE) > STRAY_DISTANCE ** 2,
);

/** Leaves a few strays in town by day and feeds in each night's zombies, faster towards sunrise. */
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

  begin(night: NightDefinition): void {
    const scale = playerScale(this.world.sessions.size);
    this.night = night;
    this.remaining = Math.round(night.spawnTotal * scale);
    this.maxAlive = Math.round(night.maxAlive * scale);
    this.untilNext = 0;
    this.untilDraw = 0;
    this.mutationDue = night.mutation;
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
      this.world.pick(ZOMBIE_SPAWNS),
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
    this.lureToPlayer(this.zombies.spawn('mutation', this.world.pick(ZOMBIE_SPAWNS), health));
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

  private chooseKind(night: NightDefinition): ZombieKind {
    let roll = this.world.random();
    for (const kind of ZOMBIE_KINDS) {
      roll -= night.weights[kind];
      if (roll < 0) return kind;
    }
    return 'walker';
  }
}
