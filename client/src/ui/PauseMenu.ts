import { BUTTON_SCALE, QUALITIES, type Quality, type Settings } from '../game/settings';
import { el } from './dom';
import { canUseFullscreen, enterFullscreen, isFullscreen, leaveFullscreen } from './fullscreen';
import { icon, labelledButton } from './icons';
import { roomCode } from './RoomCode';

const QUALITY_LABELS: Readonly<Record<Quality, string>> = {
  auto: 'Automatic',
  low: 'Low, for older devices',
  medium: 'Medium',
  high: 'High, with shadows',
};

const DESKTOP_KEYS: readonly (readonly [string, string])[] = [
  ['WASD', 'Move or steer'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['Mouse', 'Aim and attack, use what you point at, or sound the horn'],
  ['E', 'Interact'],
  ['Tab', 'Bag'],
  ['G', 'Map'],
  ['1 to 6', 'Use a quick slot'],
  ['Q', 'Next weapon'],
  ['T', 'Take something to throw, or put it away'],
  ['C', 'Shout to teammates; the dead hear it too'],
  ['B', 'Build, or stop building'],
  ['R', 'Reload, refuel a vehicle, or turn what you build'],
  ['F', 'Flashlight or headlights'],
  ['H, L', 'Heal, load batteries'],
  ['M, N', 'Microphone, speaker'],
  ['Esc', 'This menu'],
];

/** The match goes on behind this menu, because other people are playing it. */
export class PauseMenu {
  readonly root: HTMLElement;
  private touch = false;
  private readonly touchOnly: readonly HTMLElement[];
  private readonly desktopOnly: readonly HTMLElement[];

  constructor(options: {
    settings: Settings;
    /** For whoever left, by accident or not, to come back with. */
    roomCode: string;
    /** The switches of voice chat. This menu only gives them a place. */
    voice: Node;
    /** The others in the room, to report or block. */
    players: Node;
    changeSettings: (settings: Settings) => void;
    /** Whether the dead hear the microphone. */
    attracts: boolean;
    setAttracts: (attracts: boolean) => void;
    openGuide: () => void;
    resume: () => void;
    leave: () => void;
    logout: () => void;
  }) {
    const { settings } = options;
    const change = (next: Partial<Settings>): void => {
      Object.assign(settings, next);
      options.changeSettings(settings);
    };
    const quality = el(
      'select',
      {},
      QUALITIES.map((value) =>
        el('option', { text: QUALITY_LABELS[value], attributes: { value } }),
      ),
    );
    quality.value = settings.quality;
    quality.addEventListener('change', () => {
      const chosen = QUALITIES.find((value) => value === quality.value);
      if (chosen) change({ quality: chosen });
    });

    const frameRate = el('input', { attributes: { type: 'checkbox' } });
    frameRate.checked = settings.showPerformance;
    frameRate.addEventListener('change', () => change({ showPerformance: frameRate.checked }));

    const attracts = el('input', { attributes: { type: 'checkbox' } });
    attracts.checked = options.attracts;
    attracts.addEventListener('change', () => options.setAttracts(attracts.checked));

    this.touchOnly = [
      slider(
        'Button size',
        settings.buttonScale,
        BUTTON_SCALE.min,
        BUTTON_SCALE.max,
        (buttonScale) => change({ buttonScale }),
      ),
      help('Buttons', [
        el('p', {
          text: 'Tap on doors and things to use them. Move with your left thumb; tap the runner, or push well past the stick, to run. Tap a slot at the bottom to use what is in it. Drag anywhere else to look around. You can keep aiming while you hold the red button. The curved arrow takes something in hand, and the red button throws it. In a vehicle, the stick is throttle, brake and steering.',
        }),
      ]),
    ];
    this.desktopOnly = [
      help('Keys', [
        el(
          'dl',
          { class: 'keys' },
          DESKTOP_KEYS.flatMap(([key, action]) => [
            el('dt', { text: key }),
            el('dd', { text: action }),
          ]),
        ),
      ]),
    ];
    this.root = el('section', { class: 'panel pause' }, [
      el('h2', { text: 'The dead do not pause.' }),
      el('div', { class: 'row' }, [
        labelledButton('play', 'Keep playing', options.resume, 'primary'),
        labelledButton('exit', 'Leave match', options.leave),
      ]),
      el('div', { class: 'menu-room' }, [
        roomCode(options.roomCode),
        el('p', { class: 'muted', text: 'Whoever left can come back with this code.' }),
      ]),
      el('div', { class: 'menu-voice' }, [
        options.voice,
        el('label', { class: 'check' }, [
          attracts,
          el('span', { text: 'The dead hear my microphone' }),
        ]),
      ]),
      options.players,
      slider('Look speed', settings.sensitivity, 0.2, 3, (sensitivity) => change({ sensitivity })),
      slider('Volume', settings.volume, 0, 1, (volume) => change({ volume })),
      el('label', { class: 'field' }, [el('span', { text: 'Graphics' }), quality]),
      el('label', { class: 'check' }, [frameRate, el('span', { text: 'Show frame rate' })]),
      labelledButton('help', 'How to play', options.openGuide),
      ...this.touchOnly,
      ...this.desktopOnly,
      el('div', { class: 'row' }, [
        canUseFullscreen()
          ? labelledButton('fullScreen', 'Full screen', () => {
              void (isFullscreen() ? leaveFullscreen() : enterFullscreen(this.touch));
            })
          : null,
        labelledButton('exit', 'Log out', options.logout),
      ]),
    ]);
    this.root.hidden = true;
  }

  setTouch(touch: boolean): void {
    this.touch = touch;
    for (const element of this.touchOnly) element.hidden = !touch;
    for (const element of this.desktopOnly) element.hidden = touch;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  setOpen(open: boolean): void {
    this.root.hidden = !open;
  }
}

/** Out of the way until somebody asks for it. */
function help(title: string, content: readonly Node[]): HTMLElement {
  return el('details', { class: 'help' }, [
    el('summary', {}, [icon('keys'), el('span', { text: title })]),
    ...content,
  ]);
}

function slider(
  label: string,
  value: number,
  min: number,
  max: number,
  onChange: (value: number) => void,
): HTMLElement {
  const input = el('input', {
    attributes: { type: 'range', min: String(min), max: String(max), step: '0.05' },
  });
  input.value = String(value);
  input.addEventListener('input', () => onChange(input.valueAsNumber));
  return el('label', { class: 'field' }, [el('span', { text: label }), input]);
}
