/** What the player chose for voice chat on this device. Sound is never stored anywhere. */
export interface VoicePreferences {
  readonly microphone: boolean;
  readonly speaker: boolean;
  /** They know that teammates can see their IP address. */
  readonly informed: boolean;
  /** They know that the dead come when they talk. */
  readonly warned: boolean;
  /** Whether the dead hear their microphone. */
  readonly attracts: boolean;
}

/** Apart from the other settings, so changing one of those cannot bring back an old choice. */
const KEY = 'brownout.voice';

/** `asksAgain` is for who had the microphone on before the dead could hear it. */
export function loadVoice(): VoicePreferences & { readonly asksAgain: boolean } {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VoicePreferences>;
    const informed = stored.informed === true;
    const warned = informed && stored.warned === true;
    const microphone = informed && stored.microphone === true;
    return {
      microphone: microphone && warned,
      speaker: informed && stored.speaker === true,
      informed,
      warned,
      attracts: stored.attracts !== false,
      asksAgain: microphone && !warned,
    };
  } catch {
    return {
      ...{ microphone: false, speaker: false, informed: false },
      ...{ warned: false, attracts: true, asksAgain: false },
    };
  }
}

export function saveVoice(preferences: VoicePreferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Private browsing can refuse storage; the choice still applies to this match.
  }
}
