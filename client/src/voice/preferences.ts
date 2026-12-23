/** What the player chose for voice chat on this device. Sound is never stored anywhere. */
export interface VoicePreferences {
  readonly microphone: boolean;
  readonly speaker: boolean;
  /** They know that teammates can see their IP address. */
  readonly informed: boolean;
}

/** Apart from the other settings, so changing one of those cannot bring back an old choice. */
const KEY = 'brownout.voice';

export function loadVoice(): VoicePreferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VoicePreferences>;
    const informed = stored.informed === true;
    return {
      microphone: informed && stored.microphone === true,
      speaker: informed && stored.speaker === true,
      informed,
    };
  } catch {
    return { microphone: false, speaker: false, informed: false };
  }
}

export function saveVoice(preferences: VoicePreferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Private browsing can refuse storage; the choice still applies to this match.
  }
}
