import {
  shareVoice,
  type VoiceLevel,
  type VoiceSignal,
  type VoiceSwitches,
} from '@brownout/shared';
import { listenTo, Loudness, type Ear } from './Loudness';
import {
  browserMicrophone,
  Microphone,
  type MicrophoneAccess,
  type MicrophoneProblem,
} from './Microphone';
import { Playback } from './Playback';
import { loadVoice, saveVoice, type VoicePreferences } from './preferences';
import { VoicePeer } from './VoicePeer';

const TICK_MS = 250;
/** How often it measures how loud the player is. */
const LISTEN_MS = 80;
/** The server answers a change within a few ticks. Until then it is not sent again. */
const ANNOUNCE_MS = 1000;
/** Signals share the limit of 60 messages a second with moving and fighting. */
const SIGNAL_GAP_MS = 100;
/** Push-to-talk keeps the microphone and the calls ready for the next word this long. */
const LINGER_MS = 15_000;

/** Tells a browser its own address as others see it. No sound passes through it. */
const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

export interface VoicePlayer extends VoiceSwitches {
  readonly displayName: string;
  readonly connected: boolean;
}

export interface VoiceView {
  /** "waiting" is on, but not heard yet, or not any more. */
  readonly microphone: 'off' | 'on' | 'talking' | 'waiting';
  readonly speaker: 'off' | 'on' | 'waiting';
  readonly microphoneProblem: MicrophoneProblem | null;
  /** The browser does not play sound before the player clicks or taps. */
  readonly playbackRefused: boolean;
  /** Teammates who should be connected and are not. */
  readonly unreachable: readonly string[];
  /** What the player has to agree to before anything goes on. */
  readonly asking: 'speaker' | 'microphone' | null;
  /** The dead can hear them right now. */
  readonly attracting: boolean;
  /** Session IDs of teammates who speak right now. */
  readonly speaking: ReadonlySet<string>;
}

export interface VoiceOptions {
  readonly sessionId: string;
  /** Everybody in the room, as the server has them. */
  readonly players: () => ReadonlyMap<string, VoicePlayer>;
  /** Whether the server listens at the moment. */
  readonly isOnline: () => boolean;
  readonly announce: (switches: VoiceSwitches) => void;
  readonly signal: (to: string, signal: VoiceSignal) => void;
  /** Tells the server how loud the player is, for the dead. */
  readonly tellLevel: (level: VoiceLevel) => void;
  readonly listen?: (track: MediaStreamTrack) => Ear | null;
  readonly microphone?: MicrophoneAccess;
  readonly playback?: (changed: () => void) => Playback;
  readonly connect?: () => RTCPeerConnection;
}

/**
 * Voice chat between everyone in a room, straight from browser to browser. Only the player's own choices
 * switch the microphone or the speaker; nothing that happens in the game comes here.
 */
export class VoiceChat {
  private preferences: VoicePreferences;
  private readonly microphone: Microphone;
  private readonly playback: Playback;
  private readonly peers = new Map<string, { peer: VoicePeer; unwantedSince: number | null }>();
  private readonly outbox: { to: string; signal: VoiceSignal }[] = [];
  private held = false;
  private heldUntil = 0;
  /** What the player wanted when they were told about addresses. */
  private question: 'microphone' | 'speaker' | 'talk' | null = null;
  private announcedAt = -Infinity;
  private announced: VoiceSwitches | null = null;
  private signalledAt = -Infinity;
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  /** Follows the recording that is open, to measure how loud it is. */
  private ear: { readonly track: MediaStreamTrack; readonly ear: Ear | null } | null = null;
  private loudness = new Loudness();
  /** What the server knows. It forgets when the connection is lost. */
  private level: VoiceLevel = 'quiet';
  private disposed = false;

  constructor(private readonly options: VoiceOptions) {
    const { asksAgain, ...preferences } = loadVoice();
    this.preferences = preferences;
    if (asksAgain) this.question = 'microphone';
    const changed = (): void => this.refresh();
    this.microphone = new Microphone(options.microphone ?? browserMicrophone, changed);
    this.playback = options.playback?.(changed) ?? new Playback(changed);
    this.playback.setOn(this.preferences.speaker);
  }

  /** Brings back what the player chose the last time. */
  start(): void {
    if (this.preferences.microphone) void this.microphone.restore();
    // A timer and not the render loop, which stops while the page is hidden.
    this.timers.push(
      setInterval(() => this.update(), TICK_MS),
      setInterval(() => this.listen(), LISTEN_MS),
    );
    this.update();
  }

  dispose(): void {
    this.disposed = true;
    for (const timer of this.timers) clearInterval(timer);
    this.ear?.ear?.close();
    this.ear = null;
    for (const { peer } of this.peers.values()) peer.close();
    this.peers.clear();
    this.playback.dispose();
    this.microphone.close();
  }

  toggleMicrophone(): void {
    const microphone = !this.preferences.microphone;
    if (microphone && !this.agree('microphone')) return;
    this.choose({ microphone });
    if (microphone) void this.microphone.open();
    else if (!this.held) this.microphone.close();
    this.refresh();
  }

  toggleSpeaker(): void {
    const speaker = !this.preferences.speaker;
    if (speaker && !this.agree('speaker')) return;
    this.choose({ speaker });
    this.playback.setOn(speaker);
    this.refresh();
  }

  /** Push-to-talk. It never changes what the player chose for the microphone. */
  talk(held: boolean): void {
    if (held === this.held) return;
    if (held && !this.agree('talk')) return;
    this.held = held;
    this.heldUntil = performance.now() + LINGER_MS;
    if (held && !this.preferences.microphone) void this.microphone.open();
    this.refresh();
  }

  /** Whether the dead hear the microphone. It leaves the microphone itself as it is. */
  setAttracts(attracts: boolean): void {
    this.choose({ attracts });
    this.listen();
  }

  get attracts(): boolean {
    return this.preferences.attracts;
  }

  /** After the player was told what others can see and hear. */
  answerQuestion(agreed: boolean): void {
    const { question } = this;
    this.question = null;
    if (!agreed || !question) return;
    this.accept(question);
    if (question === 'microphone') this.toggleMicrophone();
    if (question === 'speaker') this.toggleSpeaker();
  }

  /** Tries everything again that is on but does not work. */
  retry(): void {
    if (this.preferences.microphone && !this.microphone.track) void this.microphone.open();
    this.playback.retry();
    for (const { peer } of this.peers.values()) peer.retry(performance.now());
    this.refresh();
  }

  /** The player clicked, tapped or pressed a key, after which browsers allow sound. */
  touched(): void {
    this.playback.retry();
    this.ear?.ear?.wake();
  }

  receive(from: string, signal: VoiceSignal): void {
    const mate = this.options.players().get(from);
    // Answering gives away an address, so only who should be connected gets an answer.
    if (this.disposed || !mate || !shareVoice(this.switches, mate)) return;
    this.peerOf(from).receive(signal, performance.now());
  }

  get view(): VoiceView {
    const now = performance.now();
    const { microphone, speaker } = this.preferences;
    const { track, problem } = this.microphone;
    const live = track !== null && problem === null;
    const players = this.options.players();
    const speaking = new Set<string>();
    const unreachable: string[] = [];
    for (const [id, { peer, unwantedSince }] of this.peers) {
      if (peer.isSpeaking(now) && speaker) speaking.add(id);
      const mate = players.get(id);
      if (mate?.connected && unwantedSince === null && peer.isUnreachable(now)) {
        unreachable.push(mate.displayName);
      }
    }
    const refused = speaker && this.playback.refused;
    return {
      microphone: this.held && live ? 'talking' : !microphone ? 'off' : live ? 'on' : 'waiting',
      speaker: !speaker ? 'off' : refused ? 'waiting' : 'on',
      microphoneProblem: microphone || this.held ? problem : null,
      playbackRefused: refused,
      unreachable,
      asking:
        this.question === null ? null : this.question === 'speaker' ? 'speaker' : 'microphone',
      attracting: this.level !== 'quiet',
      speaking,
    };
  }

  /** What teammates are told: whether they can hear this player now, and are heard. */
  private get switches(): VoiceSwitches {
    const { track, problem } = this.microphone;
    const speaks = this.preferences.microphone || this.held;
    return {
      microphone: speaks && track !== null && problem === null,
      speaker: this.preferences.speaker,
    };
  }

  /** After a reload the server ignores a player until it knows who they are, and says so in the room state. */
  private get isOnline(): boolean {
    const { players, isOnline, sessionId } = this.options;
    return isOnline() && players().get(sessionId)?.connected === true;
  }

  private agree(question: NonNullable<typeof this.question>): boolean {
    const { informed, warned } = this.preferences;
    if (informed && (warned || question === 'speaker')) return true;
    // The same button again means yes, because a captured mouse cannot click the answer.
    if (this.question === question) {
      this.question = null;
      this.accept(question);
      return true;
    }
    this.question = question;
    return false;
  }

  private accept(question: NonNullable<typeof this.question>): void {
    this.choose(question === 'speaker' ? { informed: true } : { informed: true, warned: true });
  }

  private choose(changed: Partial<VoicePreferences>): void {
    this.preferences = { ...this.preferences, ...changed };
    saveVoice(this.preferences);
  }

  private update(): void {
    const now = performance.now();
    this.microphone.check();
    if (!this.held && !this.preferences.microphone && now > this.heldUntil) {
      if (this.microphone.track) this.microphone.close();
    }
    this.refresh();
    const players = this.options.players();
    for (const [id, mate] of players) {
      if (id === this.options.sessionId || !mate.connected) continue;
      if (shareVoice(this.switches, mate)) this.peerOf(id);
    }
    for (const [id, entry] of this.peers) {
      const mate = players.get(id);
      if (!mate) {
        this.hangUp(id);
        continue;
      }
      if (shareVoice(this.switches, mate)) entry.unwantedSince = null;
      else entry.unwantedSince ??= now;
      if (entry.unwantedSince !== null) {
        if (now - entry.unwantedSince > LINGER_MS) this.hangUp(id);
      } else if (mate.connected && this.isOnline) {
        entry.peer.update(now);
      }
    }
    this.deliver(now);
  }

  /** Measures how loud the player is, and tells the server when that changes. */
  private listen(): void {
    if (this.disposed) return;
    const track = this.switches.microphone ? this.microphone.track : null;
    const wanted = this.preferences.attracts ? track : null;
    if (this.ear && this.ear.track !== this.microphone.track) {
      this.ear.ear?.close();
      this.ear = null;
    }
    let level: VoiceLevel = 'quiet';
    if (wanted) {
      if (!this.ear) {
        this.ear = { track: wanted, ear: (this.options.listen ?? listenTo)(wanted) };
        this.loudness = new Loudness();
      }
      const { ear } = this.ear;
      if (ear) level = this.loudness.add(ear.level(), LISTEN_MS / 1000);
    }
    if (!this.isOnline) this.level = 'quiet';
    else if (level !== this.level) {
      this.level = level;
      this.options.tellLevel(level);
    }
  }

  /** Applies the switches at once, without waiting for the next tick. */
  private refresh(): void {
    if (this.disposed) return;
    const { switches } = this;
    const track = switches.microphone ? this.microphone.track : null;
    if (this.microphone.track) this.microphone.track.enabled = switches.microphone;
    const players = this.options.players();
    for (const [id, { peer }] of this.peers) peer.send(players.get(id)?.speaker ? track : null);
    this.announce(switches);
  }

  /** The room keeps the switches, also through a lost connection, so only differences are sent. */
  private announce(switches: VoiceSwitches): void {
    const now = performance.now();
    const known = this.options.players().get(this.options.sessionId);
    if (!known || !this.isOnline) return;
    const same = (other: VoiceSwitches | null): boolean =>
      other?.microphone === switches.microphone && other.speaker === switches.speaker;
    if (same(known) && same(this.announced ?? known)) return;
    if (same(this.announced) && now - this.announcedAt < ANNOUNCE_MS) return;
    this.announced = switches;
    this.announcedAt = now;
    this.options.announce(switches);
  }

  private peerOf(id: string): VoicePeer {
    const found = this.peers.get(id);
    if (found) return found.peer;
    const peer = new VoicePeer(
      {
        caller: this.options.sessionId < id,
        create: this.options.connect ?? (() => new RTCPeerConnection({ iceServers: ICE_SERVERS })),
        signal: (signal) => {
          // Only the latest matters: an older one belongs to a call that is over.
          const waiting = this.outbox.findIndex(({ to }) => to === id);
          if (waiting >= 0) this.outbox.splice(waiting, 1);
          this.outbox.push({ to: id, signal });
        },
        hear: (track) => this.playback.play(id, track),
      },
      performance.now(),
    );
    this.peers.set(id, { peer, unwantedSince: null });
    this.refresh();
    return peer;
  }

  private hangUp(id: string): void {
    this.peers.get(id)?.peer.close();
    this.peers.delete(id);
    this.playback.stop(id);
  }

  private deliver(now: number): void {
    if (!this.isOnline || now - this.signalledAt < SIGNAL_GAP_MS) return;
    // At most two a tick, well below the limit even with a full room.
    for (const { to, signal } of this.outbox.splice(0, 2)) this.options.signal(to, signal);
    this.signalledAt = now;
  }
}
