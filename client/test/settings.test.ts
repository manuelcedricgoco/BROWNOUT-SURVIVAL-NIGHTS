import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings } from '../src/game/settings';

let stored: string | null;

beforeEach(() => {
  stored = null;
  vi.stubGlobal('localStorage', {
    getItem: () => stored,
    setItem: (_key: string, value: string) => {
      stored = value;
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

it('remembers what the player chose', () => {
  const settings = { ...loadSettings(), quality: 'low', buttonScale: 1.2 } as const;
  saveSettings({ ...settings, showPerformance: true });
  expect(loadSettings()).toEqual({ ...settings, showPerformance: true });
});

it('keeps settings saved before the new ones existed', () => {
  stored = JSON.stringify({ sensitivity: 2, volume: 0.1, quality: 'high' });
  expect(loadSettings()).toEqual({
    sensitivity: 2,
    volume: 0.1,
    quality: 'high',
    buttonScale: 1,
    showPerformance: false,
    guideSeen: false,
  });
});

it('falls back to the defaults for damaged values and blocked storage', () => {
  stored = JSON.stringify({ sensitivity: 900, quality: 'ultra', buttonScale: 'big' });
  expect(loadSettings()).toMatchObject({ sensitivity: 1, quality: 'auto', buttonScale: 1 });
  stored = '{';
  expect(loadSettings().volume).toBe(0.7);
  vi.stubGlobal('localStorage', undefined);
  expect(loadSettings().volume).toBe(0.7);
  expect(() => saveSettings(loadSettings())).not.toThrow();
});
