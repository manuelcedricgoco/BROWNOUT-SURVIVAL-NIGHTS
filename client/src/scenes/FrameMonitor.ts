const WINDOW_SECONDS = 2;

export interface FrameReport {
  /** Average over the last two seconds. */
  readonly fps: number;
  /** The longest frame in that time, in milliseconds. Shows stutter an average hides. */
  readonly slowest: number;
}

/** Measures how smoothly the game really runs. */
export class FrameMonitor {
  private frames = 0;
  private seconds = 0;
  private slowest = 0;

  /** Returns a report every two seconds and null in between. */
  add(deltaSeconds: number): FrameReport | null {
    this.frames += 1;
    this.seconds += deltaSeconds;
    this.slowest = Math.max(this.slowest, deltaSeconds);
    if (this.seconds < WINDOW_SECONDS) return null;
    const report = { fps: this.frames / this.seconds, slowest: this.slowest * 1000 };
    this.reset();
    return report;
  }

  /** Forgets the current window, for example after the page was in the background. */
  reset(): void {
    this.frames = 0;
    this.seconds = 0;
    this.slowest = 0;
  }
}
