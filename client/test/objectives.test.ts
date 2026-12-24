import { SurvivalState } from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { currentObjectives, duskWarning } from '../src/survival/objectives';

describe('what to do', () => {
  it('is three things by day and by night, and nothing before and after', () => {
    const state = new SurvivalState();
    Object.assign(state, { scrapRequired: 6, scrapDelivered: 6, fuelRequired: 2 });
    for (const phase of ['day', 'night'] as const) {
      state.phase = phase;
      expect(currentObjectives(state)).toMatchObject([
        { icon: 'repair', count: '6/6', done: true },
        { icon: 'fuel', count: '0/2', done: false },
        { icon: 'boards', count: '0/3', done: false },
      ]);
    }
    for (const phase of ['lobby', 'dawn', 'ended'] as const) {
      state.phase = phase;
      expect(currentObjectives(state)).toEqual([]);
    }
  });
});

describe('the warning before dusk', () => {
  it('comes 75 seconds ahead, by day only', () => {
    expect(duskWarning({ phase: 'day', phaseRemaining: 75.2 })).toBeNull();
    expect(duskWarning({ phase: 'day', phaseRemaining: 74.95 })).toBe('Dusk in 75 s. Head back.');
    // For someone who joins late.
    expect(duskWarning({ phase: 'day', phaseRemaining: 12 })).toBe('Dusk in 12 s. Head back.');
    expect(duskWarning({ phase: 'night', phaseRemaining: 20 })).toBeNull();
    expect(duskWarning({ phase: 'day', phaseRemaining: 0 })).toBeNull();
  });
});
