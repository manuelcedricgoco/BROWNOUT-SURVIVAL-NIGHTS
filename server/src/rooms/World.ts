import {
  surroundings,
  SurvivalState,
  zombieSurroundings,
  type Surroundings,
  type PlayerState,
  type Point,
  type ServerMessagePayloads,
  type ZombieKind,
  type ZombieMode,
  type ZombieState,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import { TravelTracker } from '../players/TravelTracker.js';

export type WorldEvent = {
  [Type in keyof ServerMessagePayloads]: {
    readonly type: Type;
    readonly payload: ServerMessagePayloads[Type];
    /** Send to this player only. Everyone receives the event when this is missing. */
    readonly to?: string;
  };
}[keyof ServerMessagePayloads];

/** Server-only data about a zombie. Times are simulation times in milliseconds. */
export interface ZombieEntity {
  readonly id: string;
  /** The truth, updated every tick. */
  readonly state: {
    readonly kind: ZombieKind;
    x: number;
    z: number;
    yaw: number;
    mode: ZombieMode;
  };
  /** What clients see. Follows `state`, less often when no player is near. */
  readonly replica: ZombieState;
  readonly speed: number;
  health: number;
  /** Where it returns to when it loses interest. */
  home: Point;
  /** Where it is walking, or where it last noticed its target. */
  goal: Point;
  /** Session it is hunting. */
  target: string | null;
  /** When it last saw its target or, blinded by daylight, heard or felt it. */
  lastSeenAt: number;
  /** When the current state gives up or moves on. */
  modeUntil: number;
  nextThinkAt: number;
  nextHearAt: number;
  nextAttackAt: number;
  strikeAt: number;
  nextChargeAt: number;
  /** Seconds a vehicle has been in its way, and where it stood when that began. */
  blockedFor: number;
  blockedFrom: Point;
  /** The lock whose key it has in its pocket. */
  carries: string | null;
}

/** A sound that zombies in range come for. */
export interface Noise extends Point {
  readonly radius: number;
  /** Session of the player who made it, unless it only happened somewhere. */
  readonly by: string | null;
}

/** For this long the screen shows how loud a noise was, in milliseconds. */
const NOISE_SHOWN_MS = 600;

/** Everything the game systems share. One per room. */
export class World {
  readonly state = new SurvivalState();
  readonly sessions = new Map<string, PlayerSession>();
  /** Zombies that are still standing. Falling ones exist only in the replicated state. */
  readonly zombies = new Map<string, ZombieEntity>();
  /** Last session of players who left, by uid, so their part still counts and survives a rejoin. */
  readonly departed = new Map<string, PlayerSession>();
  readonly events: WorldEvent[] = [];
  /** Noises made since zombies last listened. */
  readonly noises: Noise[] = [];
  /** What stands on the island right now, for players and what they throw, and for zombies. */
  readonly surroundings: Surroundings = surroundings(this.state);
  readonly zombieSurroundings: Surroundings = zombieSurroundings(this.state);
  /** Where players are going. */
  readonly travel = new TravelTracker();

  /** Simulation time in milliseconds. */
  now = 0;
  startNight = 1;
  nightsCompleted = 0;
  zombiesSpawned = 0;
  /** Length of the match in game seconds, excluding the lobby. */
  elapsedSeconds = 0;

  private nextEntityId = 1;

  constructor(readonly random: () => number = Math.random) {}

  createId(): string {
    return (this.nextEntityId++).toString(36);
  }

  emit(event: WorldEvent): void {
    this.events.push(event);
  }

  makeNoise(at: Point, radius: number, by?: PlayerSession): void {
    this.noises.push({ x: at.x, z: at.z, radius, by: by?.sessionId ?? null });
    if (!by || radius < by.state.noise) return;
    by.state.noise = Math.round(radius);
    by.quietAt = this.now + NOISE_SHOWN_MS;
  }

  get isPlaying(): boolean {
    const { phase } = this.state;
    return phase !== 'lobby' && phase !== 'ended';
  }

  /** Players who can act and be attacked. */
  activeSessions(): PlayerSession[] {
    return [...this.sessions.values()].filter(
      ({ state }) => state.connected && state.status === 'alive',
    );
  }

  /** Everyone who is not dead, also those who are down or lost their connection. */
  livingPlayers(): PlayerState[] {
    return [...this.sessions.values()]
      .map(({ state }) => state)
      .filter(({ status }) => status !== 'dead');
  }

  pick<T>(values: readonly T[]): T {
    const value = values[Math.floor(this.random() * values.length)];
    if (value === undefined) throw new Error('Cannot pick from an empty list');
    return value;
  }
}
