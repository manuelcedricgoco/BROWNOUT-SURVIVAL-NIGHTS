import { PIN_LENGTH } from '@brownout/shared';

/** After this long without an answer one can type again. */
const ANSWER_MS = 3000;

/** What someone types at a keypad. Whether it is right is for the server to say. */
export class PinEntry {
  private code = '';
  private message = '';
  private waitingUntil = 0;
  private pausedUntil = 0;

  constructor(private readonly now: () => number) {}

  /** The digits so far, with a dash for each that is missing. */
  get shown(): string {
    return this.code.padEnd(PIN_LENGTH, '–').split('').join(' ');
  }

  get isPaused(): boolean {
    return this.now() < Math.max(this.waitingUntil, this.pausedUntil);
  }

  /** `known` is the code, once anyone has found it. */
  hint(known: string | undefined): string {
    const pause = Math.ceil((this.pausedUntil - this.now()) / 1000);
    if (pause > 0) return `Alarm! Locked for ${pause} s.`;
    if (this.message) return this.message;
    return known
      ? `The note says ${known}.`
      : 'Nobody has found the code yet. Look for a note here or in the next town.';
  }

  /** Returns the code once it is complete, or null. */
  type(digit: string): string | null {
    if (this.isPaused || !/^\d$/.test(digit) || this.code.length >= PIN_LENGTH) return null;
    this.message = '';
    this.code += digit;
    if (this.code.length < PIN_LENGTH) return null;
    this.waitingUntil = this.now() + ANSWER_MS;
    return this.code;
  }

  clear(): void {
    this.code = '';
    this.message = '';
    this.waitingUntil = 0;
  }

  refuse({ triesLeft, pause }: { readonly triesLeft: number; readonly pause: number }): void {
    this.clear();
    if (pause > 0) this.pausedUntil = this.now() + pause * 1000;
    else this.message = `Wrong code. ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.`;
  }
}
