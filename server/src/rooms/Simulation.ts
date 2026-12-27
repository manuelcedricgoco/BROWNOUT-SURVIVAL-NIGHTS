import { randomUUID } from 'node:crypto';
import {
  findInteraction,
  isDriver,
  TICK_MS,
  TICK_SECONDS,
  type MatchOutcome,
  type MatchPlayerResult,
  type MatchResult,
  type StartTownId,
} from '@brownout/shared';
import { CombatSystem } from '../combat/CombatSystem.js';
import { FireSystem } from '../combat/FireSystem.js';
import { ThrowSystem } from '../combat/ThrowSystem.js';
import { ContainerSystem } from '../inventory/ContainerSystem.js';
import { CraftingSystem } from '../inventory/CraftingSystem.js';
import { InventorySystem } from '../inventory/InventorySystem.js';

import { BuildingSystem } from '../objectives/BuildingSystem.js';
import { GatheringSystem } from '../objectives/GatheringSystem.js';
import { GeneratorSystem } from '../objectives/GeneratorSystem.js';
import { InteractionSystem } from '../objectives/InteractionSystem.js';
import { LadderSystem } from '../objectives/LadderSystem.js';
import { LandSystem } from '../objectives/LandSystem.js';
import { LockSystem } from '../objectives/LockSystem.js';
import { NightDirector } from '../objectives/NightDirector.js';
import { OpeningSystem } from '../objectives/OpeningSystem.js';
import { RoofSystem } from '../objectives/RoofSystem.js';
import { createSession, type PlayerSession, type PlayerTally } from '../players/PlayerSession.js';
import { CallSystem } from '../players/CallSystem.js';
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
  readonly throwing: ThrowSystem;
  readonly combat: CombatSystem;
  readonly calls: CallSystem;
  readonly inventory: InventorySystem;
  readonly crafting: CraftingSystem;
  readonly generator: GeneratorSystem;
  readonly openings: OpeningSystem;
  readonly building: BuildingSystem;
  readonly gathering: GatheringSystem;
  readonly ladders: LadderSystem;
  readonly roofs: RoofSystem;
  readonly locks: LockSystem;
  readonly containers: ContainerSystem;
  readonly vehicles: VehicleSystem;
  readonly director: NightDirector;
  readonly land: LandSystem;
  private readonly interactions: InteractionSystem;
  private readonly ramming: RammingSystem;
  private readonly spawner: SpawnDirector;
  private readonly timeScale: number;
  readonly matchId = randomUUID();

  constructor(options: { timeScale?: number; random?: () => number } = {}) {
    this.timeScale = options.timeScale ?? 1;
    this.world = new World(options.random);
    this.vehicles = new VehicleSystem(this.world);
    this.survival = new SurvivalSystem(this.world, this.vehicles);
    this.players = new PlayerSystem(this.world, this.vehicles, this.survival);
    this.openings = new OpeningSystem(this.world);
    this.locks = new LockSystem(this.world);
    this.containers = new ContainerSystem(this.world, this.locks);
    this.ladders = new LadderSystem(this.world);
    this.roofs = new RoofSystem(this.world, this.ladders);
    this.zombies = new ZombieSystem(this.world, {
      survival: this.survival,
      openings: this.openings,
      vehicles: this.vehicles,
      locks: this.locks,
      ladders: this.ladders,
      roofs: this.roofs,
    });
    this.ramming = new RammingSystem(this.world, this.vehicles, this.zombies);
    this.spawner = new SpawnDirector(this.world, this.zombies, this.locks);
    this.fire = new FireSystem(this.world, this.zombies);
    this.inventory = new InventorySystem(this.world, this.survival, this.locks, this.containers);
    this.throwing = new ThrowSystem(this.world, {
      zombies: this.zombies,
      fire: this.fire,
      openings: this.openings,
      inventory: this.inventory,
    });
    this.gathering = new GatheringSystem(this.world, this.inventory);
    this.building = new BuildingSystem(this.world, this.openings, this.inventory);
    this.combat = new CombatSystem(
      this.world,
      this.zombies,
      this.throwing,
      this.openings,
      this.gathering,
    );
    this.calls = new CallSystem(this.world);
    this.crafting = new CraftingSystem(this.world);
    this.generator = new GeneratorSystem(this.world);
    this.interactions = new InteractionSystem(this.world, {
      survival: this.survival,
      inventory: this.inventory,
      crafting: this.crafting,
      generator: this.generator,
      openings: this.openings,
      building: this.building,
      gathering: this.gathering,
      ladders: this.ladders,
      locks: this.locks,
      containers: this.containers,
      vehicles: this.vehicles,
    });
    this.vehicles.prepare();
    this.land = new LandSystem(this.world, { inventory: this.inventory, spawner: this.spawner });
    this.director = new NightDirector(this.world, {
      players: this.players,
      survival: this.survival,
      zombies: this.zombies,
      fire: this.fire,
      throwing: this.throwing,
      spawner: this.spawner,
      land: this.land,
      generator: this.generator,
      gathering: this.gathering,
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

  /** The same player through a new connection: they go on where they are, and stay the host if they were. */
  replacePlayer(
    previousId: string,
    player: { sessionId: string; uid: string; displayName: string },
  ): PlayerSession {
    const { state, sessions } = this.world;
    const previous = sessions.get(previousId);
    const wasHost = state.hostSessionId === previousId;
    // Also puts them out of a vehicle, so where they stand is known afterwards.
    this.removePlayer(previousId);
    const session = this.addPlayer(player);
    if (wasHost) state.hostSessionId = session.sessionId;
    if (!previous) return session;
    session.state.ready = previous.state.ready;
    if (this.world.isPlaying) this.players.moveTo(session, previous.state);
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
    // Whoever comes back does not know what they were building.
    session.building = null;
    if (!connected) this.players.release(session);
    this.reassignHost();
  }

  setReady(sessionId: string, ready: boolean): void {
    const session = this.world.sessions.get(sessionId);
    if (session && this.world.state.phase === 'lobby') session.state.ready = ready;
  }

  /** Only the host can choose where the match begins, and only before it does. */
  chooseTown(sessionId: string, town: StartTownId): void {
    const { state, sessions } = this.world;
    if (state.phase !== 'lobby' || sessionId !== state.hostSessionId || town === state.town) return;
    state.town = town;
    this.vehicles.prepare();
    for (const session of sessions.values()) this.players.spawn(session);
  }

  /** Only the host can start, once every other connected player is ready. */
  start(sessionId: string, startNight: number): void {
    const { state, sessions } = this.world;
    if (state.phase !== 'lobby' || sessionId !== state.hostSessionId) return;
    for (const [id, { state: player }] of sessions) {
      if (id !== sessionId && player.connected && !player.ready) return;
    }
    for (const session of sessions.values()) this.players.spawn(session);
    this.locks.draw();
    this.openings.scatter();
    this.director.start(startNight);
  }

  /** Only at the door that the code is for. */
  enterPin(session: PlayerSession, code: string): void {
    const { state, sessionId, target } = session;
    if (!this.world.isPlaying || state.status !== 'alive') return;
    const interaction = findInteraction(this.world.state, state, sessionId, target);
    if (interaction?.type === 'keypad') this.locks.enter(session, interaction.id, code);
  }

  /** The reload button: a driver pours in fuel instead. */
  reload(session: PlayerSession): void {
    if (isDriver(session.state)) this.vehicles.pour(session);
    else this.combat.reload(session);
  }

  /** Advances the game by one fixed tick. */
  step(): void {
    const { world } = this;
    // Nobody could act, so the match waits for the first one to return.
    if (!this.isAttended) return;
    world.now += TICK_MS;
    this.players.update();
    if (!world.isPlaying) {
      world.noises.length = 0;
      return;
    }

    world.travel.update(world.now, world.sessions);
    this.ramming.update();
    this.combat.update();
    this.throwing.update(TICK_SECONDS);
    this.fire.update();
    this.calls.update();
    this.interactions.update(TICK_SECONDS);
    this.building.update();
    this.zombies.update(TICK_SECONDS);
    this.survival.update(TICK_SECONDS);
    this.vehicles.update(TICK_SECONDS);
    this.generator.update(TICK_SECONDS * this.timeScale);
    this.land.update(TICK_SECONDS);
    this.spawner.update(TICK_SECONDS * this.timeScale);
    this.director.update(TICK_SECONDS * this.timeScale);
  }

  /** Whether anyone is connected. */
  get isAttended(): boolean {
    return [...this.world.sessions.values()].some(({ state }) => state.connected);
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
