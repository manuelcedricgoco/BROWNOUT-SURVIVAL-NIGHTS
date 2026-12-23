import { BUTTON_SCALE, QUALITIES, type Quality, type Settings } from '../game/settings';
import { button, el } from './dom';
import { canUseFullscreen, enterFullscreen, isFullscreen, leaveFullscreen } from './fullscreen';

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
  ['Mouse', 'Aim and attack'],
  ['E', 'Interact'],
  ['Tab', 'Bag'],
  ['1 to 6', 'Use a quick slot'],
  ['Q', 'Next weapon'],
  ['R', 'Reload, or refuel a vehicle'],
  ['F', 'Flashlight or headlights'],
  ['H, B', 'Heal, load batteries'],
  ['M, N', 'Microphone, speaker'],
  ['V', 'Hold to talk'],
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
    changeSettings: (settings: Settings) => void;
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

    this.touchOnly = [
      slider(
        'Button size',
        settings.buttonScale,
        BUTTON_SCALE.min,
        BUTTON_SCALE.max,
        (buttonScale) => change({ buttonScale }),
      ),
      el('p', {
        class: 'muted',
        text: 'Move with your left thumb; tap Sprint, or push well past the stick, to run. Tap a slot at the bottom to use what is in it. Drag anywhere else to look around. You can keep aiming while you hold Attack. In a vehicle, the stick is throttle, brake and steering.',
      }),
    ];
    this.desktopOnly = [
      el(
        'dl',
        { class: 'keys' },
        DESKTOP_KEYS.flatMap(([key, action]) => [
          el('dt', { text: key }),
          el('dd', { text: action }),
        ]),
      ),
    ];
    this.root = el('section', { class: 'panel pause' }, [
      el('h2', { text: 'The dead do not pause.' }),
      el('div', { class: 'row' }, [
        button('Keep playing', options.resume, 'primary'),
        button('Leave match', options.leave),
      ]),
      slider('Look speed', settings.sensitivity, 0.2, 3, (sensitivity) => change({ sensitivity })),
      slider('Volume', settings.volume, 0, 1, (volume) => change({ volume })),
      el('label', { class: 'field' }, [el('span', { text: 'Graphics' }), quality]),
      el('label', { class: 'check' }, [frameRate, el('span', { text: 'Show frame rate' })]),
      ...this.touchOnly,
      ...this.desktopOnly,
      el('div', { class: 'row' }, [
        canUseFullscreen()
          ? button('Full screen', () => {
              void (isFullscreen() ? leaveFullscreen() : enterFullscreen(this.touch));
            })
          : null,
        button('Log out', options.logout),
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
