import {
  atTable,
  climbableAhead,
  ClientMessage,
  FALL,
  findInteraction,
  fitsBackpack,
  heldWeapon,
  isBackpack,
  isDriver,
  ITEMS,
  OPENING_REACH,
  PLAYER_EYE_HEIGHT,
  refuelProblem,
  ServerMessage,
  SHOUT_DISTANCE,
  slotToThrow,
  surroundings,
  THROW,
  thrownSound,
  WEAPONS,
  type Interaction,
  type PlayerState,
  type ServerMessagePayloads,
  type SurvivalState,
  type Target,
  type Vec3,
} from '@brownout/shared';
import { MatchAudio } from '../audio/MatchAudio';
import { LANDING_SOUNDS, SoundBoard, weaponSound, type SoundName } from '../audio/SoundBoard';
import { Controls, isTouchDevice, type ControlAction } from '../controls/Controls';
import { DesktopControls } from '../controls/DesktopControls';
import { Errand } from '../controls/Errand';
import { TouchControls } from '../controls/TouchControls';
import { listenForVoiceKeys } from '../controls/VoiceKeys';
import { ammoOf, healingSlot, nextWeaponSlot, slotWith } from '../inventory/weapons';
import { mayTalk, shownName } from '../multiplayer/blocking';
import { ConnectionMonitor } from '../multiplayer/ConnectionMonitor';
import {
  describeLeave,
  dropConnection,
  followState,
  type SurvivalRoomConnection,
} from '../multiplayer/NetworkClient';
import { FallWatch } from '../player/FallWatch';
import { LocalPlayer } from '../player/LocalPlayer';
import { Spectator } from '../player/Spectator';
import { Viewpoint } from '../player/Viewpoint';
import { TownScene, type CameraView } from '../scenes/TownScene';
import { Building, type Task } from '../survival/Building';
import { WaterWatch } from '../survival/WaterWatch';
import { ClimbHint } from '../survival/ClimbHint';
import { pointedAt } from '../survival/pointing';
import {
  canRefuel,
  canTakeWheel,
  interactionPrompt,
  REFUEL_PROBLEMS,
  type Prompt,
} from '../survival/prompts';
import { clueText } from '../survival/locks';
import { describeMade } from '../survival/recipes';
import { BuildPanel } from '../ui/BuildPanel';
import { CraftingPanel } from '../ui/CraftingPanel';
import { el } from '../ui/dom';
import { enterFullscreen, leaveFullscreen } from '../ui/fullscreen';
import { GuidePanel } from '../ui/GuidePanel';
import { Hud } from '../ui/Hud';
import { BACKPACK_TOO_SMALL, InventoryPanel } from '../ui/InventoryPanel';
import { MapPanel } from '../ui/IslandMap';
import { KeypadPanel } from '../ui/KeypadPanel';
import { LobbyPanel } from '../ui/LobbyPanel';
import { PauseMenu } from '../ui/PauseMenu';
import { PlayerList } from '../ui/PlayerList';
import { QuickBar } from '../ui/QuickBar';
import type { MatchSummary } from '../ui/ResultsScreen';
import { VoiceBar } from '../ui/VoiceBar';
import { headlightsFor } from '../vehicles/headlights';
import { VehiclePoses } from '../vehicles/VehiclePoses';
import { VoiceChat } from '../voice/VoiceChat';
import { loadSettings, saveSettings, type Settings } from './settings';

export interface MatchEnding {
  readonly summary?: MatchSummary;
  readonly notice?: string;
  /** The connection ended without the player's doing, so they would like to go back. */
  readonly lost?: boolean;
}

const DOWNED_EYE_HEIGHT = 0.5;
/** A fall this deep shakes the view as much as can be, in metres. */
const HARD_LANDING = 5;
const CONNECTION_CHECK_MS = 500;
/** Pause before trying again when no ID token can be had. */
const TOKEN_RETRY_MS = 1500;
/** Browsers may report the Esc that released the mouse as a key press as well. */
const ESCAPE_REPEAT_MS = 300;

/** With one of the dead this near, a click is always an attack. In metres. */
const FIGHT = 5;
/** How quickly the view turns to a container that was tapped, per second. */
const TURN_SPEED = 14;

const NOTHING_TO_BUILD = 'nothing';

/** Marks the extra step in the browser's history that catches the back button. */
const MATCH_ENTRY = { match: true };

export interface SessionCallbacks {
  /** A current Firebase ID token, to prove who is reconnecting. */
  getIdToken: () => Promise<string>;
  /** The room can be rejoined with a new token, which changes with every reconnection. */
  seatChanged: () => void;
  /** Something to tell the player about the connection, or null when all is well. */
  warn: (warning: string | null) => void;
  logout: () => void;
  ended: (ending: MatchEnding) => void;
}

/** One visit to a room: connects the network, controls, 3D scene, sound and HUD. */
export class GameSession {
  private readonly controls: Controls;
  private readonly canvas: HTMLCanvasElement;
  private readonly connection: ConnectionMonitor;
  private device: DesktopControls | TouchControls;
  private readonly scene: TownScene;
  private readonly sounds = new SoundBoard();
  private readonly audio = new MatchAudio(this.sounds);
  private readonly spectator = new Spectator();
  private readonly vehicles = new VehiclePoses();
  private readonly viewpoint: Viewpoint;
  private readonly hud: Hud;
  private readonly quickBar: QuickBar;
  private readonly lobby: LobbyPanel;
  private readonly inventory: InventoryPanel;
  private readonly crafting: CraftingPanel;
  private readonly buildList: BuildPanel;
  private readonly map: MapPanel;
  private readonly keypad: KeypadPanel;
  private readonly guide: GuidePanel;
  private guideOffered = false;
  private readonly settings = loadSettings();
  private readonly menu: PauseMenu;
  private readonly people: PlayerList;
  private readonly voice: VoiceChat;
  private readonly voiceBar: VoiceBar;
  private readonly listeners = new AbortController();
  private player: LocalPlayer | null = null;
  /** Whether the socket is open. The server decides when the player is back in the match. */
  private connected = true;
  private leaving = false;
  private disposed = false;
  private connectionTimer = 0;
  private menuOpenedAt = 0;
  private showPerformance = false;
  private attackCooldown = 0;
  /** Whether the server knows that the player holds the horn. */
  private honking = false;
  /** Holds the interact button after a tap. */
  private readonly errand: Errand;
  /** What the last press was meant for, if it was a tap. The panel it opened is about that. */
  private meant: Target | undefined;
  /** Where the view turns to by itself. */
  private turnTo: number | null = null;
  /** The mouse button that is held used something, so it does not attack as well. */
  private clicked = false;
  /** The container that the player is opening. */
  private searching: string | null = null;
  /** Keys and codes the player has heard of. Null until the first look. */
  private clues: Set<string> | null = null;
  private eyeHeight = PLAYER_EYE_HEIGHT;
  private readonly building = new Building();
  /** What the server knows about it. It forgets when the connection is lost. */
  private toldBuilding = NOTHING_TO_BUILD;
  private readonly climbHint = new ClimbHint();
  private readonly water = new WaterWatch();
  private readonly falls = new FallWatch();

  constructor(
    private readonly container: HTMLElement,
    private readonly room: SurvivalRoomConnection,
    private readonly callbacks: SessionCallbacks,
  ) {
    const touch = isTouchDevice();
    this.canvas = el('canvas', { attributes: { 'aria-label': 'Game view', tabindex: '0' } });
    container.append(this.canvas);
    this.scene = new TownScene(this.canvas, room.sessionId, touch);
    this.controls = new Controls((action) => this.handleAction(action));
    this.errand = new Errand(this.controls);
    this.viewpoint = new Viewpoint(this.controls);
    this.device = this.createDevice(touch);
    this.hud = new Hud(container, this.scene.icons, room.sessionId, touch);

    const leave = (): void => this.leave();
    this.lobby = new LobbyPanel(room.sessionId, room.roomId, {
      setReady: (ready) => {
        room.send(ClientMessage.SetReady, { ready });
        if (ready) this.prepareScreen();
      },
      chooseTown: (town) => room.send(ClientMessage.ChooseTown, { town }),
      startMatch: () => {
        room.send(ClientMessage.StartMatch);
        this.prepareScreen();
      },
      openMenu: () => this.openMenu(),
      openGuide: () => this.openGuide(),
      leave,
    });
    this.quickBar = new QuickBar(this.scene.icons, (slot) => {
      this.handleAction({ type: 'useSlot', slot });
    });
    this.inventory = new InventoryPanel(this.scene.icons, {
      use: (slot) => this.handleAction({ type: 'useSlot', slot }),
      move: (from, to) => room.send(ClientMessage.MoveSlot, { from, to }),
      drop: (slot) => room.send(ClientMessage.DropSlot, { slot }),
      throw: (slot) => {
        room.send(ClientMessage.ReadyThrow, { slot });
        this.closePanel();
      },
      store: (slot) => room.send(ClientMessage.StoreSlot, { slot }),
      take: (item) => room.send(ClientMessage.TakeItem, { item }),
      takeAll: () => room.send(ClientMessage.TakeAll),
      takeOff: (place) => room.send(ClientMessage.TakeOff, { place }),
      build: () => {
        this.inventory.close();
        this.handleAction({ type: 'build' });
      },
      close: () => this.closePanel(),
    });
    this.crafting = new CraftingPanel(this.scene.icons, {
      make: (recipe) => room.send(ClientMessage.Craft, { recipe }),
      close: () => this.closePanel(),
    });
    this.buildList = new BuildPanel(this.scene.icons, {
      choose: (task) => {
        this.startBuilding(task);
        this.closePanel();
      },
      close: () => this.closePanel(),
    });
    this.map = new MapPanel(() => this.closePanel());
    this.keypad = new KeypadPanel({
      press: () => this.sounds.play('key'),
      enter: (code) => room.send(ClientMessage.EnterPin, { code }),
      close: () => this.closePanel(),
    });
    this.guide = new GuidePanel(this.scene.icons, () => this.closePanel());
    const voice = new VoiceChat({
      sessionId: room.sessionId,
      players: () => room.state.players ?? new Map(),
      isOnline: () => this.connected,
      mayTalk,
      announce: (switches) => room.send(ClientMessage.Voice, switches),
      signal: (to, signal) => room.send(ClientMessage.VoiceSignal, { to, signal }),
      tellLevel: (level) => room.send(ClientMessage.VoiceLevel, { level }),
    });
    this.voice = voice;
    this.voiceBar = new VoiceBar({
      toggleMicrophone: () => voice.toggleMicrophone(),
      toggleSpeaker: () => voice.toggleSpeaker(),
      answer: (agreed) => voice.answerQuestion(agreed),
      retry: () => voice.retry(),
    });
    this.people = new PlayerList({
      report: (sessionId, reason) => room.send(ClientMessage.Report, { sessionId, reason }),
      block: (sessionId, on) => room.send(ClientMessage.Block, { sessionId, on }),
    });
    const { settings } = this;
    this.menu = new PauseMenu({
      settings,
      roomCode: room.roomId,
      voice: this.voiceBar.root,
      players: this.people.root,
      attracts: voice.attracts,
      setAttracts: (attracts) => voice.setAttracts(attracts),
      changeSettings: (changed) => {
        this.applySettings(changed);
        saveSettings(changed);
      },
      openGuide: () => this.openGuide(),
      resume: () => this.resume(),
      leave,
      logout: callbacks.logout,
    });
    this.connection = new ConnectionMonitor({
      ping: (answered) => room.ping(answered),
      close: () => dropConnection(room),
    });
    container.append(
      this.quickBar.root,
      this.lobby.root,
      this.inventory.root,
      this.crafting.root,
      this.buildList.root,
      this.map.root,
      this.keypad.root,
      this.guide.root,
      this.menu.root,
      this.voiceBar.overlay,
    );
    this.applySettings(settings);
    this.describeDevice(touch);

    const unlock = (): void => {
      this.sounds.unlock();
      voice.touched();
    };
    const { signal } = this.listeners;
    // For a finger, browsers only allow sound once it is lifted.
    for (const event of ['pointerdown', 'pointerup', 'keydown'] as const) {
      document.addEventListener(event, unlock, { signal });
    }
    listenForVoiceKeys(voice, signal);
    // Whoever has both a touchscreen and a mouse gets the controls for the one they are using.
    document.addEventListener('pointerdown', (event) => this.followPointer(event), {
      signal,
      capture: true,
    });
    document.addEventListener('keydown', (event) => this.onEscape(event), {
      signal,
      capture: true,
    });
    // The back button on Android opens the menu instead of leaving the match by accident.
    if (!isMatchEntry(history.state)) history.pushState(MATCH_ENTRY, '');
    window.addEventListener('popstate', () => this.onBack(), { signal });
    const hurry = (): void => {
      if (document.visibilityState !== 'visible' || !this.connection.hurry()) return;
      // The SDK waits longer after every failure, but those say nothing about now.
      room.reconnection.retryCount = 0;
    };
    document.addEventListener('visibilitychange', hurry, { signal });
    window.addEventListener('online', hurry, { signal });
  }

  start(): void {
    const { room } = this;
    followState(room, (state) => {
      this.connection.heard();
      const server = state.players.get(room.sessionId);
      if (!server) return;
      if (!this.player) {
        this.controls.face(server.yaw, server.pitch);
        this.player = new LocalPlayer(server, this.controls, (input) => {
          if (this.connected) room.send(ClientMessage.Input, input);
        });
      }
      this.player.reconcile(state, server);
    });
    room.onDrop(() => {
      this.connected = false;
      this.connection.dropped();
    });
    room.onReconnect(() => {
      this.connected = true;
      this.connection.restored();
      // The SDK stores the new reconnection token right after this event, not before it.
      queueMicrotask(() => {
        if (this.disposed) return;
        this.callbacks.seatChanged();
        void this.authenticate();
      });
    });
    room.onLeave((code) => {
      this.finish(this.leaving ? {} : describeLeave(code, room.roomId));
    });

    this.on(ServerMessage.AttackPerformed, ({ sessionId, weapon, hit, wood }) => {
      if (sessionId === room.sessionId) {
        if (wood) {
          this.scene.showChop();
          this.sounds.play('chop');
        }
        if (hit) {
          this.hud.markHit(false);
          this.scene.showHit();
          this.sounds.play('hit');
        }
        return;
      }
      this.scene.teammates.playAttack(sessionId);
      const shooter = room.state.players.get(sessionId);
      if (shooter) this.sounds.play(wood ? 'chop' : weaponSound(weapon), shooter);
    });
    this.on(ServerMessage.ItemThrown, ({ sessionId, kind, x, y, z, yaw, pitch }) => {
      this.scene.showThrow(kind, { x, y, z }, yaw, pitch);
      // A molotov cocktail is a weapon, which comes with its own message.
      if (sessionId === room.sessionId || kind === 'molotov') return;
      this.scene.teammates.playAttack(sessionId);
      this.sounds.play('bolo', { x, z });
    });
    this.on(ServerMessage.ItemLanded, ({ kind, x, y, z }) => {
      this.scene.showLanding(kind, { x, y, z });
      this.sounds.play(LANDING_SOUNDS[thrownSound(kind)], { x, z });
    });
    this.on(ServerMessage.Called, ({ sessionId, x, z }) => {
      if (sessionId === room.sessionId) {
        this.sounds.play('shout');
        return;
      }
      const { players } = room.state;
      const [caller, me] = [players.get(sessionId), players.get(room.sessionId)];
      if (!caller || !me || Math.hypot(me.x - x, me.z - z) > SHOUT_DISTANCE) return;
      this.sounds.play('shout', { x, z });
      this.hud.showToast(`${shownName(sessionId, caller)} shouts`);
      this.map.showCall(sessionId);
    });
    this.on(ServerMessage.ZombieDied, ({ zombieId, kind, killerSessionId }) => {
      this.scene.showDeath(zombieId, kind);
      if (killerSessionId === room.sessionId) this.hud.markHit(true);
    });
    this.on(ServerMessage.PlayerHurt, () => {
      this.hud.flashHurt();
      this.sounds.play('hurt');
    });
    this.on(ServerMessage.ItemPickedUp, ({ kind, quantity }) => {
      this.hud.showToast(ITEMS[kind].name + (quantity > 1 ? ` x${quantity}` : ''), 2200, kind);
      this.sounds.play('pickup');
    });
    this.on(ServerMessage.ItemMade, (made) => {
      this.hud.showToast(describeMade(made), made.stored > 0 ? 4000 : undefined, made.kind);
      this.sounds.play('pickup');
    });
    this.on(ServerMessage.PinRefused, (refusal) => {
      this.keypad.refuse(refusal);
      this.sounds.play('refused');
    });
    this.on(ServerMessage.AlarmRaised, (at) => {
      this.sounds.play('alarm', at);
      this.hud.showToast('An alarm! The dead hear it.', 4000);
    });
    this.on(ServerMessage.VoiceSignal, ({ from, signal }) => this.voice.receive(from, signal));
    this.on(ServerMessage.Reported, (answer) => this.people.answer(answer));
    this.on(ServerMessage.MatchEnded, (summary) => {
      this.leaving = true;
      void room.leave();
      this.finish({ summary: { ...summary, players: this.people.hide(summary.players) } });
    });

    // A timer and not the render loop, which stops while the page is hidden.
    this.connectionTimer = window.setInterval(() => this.checkConnection(), CONNECTION_CHECK_MS);
    this.scene.run((deltaSeconds) => this.frame(deltaSeconds));
    this.voice.start();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearInterval(this.connectionTimer);
    this.callbacks.warn(null);
    this.listeners.abort();
    if (isMatchEntry(history.state)) history.back();
    // A phone stays as it is, or its screen would turn upright for the menu.
    if (!(this.device instanceof TouchControls)) void leaveFullscreen();
    this.voice.dispose();
    this.keypad.dispose();
    this.room.removeAllListeners();
    this.device.dispose();
    this.hud.dispose();
    this.sounds.dispose();
    this.scene.dispose();
  }

  private frame(deltaSeconds: number): void {
    const { state, sessionId } = this.room;
    const server = state.players?.get(sessionId);
    if (!server || !this.player) return;

    const alive = server.status === 'alive';
    const online = this.connected && server.connected;
    const driving = isDriver(server);
    const attack = this.controls.takeAttack();
    if (online) this.player.update(deltaSeconds, state, alive);
    this.runErrand(state, server, deltaSeconds);
    this.vehicles.update(state, this.player.driving, deltaSeconds);
    this.attackCooldown = Math.max(0, this.attackCooldown - deltaSeconds);
    if (!attack.active || attack.pressed) this.clicked = false;
    if (attack.active && alive && online && !driving) {
      if (attack.pressed) this.clicked = this.click(server);
      if (!this.clicked) this.attack(server);
    }
    this.honk(attack.active && alive && driving, online);
    if (this.panelOpen && (!alive || (this.crafting.isOpen && !atTable(state.town, server))))
      this.closePanel();
    this.followLocks(state, server);
    const onGround = alive && online && server.vehicle === '';
    if (this.building.task && (!alive || server.vehicle !== '')) this.startBuilding(null);
    this.tellBuilding(online);
    const building = onGround
      ? this.building.view(
          state,
          server,
          { ...pointOf(this.player.movement), yaw: this.controls.yaw },
          performance.now(),
        )
      : null;
    if (building && this.building.isFinished(state, building, server.workProgress > 0)) {
      this.startBuilding(null);
    }
    if (this.water.update(server)) this.sounds.play('pour');

    const { movement } = this.player;
    const onFoot = alive && server.vehicle === '';
    const fallen = onFoot ? this.falls.update(movement.y, deltaSeconds) : 0;
    if (fallen > FALL.audible) this.scene.shake(fallen / HARD_LANDING);
    const climbable =
      onFoot && climbableAhead(movement, this.controls.yaw, surroundings(state)) !== null;
    const touch = this.device instanceof TouchControls;
    if (this.climbHint.update(climbable && !movement.climbing && this.controls.moveZ > 0.5)) {
      this.hud.showToast(touch ? 'Hold the lit button to climb' : 'Hold Space to climb', 3000);
    }

    this.scene.weapon.update({
      weapon: heldWeapon(server),
      throwing: server.throwing,
      visible: alive && !driving,
      lowered: server.reloading || server.workProgress > 0,
      climbing: onFoot && movement.climbing,
      moving: Math.hypot(this.controls.moveX, this.controls.moveZ) > 0.1,
      deltaSeconds,
    });

    const watched =
      server.status === 'dead' ? this.spectator.pickTarget(state, attack.pressed) : null;
    const view = this.cameraView(server, watched, deltaSeconds);
    // Whoever is being watched lights the way for the spectator too.
    const seenBy = watched === null ? server : state.players.get(watched);
    const light = {
      flashlightOn: seenBy?.status === 'alive' && seenBy.flashlightOn,
      headlights: seenBy ? headlightsFor(state, seenBy, this.vehicles) : null,
    };
    const outline = building && {
      parts: building.parts,
      isGood: building.isPossible && this.building.task !== 'takeDown',
    };
    this.scene.render(state, view, light, this.vehicles, outline, deltaSeconds);
    this.audio.update(state, view, alive ? server.health : 0, deltaSeconds);

    const heard = this.voice.view;
    this.voiceBar.update(heard, this.menu.isOpen);
    this.people.update(state.players.entries(), sessionId);
    const inLobby = state.phase === 'lobby';
    if (inLobby && !this.guideOffered) {
      this.guideOffered = true;
      if (!this.settings.guideSeen) this.openGuide();
    }
    this.lobby.root.hidden = !inLobby || this.menu.isOpen || this.guide.isOpen;
    if (inLobby) this.lobby.update(state, heard.speaking);
    this.quickBar.update(server);
    this.inventory.update(state, server);
    this.crafting.update(state, server);
    this.buildList.update(state, server);
    this.map.update(state, sessionId, this.controls.yaw);
    this.keypad.update(state);
    this.hud.update({
      state,
      player: server,
      building,
      target: this.errand.target,
      stamina: this.player.movement.stamina,
      speed:
        this.player.driver?.motion.speed ??
        (server.vehicle === '' ? 0 : (state.vehicles.get(server.vehicle)?.speed ?? 0)),
      connected: online,
      ping: this.connection.ping,
      spectating: watched !== null && seenBy ? shownName(watched, seenBy) : null,
      needsClick:
        this.device instanceof DesktopControls &&
        !this.device.captured &&
        !this.menu.isOpen &&
        !this.panelOpen,
      speaking: heard.speaking,
      voice: heard,
      performance: this.showPerformance ? this.scene.performance : null,
    });
    // Decides which touch buttons make sense right now; see ui/styles.css.
    const role = driving ? 'driver' : server.vehicle === '' ? 'none' : 'passenger';
    this.container.dataset['mode'] =
      inLobby || this.menu.isOpen || this.panelOpen
        ? 'panel'
        : { none: server.status, driver: 'driving', passenger: 'riding' }[role];
    if (this.device instanceof TouchControls) {
      const interaction = findInteraction(state, server, sessionId);
      this.device.setUsable(
        building
          ? building.isPossible
          : interaction !== null && (role === 'none' || interaction.type !== 'unavailable'),
      );
      this.device.setBuilding(this.building.task !== null);
      this.device.setClimbable(climbable);
      this.device.setThrowing(server.throwing !== '');
      this.device.setAttack(server.status === 'dead' ? 'swap' : ammoOf(server) ? 'aim' : 'blade');
      this.device.setRiding(role, {
        canTakeWheel: canTakeWheel(state, server),
        canRefuel: canRefuel(state, server),
      });
    }
  }

  /** Opens the bag once a container is open, puts the keypad away behind an open door, and tells of keys. */
  private followLocks(state: SurvivalState, server: PlayerState): void {
    const isBuilding = this.building.task !== null;
    const interaction = isBuilding
      ? null
      : findInteraction(state, server, this.room.sessionId, this.meant);
    if (interaction?.type === 'search') {
      const isPressed = this.controls.interact || this.controls.target !== null;
      this.searching = isPressed ? interaction.id : null;
    } else {
      const found = interaction?.type === 'container' && interaction.id === this.searching;
      this.searching = null;
      if (found && !this.panelOpen && !this.menu.isOpen) this.openPanel(server, this.inventory);
    }
    const { target } = this.keypad;
    if (target !== null && !(interaction?.type === 'keypad' && interaction.id === target)) {
      this.closePanel();
    }
    for (const [lock, clue] of state.clues) {
      if (this.clues && !this.clues.has(lock)) this.hud.showToast(clueText(lock, clue), 5000);
    }
    this.clues = new Set(state.clues.keys());
  }

  /** Tells the server who came back. Until it agrees, the player stands still and is ignored. */
  private async authenticate(): Promise<void> {
    const { room } = this;
    const token = room.reconnectionToken;
    const current = (): boolean => !this.disposed && room.reconnectionToken === token;
    try {
      const idToken = await this.callbacks.getIdToken();
      if (current()) room.send(ClientMessage.Authenticate, { idToken });
    } catch (error) {
      console.error('No ID token for reconnecting:', error);
      // Start over with a new connection, which also asks for a new token.
      window.setTimeout(() => {
        if (current()) dropConnection(room);
      }, TOKEN_RETRY_MS);
    }
  }

  private checkConnection(): void {
    const state = this.connection.check(navigator.onLine);
    this.callbacks.warn(
      state === 'good'
        ? null
        : state === 'unstable'
          ? 'Your connection is unstable.'
          : 'Connection lost. Reconnecting.',
    );
  }

  private createDevice(touch: boolean): DesktopControls | TouchControls {
    return touch
      ? new TouchControls(this.container, this.controls)
      : new DesktopControls(this.canvas, this.controls);
  }

  private describeDevice(touch: boolean): void {
    this.container.classList.toggle('touch-mode', touch);
    this.hud.setTouch(touch);
    this.menu.setTouch(touch);
    this.guide.setTouch(touch);
  }

  private followPointer(event: PointerEvent): void {
    const touch = event.pointerType !== 'mouse';
    if (touch === this.device instanceof TouchControls) return;
    this.device.dispose();
    this.device = this.createDevice(touch);
    this.describeDevice(touch);
    // The click landed on the touch controls that were just removed, so the canvas never gets it.
    if (event.target instanceof Element && event.target.closest('.touch, .quick-bar')) {
      event.stopPropagation();
      this.capture();
    }
  }

  private onEscape(event: KeyboardEvent): void {
    if (event.code !== 'Escape' || event.repeat || this.panelOpen) return;
    if (this.menu.isOpen) {
      if (performance.now() - this.menuOpenedAt > ESCAPE_REPEAT_MS) this.resume();
    } else if (!(this.device instanceof DesktopControls && this.device.captured)) {
      this.handleAction({ type: 'menu' });
    }
  }

  private onBack(): void {
    history.pushState(MATCH_ENTRY, '');
    if (this.panelOpen) this.closePanel();
    else if (this.menu.isOpen) this.resume();
    else if (this.building.task) this.startBuilding(null);
    else this.handleAction({ type: 'menu' });
  }

  /** Taking the mouse or the full screen needs a click or tap, so this runs inside one. */
  private prepareScreen(): void {
    if (this.device instanceof TouchControls) void enterFullscreen(true);
    else this.capture();
  }

  private cameraView(
    server: PlayerState,
    watched: string | null,
    deltaSeconds: number,
  ): CameraView {
    const onFoot = this.player?.renderPosition ?? server;
    const position = this.viewpoint.update(server, onFoot, this.vehicles, deltaSeconds);
    const { yaw, pitch } = this.controls;
    const teammate = watched === null ? null : this.scene.teammates.positionOf(watched);
    if (teammate) {
      const riding = this.room.state.players.get(watched ?? '')?.vehicle !== '';
      return this.spectator.view(this.room.state, teammate, yaw, pitch, riding);
    }

    const eyeTarget = server.status === 'alive' ? PLAYER_EYE_HEIGHT : DOWNED_EYE_HEIGHT;
    this.eyeHeight += (eyeTarget - this.eyeHeight) * Math.min(1, deltaSeconds * 6);
    return { x: position.x, y: position.y + this.eyeHeight, z: position.z, yaw, pitch };
  }

  /** Plays the attack at once and asks the server to resolve it. */
  private attack(server: PlayerState): void {
    const { phase } = this.room.state;
    if (this.attackCooldown > 0 || server.reloading) return;
    if (phase === 'lobby' || phase === 'ended') return;

    if (server.throwing !== '') {
      this.attackCooldown = THROW.cooldownMs / 1000;
      this.swing('bolo');
      return;
    }
    const ammo = ammoOf(server);
    if (ammo && ammo.magazine === 0) {
      if (ammo.reserve > 0) this.room.send(ClientMessage.Reload);
      else this.hud.showToast('Out of ammunition');
      this.sounds.play('dryFire');
      this.attackCooldown = 0.5;
      return;
    }
    const weapon = heldWeapon(server);
    this.attackCooldown = WEAPONS[weapon].cooldownMs / 1000;
    this.swing(weaponSound(weapon));
  }

  private swing(sound: SoundName): void {
    this.scene.weapon.attack();
    this.sounds.play(sound);
    this.room.send(ClientMessage.Attack, { yaw: this.controls.yaw, pitch: this.controls.pitch });
  }

  /** Only changes are sent. The server lets go by itself when the connection is lost. */
  private honk(on: boolean, online: boolean): void {
    if (!online) this.honking = false;
    else if (on !== this.honking) {
      this.honking = on;
      this.room.send(ClientMessage.Horn, { on });
    }
  }

  /** Takes in hand what is best to throw, or puts it away. */
  private readyThrow(server: PlayerState): void {
    if (server.status !== 'alive' || isDriver(server)) return;
    const slot = server.throwing === '' ? slotToThrow(server.slots) : null;
    if (server.throwing === '' && slot === null) {
      this.hud.showToast('You have nothing to throw.');
      return;
    }
    this.room.send(ClientMessage.ReadyThrow, { slot });
  }

  private handleAction(action: ControlAction): void {
    if (this.disposed) return;
    const { state, sessionId } = this.room;
    if (action.type === 'menu') {
      if (state.phase === 'lobby' || this.menu.isOpen) return;
      // Escape ends building first. The mouse is free then, until the next click.
      if (this.building.task && this.device instanceof DesktopControls) {
        this.startBuilding(null);
        this.menuOpenedAt = performance.now();
        return;
      }
      if (performance.now() - this.menuOpenedAt < ESCAPE_REPEAT_MS) return;
      this.openMenu();
      return;
    }
    const server = state.players?.get(sessionId);
    if (!server?.connected || !this.connected) return;
    switch (action.type) {
      case 'build':
        if (this.building.task) this.startBuilding(null);
        else if (server.vehicle === '') this.openPanel(server, this.buildList);
        break;
      case 'stopBuilding':
        this.startBuilding(null);
        break;
      case 'reload': {
        if (this.building.task) {
          this.building.turnOn();
          break;
        }
        const problem = isDriver(server) ? refuelProblem(state, server) : null;
        if (problem) this.hud.showToast(REFUEL_PROBLEMS[problem]);
        else this.room.send(ClientMessage.Reload);
        break;
      }
      case 'flashlight':
        this.room.send(ClientMessage.ToggleFlashlight);
        break;
      case 'useSlot':
        this.useSlot(server, action.slot);
        break;
      case 'heal':
        this.useSlot(server, healingSlot(server));
        break;
      case 'loadBatteries':
        this.useSlot(server, slotWith(server, 'battery'));
        break;
      case 'nextWeapon':
        this.useSlot(server, nextWeaponSlot(server));
        break;
      case 'throw':
        this.readyThrow(server);
        break;
      case 'shout':
        this.room.send(ClientMessage.Shout);
        break;
      case 'inventory':
        if (this.panelOpen) this.closePanel();
        else this.openPanel(server, this.inventory);
        break;
      case 'map':
        this.openPanel(server, this.map);
        break;
      case 'interact': {
        this.errand.stop();
        this.meant = undefined;
        if (this.building.task) break;
        const interaction = findInteraction(state, server, sessionId);
        this.openFor(server, interaction);
        if (interaction?.type === 'unavailable' && interaction.reason === 'tooFast') {
          this.hud.showToast('Slow down to get out.');
        }
        break;
      }
      case 'tap':
        this.tap(server, action);
        break;
    }
  }

  /** What the interact button opens on this side only. */
  private openFor(server: PlayerState, interaction: Interaction | null): void {
    const type = interaction?.type;
    if (type === 'stash' || type === 'trunk' || type === 'container') {
      this.openPanel(server, this.inventory);
    } else if (type === 'keypad') {
      this.keypad.aim(interaction.id);
      this.openPanel(server, this.keypad);
    } else if (type === 'table') {
      this.openPanel(server, this.crafting);
    }
  }

  /** Whether taps and clicks can mean something out there. */
  private canPoint(server: PlayerState): boolean {
    const { phase } = this.room.state;
    if (phase === 'lobby' || phase === 'ended' || this.panelOpen || this.menu.isOpen) return false;
    return server.status === 'alive' && server.vehicle === '' && !this.building.task;
  }

  /** A finger on something uses it. The hand button does the same for what is in front. */
  private tap(server: PlayerState, point: { readonly x: number; readonly y: number }): void {
    if (!this.canPoint(server)) return;
    const { state, sessionId } = this.room;
    const ray = this.scene.rayThrough(point);
    const pointed = pointedAt(state, sessionId, ray, true);
    if (!pointed) return;
    const { target, distance } = pointed;
    const prompt = interactionPrompt(state, server, sessionId, target);
    if (prompt?.available) this.use(server, target, prompt, ray.direction);
    else if (prompt) this.hud.showToast(prompt.text, undefined, prompt.item);
    else if (distance > OPENING_REACH) this.hud.showToast('Come closer');
  }

  /** The same for the crosshair and the mouse. Returns false when it is an attack. */
  private click(server: PlayerState): boolean {
    if (this.device instanceof TouchControls || !this.canPoint(server)) return false;
    if (server.throwing !== '') return false;
    const { state, sessionId } = this.room;
    for (const { x, z } of state.zombies.values()) {
      if (Math.hypot(x - server.x, z - server.z) < FIGHT) return false;
    }
    const ray = this.scene.rayThrough({ x: 0, y: 0 });
    const pointed = pointedAt(state, sessionId, ray, false);
    const prompt = pointed && interactionPrompt(state, server, sessionId, pointed.target);
    if (!prompt?.available) return false;
    this.use(server, pointed!.target, prompt, ray.direction);
    return true;
  }

  private use(server: PlayerState, target: Target, prompt: Prompt, towards: Vec3): void {
    const { state, sessionId } = this.room;
    const interaction = findInteraction(state, server, sessionId, target);
    this.meant = target;
    this.openFor(server, interaction);
    this.errand.start(target, prompt.hold === true);
    // The bag shows what is in front of the player.
    if (target.kind === 'container') this.turnTo = Math.atan2(towards.x, towards.z);
  }

  private runErrand(state: SurvivalState, server: PlayerState, deltaSeconds: number): void {
    const { target } = this.errand;
    const found = target && findInteraction(state, server, this.room.sessionId, target);
    this.errand.update(deltaSeconds, {
      doing: found ? `${found.type} ${'id' in found ? found.id : ''}` : null,
      done: server.workProgress,
    });
    if (this.turnTo === null) return;
    const { sin, cos, atan2 } = Math;
    const off = this.turnTo - this.controls.yaw;
    const left = atan2(sin(off), cos(off));
    this.controls.turnWith(left * Math.min(1, deltaSeconds * TURN_SPEED));
    if (Math.abs(left) < 0.02) this.turnTo = null;
  }

  /** Null ends it. The server hears of it with the next frame. */
  private startBuilding(task: Task | null): void {
    this.building.choose(task);
    this.errand.stop();
    this.controls.interact = false;
  }

  /** Only changes are sent, and everything again after the connection was lost. */
  private tellBuilding(online: boolean): void {
    const { message } = this.building;
    const now = message.what === null ? NOTHING_TO_BUILD : `${message.what} ${message.turn}`;
    if (!online) this.toldBuilding = NOTHING_TO_BUILD;
    else if (now !== this.toldBuilding) {
      this.toldBuilding = now;
      this.room.send(ClientMessage.Build, message);
    }
  }

  private useSlot(server: PlayerState, slot: number | null): void {
    if (slot === null) return;
    const kind = server.slots[slot]?.kind ?? '';
    if (kind === '') return;
    if (isBackpack(kind) && !fitsBackpack(server, kind)) this.hud.showToast(BACKPACK_TOO_SMALL);
    else this.room.send(ClientMessage.UseSlot, { slot });
  }

  private get panelOpen(): boolean {
    const { inventory, crafting, buildList, map, keypad, guide } = this;
    return [inventory, crafting, buildList, map, keypad, guide].some(({ isOpen }) => isOpen);
  }

  private openPanel(
    server: PlayerState,
    panel: InventoryPanel | CraftingPanel | BuildPanel | MapPanel | KeypadPanel,
  ): void {
    const { state } = this.room;
    const { phase } = state;
    if (phase === 'lobby' || phase === 'ended' || server.status !== 'alive') return;
    if (panel instanceof MapPanel) panel.open(server);
    else if (panel instanceof BuildPanel) panel.open(this.building.task !== null);
    else panel.open(state, server);
    this.releaseControls();
    if (this.device instanceof DesktopControls) this.device.openPanel();
  }

  private closePanel(): void {
    this.inventory.close();
    this.crafting.close();
    this.buildList.close();
    this.map.close();
    this.keypad.close();
    if (this.guide.isOpen) {
      this.guide.close();
      this.settings.guideSeen = true;
      saveSettings(this.settings);
    }
    // The lobby needs the mouse.
    if (this.room.state.phase !== 'lobby') this.capture();
  }

  /** Before a match begins, and from the menu at any time. The match goes on behind it. */
  private openGuide(): void {
    this.menu.setOpen(false);
    this.guide.open();
    this.releaseControls();
    if (this.device instanceof DesktopControls) this.device.openPanel();
  }

  /** Also from the lobby, for voice chat and sound. */
  private openMenu(): void {
    this.menuOpenedAt = performance.now();
    this.menu.setOpen(true);
    this.releaseControls();
  }

  private resume(): void {
    this.menu.setOpen(false);
    // The lobby needs the mouse.
    if (this.room.state.phase !== 'lobby') this.capture();
  }

  private releaseControls(): void {
    if (this.device instanceof TouchControls) this.device.release();
    else this.controls.release();
  }

  private capture(): void {
    if (this.device instanceof DesktopControls) this.device.capture();
  }

  private applySettings(settings: Settings): void {
    const { sensitivity, volume, quality, buttonScale, showPerformance } = settings;
    this.container.style.setProperty('--button-scale', String(buttonScale));
    this.showPerformance = showPerformance;
    this.scene.setMeasuring(showPerformance);
    this.controls.sensitivity = sensitivity;
    this.sounds.setVolume(volume);
    this.scene.setQuality(quality);
  }

  private leave(): void {
    this.leaving = true;
    void this.room.leave();
    this.finish({});
  }

  /** Several events can end a session, often together; only the first one counts. */
  private finish(ending: MatchEnding): void {
    if (this.disposed) return;
    this.callbacks.ended(ending);
  }

  private on<Type extends keyof ServerMessagePayloads>(
    type: Type,
    handler: (payload: ServerMessagePayloads[Type]) => void,
  ): void {
    this.room.onMessage(type, handler);
  }
}

/** The fields by name, because those of a state object cannot be spread. */
function pointOf({ x, y, z }: Vec3): Vec3 {
  return { x, y, z };
}

function isMatchEntry(entry: unknown): boolean {
  return typeof entry === 'object' && entry !== null && 'match' in entry;
}
