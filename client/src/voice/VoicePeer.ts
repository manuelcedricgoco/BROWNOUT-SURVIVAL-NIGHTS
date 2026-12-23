import type { VoiceSignal } from '@brownout/shared';
import { compactSdp } from './sdp';

/** Longest wait for all addresses. Later ones are rarely needed. */
const GATHER_MS = 1500;
/** Networks change, for example from Wi-Fi to mobile data. Short breaks mend themselves. */
const BREAK_MS = 6000;
/** A call that is not there by then will not come. */
const ANSWER_MS = 15_000;
const RETRY_MS = { first: 1500, longest: 20_000 } as const;
/** After this many failures, or this long, the player hears about it. */
const PATIENCE = { failures: 2, ms: 20_000 } as const;
/** Loudness of speech, 0 to 1, and how long ago it may be, in milliseconds. */
const SPEECH = { level: 0.015, recent: 400 } as const;

export interface PeerOptions {
  /** Only one side starts calls, or both would do so at once. */
  readonly caller: boolean;
  readonly create: () => RTCPeerConnection;
  readonly signal: (signal: VoiceSignal) => void;
  /** Their voice, silent until they speak. Called again for every new call. */
  readonly hear: (track: MediaStreamTrack) => void;
}

/**
 * The connection to one teammate. The call carries sound both ways from the start, so switching a
 * microphone on or off never needs another negotiation, and failures start a new call.
 */
export class VoicePeer {
  private connection: RTCPeerConnection | null = null;
  private sender: RTCRtpSender | null = null;
  private track: MediaStreamTrack | null = null;
  private call = 0;
  private startedAt = 0;
  private brokenAt: number | null = null;
  private failures = 0;
  private heard = { timestamp: 0, at: 0 };
  private retryAt: number;
  private troubleSince: number;
  connected = false;

  constructor(
    private readonly options: PeerOptions,
    now: number,
  ) {
    this.troubleSince = now;
    // Whoever waits for a call gives the other side time to notice them too.
    this.retryAt = options.caller ? now : now + RETRY_MS.first;
  }

  /** Whether it has been trying for longer than anybody would wait. */
  isUnreachable(now: number): boolean {
    if (this.connected) return false;
    return this.failures >= PATIENCE.failures || now - this.troubleSince > PATIENCE.ms;
  }

  /** Null sends nothing. */
  send(track: MediaStreamTrack | null): void {
    if (track === this.track) return;
    this.track = track;
    this.apply();
  }

  isSpeaking(now: number): boolean {
    const receiver = this.connection?.getReceivers()[0];
    const [source] = receiver?.getSynchronizationSources?.() ?? [];
    if (!source || !this.connected) return false;
    // Browsers do not agree on when these times begin, so only a change counts.
    if (source.timestamp !== this.heard.timestamp) {
      this.heard = { timestamp: source.timestamp, at: now };
    }
    return (source.audioLevel ?? 0) > SPEECH.level && now - this.heard.at < SPEECH.recent;
  }

  update(now: number): void {
    if (this.brokenAt !== null && now - this.brokenAt > BREAK_MS) this.fail(now);
    if (this.connection && !this.connected && this.brokenAt === null) {
      if (now - this.startedAt > ANSWER_MS) this.fail(now);
    }
    if (this.connection || now < this.retryAt) return;
    this.retryAt = now + this.pause;
    if (this.options.caller) void this.start(now);
    else this.options.signal({ type: 'hello' });
  }

  retry(now: number): void {
    if (this.connected) return;
    this.close();
    this.failures = 0;
    this.troubleSince = now;
    this.retryAt = now;
    this.update(now);
  }

  receive(signal: VoiceSignal, now: number): void {
    switch (signal.type) {
      case 'hello':
        // They have no call: the last one failed, or they reloaded the page. They may have said so just before a
        // new one reached them.
        if (!this.options.caller) return;
        if (this.connection && now - this.startedAt < RETRY_MS.first * 2) return;
        void this.start(now);
        break;
      case 'offer':
        if (!this.options.caller) void this.answer(signal.call, signal.sdp, now);
        break;
      case 'answer':
        if (!this.options.caller || signal.call !== this.call) return;
        this.attempt(async (connection) => {
          if (connection.signalingState !== 'have-local-offer') return;
          await connection.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        }, now);
        break;
    }
  }

  close(): void {
    const { connection } = this;
    this.connection = null;
    this.sender = null;
    this.connected = false;
    this.brokenAt = null;
    connection?.close();
  }

  private get pause(): number {
    return Math.min(RETRY_MS.longest, RETRY_MS.first * 2 ** this.failures);
  }

  private start(now: number): void {
    const connection = this.open(now);
    // Any number that the call before it did not have. An answer to an older call must not count.
    this.call = (this.call + 1 + Math.floor(Math.random() * 1e6)) % 1e9;
    const { call } = this;
    const transceiver = connection.addTransceiver('audio', { direction: 'sendrecv' });
    preferOpus(transceiver);
    this.sender = transceiver.sender;
    this.apply();
    this.attempt(async () => {
      await connection.setLocalDescription();
      await gathered(connection);
      if (connection !== this.connection) return;
      this.options.signal({ type: 'offer', call, sdp: localSdp(connection) });
    }, now);
  }

  private answer(call: number, sdp: string, now: number): void {
    const connection = this.open(now);
    this.call = call;
    this.attempt(async () => {
      await connection.setRemoteDescription({ type: 'offer', sdp });
      const [transceiver] = connection.getTransceivers();
      if (!transceiver) throw new Error('The call has no sound');
      transceiver.direction = 'sendrecv';
      this.sender = transceiver.sender;
      this.apply();
      await connection.setLocalDescription();
      await gathered(connection);
      if (connection !== this.connection) return;
      this.options.signal({ type: 'answer', call, sdp: localSdp(connection) });
    }, now);
  }

  private open(now: number): RTCPeerConnection {
    this.close();
    const connection = this.options.create();
    this.connection = connection;
    this.startedAt = now;
    connection.addEventListener('track', ({ track }) => {
      if (connection === this.connection) this.options.hear(track);
    });
    connection.addEventListener('connectionstatechange', () => {
      if (connection !== this.connection) return;
      const time = performance.now();
      const { connectionState } = connection;
      if (connectionState === 'connected') {
        this.connected = true;
        this.brokenAt = null;
        this.failures = 0;
      } else if (connectionState === 'disconnected') {
        this.brokenAt ??= time;
      } else if (connectionState === 'failed') {
        this.fail(time);
      }
    });
    return connection;
  }

  /** Runs a step of the negotiation. What goes wrong in a call that was replaced does not matter. */
  private attempt(step: (connection: RTCPeerConnection) => Promise<void>, now: number): void {
    const { connection } = this;
    if (!connection) return;
    step(connection).catch((error: unknown) => {
      if (connection !== this.connection) return;
      console.warn('Voice call failed:', error);
      this.fail(now);
    });
  }

  private fail(now: number): void {
    if (this.connected) this.troubleSince = now;
    this.close();
    this.failures += 1;
    this.retryAt = now + this.pause;
  }

  private apply(): void {
    // Refused only when the call is already over.
    void this.sender?.replaceTrack(this.track).catch(() => undefined);
  }
}

function localSdp(connection: RTCPeerConnection): string {
  return compactSdp(connection.localDescription?.sdp ?? '');
}

/** One message with all addresses, instead of many that would use up what a player may send. */
function gathered(connection: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (connection.iceGatheringState === 'complete') return resolve();
    const timer = setTimeout(resolve, GATHER_MS);
    connection.addEventListener('icegatheringstatechange', () => {
      if (connection.iceGatheringState !== 'complete') return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Every browser has it. Leaving out the rest makes the description much shorter. */
function preferOpus(transceiver: RTCRtpTransceiver): void {
  if (typeof RTCRtpReceiver === 'undefined') return;
  const codecs = RTCRtpReceiver.getCapabilities('audio')?.codecs ?? [];
  const opus = codecs.filter(({ mimeType }) => mimeType.toLowerCase() === 'audio/opus');
  if (opus.length > 0) transceiver.setCodecPreferences?.(opus);
}
