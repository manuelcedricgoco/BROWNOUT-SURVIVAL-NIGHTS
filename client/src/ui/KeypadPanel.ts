import type { SurvivalState } from '@brownout/shared';
import { lockedThing } from '../survival/locks';
import { PinEntry } from '../survival/PinEntry';
import { button, el, setText } from './dom';
import { iconButton } from './icons';

export interface KeypadCallbacks {
  press: () => void;
  enter: (code: string) => void;
  close: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/** The keypad beside the door of a strongroom. */
export class KeypadPanel {
  readonly root: HTMLElement;
  private readonly entry = new PinEntry(() => performance.now());
  private readonly title = el('h2');
  private readonly display = el('output', { class: 'keypad-display' });
  private readonly hint = el('p', { class: 'muted', attributes: { role: 'status' } });
  private readonly keys: readonly HTMLButtonElement[];
  private lock: string | null = null;

  constructor(private readonly callbacks: KeypadCallbacks) {
    const digit = (value: string): HTMLButtonElement => button(value, () => this.type(value));
    this.keys = [
      ...DIGITS.map(digit),
      iconButton('erase', 'Clear', () => this.entry.clear()),
      digit('0'),
    ];
    this.root = el('section', { class: 'panel keypad', attributes: { 'aria-label': 'Keypad' } }, [
      el('div', { class: 'inventory-head' }, [
        this.title,
        iconButton('close', 'Close', callbacks.close),
      ]),
      this.display,
      this.hint,
      el('div', { class: 'keypad-keys' }, [...this.keys]),
    ]);
    this.root.hidden = true;
    // Whoever has a keyboard types.
    document.addEventListener('keydown', this.onKey);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The building this is for, while it is open. */
  get target(): string | null {
    return this.isOpen ? this.lock : null;
  }

  /** Which building it is for, before it opens. */
  aim(lock: string): void {
    this.lock = lock;
    setText(this.title, `Keypad: ${lockedThing(lock)?.name ?? 'door'}`);
  }

  open(): void {
    this.entry.clear();
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
  }

  /** The server took a code for wrong. */
  refuse(refusal: { readonly triesLeft: number; readonly pause: number }): void {
    this.entry.refuse(refusal);
  }

  update({ clues }: Pick<SurvivalState, 'clues'>): void {
    if (!this.isOpen || this.lock === null) return;
    for (const key of this.keys) key.disabled = this.entry.isPaused;
    setText(this.display, this.entry.shown);
    setText(this.hint, this.entry.hint(clues.get(this.lock)));
  }

  dispose(): void {
    document.removeEventListener('keydown', this.onKey);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (!this.isOpen || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) this.type(event.key);
    else if (event.key === 'Backspace') this.entry.clear();
    else return;
    event.preventDefault();
  };

  private type(digit: string): void {
    if (this.entry.isPaused) return;
    this.callbacks.press();
    const code = this.entry.type(digit);
    if (code !== null) this.callbacks.enter(code);
  }
}
