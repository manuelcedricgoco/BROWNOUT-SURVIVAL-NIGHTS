import {
  countOf,
  getNight,
  heldWeapon,
  isDriver,
  isGeneratorRunning,
  ITEMS,
  MAX_BATTERY,
  MAX_HUNGER,
  MAX_STAMINA,
  MAX_THIRST,
  PLAYER_MAX_HEALTH,
  TANK_SECONDS,
  VEHICLES,
  WEAPONS,
  type GamePhase,
  type PlayerState,
  type SurvivalState,
} from '@brownout/shared';
import { ammoOf } from '../inventory/weapons';
import { currentObjectives, duskWarning } from '../survival/objectives';
import type { CameraView, PerformanceReport } from '../scenes/TownScene';
import type { BuildView } from '../survival/Building';
import { conditionText, roofWarning, promptLine, type Prompt } from '../survival/prompts';
import { Compass, PlaceNames, vehicleMarks, type Mark } from './Compass';
import { el, setText } from './dom';
import { voiceMark } from './VoiceBar';

const PHASE_LABELS: Readonly<Record<GamePhase, string>> = {
  lobby: 'Waiting to start',
  day: 'Dusk in',
  dusk: 'Nightfall in',
  night: 'Sunrise in',
  dawn: 'Next day in',
  ended: 'Match over',
};
/** How long the compass shows where someone shouted. */
const CALL_MS = 3000;
/** Meters turn red below this fraction. */
const LOW = 0.25;

export interface HudView {
  readonly state: SurvivalState;
  readonly player: PlayerState;
  readonly camera: CameraView;
  /** What the player is building, and whether it can go there. */
  readonly building: BuildView | null;
  /** Predicted, so it reacts at once. */
  readonly stamina: number;
  /** Of the vehicle the player rides in, in metres per second. */
  readonly speed: number;
  readonly connected: boolean;
  /** Round trip in milliseconds, once measured. */
  readonly ping: number | null;
  /** Name of the teammate a dead player is watching. */
  readonly spectating: string | null;
  /** Set when the game is not receiving mouse input. */
  readonly needsClick: boolean;
  /** Frame rate and detail, when the player asked to see them. */
  readonly performance: PerformanceReport | null;
  /** Session IDs of teammates whose voice is heard right now. */
  readonly speaking: ReadonlySet<string>;
}

/** Everything drawn over the 3D view during a match, apart from panels with buttons. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly nightNumber = el('span');
  /** Left out on narrow screens. */
  private readonly nightName = el('span', { class: 'night-name' });
  private readonly clock = el('span', { class: 'clock' });
  private readonly phaseBar = el('div', { class: 'phase-fill' });
  private readonly compass = new Compass();
  private readonly placeNames = new PlaceNames();
  private readonly placeName = el('p', { class: 'place-name', attributes: { role: 'status' } });
  private readonly objectives = el('ul', { class: 'objectives' });
  private readonly power = el('span', { class: 'power' });
  private readonly connection = el('span', { class: 'connection', attributes: { role: 'status' } });
  private readonly performance = el('span', { class: 'performance' });
  private readonly condition = el('p', { class: 'condition', attributes: { role: 'status' } });
  private readonly speed = el('strong', { class: 'speed' });
  private readonly vehicleHealth = createMeter('Vehicle', 'meter-vehicle');
  private readonly fuel = createMeter('Fuel', 'meter-fuel');
  private readonly ride = el('div', { class: 'ride' }, [
    this.speed,
    this.vehicleHealth.root,
    this.fuel.root,
  ]);
  private readonly health = createMeter('Health', 'meter-health');
  private readonly stamina = createMeter('Stamina', 'meter-stamina');
  private readonly hunger = createMeter('Hunger', 'meter-hunger');
  private readonly thirst = createMeter('Thirst', 'meter-thirst');
  private readonly battery = createMeter('Battery', 'meter-battery');
  /** From how far away zombies can hear the player. */
  private readonly noise = el('p', { class: 'noise' });
  private readonly weapon = el('span');
  private readonly ammo = el('strong', { class: 'ammo' });
  private readonly supplies = el('span', { class: 'muted' });
  private readonly prompt = el('p', { class: 'prompt', attributes: { role: 'status' } });
  private readonly work = el('div', { class: 'work' }, [el('div', { class: 'work-fill' })]);
  private readonly toast = el('p', { class: 'toast', attributes: { role: 'status' } });
  private readonly announcement = el('p', {
    class: 'announcement',
    attributes: { role: 'status' },
  });
  private readonly banner = el('div', { class: 'banner' });
  private readonly hurt = el('div', { class: 'hurt' });
  private readonly danger = el('div', { class: 'danger' });
  private readonly crosshair = el('div', { class: 'crosshair' });
  private readonly team = el('ul', { class: 'team', attributes: { 'aria-label': 'Team' } });
  private readonly timers = new Map<HTMLElement, number>();
  private teamKey = '';
  private objectivesKey = '';
  private phase: GamePhase = 'lobby';
  private infected = false;
  /** Who shouted, from where, and until when that is shown. */
  private calls: { readonly mark: Mark; readonly until: number }[] = [];
  /** The last day on which everyone was told to head back. */
  private warnedOnDay = 0;

  constructor(
    container: HTMLElement,
    private readonly sessionId: string,
    private touch: boolean,
  ) {
    this.root = el('div', { class: 'hud' }, [
      this.danger,
      this.hurt,
      this.crosshair,
      el('div', { class: 'hud-top' }, [
        el('strong', {}, [this.nightNumber, this.nightName]),
        this.clock,
        el('div', { class: 'phase-track' }, [this.phaseBar]),
        el('div', { class: 'hud-way' }, [this.compass.root, this.announcement, this.placeName]),
      ]),
      this.team,
      el('div', { class: 'hud-side' }, [
        this.connection,
        this.performance,
        this.objectives,
        this.power,
      ]),
      el('div', { class: 'hud-bottom' }, [
        el('div', { class: 'hud-vitals' }, [
          this.ride,
          this.condition,
          this.health.root,
          this.stamina.root,
          this.hunger.root,
          this.thirst.root,
          this.battery.root,
          this.noise,
        ]),
        el('div', { class: 'hud-weapon' }, [this.weapon, this.ammo, this.supplies]),
      ]),
      this.prompt,
      this.work,
      this.toast,
      this.banner,
    ]);
    container.append(this.root);
  }

  /** Changes the hints when the player switches between touch and keyboard. */
  setTouch(touch: boolean): void {
    this.touch = touch;
  }

  showToast(message: string, milliseconds = 2200): void {
    this.toast.textContent = message;
    this.flash(this.toast, 'visible', milliseconds);
  }

  /** Shows on the compass where a teammate shouted. */
  showCall(name: string, { x, z }: { readonly x: number; readonly z: number }): void {
    this.calls = this.calls.filter(({ mark }) => mark.name !== name);
    this.calls.push({
      mark: { name, x, z, urgent: true },
      until: performance.now() + CALL_MS,
    });
  }

  flashHurt(): void {
    this.hurt.classList.remove('active');
    // Reading layout restarts the animation when hits come quickly.
    void this.hurt.offsetWidth;
    this.hurt.classList.add('active');
  }

  /** The server decides what was hit, so this confirms it and never guesses. */
  markHit(killed: boolean): void {
    this.crosshair.classList.remove('hit', 'kill');
    this.flash(this.crosshair, killed ? 'kill' : 'hit', 140);
  }

  update(view: HudView): void {
    const { state, player } = view;
    const playing = state.phase !== 'lobby' && state.phase !== 'ended';
    this.root.classList.toggle('in-lobby', state.phase === 'lobby');
    this.announcePhase(state, player);
    this.warnBeforeDusk(state);
    if (playing) this.updateWay(view.camera, state, player);

    setText(this.nightNumber, `Night ${state.night}`);
    setText(this.nightName, `: ${getNight(state.night).name}`);
    setText(
      this.clock,
      PHASE_LABELS[state.phase] + (playing ? ` ${formatClock(state.phaseRemaining)}` : ''),
    );
    const left = state.phaseLength > 0 ? state.phaseRemaining / state.phaseLength : 0;
    this.phaseBar.style.transform = `scaleX(${left.toFixed(3)})`;

    this.health.set(player.health / PLAYER_MAX_HEALTH);
    this.stamina.set(view.stamina / MAX_STAMINA);
    this.hunger.set(player.hunger / MAX_HUNGER);
    this.thirst.set(player.thirst / MAX_THIRST);
    this.battery.set(player.battery / MAX_BATTERY);
    this.updateCondition(state, player);
    this.updateRide(state, player, view.speed);
    this.root.classList.toggle('spectating', player.status === 'dead');
    const danger = { alive: Math.max(0, 1 - player.health / 40) * 0.8, downed: 0.8, dead: 0 };
    this.danger.style.opacity = String(danger[player.status]);

    setText(this.noise, player.noise > 0 ? `Heard from ${player.noise} m` : 'Silent');
    this.noise.classList.toggle('loud', player.noise > 0);
    this.noise.classList.toggle('hunted', player.hunted);
    this.noise.hidden = player.status === 'dead';

    const { throwing } = player;
    const ammo = throwing === '' ? ammoOf(player) : null;
    setText(this.weapon, throwing === '' ? WEAPONS[heldWeapon(player)].name : ITEMS[throwing].name);
    setText(
      this.ammo,
      throwing !== ''
        ? 'Throw'
        : player.reloading
          ? 'Reloading'
          : ammo
            ? `${ammo.magazine} / ${ammo.reserve}`
            : '',
    );
    setText(this.supplies, describeSupplies(player));

    const alive = player.status === 'alive';
    const prompt = !playing
      ? null
      : view.building
        ? buildPrompt(view.building, this.touch)
        : promptLine(state, player, this.sessionId, this.touch);
    setText(this.prompt, prompt?.text ?? '');
    this.prompt.classList.toggle('unavailable', prompt !== null && !prompt.available);
    this.work.hidden = player.workProgress <= 0;
    this.work.style.setProperty('--progress', player.workProgress.toFixed(3));
    this.crosshair.hidden = !alive || !playing || isDriver(player);
    setText(this.banner, bannerText(view, playing, this.touch));

    this.connection.className = `connection ${connectionTone(view)}`;
    setText(
      this.connection,
      !view.connected ? 'Reconnecting' : view.ping === null ? 'Connected' : `${view.ping} ms`,
    );
    setText(this.performance, view.performance ? describePerformance(view.performance) : '');
    this.updateObjectives(state);
    this.updateTeam(state, view.speaking);
  }

  dispose(): void {
    for (const timer of this.timers.values()) window.clearTimeout(timer);
  }

  private updateRide(
    { vehicles }: SurvivalState,
    player: PlayerState,
    metresPerSecond: number,
  ): void {
    const vehicle = player.vehicle === '' ? undefined : vehicles.get(player.vehicle);
    this.ride.hidden = !vehicle;
    this.root.classList.toggle('driving', isDriver(player));
    if (!vehicle) return;
    setText(this.speed, `${Math.round(Math.abs(metresPerSecond) * 3.6)} km/h`);
    this.vehicleHealth.set(vehicle.health / VEHICLES[vehicle.kind].health);
    this.fuel.set(vehicle.fuel / TANK_SECONDS);
  }

  private updateCondition(state: SurvivalState, player: PlayerState): void {
    const { infected } = player;
    setText(
      this.condition,
      [roofWarning(state, player), conditionText(player)].filter(Boolean).join(' · '),
    );
    if (infected && !this.infected) {
      this.showToast('You have been infected. Find a cure injection.', 4500);
    }
    this.infected = infected;
  }

  private announcePhase(state: SurvivalState, player: PlayerState): void {
    if (state.phase === this.phase) return;
    this.phase = state.phase;
    const text = {
      lobby: '',
      day: `Day ${state.night}. Search the town.`,
      dusk: 'The sun is going down. Get back to the safehouse.',
      night: 'Brownout. They are coming.',
      dawn: 'Sunrise. You survived the night.',
      ended: '',
    }[state.phase];
    if (!text) return;
    this.announcement.textContent = text;
    this.flash(this.announcement, 'visible', 4500);
    if (state.phase === 'night' && !player.flashlightOn) {
      this.showToast(this.touch ? 'Light: flashlight' : 'F: flashlight');
    }
  }

  private warnBeforeDusk(state: SurvivalState): void {
    const warning = this.warnedOnDay === state.night ? null : duskWarning(state);
    if (!warning) return;
    this.warnedOnDay = state.night;
    this.announcement.textContent = warning;
    this.flash(this.announcement, 'visible', 4500);
  }

  private updateWay(camera: CameraView, state: SurvivalState, player: PlayerState): void {
    this.calls = this.calls.filter(({ until }) => until > performance.now());
    this.compass.update(camera, state.town, [
      ...vehicleMarks(state, player.vehicle),
      ...this.calls.map(({ mark }) => mark),
    ]);
    const name = this.placeNames.enter(camera, performance.now() / 1000);
    if (!name) return;
    this.placeName.textContent = name;
    this.flash(this.placeName, 'visible', 3000);
  }

  private flash(element: HTMLElement, className: string, milliseconds: number): void {
    element.classList.add(className);
    window.clearTimeout(this.timers.get(element));
    this.timers.set(
      element,
      window.setTimeout(() => element.classList.remove(className), milliseconds),
    );
  }

  private updateObjectives(state: SurvivalState): void {
    const objectives = currentObjectives(state);
    const running = isGeneratorRunning(state);
    const repaired = state.scrapDelivered >= state.scrapRequired;
    const fuel = formatClock(state.generatorFuel);
    this.power.classList.toggle('on', running);
    setText(
      this.power,
      state.phase !== 'night'
        ? ''
        : running
          ? `Generator on, ${fuel} of fuel left`
          : repaired
            ? 'Generator out of fuel'
            : 'Generator broken',
    );
    const key = JSON.stringify(objectives);
    if (key === this.objectivesKey) return;
    this.objectivesKey = key;
    this.objectives.replaceChildren(
      ...objectives.map(({ text, done }) => el('li', { class: done ? 'done' : '', text })),
    );
  }

  private updateTeam(state: SurvivalState, speaking: ReadonlySet<string>): void {
    const players = [...state.players.entries()];
    // Rebuilding the list every frame would be wasteful, so only do it when something changed.
    const key = JSON.stringify(
      players.map(([id, player]) => [
        id,
        player.displayName,
        teammateStatus(player),
        id === state.hostSessionId,
        player.microphone,
        speaking.has(id),
      ]),
    );
    if (key === this.teamKey) return;
    this.teamKey = key;
    this.team.replaceChildren(
      ...players.map(([id, player]) => {
        const you = id === this.sessionId ? ' (you)' : '';
        return el('li', { class: player.connected ? player.status : 'offline' }, [
          el('span', { text: player.displayName + you }, [
            player.microphone && player.connected ? voiceMark(speaking.has(id)) : null,
          ]),
          el('span', { class: 'muted', text: teammateStatus(player) }),
        ]);
      }),
    );
  }
}

function bannerText(
  { player, spectating, needsClick }: HudView,
  playing: boolean,
  touch: boolean,
): string {
  if (!playing) return '';
  if (player.status === 'dead') {
    const next = touch ? 'Attack' : 'Click';
    const watching = spectating === null ? '' : `\nWatching ${spectating}. ${next}: next teammate.`;
    return `You died. You return at dawn if someone survives.${watching}`;
  }
  if (player.status === 'downed') {
    return player.reviveProgress > 0
      ? `Being revived: ${Math.round(player.reviveProgress * 100)}%`
      : `You are down. Bleeding out in ${Math.ceil(player.bleedout)}`;
  }
  return needsClick ? 'Click to play' : '';
}

/** Building takes over the button, so it takes over the text too. */
function buildPrompt({ text, isPossible, canTurn }: BuildView, touch: boolean): Prompt {
  if (!isPossible) return { text, available: false };
  const keys = touch ? '' : canTurn ? ' (R: turn, B: stop)' : ' (B: stop)';
  return { text: `Hold ${touch ? 'the button' : 'E'}: ${text}${keys}`, available: true };
}

/** What work needs, wherever it is in the bag. */
function describeSupplies(player: PlayerState): string {
  return (['wood', 'scrap', 'fuel'] as const)
    .map((kind) => [ITEMS[kind].name, countOf(player, kind)] as const)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${name} ${count}`)
    .join(', ');
}

function describePerformance({
  fps,
  slowest,
  level,
  resolution,
  drawCalls,
}: PerformanceReport): string {
  const share = Math.round(resolution * 100);
  return `${Math.round(fps)} fps, slowest ${Math.round(slowest)} ms, ${drawCalls} draws, ${level} ${share}%`;
}

function connectionTone({ connected, ping }: HudView): string {
  if (!connected) return 'bad';
  return ping !== null && ping > 200 ? 'slow' : 'good';
}

function teammateStatus(player: PlayerState): string {
  if (!player.connected) return 'reconnecting';
  if (player.status !== 'alive') return player.status;
  return `${Math.ceil(player.health / 5) * 5}%`;
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function createMeter(
  label: string,
  className: string,
): { root: HTMLElement; set: (fraction: number) => void } {
  const fill = el('div', { class: 'meter-fill' });
  const root = el(
    'div',
    { class: `meter ${className}`, attributes: { role: 'meter', 'aria-label': label } },
    [el('span', { text: label }), el('div', { class: 'meter-track' }, [fill])],
  );
  let shown = -1;
  return {
    root,
    set: (fraction) => {
      const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
      if (percent === shown) return;
      shown = percent;
      fill.style.transform = `scaleX(${percent / 100})`;
      root.setAttribute('aria-valuenow', String(percent));
      root.classList.toggle('low', percent <= LOW * 100);
    },
  };
}
