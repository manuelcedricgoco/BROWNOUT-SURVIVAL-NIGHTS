import { GRAPHICS_LEVELS, type GraphicsLevel } from '../scenes/graphics';

export type Quality = 'auto' | GraphicsLevel;
export const QUALITIES: readonly Quality[] = ['auto', ...GRAPHICS_LEVELS];

export interface Settings {
  /** Multiplies mouse and touch look speed. */
  sensitivity: number;
  /** 0 to 1. */
  volume: number;
  quality: Quality;
  /** Multiplies the size of the touch buttons. */
  buttonScale: number;
  /** Shows the frame rate during a match. */
  showPerformance: boolean;
  /** The instructions were closed once, so they no longer open by themselves. */
  guideSeen: boolean;
}

export const BUTTON_SCALE = { min: 0.8, max: 1.3 } as const;

const KEY = 'brownout.settings';
const DEFAULTS: Readonly<Settings> = {
  sensitivity: 1,
  volume: 0.7,
  quality: 'auto',
  buttonScale: 1,
  showPerformance: false,
  guideSeen: false,
};

/** Preferences for this device. They are not worth a database write. */
export function loadSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const within = (value: unknown, min: number, max: number, fallback: number): number =>
      typeof value === 'number' && value >= min && value <= max ? value : fallback;
    return {
      sensitivity: within(stored.sensitivity, 0.2, 3, DEFAULTS.sensitivity),
      volume: within(stored.volume, 0, 1, DEFAULTS.volume),
      quality: QUALITIES.find((quality) => quality === stored.quality) ?? DEFAULTS.quality,
      buttonScale: within(
        stored.buttonScale,
        BUTTON_SCALE.min,
        BUTTON_SCALE.max,
        DEFAULTS.buttonScale,
      ),
      showPerformance: stored.showPerformance === true,
      guideSeen: stored.guideSeen === true,
    };
  } catch {
    // Blocked storage or a damaged value must not stop the game.
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing can refuse storage; the settings still apply to this match.
  }
}
