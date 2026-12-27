import {
  CloseCode,
  matchMaker,
  Room,
  ServerError,
  validate,
  type AuthContext,
  type Client,
  type Deferred,
} from '@colyseus/core';
import {
  attackSchema,
  authenticateSchema,
  blockSchema,
  buildSchema,
  chooseTownSchema,
  ClientMessage,
  craftSchema,
  dropSlotSchema,
  enterPinSchema,
  inputSchema,
  JoinErrorCode,
  joinOptionsSchema,
  MAX_PLAYERS_PER_ROOM,
  moveSlotSchema,
  REAUTHENTICATE_SECONDS,
  RECONNECT_SECONDS,
  ALONE_RECONNECT_SECONDS,
  RESULTS_SECONDS,
  readyThrowSchema,
  reportSchema,
  hornSchema,
  voiceLevelSchema,
  ServerMessage,
  setReadySchema,
  storeSlotSchema,
  takeItemSchema,
  takeOffSchema,
  TICK_MS,
  TICK_RATE,
  shareVoice,
  useSlotSchema,
  voiceSchema,
  voiceSignalSchema,
  type AttackPayload,
  type BlockPayload,
  type BuildPayload,
  type ItemKind,
  type MatchResult,
  type MoveSlotPayload,
  type PlayerInput,
  type RecipeId,
  type RemovablePlace,
  type ReportPayload,
  type ServerMessagePayloads,
  type SurvivalState,
  type VoiceLevel,
  type VoiceSignal,
  type VoiceSignalPayload,
  type VoiceSwitches,
  type StartTownId,
} from '@brownout/shared';
import { InvalidMatchResultError } from '../database/MatchRepository.js';
import {
  authenticate,
  type AuthenticatedPlayer,
  type AuthenticationServices,
} from '../networking/authenticate.js';
import { withRetry } from '../networking/retry.js';
import { createRoomCode } from '../networking/roomCode.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import { Safety, type BlockChange, type Report } from '../players/Safety.js';
import { Simulation } from './Simulation.js';

export interface RoomServices extends AuthenticationServices {
  readonly saveMatch: (result: MatchResult) => Promise<void>;
  readonly saveReport: (report: Report) => Promise<void>;
  readonly saveBlock: (change: BlockChange) => Promise<void>;
  readonly timeScale: number;
}

const REPLACED = 'You went on playing somewhere else.';

type SlotPayload = { slot: number };
type SurvivalClient = Client<{ auth: AuthenticatedPlayer; messages: ServerMessagePayloads }>;

/** Connects Colyseus clients to a Simulation. Game rules belong in the simulation's systems. */
export class SurvivalRoom extends Room<{ state: SurvivalState; client: SurvivalClient }> {
  /** Set once at startup. Colyseus creates rooms itself, so they cannot take constructor args. */
  static services: RoomServices;

  static override onAuth(
    token: string | undefined,
    options: unknown,
    _context: AuthContext,
  ): Promise<AuthenticatedPlayer> {
    return authenticate(token, options, SurvivalRoom.services);
  }

  override maxClients = MAX_PLAYERS_PER_ROOM;
  override patchRate = TICK_MS;
  /** 20 inputs a second, plus actions, plus room for bursts after a network hiccup. */
  override maxMessagesPerSecond = 60;

  private readonly simulation = new Simulation({ timeScale: SurvivalRoom.services.timeScale });
  private readonly reconnections = new Map<string, Deferred<Client>>();
  /** Clients that took a held place back but have not yet proved it is theirs. */
  private readonly unverified = new Map<string, SurvivalClient>();
  private safety = new Safety(this.simulation.matchId, '');
  private startNight = 1;
  /** Joined with a code only, whoever is in it. */
  private isPrivateRoom = false;
  private saving: Promise<void> | null = null;
  private savingBlocks: Promise<void> = Promise.resolve();
  private stopping = false;

  // Payloads are checked before a handler runs; a client that sends anything else is disconnected.
  override messages = {
    [ClientMessage.Authenticate]: validate(
      authenticateSchema,
      (client: SurvivalClient, { idToken }: { idToken: string }) =>
        this.verifyReturn(client, idToken),
    ),
    [ClientMessage.Input]: validate(inputSchema, (client: Client, input: PlayerInput) => {
      this.withSession(client, (session) => this.simulation.players.queueInput(session, input));
    }),
    [ClientMessage.Attack]: validate(attackSchema, (client: Client, aim: AttackPayload) => {
      this.withSession(client, (session) => this.simulation.combat.attack(session, aim));
    }),
    [ClientMessage.UseSlot]: validate(useSlotSchema, (client: Client, { slot }: SlotPayload) => {
      this.withSession(client, (session) => this.simulation.inventory.use(session, slot));
    }),
    [ClientMessage.MoveSlot]: validate(
      moveSlotSchema,
      (client: Client, { from, to }: MoveSlotPayload) => {
        this.withSession(client, (session) => this.simulation.inventory.move(session, from, to));
      },
    ),
    [ClientMessage.DropSlot]: validate(dropSlotSchema, (client: Client, { slot }: SlotPayload) => {
      this.withSession(client, (session) => this.simulation.inventory.drop(session, slot));
    }),
    [ClientMessage.ReadyThrow]: validate(
      readyThrowSchema,
      (client: Client, { slot }: { slot: number | null }) => {
        this.withSession(client, (session) => this.simulation.throwing.ready(session, slot));
      },
    ),
    [ClientMessage.StoreSlot]: validate(
      storeSlotSchema,
      (client: Client, { slot }: SlotPayload) => {
        this.withSession(client, (session) => this.simulation.inventory.store(session, slot));
      },
    ),
    [ClientMessage.TakeItem]: validate(
      takeItemSchema,
      (client: Client, { item }: { item: ItemKind }) => {
        this.withSession(client, (session) => this.simulation.inventory.take(session, item));
      },
    ),
    [ClientMessage.TakeAll]: (client: Client) => {
      this.withSession(client, (session) => this.simulation.inventory.takeAll(session));
    },
    [ClientMessage.EnterPin]: validate(
      enterPinSchema,
      (client: Client, { code }: { code: string }) => {
        this.withSession(client, (session) => this.simulation.enterPin(session, code));
      },
    ),
    [ClientMessage.TakeOff]: validate(
      takeOffSchema,
      (client: Client, { place }: { place: RemovablePlace }) => {
        this.withSession(client, (session) => this.simulation.inventory.takeOff(session, place));
      },
    ),
    [ClientMessage.Craft]: validate(
      craftSchema,
      (client: Client, { recipe }: { recipe: RecipeId }) => {
        this.withSession(client, (session) => this.simulation.crafting.start(session, recipe));
      },
    ),
    [ClientMessage.Build]: validate(buildSchema, (client: Client, { what, turn }: BuildPayload) => {
      this.withSession(client, (session) => this.simulation.building.choose(session, what, turn));
    }),
    [ClientMessage.Reload]: (client: Client) => {
      this.withSession(client, (session) => this.simulation.reload(session));
    },
    [ClientMessage.ToggleFlashlight]: (client: Client) => {
      this.withSession(client, (session) => this.simulation.survival.toggleFlashlight(session));
    },
    [ClientMessage.SetReady]: validate(
      setReadySchema,
      (client: Client, { ready }: { ready: boolean }) => {
        this.withSession(client, ({ sessionId }) => this.simulation.setReady(sessionId, ready));
      },
    ),
    [ClientMessage.ChooseTown]: validate(
      chooseTownSchema,
      (client: Client, { town }: { town: StartTownId }) => {
        this.withSession(client, ({ sessionId }) => this.simulation.chooseTown(sessionId, town));
      },
    ),
    [ClientMessage.Shout]: (client: Client) => {
      this.withSession(client, (session) => this.simulation.calls.shout(session));
    },
    [ClientMessage.Horn]: validate(hornSchema, (client: Client, { on }: { on: boolean }) => {
      this.withSession(client, (session) => this.simulation.calls.honk(session, on));
    }),
    [ClientMessage.VoiceLevel]: validate(
      voiceLevelSchema,
      (client: Client, { level }: { level: VoiceLevel }) => {
        this.withSession(client, (session) => this.simulation.calls.speak(session, level));
      },
    ),
    [ClientMessage.Voice]: validate(voiceSchema, (client: Client, switches: VoiceSwitches) => {
      this.withSession(client, ({ state }) => {
        state.microphone = switches.microphone;
        state.speaker = switches.speaker;
      });
    }),
    [ClientMessage.VoiceSignal]: validate(
      voiceSignalSchema,
      (client: Client, { to, signal }: VoiceSignalPayload) => {
        this.withSession(client, (session) => this.passOn(session, to, signal));
      },
    ),
    [ClientMessage.Report]: validate(
      reportSchema,
      (client: SurvivalClient, { sessionId, reason }: ReportPayload) => {
        if (this.unverified.has(client.sessionId)) return;
        const report = this.safety.report(client.sessionId, sessionId, reason);
        if (report) void this.saveReport(client, sessionId, report);
      },
    ),
    [ClientMessage.Block]: validate(
      blockSchema,
      (client: SurvivalClient, { sessionId, on }: BlockPayload) => {
        if (this.unverified.has(client.sessionId)) return;
        const change = this.safety.block(client.sessionId, sessionId, on);
        if (!change) return;
        this.tellLimits();
        // One after the other, or switching back and forth could be saved the wrong way round.
        this.savingBlocks = this.savingBlocks.then(() => this.saveBlock(change));
      },
    ),
    [ClientMessage.StartMatch]: (client: Client) => {
      this.withSession(client, ({ sessionId }) =>
        this.simulation.start(sessionId, this.startNight),
      );
    },
  };

  override async onCreate(options: unknown): Promise<void> {
    const { startNight, isPrivate } = joinOptionsSchema.parse(options);
    this.startNight = startNight;
    this.state = this.simulation.world.state;
    this.state.night = startNight;
    this.roomId = await createRoomCode(async (code) => {
      const rooms = await matchMaker.query({ roomId: code });
      return rooms.length > 0;
    });
    this.safety = new Safety(this.simulation.matchId, this.roomId);
    this.isPrivateRoom = isPrivate;
    if (isPrivate) await this.setPrivate(true);
    this.setFixedTimestep(() => this.tick(), TICK_RATE);
  }

  /**
   * Colyseus asks this about every new connection. One that brings the token of a place whose old
   * connection still seems open replaces that one at once. Phones cut off a game in the background
   * without a word, and the player would otherwise wait until somebody notices.
   */
  override hasReservedSeat(sessionId: string, reconnectionToken?: string): boolean {
    const isExpected = super.hasReservedSeat(sessionId, reconnectionToken);
    if (isExpected && reconnectionToken) this.checkReconnectionToken(reconnectionToken);
    return isExpected;
  }

  /** Colyseus closes the old connection here, if there is one, and holds its place for the new one. */
  override checkReconnectionToken(reconnectionToken: string): string {
    this.clients
      .find((client) => client.reconnectionToken === reconnectionToken)
      ?.error(JoinErrorCode.AlreadyInRoom, REPLACED);
    return super.checkReconnectionToken(reconnectionToken);
  }

  override onJoin(client: SurvivalClient): void {
    const player = client.auth;
    if (!player) throw new ServerError(JoinErrorCode.Unauthenticated, 'Sign in to play.');
    const existing = [...this.simulation.world.sessions.values()].find(
      (session) => session.uid === player.uid,
    );
    const { sessionId } = client;
    const { uid, displayName, blocked } = player;
    if (existing) {
      // The newest connection counts. The old one is often dead without the server knowing yet, as
      // when a phone closed the game, and refusing would lock its owner out of their own match.
      this.simulation.replacePlayer(existing.sessionId, { sessionId, uid, displayName });
      this.reconnections.get(existing.sessionId)?.reject(new Error('Replaced by a new connection'));
      const old = this.clients.getById(existing.sessionId);
      if (old) this.end(old, JoinErrorCode.AlreadyInRoom, REPLACED);
    } else {
      this.simulation.addPlayer({ sessionId, uid, displayName });
    }
    this.safety.join({ sessionId, uid, displayName, blocked });
    this.tellLimits();
    this.showToStrangers(true);
  }

  override onDrop(client: SurvivalClient, code?: number): void {
    console.log(`[room ${this.roomId}] A connection dropped (${code})`);
    this.unverified.delete(client.sessionId);
    if (this.state.phase === 'ended') return;
    // Someone who failed to prove their identity has no place left to hold.
    if (!this.simulation.world.sessions.has(client.sessionId)) return;
    this.simulation.setConnected(client.sessionId, false);
    const { isAttended } = this.simulation;
    if (!isAttended) this.showToStrangers(false);
    const reconnection = this.allowReconnection(
      client,
      isAttended ? RECONNECT_SECONDS : ALONE_RECONNECT_SECONDS,
    );
    this.reconnections.set(client.sessionId, reconnection);
    // Colyseus calls onLeave when this expires; the rejection itself needs no handling.
    reconnection.catch(() => undefined);
  }

  /**
   * A reconnection token only says which place is meant. The player stays out of the match until
   * their Firebase ID token shows that it belongs to them.
   */
  override onReconnect(client: SurvivalClient): void {
    this.reconnections.delete(client.sessionId);
    this.unverified.set(client.sessionId, client);
    this.clock.setTimeout(() => {
      if (this.isUnverified(client)) this.refuseReturn(client);
    }, REAUTHENTICATE_SECONDS * 1000);
  }

  override onLeave(client: SurvivalClient): void {
    this.reconnections.delete(client.sessionId);
    this.unverified.delete(client.sessionId);
    this.simulation.removePlayer(client.sessionId);
  }

  /**
   * A stopping server disconnects players one by one. The match freezes first, or it could end in
   * defeat because the last player to go was down.
   */
  override onBeforeShutdown(): void {
    this.stopping = true;
    super.onBeforeShutdown();
  }

  override async onDispose(): Promise<void> {
    // Covers matches everyone walked out of, and server shutdowns.
    await Promise.all([this.saveResult(), this.savingBlocks]);
  }

  private tick(): void {
    if (this.stopping) return;
    this.simulation.step();
    for (const event of this.simulation.drainEvents()) {
      if (event.to === undefined) this.broadcast(event.type, event.payload);
      else this.clients.getById(event.to)?.send(event.type, event.payload);
    }
    if (this.state.phase === 'ended' && !this.saving) this.finish();
  }

  private finish(): void {
    void this.lock();
    const result = this.simulation.buildResult();
    if (result) {
      this.broadcast(ServerMessage.MatchEnded, {
        ...result,
        players: result.players.map(({ uid: _uid, ...player }) => player),
      });
    }
    void this.saveResult();
    this.clock.setTimeout(() => void this.disconnect(), RESULTS_SECONDS * 1000);
  }

  /** Saves at most once. Later calls wait for the save already in progress. */
  private saveResult(): Promise<void> {
    this.saving ??= this.persist();
    return this.saving;
  }

  private async persist(): Promise<void> {
    const result = this.simulation.buildResult();
    if (!result) return;
    const startedAt = performance.now();
    try {
      await withRetry(() => SurvivalRoom.services.saveMatch(result), {
        attempts: 4,
        baseDelayMs: 500,
        isFatal: (error) => error instanceof InvalidMatchResultError,
        onRetry: (error, attempt) =>
          console.warn(`[room ${this.roomId}] Save attempt ${attempt} failed, retrying:`, error),
      });
      const elapsed = Math.round(performance.now() - startedAt);
      console.log(`[room ${this.roomId}] Match ${result.matchId} saved in ${elapsed} ms`);
    } catch (error) {
      console.error(`[room ${this.roomId}] Match ${result.matchId} was not saved:`, error);
    }
  }

  private async verifyReturn(client: SurvivalClient, idToken: string): Promise<void> {
    if (!this.isUnverified(client)) return;
    let player: { uid: string } | null;
    try {
      player = await SurvivalRoom.services.verifyPlayer(idToken);
    } catch (error) {
      // Firebase is unreachable, which is not the player's fault. They keep the place and try again.
      console.error(`[room ${this.roomId}] Could not verify a returning player:`, error);
      if (this.isUnverified(client)) {
        this.end(client, CloseCode.MAY_TRY_RECONNECT, 'Your login could not be checked.');
      }
      return;
    }
    if (!this.isUnverified(client)) return;
    const session = this.simulation.world.sessions.get(client.sessionId);
    if (!player || player.uid !== session?.uid) {
      this.refuseReturn(client);
      return;
    }
    this.unverified.delete(client.sessionId);
    this.simulation.setConnected(client.sessionId, true);
    this.showToStrangers(true);
    // Their page may be a new one, which knows nothing yet.
    this.tellLimits();
  }

  /** Quick play leads nobody into a match whose players are all away. The code works all the same. */
  private showToStrangers(shown: boolean): void {
    if (!this.isPrivateRoom) void this.setPrivate(!shown);
  }

  /** The same session can drop and return again while a check is still running. */
  private isUnverified(client: SurvivalClient): boolean {
    return this.unverified.get(client.sessionId) === client;
  }

  /** Frees the place. Its owner can still join with the room code and continue as they were. */
  private refuseReturn(client: SurvivalClient): void {
    this.simulation.removePlayer(client.sessionId);
    this.end(client, JoinErrorCode.Unauthenticated, 'Sign in to play.');
  }

  /**
   * Ends a connection. The host's proxy does not pass on that the server closed it, so the page gets
   * the code in a message first and closes its side itself (`obeyEnding` in the client).
   */
  private end(client: SurvivalClient, code: number, reason: string): void {
    client.error(code, reason);
    client.leave(code);
  }

  /**
   * Signals contain network addresses, so they only go to the one they are meant for, and only while both
   * have voice chat on and neither has blocked the other.
   */
  private passOn(from: PlayerSession, to: string, signal: VoiceSignal): void {
    const target = this.simulation.world.sessions.get(to);
    if (!target?.state.connected || to === from.sessionId) return;
    if (!shareVoice(from.state, target.state)) return;
    if (!this.safety.mayTalk(from.sessionId, to)) return;
    const payload = { from: from.sessionId, signal };
    this.clients.getById(to)?.send(ServerMessage.VoiceSignal, payload);
  }

  /** Everybody hears only about themselves. Whom others have blocked is nobody's business. */
  private tellLimits(): void {
    for (const client of this.clients) {
      if (this.unverified.has(client.sessionId)) continue;
      client.send(ServerMessage.VoiceLimits, this.safety.limitsOf(client.sessionId));
    }
  }

  private async saveReport(
    client: SurvivalClient,
    sessionId: string,
    report: Report,
  ): Promise<void> {
    let saved = true;
    try {
      await SurvivalRoom.services.saveReport(report);
      this.safety.reported(report.reporterUid, report.reportedUid);
    } catch (error) {
      saved = false;
      console.error(`[room ${this.roomId}] A report was not saved:`, error);
    }
    client.send(ServerMessage.Reported, { sessionId, saved });
  }

  /** In this room it holds at once, whether or not it can be saved for the next. */
  private async saveBlock(change: BlockChange): Promise<void> {
    try {
      await withRetry(() => SurvivalRoom.services.saveBlock(change), {
        attempts: 3,
        baseDelayMs: 500,
        isFatal: () => false,
        onRetry: () => undefined,
      });
    } catch (error) {
      console.error(`[room ${this.roomId}] A block was not saved:`, error);
    }
  }

  private withSession(client: Client, action: (session: PlayerSession) => void): void {
    if (this.unverified.has(client.sessionId)) return;
    const session = this.simulation.world.sessions.get(client.sessionId);
    if (session) action(session);
  }
}
