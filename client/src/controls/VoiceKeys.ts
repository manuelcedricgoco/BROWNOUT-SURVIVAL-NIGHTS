export interface VoiceKeyActions {
  readonly toggleMicrophone: () => void;
  readonly toggleSpeaker: () => void;
  readonly talk: (held: boolean) => void;
}

/** Keys for voice chat. Unlike all others they also work in menus, where talking goes on. */
export function listenForVoiceKeys(actions: VoiceKeyActions, signal: AbortSignal): void {
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (isTyping(event.target)) return;
      if (event.code === 'KeyM') actions.toggleMicrophone();
      else if (event.code === 'KeyN') actions.toggleSpeaker();
      else if (event.code === 'KeyV') actions.talk(true);
    },
    { signal },
  );
  document.addEventListener(
    'keyup',
    (event) => {
      if (event.code === 'KeyV') actions.talk(false);
    },
    { signal },
  );
  // The key can be let go in another window, and the player must not be heard by mistake.
  window.addEventListener('blur', () => actions.talk(false), { signal });
  document.addEventListener('visibilitychange', () => actions.talk(false), { signal });
}

/** Lists choose an entry by its first letter. */
function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !['range', 'checkbox'].includes(target.type);
  return target instanceof HTMLSelectElement;
}
