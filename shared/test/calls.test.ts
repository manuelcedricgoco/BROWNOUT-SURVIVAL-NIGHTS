import { describe, expect, it } from 'vitest';
import {
  hornSchema,
  readyThrowSchema,
  VOICE_LEVELS,
  voiceLevelSchema,
  type VoiceLevel,
} from '../src/index.js';

describe('messages about throwing and noise', () => {
  it('name a slot to throw from, or nothing', () => {
    expect(readyThrowSchema.safeParse({ slot: 0 }).success).toBe(true);
    expect(readyThrowSchema.safeParse({ slot: null }).success).toBe(true);
    for (const slot of [-1, 1.5, 999, '1', undefined]) {
      expect(readyThrowSchema.safeParse({ slot }).success, `${slot}`).toBe(false);
    }
  });

  it('switch the horn on or off', () => {
    expect(hornSchema.safeParse({ on: true }).success).toBe(true);
    expect(hornSchema.safeParse({ on: 1 }).success).toBe(false);
  });

  it('carry how loud a microphone is only as a word', () => {
    const accepted = (level: unknown): boolean => voiceLevelSchema.safeParse({ level }).success;
    expect(VOICE_LEVELS.every((level: VoiceLevel) => accepted(level))).toBe(true);
    for (const level of [0.4, 'loud', '', null]) expect(accepted(level), `${level}`).toBe(false);
  });
});
