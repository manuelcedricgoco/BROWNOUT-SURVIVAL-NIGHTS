export type MicrophoneProblem =
  /** The browser has to ask first, and may only do so when the player wants it. */
  | 'unasked'
  | 'blocked'
  | 'missing'
  | 'busy'
  /** It worked, and then the browser or the device took it away. */
  | 'lost'
  /** The device silences it for now, for example during a phone call. */
  | 'silenced'
  | 'unsupported';

export interface MicrophoneAccess {
  readonly permission: () => Promise<PermissionState>;
  /** Null where the browser cannot record at all. */
  readonly record: (() => Promise<MediaStream>) | null;
}

export const browserMicrophone: MicrophoneAccess = {
  permission: async () => {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      return status.state;
    } catch {
      // Not every browser tells. Asking again is the safe answer.
      return 'prompt';
    }
  },
  // Missing on pages that are not secure.
  record:
    typeof navigator !== 'undefined' && 'mediaDevices' in navigator
      ? () =>
          navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          })
      : null,
};

/** The device itself. It is only open while it is needed, so the browser's own sign tells the truth. */
export class Microphone {
  private stream: MediaStream | null = null;
  private opening = false;
  /** Goes up with every closing, so a recording that starts too late is stopped again. */
  private generation = 0;
  problem: MicrophoneProblem | null = null;

  constructor(
    private readonly access: MicrophoneAccess,
    private readonly changed: () => void,
  ) {}

  /** Null while it is closed, still opening, or taken away. */
  get track(): MediaStreamTrack | null {
    return this.stream?.getAudioTracks()[0] ?? null;
  }

  /** Opens it without a question from the browser, or notes that one is needed. */
  async restore(): Promise<void> {
    const { generation } = this;
    const permission = await this.access.permission();
    if (generation !== this.generation || this.stream) return;
    if (permission === 'granted') return this.open();
    this.fail(permission === 'denied' ? 'blocked' : 'unasked');
  }

  /** The browser may ask the player for permission. */
  async open(): Promise<void> {
    if (this.stream || this.opening) return;
    if (!this.access.record) return this.fail('unsupported');
    const { generation } = this;
    this.opening = true;
    this.problem = null;
    this.changed();
    try {
      const stream = await this.access.record();
      if (generation !== this.generation) {
        stop(stream);
        return;
      }
      this.opening = false;
      this.stream = stream;
      this.watch(stream);
      this.changed();
    } catch (error) {
      if (generation === this.generation) this.fail(problemOf(error));
    }
  }

  close(): void {
    this.generation += 1;
    this.opening = false;
    this.problem = null;
    if (this.stream) stop(this.stream);
    this.stream = null;
    this.changed();
  }

  /** Call now and then: not every way to lose a microphone comes with an event. */
  check(): void {
    if (this.track?.readyState === 'ended') this.fail('lost');
  }

  private watch(stream: MediaStream): void {
    const { track } = this;
    if (!track) return this.fail('missing');
    const current = (): boolean => this.stream === stream;
    if (track.muted) this.problem = 'silenced';
    track.addEventListener('ended', () => {
      if (current()) this.fail('lost');
    });
    track.addEventListener('mute', () => {
      if (!current()) return;
      this.problem = 'silenced';
      this.changed();
    });
    track.addEventListener('unmute', () => {
      if (!current()) return;
      this.problem = null;
      this.changed();
    });
  }

  private fail(problem: MicrophoneProblem): void {
    if (this.stream) stop(this.stream);
    this.stream = null;
    this.opening = false;
    this.problem = problem;
    this.changed();
  }
}

function stop(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

function problemOf(error: unknown): MicrophoneProblem {
  switch (error instanceof Error ? error.name : '') {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'blocked';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'missing';
    default:
      return 'busy';
  }
}
