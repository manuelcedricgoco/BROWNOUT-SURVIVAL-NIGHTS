import type { VoiceView } from '../voice/VoiceChat';
import { DEAD_NOTICE, describeTrouble, PRIVACY_NOTICE } from '../voice/words';
import { button, el, setText } from './dom';
import { voiceIcon } from './icons';

export interface VoiceBarCallbacks {
  toggleMicrophone: () => void;
  toggleSpeaker: () => void;
  talk: (held: boolean) => void;
  answer: (agreed: boolean) => void;
  retry: () => void;
}

const MICROPHONE_STATES: Readonly<Record<VoiceView['microphone'], string>> = {
  off: 'off',
  on: 'on',
  talking: 'on while you hold',
  waiting: 'on, but not working',
};
const SPEAKER_STATES: Readonly<Record<VoiceView['speaker'], string>> = {
  off: 'off',
  on: 'on',
  waiting: 'on, but not working',
};

/** How long a warning stays open. A mark that opens it again remains until the trouble is over. */
const TROUBLE_MS = 12_000;

/** The switches for voice chat. They stay on the screen in every menu and show the true state. */
export class VoiceBar {
  readonly root: HTMLElement;
  private readonly microphone: HTMLButtonElement;
  private readonly speaker: HTMLButtonElement;
  private readonly hold: HTMLButtonElement;
  private readonly text = el('p');
  private readonly notice: HTMLElement;
  private readonly questionButtons: HTMLElement;
  private readonly retryButton: HTMLButtonElement;
  private readonly hint = el('p', { class: 'voice-hint' });
  private readonly more: HTMLButtonElement;
  private key = '';
  /** The trouble that was on the screen last, and until when it stays without being asked for. */
  private shown = { text: '', until: 0 };

  constructor(callbacks: VoiceBarCallbacks) {
    this.microphone = switchButton('M', callbacks.toggleMicrophone);
    this.speaker = switchButton('N', callbacks.toggleSpeaker);
    this.hold = el('button', {
      text: 'Talk',
      class: 'voice-talk',
      attributes: { type: 'button', 'aria-label': 'Hold to talk' },
    });
    this.hold.addEventListener('pointerdown', (event) => {
      this.hold.setPointerCapture(event.pointerId);
      callbacks.talk(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.hold.addEventListener(type, () => callbacks.talk(false));
    }
    this.questionButtons = el('div', { class: 'row' }, [
      button('Agree', () => callbacks.answer(true), 'primary'),
      button('Not now', () => callbacks.answer(false)),
    ]);
    this.retryButton = button('Try again', callbacks.retry);
    this.notice = el('div', { class: 'voice-notice', attributes: { role: 'alert' } }, [
      this.text,
      this.hint,
      this.questionButtons,
      this.retryButton,
    ]);
    this.notice.hidden = true;
    this.more = button('!', () => this.showTrouble(), 'voice-switch voice-more');
    this.more.setAttribute('aria-label', 'What is wrong with voice chat');
    this.root = el('div', { class: 'voice', attributes: { 'aria-label': 'Voice chat' } }, [
      el('div', { class: 'voice-switches' }, [this.microphone, this.speaker, this.hold, this.more]),
      this.notice,
    ]);
    // A long press must not open the browser's menu.
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  update(view: VoiceView): void {
    const now = performance.now();
    const trouble = describeTrouble(view);
    const text = trouble?.text ?? '';
    if (text !== this.shown.text) this.shown = { text, until: now + TROUBLE_MS };
    // It must be read, but not cover the street for the rest of the night.
    const open = trouble !== null && now < this.shown.until;
    const key = JSON.stringify([
      ...[view.microphone, view.speaker, view.asking, view.attracting],
      ...[trouble, open],
    ]);
    if (key === this.key) return;
    this.key = key;
    show(this.microphone, 'microphone', view.microphone, MICROPHONE_STATES[view.microphone]);
    this.microphone.classList.toggle('attracting', view.attracting);
    if (view.attracting) {
      this.microphone.append(voiceIcon('ear', true));
      this.microphone.title += '. The dead can hear you.';
    }
    show(this.speaker, 'speaker', view.speaker, SPEAKER_STATES[view.speaker]);
    this.hold.classList.toggle('held', view.microphone === 'talking');
    // Whoever is on all the time has nothing to hold.
    this.hold.hidden = view.microphone === 'on' || view.microphone === 'waiting';

    const asking = view.asking !== null;
    this.notice.hidden = !asking && !open;
    this.more.hidden = asking || trouble === null || open;
    this.notice.classList.toggle('trouble', !asking);
    const question =
      view.asking === 'microphone' ? `${PRIVACY_NOTICE} ${DEAD_NOTICE}` : PRIVACY_NOTICE;
    setText(this.text, asking ? question : text);
    setText(
      this.hint,
      asking ? 'Press the same key again to agree.' : 'Esc frees the mouse for this button.',
    );
    this.hint.hidden = !asking && !trouble?.canRetry;
    this.questionButtons.hidden = !asking;
    this.retryButton.hidden = asking || !trouble?.canRetry;
  }

  private showTrouble(): void {
    this.shown = { ...this.shown, until: performance.now() + TROUBLE_MS };
  }
}

function switchButton(key: string, onClick: () => void): HTMLButtonElement {
  const element = button('', onClick, 'voice-switch');
  element.dataset['key'] = key;
  // Keeps the keyboard with the game: Space would otherwise press this button again.
  element.addEventListener('mousedown', (event) => event.preventDefault());
  return element;
}

function show(
  element: HTMLButtonElement,
  kind: 'microphone' | 'speaker',
  state: string,
  words: string,
): void {
  const name = kind === 'microphone' ? 'Microphone' : 'Speaker';
  element.dataset['state'] = state;
  element.setAttribute('aria-pressed', String(state !== 'off'));
  element.setAttribute('aria-label', `${name} ${words}`);
  element.title = `${name} ${words}. Key: ${element.dataset['key'] ?? ''}`;
  element.replaceChildren(voiceIcon(kind, state !== 'off'));
}

/** Shown after the name of a teammate who can be heard. */
export function voiceMark(speaking: boolean): HTMLElement {
  return el(
    'span',
    {
      class: speaking ? 'voice-mark speaking' : 'voice-mark',
      attributes: { role: 'img', 'aria-label': speaking ? 'speaking' : 'microphone on' },
    },
    [voiceIcon('microphone', true)],
  );
}
