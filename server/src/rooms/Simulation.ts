import { randomUUID } from 'node:crypto';
import {
  isDriver,
  TICK_MS,
  TICK_SECONDS,
  type MatchOutcome,
  type MatchPlayerResult,
  type MatchResult,
} from '@brownout/shared';
import { CombatSystem } from '../combat/CombatSystem.js';
import { FireSystem } from '../combat/FireSystem.js';
import { CraftingSystem } from '../inventory/CraftingSystem.js';
import { InventorySystem } from '../inventory/InventorySystem.js';
import { BarricadeSystem } from '../objectives/BarricadeSystem.js';
import { GeneratorSystem } from '../objectives/GeneratorSystem.js';
import { InteractionSystem } from '../objectives/InteractionSystem.js';
import { NightDirector } from '../objectives/NightDirector.js';
import { createSession, type PlayerSession, type PlayerTally } from '../players/PlayerSession.js';
import { PlayerSystem } from '../players/PlayerSystem.js';
import { SurvivalSystem } from '../survival/SurvivalSystem.js';
import { SpawnDirector } from '../zombies/SpawnDirector.js';
import { ZombieSystem } from '../zombies/ZombieSystem.js';
import { RammingSystem } from '../vehicles/RammingSystem.js';
import { VehicleSystem } from '../vehicles/VehicleSystem.js';
import { World } from './World.js';

/**
 * The whole game with no networking or database, so tests can run it directly and the room stays
 * a thin adapter.
 */
export class Simulation {
  readonly world: World;
  readonly players: PlayerSystem;
  readonly survival: SurvivalSystem;
  readonly zombies: ZombieSystem;
  readonly fire: FireSystem;
  readonly combat: CombatSystem;
  readonly inventory: InventorySystem;
  readonly crafting: CraftingSystem;
  readonly generator: GeneratorSystem;
  readonly barricades: BarricadeSystem;
  readonly vehicles: VehicleSystem;
  readonly director: NightDirector;
  private readonly interactions: InteractionSystem;
  private readonly ramming: RammingSystem;
  private readonly spawner: SpawnDirector;
  private readonly timeScale: number;
  private readonly matchId = randomUUID();

  constructor(options: { timeScale?: number; random?: () => number } = {}) {
    this.timeScale = options.timeScale ?? 1;
    this.world = new World(options.random);
    this.vehicles = new VehicleSystem(this.world);
    this.players = new PlayerSystem(this.world, this.vehicles);
    this.survival = new SurvivalSystem(this.world, this.vehicles);
    this.barricades = new BarricadeSystem(this.world);
    this.zombies = new ZombieSystem(this.world, this.survival, this.barricades, this.vehicles);
    this.ramming = new RammingSystem(this.world, this.vehicles, this.zombies);
    this.spawner = new SpawnDirector(this.world, this.zombies);
    this.fire = new FireSystem(this.world, this.zombies);
    this.combat = new CombatSystem(this.world, this.zombies, this.fire);
    this.inventory = new InventorySystem(this.world, this.survival);
    this.crafting = new CraftingSystem(this.world);
    this.generator = new GeneratorSystem(this.world);
    this.interactions = new InteractionSystem(this.world, {
      survival: this.survival,
      inventory: this.inventory,
      crafting: this.crafting,
      generator: this.generator,
      barricades: this.barricades,
      vehicles: this.vehicles,
    });
    this.vehicles.prepare();
    this.director = new NightDirector(this.world, {
      players: this.players,
      survival: this.survival,
      zombies: this.zombies,
      fire: this.fire,
      spawner: this.spawner,
      inventory: this.inventory,
      generator: this.generator,
    });
  }

  addPlayer(player: { sessionId: string; uid: string; displayName: string }): PlayerSession {
    const { world } = this;
    const session = createSession(player);
    world.sessions.set(session.sessionId, session);
    this.players.spawn(session);

    const previous = world.departed.get(player.uid);
    if (previous) {
      world.departed.delete(player.uid);
      this.players.resume(session, previous);
    }
    world.state.players.set(session.sessionId, session.state);
    if (!world.state.hostSessionId) world.state.hostSessionId = session.sessionId;
    return session;
  }

  removePlayer(sessionId: string): void {
    const { world } = this;
    const session = world.sessions.get(sessionId);
    if (!session) return;
    this.vehicles.eject(session);
    // Nobody else could ever use them.
    this.inventory.leaveKeys(session);
    world.sessions.delete(sessionId);
    world.state.players.delete(sessionId);
    if (world.state.phase !== 'lobby') world.departed.set(session.uid, session);
    this.reassignHost();
  }

  setConnected(sessionId: string, connected: boolean): void {
    const session = this.world.sessions.get(sessionId);
    if (!session) return;
    session.state.connected = connected;
    if (!connected) this.players.release(session);
    this.reassignHost();
  }

  setReady(sessionId: string, ready: boolean): void {
    const session = this.world.sessions.get(sessionId);
    if (session && this.world.state.phase === 'lobby') session.state.ready = ready;
  }

  /** Only the host can start, once every other connected player is ready. */
  start(sessionId: string, startNight: number): void {
    const { state, sessions } = this.world;
    if (state.phase !== 'lobby' || sessionId !== state.hostSessionId) return;
    for (const [id, { state: player }] of sessions) {
      if (id !== sessionId && player.connected && !player.ready) return;
    }
    for (const session of sessions.values()) this.players.spawn(session);
    this.director.start(startNight);
  }

  /** The reload button: a driver pours in fuel instead. */
  reload(session: PlayerSession): void {
    if (isDriver(session.state)) this.vehicles.pour(session);
    else this.combat.reload(session);
  }

  /** Advances the game by one fixed tick. */
  step(): void {
    const { world } = this;
    world.now += TICK_MS;
    this.players.update();
    if (!world.isPlaying) {
      world.noises.length = 0;
      return;
    }

    world.travel.update(world.now, world.sessions);
    this.ramming.update();
    this.combat.update();
    this.fire.update(TICK_SECONDS);
    this.interactions.update(TICK_SECONDS);
    this.zombies.update(TICK_SECONDS);
    this.survival.update(TICK_SECONDS);
    this.vehicles.update(TICK_SECONDS);
    this.generator.update(TICK_SECONDS * this.timeScale);
    this.spawner.update(TICK_SECONDS * this.timeScale);
    this.director.update(TICK_SECONDS * this.timeScale);
  }

  drainEvents(): World['events'] {
    return this.world.events.splice(0);
  }

  /** Null when nothing worth recording happened, such as leaving before the first nightfall. */
  buildResult(): MatchResult | null {
    const { world } = this;
    const { phase, outcome, night } = world.state;
    if (phase === 'lobby') return null;
    if ((phase === 'day' || phase === 'dusk') && world.nightsCompleted === 0) return null;

    const players = [...world.sessions.values(), ...world.departed.values()].map(
      ({ uid, state, tally }) => toPlayerResult(uid, state.displayName, tally),
    );
    const finalOutcome: MatchOutcome = outcome === '' ? 'abandoned' : outcome;
    return {
      matchId: this.matchId,
      outcome: finalOutcome,
      startNight: world.startNight,
      finalNight: night,
      nightsCompleted: world.nightsCompleted,
      durationSeconds: Math.round(world.elapsedSeconds),
      zombiesSpawned: world.zombiesSpawned,
      players,
    };
  }

  private reassignHost(): void {
    const { state, sessions } = this.world;
    if (sessions.get(state.hostSessionId)?.state.connected) return;
    const next = [...sessions.values()].find((session) => session.state.connected);
    state.hostSessionId = next?.sessionId ?? '';
  }
}

function toPlayerResult(uid: string, displayName: string, tally: PlayerTally): MatchPlayerResult {
  return {
    uid,
    displayName,
    ...tally,
    completedNights: [...tally.completedNights],
    secondsPlayed: Math.round(tally.secondsPlayed),
  };
}
