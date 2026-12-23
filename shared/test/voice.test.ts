import { describe, expect, it } from 'vitest';
import { MAX_SDP_LENGTH, shareVoice, voiceSchema, voiceSignalSchema } from '../src/index.js';

const voice = (microphone: boolean, speaker: boolean) => ({ microphone, speaker });

describe('who is connected by voice', () => {
  it.each([
    ['nobody listens', voice(true, false), voice(true, false), false],
    ['one speaks and the other listens', voice(true, false), voice(false, true), true],
    ['one listens and the other is off', voice(false, true), voice(false, false), false],
    ['both are off', voice(false, false), voice(false, false), false],
    // So that holding push-to-talk is heard from the first word.
    ['both listen', voice(false, true), voice(false, true), true],
  ])('%s', (_name, a, b, expected) => {
    expect(shareVoice(a, b)).toBe(expected);
    expect(shareVoice(b, a)).toBe(expected);
  });
});

describe('voice messages', () => {
  it('carry two independent switches', () => {
    expect(voiceSchema.safeParse(voice(true, false)).success).toBe(true);
    expect(voiceSchema.safeParse({ microphone: 1, speaker: true }).success).toBe(false);
  });

  it('carry descriptions of a call, and nothing else', () => {
    const to = 'abc';
    const accepted = (signal: unknown): boolean =>
      voiceSignalSchema.safeParse({ to, signal }).success;
    expect(accepted({ type: 'hello' })).toBe(true);
    expect(accepted({ type: 'offer', call: 7, sdp: 'v=0' })).toBe(true);
    expect(accepted({ type: 'answer', call: 7, sdp: 'v=0' })).toBe(true);
    expect(accepted({ type: 'offer', call: 7, sdp: 'x'.repeat(MAX_SDP_LENGTH + 1) })).toBe(false);
    expect(accepted({ type: 'offer', sdp: 'v=0' })).toBe(false);
    expect(accepted({ type: 'other' })).toBe(false);
    expect(voiceSignalSchema.safeParse({ to: '', signal: { type: 'hello' } }).success).toBe(false);
  });
});
