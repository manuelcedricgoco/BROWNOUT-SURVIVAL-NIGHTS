import {
  distanceSquared,
  isHeard,
  nightSpeedFactor,
  ServerMessage,
  SLEEP_DISTANCE,
  ZombieState,
  ZOMBIES,
  type Point,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import type { LockSystem } from '../objectives/LockSystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import { ZombieBrain, type BrainSystems } from './ZombieBrain.js';
import { ZombieMover } from './ZombieMover.js';

/** How long a dead zombie stays in the room state, so clients can show it falling. */
const CORPSE_MS = 1500;

/**
 * Clients get a zombie's movement on every tick when a player is near, and less often further away,
 * where nobody can tell. Movement of a horde is nearly all the traffic of a match.
 */
const REPLICATION = [
  { within: 12, everyTicks: 1 },
  { within: 30, everyTicks: 2 },
  { within: Infinity, everyTicks: 4 },
] as const;

/** What zombies do that have nobody in sight. */
const LEISURE: ReadonlySet<ZombieMode> = new Set([
  'idle',
  'patrol',
  'investigate',
  'search',
  'return',
]);

/** Creates, updates and removes zombies. What they do is decided in ZombieBrain. */
export class ZombieSystem {
  private readonly brain: ZombieBrain;
  private readonly mover: ZombieMover;
  private corpses: { id: string; removeAt: number }[] = [];
  private tick = 0;

  constructor(
    private readonly world: World,
    private readonly systems: BrainSystems & { readonly locks: LockSystem },
  ) {
    this.mover = new ZombieMover(world, systems.openings, systems.vehicles);
    this.brain = new ZombieBrain(world, this.mover, systems);
  }

  spawn(kind: ZombieKind, point: Point, healthMultiplier: number): ZombieEntity {
    const { world } = this;
    const id = world.createId();
    const at = { x: point.x, z: point.z };
    const yaw = (world.random() * 2 - 1) * Math.PI;
    const replica = new ZombieState({ kind, ...at, yaw });
    const zombie: ZombieEntity = {
      id,
      state: { kind, ...at, yaw, mode: 'idle' },
      replica,
      speed: ZOMBIES[kind].speed * nightSpeedFactor(world.state.night),
      health: ZOMBIES[kind].health * healthMultiplier,
      home: at,
      goal: at,
      target: null,
      lastSeenAt: 0,
      modeUntil: world.now + world.random() * 3000,
      nextThinkAt: world.now + world.random() * 250,
      nextHearAt: 0,
      nextAttackAt: 0,
      strikeAt: 0,
      nextChargeAt: 0,
      blockedFor: 0,
      blockedFrom: at,
      carries: null,
    };
    world.zombies.set(id, zombie);
    world.state.zombies.set(id, replica);
    world.zombiesSpawned += 1;
    return zombie;
  }

  hasWay(from: Point, to: Point): boolean {
    return this.mover.hasWay(from, to);
  }

  /** Sends a zombie to look around a place, as if it had heard something there. */
  lure(zombie: ZombieEntity, at: Point): void {
    this.brain.lure(zombie, at);
  }

  /** Counts for the attacker when it kills. They may have left since they lit a fire. */
  damage(zombie: ZombieEntity, amount: number, attacker: PlayerSession): void {
    const { world } = this;
    if (!world.zombies.has(zombie.id)) return;
    zombie.health -= amount;
    if (zombie.health > 0) {
      const { status, connected } = attacker.state;
      const present = world.sessions.get(attacker.sessionId) === attacker;
      if (present && connected && status === 'alive') this.brain.provoke(zombie, attacker);
      return;
    }
    attacker.tally.zombiesKilled += 1;
    attacker.state.kills += 1;
    zombie.state.mode = 'dead';
    publish(zombie);
    world.zombies.delete(zombie.id);
    this.brain.forget(zombie.id);
    if (zombie.carries !== null) this.systems.locks.find(zombie.carries);
    this.systems.survival.releaseSpores(zombie.state, zombie.state.kind);
    this.corpses.push({ id: zombie.id, removeAt: world.now + CORPSE_MS });
    world.emit({
      type: ServerMessage.ZombieDied,
      payload: {
        zombieId: zombie.id,
        kind: zombie.state.kind,
        killerSessionId: attacker.sessionId,
      },
    });
  }

  /** Removes zombies further than this from every living player, in metres. */
  removeBeyond(distance: number): void {
    const { world } = this;
    const living = world.livingPlayers();
    if (living.length === 0) return;
    for (const [id, { state }] of world.zombies) {
      if (living.some((player) => distanceSquared(player, state) <= distance ** 2)) continue;
      this.remove(id);
    }
  }

  /** Takes a zombie that nobody sees back out of the town. It has not come yet, then. */
  recall({ id }: ZombieEntity): void {
    this.remove(id);
    this.world.zombiesSpawned -= 1;
  }

  /** Busy with a player, or on the way to break something. */
  isHunting({ state: { mode } }: ZombieEntity): boolean {
    return !LEISURE.has(mode);
  }

  private remove(id: string): void {
    this.brain.forget(id);
    this.world.zombies.delete(id);
    this.world.state.zombies.delete(id);
  }

  clear(): void {
    for (const id of this.world.zombies.keys()) this.brain.forget(id);
    this.world.zombies.clear();
    this.world.state.zombies.clear();
    this.corpses = [];
  }

  update(dt: number): void {
    const { world } = this;
    const players = world.activeSessions();
    for (const noise of world.noises.splice(0)) {
      for (const zombie of world.zombies.values()) {
        if (world.now < zombie.nextHearAt) continue;
        const reach = noise.radius * ZOMBIES[zombie.state.kind].hearing;
        // Asked last, because looking for walls takes longest.
        if (isHeard(noise, zombie.state, reach, world.zombieSurroundings)) {
          this.brain.hear(zombie, noise);
        }
      }
    }
    const present = [...world.sessions.values()].map(({ state }) => state);
    for (const zombie of world.zombies.values()) {
      // Nobody would notice what it does, and there can be many of them all over the island.
      if (nearestSquared(zombie, present) > SLEEP_DISTANCE ** 2) continue;
      this.brain.update(zombie, players, dt);
    }
    this.warn();
    this.replicate();

    while (this.corpses[0] && this.corpses[0].removeAt <= world.now) {
      const corpse = this.corpses.shift();
      if (corpse) world.state.zombies.delete(corpse.id);
    }
  }

  /** Lets players know that something is after them. */
  private warn(): void {
    const hunted = new Set<string | null>();
    for (const zombie of this.world.zombies.values()) {
      if (this.isHunting(zombie)) hunted.add(zombie.target);
    }
    for (const [id, { state }] of this.world.sessions) state.hunted = hunted.has(id);
  }

  private replicate(): void {
    this.tick += 1;
    const players = [...this.world.sessions.values()].map(({ state }) => state);
    let index = 0;
    for (const zombie of this.world.zombies.values()) {
      // Offset by position in the list, so distant zombies do not all go out in the same tick.
      index += 1;
      const changed = zombie.state.mode !== zombie.replica.mode;
      if (changed || (this.tick + index) % updateInterval(zombie, players) === 0) publish(zombie);
    }
  }
}

function nearestSquared({ state }: ZombieEntity, players: readonly Point[]): number {
  return players.reduce((best, player) => Math.min(best, distanceSquared(state, player)), Infinity);
}

function updateInterval(zombie: ZombieEntity, players: readonly Point[]): number {
  const nearest = nearestSquared(zombie, players);
  return REPLICATION.find(({ within }) => nearest <= within ** 2)?.everyTicks ?? 1;
}

/** Colyseus sends only the fields that really changed. */
function publish({ state, replica }: ZombieEntity): void {
  replica.x = state.x;
  replica.z = state.z;
  replica.yaw = state.yaw;
  replica.mode = state.mode;
}
