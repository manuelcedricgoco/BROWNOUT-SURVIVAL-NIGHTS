import {
  DAWN_SECONDS,
  DAY_SECONDS,
  DUSK_SECONDS,
  getNight,
  PLAYER_MAX_HEALTH,
  TOTAL_NIGHTS,
  type GamePhase,
  type MatchOutcome,
} from '@brownout/shared';
import type { FireSystem } from '../combat/FireSystem.js';
import type { ThrowSystem } from '../combat/ThrowSystem.js';
import type { PlayerSystem } from '../players/PlayerSystem.js';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { SpawnDirector } from '../zombies/SpawnDirector.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';
import type { GatheringSystem } from './GatheringSystem.js';
import type { GeneratorSystem } from './GeneratorSystem.js';
import type { LandSystem } from './LandSystem.js';

export interface NightDirectorSystems {
  readonly players: PlayerSystem;
  readonly survival: SurvivalSystem;
  readonly zombies: ZombieSystem;
  readonly fire: FireSystem;
  readonly throwing: ThrowSystem;
  readonly spawner: SpawnDirector;
  readonly land: LandSystem;
  readonly generator: GeneratorSystem;
  readonly gathering: GatheringSystem;
}

const DAWN_HEAL = 50;

/** Runs the campaign: day, dusk, night and dawn until night seven ends or everyone falls. */
export class NightDirector {
  constructor(
    private readonly world: World,
    private readonly systems: NightDirectorSystems,
  ) {}

  start(startNight: number): void {
    if (this.world.state.phase !== 'lobby') return;
    this.world.startNight = startNight;
    this.beginDay(startNight);
  }

  /** `dt` is in game seconds, so a time scale affects phases but not movement. */
  update(dt: number): void {
    const { world } = this;
    // An empty match was left, not lost. The room is about to close and save it that way.
    if (!world.isPlaying || world.sessions.size === 0) return;

    if (![...world.sessions.values()].some(({ state }) => state.status === 'alive')) {
      this.end('defeat');
      return;
    }

    world.elapsedSeconds += dt;
    for (const session of world.sessions.values()) session.tally.secondsPlayed += dt;

    world.state.phaseRemaining = Math.max(0, world.state.phaseRemaining - dt);
    if (world.state.phaseRemaining > 0) return;

    if (world.state.phase === 'day') this.setPhase('dusk', DUSK_SECONDS);
    else if (world.state.phase === 'dusk') this.beginNight();
    else if (world.state.phase === 'night') this.completeNight();
    else this.beginDay(world.state.night + 1);
  }

  private beginDay(nightNumber: number): void {
    const night = getNight(nightNumber);
    this.world.state.night = nightNumber;
    this.systems.generator.prepare(night);
    this.systems.gathering.beginDay();
    this.setPhase('day', DAY_SECONDS);
    this.systems.land.beginDay(night);
  }

  private beginNight(): void {
    const night = getNight(this.world.state.night);
    this.systems.spawner.begin(night);
    this.setPhase('night', night.durationSeconds);
  }

  private completeNight(): void {
    const { world, systems } = this;
    const { night } = world.state;
    world.nightsCompleted += 1;
    systems.spawner.stop();
    systems.zombies.clear();

    for (const { state, tally } of world.sessions.values()) {
      if (state.status === 'dead') continue;
      tally.completedNights.push(night);
      tally.nightsSurvived += 1;
      tally.highestNightSurvived = Math.max(tally.highestNightSurvived, night);
    }
    if (night >= TOTAL_NIGHTS) {
      this.end('victory');
      return;
    }

    for (const session of world.sessions.values()) {
      if (session.state.status === 'dead') {
        systems.players.spawn(session);
      } else {
        const health = Math.min(PLAYER_MAX_HEALTH, session.state.health + DAWN_HEAL);
        systems.survival.restore(session, health);
      }
    }
    this.setPhase('dawn', DAWN_SECONDS);
  }

  private end(outcome: MatchOutcome): void {
    this.systems.spawner.stop();
    this.systems.fire.clear();
    this.systems.throwing.clear();
    this.world.state.outcome = outcome;
    this.setPhase('ended', 0);
  }

  private setPhase(phase: GamePhase, seconds: number): void {
    const { state } = this.world;
    state.phase = phase;
    state.phaseRemaining = seconds;
    state.phaseLength = seconds;
  }
}
