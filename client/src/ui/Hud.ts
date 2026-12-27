import {
  countOf,
  getNight,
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
  type GamePhase,
  type ItemKind,
  type PlayerState,
  type SurvivalState,
  type Target,
} from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { ammoOf } from '../inventory/weapons';
import { shownName } from '../multiplayer/blocking';
import type { PerformanceReport } from '../scenes/TownScene';
import type { BuildView } from '../survival/Building';
import { currentObjectives, duskWarning } from '../survival/objectives';
import { promptLine, roofWarning, type PromptLine } from '../survival/prompts';
import type { VoiceView } from '../voice/VoiceChat';
import { el, setText } from './dom';
import { icon, setIcon, type IconName } from './icons';
import { ItemPicture } from './ItemPicture';
import { voiceMark } from './VoiceBar';

/** The sky says what the clock counts down to. */
const PHASES: Readonly<Record<GamePhase, readonly [icon: IconName, label: string]>> = {
  lobby: ['moon', 'Waiting to start'],
  day: ['sun', 'Day. Time until dusk'],
  dusk: ['sunset', 'Dusk. Time until night'],
  night: ['moon', 'Night. Time until sunrise'],
  dawn: ['sunrise', 'Dawn. Time until the next day'],
  ended: ['sunrise', 'Match over'],
};
/** Carried for the work at the safehouse. */
const SUPPLIES = ['wood', 'scrap', 'fuel'] as const;
/** Meters turn red below this fraction. */
const LOW = 0.25;
/** Round trips longer than this are shown, in milliseconds. */
const SLOW_PING = 200;

export interface HudView {
  readonly state: SurvivalState;
  readonly player: PlayerState;
  /** What the player is building, and whether it can go there. */
  readonly building: BuildView | null;
  /** What they tapped on and is not done yet. */
  readonly target: Target | undefined;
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
  /** What the player's own microphone does, because its switch is in the menu. */
  readonly voice: Pick<VoiceView, 'microphone' | 'attracting'>;
}

/**
 * Everything drawn over the 3D view during a match, apart from panels with buttons. Pictures instead of words
 * wherever they can be told apart, and nothing that says where one is: that is what the map is for.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly night = el('strong');
  private readonly sky = el('span', { class: 'sky', attributes: { role: 'img' } });
  private readonly clock = el('span', { class: 'clock' });
  private readonly phaseBar = el('div', { class: 'phase-fill' });
  private readonly objectives = el('ul', {
    class: 'objectives',
    attributes: { 'aria-label': 'What to do' },
  });
  private readonly connection = el('span', { class: 'connection', attributes: { role: 'status' } });
  private readonly performance = el('span', { class: 'performance' });

  // Everything about the player and the vehicle is in the upper left corner.
  private readonly speed = el('strong', { class: 'speed' });
  private readonly vehicleHealth = createMeter('car', 'Vehicle', 'meter-vehicle');
  private readonly fuel = createMeter('fuel', 'Fuel', 'meter-fuel');
  private readonly ride = el('div', { class: 'ride' }, [
    this.speed,
    this.vehicleHealth.root,
    this.fuel.root,
  ]);
  private readonly health = createMeter('health', 'Health', 'meter-health');
  private readonly stamina = createMeter('sprint', 'Stamina', 'meter-stamina');
  private readonly hunger = createMeter('hunger', 'Hunger', 'meter-hunger');
  private readonly thirst = createMeter('thirst', 'Thirst', 'meter-thirst');
  private readonly battery = createMeter('battery', 'Battery', 'meter-battery');
  /** From how far away zombies can hear the player. */
  private readonly noise = el('span', { class: 'sign noise' }, [icon('ear'), el('span')]);
  private readonly microphone = createSign('microphone', 'Microphone on', 'heard');
  private readonly infection = createSign('infected', 'Infected', 'bad');
  private readonly bandage = createSign('bandaged', 'Bandaged', '');
  private readonly slowness = createSign('slowed', 'Slowed', 'bad');
  private readonly condition = el('p', { class: 'condition', attributes: { role: 'status' } });

  private readonly ammo = el('strong', { class: 'ammo' });
  private readonly ammoIcon = el('span', { class: 'ammo-icon', attributes: { role: 'img' } });
  private readonly thrown: ItemPicture;
  private readonly supplies: readonly { kind: ItemKind; root: HTMLElement; count: HTMLElement }[];
  private readonly prompt = el('div', { class: 'prompt', attributes: { role: 'status' } });
  private readonly promptItem: ItemPicture;
  private readonly promptSteps = el('span', { class: 'steps' });
  private promptKey = '';
  private readonly work = el('div', { class: 'work' }, [el('div', { class: 'work-fill' })]);
  private readonly toastText = el('span');
  private readonly toastItem: ItemPicture;
  private readonly toast = el('div', { class: 'toast', attributes: { role: 'status' } });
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
  /** The last day on which everyone was told to head back. */
  private warnedOnDay = 0;

  constructor(
    container: HTMLElement,
    icons: ItemIcons,
    private readonly sessionId: string,
    private touch: boolean,
  ) {
    this.thrown = new ItemPicture(icons);
    this.promptItem = new ItemPicture(icons);
    this.toastItem = new ItemPicture(icons);
    this.prompt.append(this.promptItem.root, this.promptSteps);
    this.toast.append(this.toastItem.root, this.toastText);
    this.supplies = SUPPLIES.map((kind) => {
      const [picture, count] = [new ItemPicture(icons), el('span')];
      picture.set(kind);
      const { name } = ITEMS[kind];
      const root = el('span', { class: 'supply', attributes: { title: name } }, [
        picture.root,
        count,
      ]);
      return { kind, root, count };
    });
    this.root = el('div', { class: 'hud' }, [
      this.danger,
      this.hurt,
      this.crosshair,
      el('div', { class: 'hud-corner' }, [
        el('div', { class: 'hud-vitals' }, [
          this.ride,
          this.health.root,
          this.stamina.root,
          el('div', { class: 'needs' }, [this.hunger.root, this.thirst.root, this.battery.root]),
        ]),
        el('div', { class: 'signs' }, [
          this.noise,
          this.microphone,
          this.infection,
          this.bandage,
          this.slowness,
          this.condition,
        ]),
        this.team,
      ]),
      el('div', { class: 'hud-top' }, [
        el('div', { class: 'hud-clock' }, [this.sky, this.night, this.clock]),
        el('div', { class: 'phase-track' }, [this.phaseBar]),
        this.announcement,
      ]),
      el('div', { class: 'hud-side' }, [this.connection, this.performance, this.objectives]),
      el('div', { class: 'hud-weapon' }, [
        el('div', { class: 'supplies' }, [...this.supplies.map(({ root }) => root)]),
        el('div', { class: 'hud-ammo' }, [this.thrown.root, this.ammoIcon, this.ammo]),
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

  showToast(message: string, milliseconds = 2200, item: ItemKind | null = null): void {
    this.toastItem.set(item);
    this.toastText.textContent = message;
    this.flash(this.toast, 'visible', milliseconds);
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

    const [sky, label] = PHASES[state.phase];
    setIcon(this.sky, sky, label);
    setText(this.night, playing ? `Night ${state.night}` : label);
    setText(this.clock, playing ? formatClock(state.phaseRemaining) : '');
    const left = state.phaseLength > 0 ? state.phaseRemaining / state.phaseLength : 0;
    this.phaseBar.style.transform = `scaleX(${left.toFixed(3)})`;

    this.health.set(player.health / PLAYER_MAX_HEALTH);
    this.stamina.set(view.stamina / MAX_STAMINA);
    this.hunger.set(player.hunger / MAX_HUNGER);
    this.thirst.set(player.thirst / MAX_THIRST);
    this.battery.set(player.battery / MAX_BATTERY);
    this.updateRide(state, player, view.speed);
    this.root.classList.toggle('spectating', player.status === 'dead');
    const danger = { alive: Math.max(0, 1 - player.health / 40) * 0.8, downed: 0.8, dead: 0 };
    this.danger.style.opacity = String(danger[player.status]);

    this.updateSigns(state, player, view.voice);
    this.updateWeapon(player);

    const alive = player.status === 'alive';
    const prompt = !playing
      ? null
      : view.building
        ? buildPrompt(view.building, this.touch)
        : promptLine(state, player, this.sessionId, this.touch, view.target);
    this.showPrompt(prompt);
    this.work.hidden = player.workProgress <= 0;
    this.work.style.setProperty('--progress', player.workProgress.toFixed(3));
    this.crosshair.hidden = !alive || !playing || isDriver(player);
    setText(this.banner, bannerText(view, playing, this.touch));

    this.connection.className = `connection ${connectionTone(view)}`;
    setText(
      this.connection,
      !view.connected
        ? 'Reconnecting'
        : view.ping !== null && view.ping > SLOW_PING
          ? `${view.ping} ms`
          : '',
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

  private updateSigns(
    state: SurvivalState,
    player: PlayerState,
    { microphone, attracting }: HudView['voice'],
  ): void {
    const { infected, noise, hunted } = player;
    const [, metres] = this.noise.children as unknown as [SVGElement, HTMLElement];
    this.noise.hidden = player.status === 'dead' || (noise === 0 && !hunted);
    this.noise.classList.toggle('bad', hunted);
    setText(metres, noise > 0 ? `${noise} m` : '');
    const heard = `${hunted ? 'A zombie is after you. ' : ''}Heard from ${noise} m`;
    if (this.noise.title !== heard) this.noise.title = heard;

    this.microphone.hidden = microphone !== 'on';
    this.microphone.classList.toggle('bad', attracting);
    this.infection.hidden = !infected;
    this.bandage.hidden = !infected || !player.bandaged;
    this.slowness.hidden = !player.slowed;
    setText(this.condition, roofWarning(state, player));
    if (infected && !this.infected) {
      this.showToast('Infected. Find a cure injection.', 4500, 'cure');
    }
    this.infected = infected;
  }

  /** What the quick bar does not show: the rounds that are left, or what is about to be thrown. */
  private updateWeapon(player: PlayerState): void {
    const { throwing, reloading } = player;
    const ammo = throwing === '' ? ammoOf(player) : null;
    this.thrown.set(throwing === '' ? null : throwing);
    this.ammoIcon.hidden = throwing === '' && !ammo;
    if (throwing !== '') setIcon(this.ammoIcon, 'throw', `Throw ${ITEMS[throwing].name}`);
    else
      setIcon(this.ammoIcon, reloading ? 'reload' : 'bullet', reloading ? 'Reloading' : 'Rounds');
    this.ammoIcon.classList.toggle('turning', reloading && throwing === '');
    setText(this.ammo, ammo ? `${ammo.magazine} / ${ammo.reserve}` : '');
    for (const { kind, root, count } of this.supplies) {
      const carried = countOf(player, kind);
      root.hidden = carried === 0;
      setText(count, String(carried));
    }
  }

  private showPrompt(line: PromptLine | null): void {
    this.prompt.hidden = line === null;
    this.promptItem.set(line?.item ?? null);
    const key = JSON.stringify([line?.available, line?.steps, this.touch]);
    if (key === this.promptKey) return;
    this.promptKey = key;
    this.prompt.classList.toggle('unavailable', line !== null && !line.available);
    this.promptSteps.replaceChildren(
      ...(line?.steps ?? []).map(({ key: press, hold, text }) =>
        el('span', { class: 'step' }, [
          hold ? el('span', { class: 'hold', text: 'Hold' }) : null,
          press !== ''
            ? el('kbd', { text: press })
            : line?.available
              ? icon(line.building ? 'build' : 'hand')
              : null,
          el('span', { text }),
        ]),
      ),
    );
  }

  private announcePhase(state: SurvivalState, player: PlayerState): void {
    if (state.phase === this.phase) return;
    this.phase = state.phase;
    const text = {
      lobby: '',
      day: `Day ${state.night}`,
      dusk: 'Dusk. Head back.',
      night: getNight(state.night).name,
      dawn: 'You survived the night',
      ended: '',
    }[state.phase];
    if (!text) return;
    this.announcement.textContent = text;
    this.flash(this.announcement, 'visible', 4500);
    if (state.phase === 'night' && !player.flashlightOn) {
      this.showToast(this.touch ? 'It is dark. Turn on your flashlight.' : 'F: flashlight');
    }
  }

  private warnBeforeDusk(state: SurvivalState): void {
    const warning = this.warnedOnDay === state.night ? null : duskWarning(state);
    if (!warning) return;
    this.warnedOnDay = state.night;
    this.announcement.textContent = warning;
    this.flash(this.announcement, 'visible', 4500);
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
    const running = isGeneratorRunning(state);
    const repaired = state.scrapDelivered >= state.scrapRequired;
    const work = currentObjectives(state).map((objective) => ({
      ...objective,
      tone: objective.done ? 'done' : '',
    }));
    // At night all that counts is whether the lights stay on.
    const objectives: {
      icon: IconName;
      text: string;
      count: string;
      done: boolean;
      tone: string;
    }[] =
      state.phase === 'night'
        ? [
            {
              icon: 'power',
              text: running
                ? 'Generator on, with fuel for'
                : repaired
                  ? 'Generator out of fuel'
                  : 'Generator broken',
              count: running ? formatClock(state.generatorFuel) : '',
              done: false,
              tone: running ? 'on' : 'off',
            },
            ...work.filter(({ done }) => !done),
          ]
        : work;
    const key = JSON.stringify(objectives);
    if (key === this.objectivesKey) return;
    this.objectivesKey = key;
    this.objectives.replaceChildren(
      ...objectives.map(({ icon: name, text, count, done, tone }) =>
        el('li', { class: tone, attributes: { title: `${text} ${count}`.trim() } }, [
          done ? icon('done') : null,
          icon(name),
          el('span', { text: done ? '' : count }),
        ]),
      ),
    );
  }

  private updateTeam(state: SurvivalState, speaking: ReadonlySet<string>): void {
    // The player's own state is in the corner already.
    const players = [...state.players.entries()].filter(([id]) => id !== this.sessionId);
    // Rebuilding the list every frame would be wasteful, so only do it when something changed.
    const key = JSON.stringify(
      players.map(([id, player]) => [
        id,
        shownName(id, player),
        teammateStatus(player),
        player.microphone,
        speaking.has(id),
      ]),
    );
    if (key === this.teamKey) return;
    this.teamKey = key;
    this.team.replaceChildren(
      ...players.map(([id, player]) => {
        const status = teammateStatus(player);
        const name = shownName(id, player);
        const life = el('i');
        life.style.transform = `scaleX(${player.status === 'alive' ? player.health / PLAYER_MAX_HEALTH : 0})`;
        return el(
          'li',
          {
            class: player.connected ? player.status : 'offline',
            attributes: { title: `${name}: ${status}` },
          },
          [
            el('span', { class: 'name', text: name }),
            player.microphone && player.connected ? voiceMark(speaking.has(id)) : null,
            el('span', { class: 'life', attributes: { role: 'img', 'aria-label': status } }, [
              life,
            ]),
          ],
        );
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
    const watching =
      spectating === null ? '' : `\nWatching ${spectating}${touch ? '' : '. Click: next'}`;
    return `You return at dawn if someone survives.${watching}`;
  }
  if (player.status === 'downed') {
    return player.reviveProgress > 0
      ? `Being revived: ${Math.round(player.reviveProgress * 100)}%`
      : `You are down. Bleeding out in ${Math.ceil(player.bleedout)}`;
  }
  return needsClick ? 'Click to play' : '';
}

/** Building takes over the button, so it takes over the text too. */
function buildPrompt({ text, item, isPossible, canTurn }: BuildView, touch: boolean): PromptLine {
  const line = { available: isPossible, item: item ?? null, building: true } as const;
  if (!isPossible) return { ...line, steps: [{ key: '', hold: false, text }] };
  const steps = [{ key: touch ? '' : 'E', hold: true, text }];
  if (!touch && canTurn) steps.push({ key: 'R', hold: false, text: 'Turn' });
  if (!touch) steps.push({ key: 'B', hold: false, text: 'Stop' });
  return { ...line, steps };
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
  return ping !== null && ping > SLOW_PING ? 'slow' : 'good';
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

/** A small mark that is only there while it applies. */
function createSign(name: IconName, label: string, tone: string): HTMLElement {
  return el(
    'span',
    { class: `sign ${tone}`, attributes: { role: 'img', 'aria-label': label, title: label } },
    [icon(name)],
  );
}

function createMeter(
  name: IconName,
  label: string,
  className: string,
): { root: HTMLElement; set: (fraction: number) => void } {
  const fill = el('div', { class: 'meter-fill' });
  const root = el(
    'div',
    { class: `meter ${className}`, attributes: { role: 'meter', 'aria-label': label } },
    [icon(name), el('div', { class: 'meter-track' }, [fill])],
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
