/** Longer than this and a finger is resting, in milliseconds. */
export const LONGEST = 450;
/** The same for a finger that slid this far, in pixels. */
const SLIP = 14;

interface Spot {
  readonly x: number;
  readonly y: number;
}

interface Touch {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly timeStamp: number;
}

/** Tells a tap from a finger that looks around or walks. */
export class TapWatch {
  private first: Touch | null = null;

  down({ pointerId, clientX, clientY, timeStamp }: Touch): void {
    this.first ??= { pointerId, clientX, clientY, timeStamp };
  }

  move({ pointerId, clientX, clientY }: Touch): void {
    const { first } = this;
    if (first?.pointerId !== pointerId) return;
    if (Math.hypot(clientX - first.clientX, clientY - first.clientY) > SLIP) this.first = null;
  }

  /** Where the tap was, if this ends one. */
  up(touch: Touch): Spot | null {
    this.move(touch);
    const { first } = this;
    if (first?.pointerId !== touch.pointerId) return null;
    this.first = null;
    if (touch.timeStamp - first.timeStamp > LONGEST) return null;
    return { x: first.clientX, y: first.clientY };
  }

  /** Where a finger has stayed since it came down, if it has done so for long. Said once. */
  rest(now: number): Spot | null {
    const { first } = this;
    if (!first || now - first.timeStamp <= LONGEST) return null;
    this.first = null;
    return { x: first.clientX, y: first.clientY };
  }

  cancel(): void {
    this.first = null;
  }
}
