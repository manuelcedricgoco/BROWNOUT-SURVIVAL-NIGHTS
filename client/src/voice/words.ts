import type { MicrophoneProblem } from './Microphone';
import type { VoiceView } from './VoiceChat';

const MICROPHONE_PROBLEMS: Readonly<Record<MicrophoneProblem, string>> = {
  unasked: 'Your microphone is on, but the browser needs your permission again.',
  blocked:
    'Your browser blocks the microphone. Allow it in the settings of this site, next to the address.',
  missing: 'No microphone was found. Plug one in.',
  busy: 'Your microphone did not start. Another program may be using it.',
  lost: 'Your microphone was disconnected or its permission was taken away.',
  silenced: 'Your device silences the microphone. It comes back by itself.',
  unsupported: 'This browser cannot use a microphone here.',
};

export const PRIVACY_NOTICE =
  'Voices go straight from player to player, so others in this room could see your IP address. Nothing is recorded.';
export const DEAD_NOTICE =
  'The dead hear your microphone: talking brings those near you, and shouting those further away. Your browser only tells the game whether you are quiet, talking or shouting. You can switch this off in the menu.';

/** What is wrong with voice chat, in one text, or null. `canRetry` is false when trying again is useless. */
export function describeTrouble(
  view: VoiceView,
): { readonly text: string; readonly canRetry: boolean } | null {
  const { microphoneProblem, playbackRefused, unreachable } = view;
  const lines: string[] = [];
  if (microphoneProblem) lines.push(MICROPHONE_PROBLEMS[microphoneProblem]);
  if (playbackRefused) lines.push('Click or tap anywhere to hear your teammates.');
  if (unreachable.length > 0) {
    lines.push(`No voice connection with ${unreachable.join(', ')}. A network may be blocking it.`);
  }
  if (lines.length === 0) return null;
  const helpless = microphoneProblem === 'silenced' || microphoneProblem === 'unsupported';
  const canRetry =
    playbackRefused || unreachable.length > 0 || (microphoneProblem !== null && !helpless);
  return { text: lines.join(' '), canRetry };
}
