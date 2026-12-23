/** Plays the voices of teammates. Browsers only allow it after a click, tap or key press on the page. */
export class Playback {
  private readonly voices = new Map<string, HTMLAudioElement>();
  private on = false;
  /** Set while the browser refuses to play anything. */
  refused = false;

  constructor(
    private readonly changed: () => void,
    private readonly create: () => HTMLAudioElement = () => new Audio(),
  ) {}

  play(id: string, track: MediaStreamTrack): void {
    this.stop(id);
    const audio = this.create();
    audio.srcObject = new MediaStream([track]);
    audio.muted = !this.on;
    this.voices.set(id, audio);
    this.begin(audio);
  }

  stop(id: string): void {
    const audio = this.voices.get(id);
    if (!audio) return;
    this.voices.delete(id);
    audio.pause();
    audio.srcObject = null;
  }

  setOn(on: boolean): void {
    this.on = on;
    if (!on) this.refused = false;
    for (const audio of this.voices.values()) {
      audio.muted = !on;
      if (on && audio.paused) this.begin(audio);
    }
  }

  /** Call when the player clicks, taps or presses a key. */
  retry(): void {
    if (!this.refused) return;
    this.refused = false;
    this.changed();
    for (const audio of this.voices.values()) if (audio.paused) this.begin(audio);
  }

  dispose(): void {
    for (const id of [...this.voices.keys()]) this.stop(id);
  }

  private begin(audio: HTMLAudioElement): void {
    audio.play().catch((error: unknown) => {
      // Stopping a voice before it began is no problem.
      if (!(error instanceof Error) || error.name !== 'NotAllowedError' || !this.on) return;
      this.refused = true;
      this.changed();
    });
  }
}
