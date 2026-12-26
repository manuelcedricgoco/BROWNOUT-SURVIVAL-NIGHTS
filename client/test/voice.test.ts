import type { VoiceLevel, VoiceSignal, VoiceSwitches } from '@brownout/shared';
import { MAX_SDP_LENGTH } from '@brownout/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MicrophoneAccess } from '../src/voice/Microphone';
import { Loudness } from '../src/voice/Loudness';
import type { Playback } from '../src/voice/Playback';
import { loadVoice, saveVoice } from '../src/voice/preferences';
import { compactSdp } from '../src/voice/sdp';
import { VoiceChat, type VoicePlayer } from '../src/voice/VoiceChat';
import { describeTrouble } from '../src/voice/words';

/** A device that can be unplugged. */
class FakeTrack extends EventTarget {
  enabled = true;
  muted = false;
  stopped = false;
  readyState = 'live';
  stop(): void {
    this.stopped = true;
  }
}

class FakeDevice implements MicrophoneAccess {
  readonly tracks: FakeTrack[] = [];
  state: PermissionState = 'granted';
  error: string | null = null;
  asked = 0;
  readonly permission = (): Promise<PermissionState> => Promise.resolve(this.state);
  readonly record = (): Promise<MediaStream> => {
    this.asked += 1;
    if (this.error) {
      return Promise.reject(Object.assign(new Error('refused'), { name: this.error }));
    }
    const track = new FakeTrack();
    this.tracks.push(track);
    return Promise.resolve({
      getTracks: () => [track],
      getAudioTracks: () => [track],
    } as unknown as MediaStream);
  };
  get last(): FakeTrack {
    const track = this.tracks.at(-1);
    if (!track) throw new Error('The microphone was never opened');
    return track;
  }
}

/** One end of a call. Two of them connect when the answer arrives, unless the network is blocked. */
class FakeConnection extends EventTarget {
  static blocked = false;
  static all = new Map<string, FakeConnection>();
  private static count = 0;
  readonly id = `sdp-${(FakeConnection.count += 1)}`;
  connectionState = 'new';
  signalingState = 'stable';
  iceGatheringState = 'complete';
  localDescription: { sdp: string } | null = null;
  other: FakeConnection | null = null;
  sent: FakeTrack | null = null;
  private readonly transceiver = {
    direction: 'recvonly',
    sender: {
      replaceTrack: (track: FakeTrack | null) => {
        this.sent = track;
        return Promise.resolve();
      },
    },
  };
  constructor() {
    super();
    FakeConnection.all.set(this.id, this);
  }
  addTransceiver(): unknown {
    return this.transceiver;
  }
  getTransceivers(): unknown[] {
    return [this.transceiver];
  }
  getReceivers(): unknown[] {
    return [];
  }
  setLocalDescription(): Promise<void> {
    this.localDescription = { sdp: this.id };
    this.signalingState = this.other ? 'stable' : 'have-local-offer';
    return Promise.resolve();
  }
  setRemoteDescription({ type, sdp }: { type: string; sdp: string }): Promise<void> {
    this.other = FakeConnection.all.get(sdp) ?? null;
    if (type === 'answer' && !FakeConnection.blocked) {
      this.become('connected');
      this.other?.become('connected');
    }
    return Promise.resolve();
  }
  become(state: string): void {
    if (this.connectionState === 'closed') return;
    this.connectionState = state;
    this.dispatchEvent(new Event('connectionstatechange'));
  }
  close(): void {
    this.connectionState = 'closed';
  }
}

interface Mate extends VoicePlayer {
  microphone: boolean;
  speaker: boolean;
  connected: boolean;
}

/** How loud a quiet room, a voice and a shout are, from 0 to 1. */
const ROOM = 0.002;
const VOICE = 0.05;
const SHOUT = 0.4;

/** A room with the rules of the server: it keeps the switches and passes signals on. */
class FakeRoom {
  readonly players = new Map<string, Mate>();
  readonly chats = new Map<string, VoiceChat>();
  readonly online = new Set<string>();
  /** Pairs of whom one has blocked the other, as "ana ben". */
  readonly apart = new Set<string>();
  announcements = 0;
  signals = 0;

  join(id: string, device = new FakeDevice(), stored?: VoiceSwitches) {
    if (stored) saveVoice({ ...stored, informed: true, warned: true, attracts: true });
    else storage.clear();
    if (!this.players.has(id)) {
      const fresh = { displayName: id, connected: true, microphone: false, speaker: false };
      this.players.set(id, fresh);
    }
    this.online.add(id);
    const playback = { refused: false, on: false, heard: new Set<string>() };
    const connections: FakeConnection[] = [];
    const levels: VoiceLevel[] = [];
    const ear = { level: ROOM, open: 0 };
    let changed = (): void => undefined;
    const chat = new VoiceChat({
      sessionId: id,
      players: () => this.players,
      isOnline: () => this.online.has(id),
      mayTalk: (other) => !this.apart.has([id, other].sort().join(' ')),
      announce: (switches) => {
        this.announcements += 1;
        const player = this.players.get(id);
        if (player) Object.assign(player, switches);
      },
      signal: (to: string, signal: VoiceSignal) => {
        this.signals += 1;
        // The server ignores who has not proved who they are yet, and does not pass on to them.
        if (!this.player(id).connected || !this.player(to).connected) return;
        if (this.online.has(to)) this.chats.get(to)?.receive(id, signal);
      },
      tellLevel: (level) => levels.push(level),
      listen: () => {
        ear.open += 1;
        return {
          level: () => ear.level,
          wake: () => undefined,
          close: () => (ear.open -= 1),
        };
      },
      microphone: device,
      connect: () => {
        const connection = new FakeConnection();
        connections.push(connection);
        return connection as unknown as RTCPeerConnection;
      },
      playback: (refresh) => {
        changed = refresh;
        return {
          get refused() {
            return playback.refused;
          },
          setOn: (on: boolean) => (playback.on = on),
          play: (from: string) => playback.heard.add(from),
          stop: (from: string) => playback.heard.delete(from),
          retry: () => (playback.refused = false),
          dispose: () => undefined,
        } as unknown as Playback;
      },
    });
    this.chats.set(id, chat);
    chat.start();
    return {
      chat,
      device,
      levels,
      ear,
      playback,
      connections,
      refuse: () => {
        playback.refused = true;
        changed();
      },
      /** What this player sends to others at the moment. */
      get sent() {
        return connections.filter((c) => c.connectionState === 'connected').map((c) => c.sent);
      },
    };
  }

  player(id: string): Mate {
    const player = this.players.get(id);
    if (!player) throw new Error(`No player ${id}`);
    return player;
  }

  drop(id: string): void {
    this.online.delete(id);
    this.player(id).connected = false;
  }

  comeBack(id: string): void {
    this.online.add(id);
    this.player(id).connected = true;
  }
}

const storage = new Map<string, string>();
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
let room: FakeRoom;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
  });
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  FakeConnection.blocked = false;
  FakeConnection.all.clear();
  room = new FakeRoom();
});

afterEach(() => {
  for (const chat of room.chats.values()) chat.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const both = { microphone: true, speaker: true };

describe('switching', () => {
  it('has everything off and connects nobody until the player wants it', async () => {
    const ana = room.join('ana');
    const ben = room.join('ben', undefined, both);
    await pass(5000);
    expect(ana.chat.view).toMatchObject({ microphone: 'off', speaker: 'off' });
    expect(ana.device.asked).toBe(0);
    expect(ana.connections).toHaveLength(0);
    expect(ben.connections).toHaveLength(0);
  });

  it('tells about addresses once, before anything else happens', async () => {
    const { chat, device } = room.join('ana');
    chat.toggleMicrophone();
    expect(chat.view).toMatchObject({ asking: 'microphone', microphone: 'off' });
    chat.answerQuestion(false);
    expect(chat.view).toMatchObject({ asking: null, microphone: 'off' });
    expect(device.asked).toBe(0);

    chat.toggleMicrophone();
    chat.answerQuestion(true);
    await pass(300);
    expect(chat.view.microphone).toBe('on');
    chat.toggleSpeaker();
    expect(chat.view).toMatchObject({ asking: null, speaker: 'on' });
  });

  it('takes the same button again as a yes', async () => {
    const { chat } = room.join('ana');
    chat.toggleMicrophone();
    chat.toggleMicrophone();
    await pass(300);
    expect(chat.view).toMatchObject({ asking: null, microphone: 'on' });
  });

  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ])('keeps the microphone %s and the speaker %s apart', async (microphone, speaker) => {
    const ana = room.join('ana', undefined, { microphone, speaker });
    const ben = room.join('ben', undefined, both);
    await pass(3000);
    expect(ana.chat.view.microphone).toBe(microphone ? 'on' : 'off');
    expect(ana.chat.view.speaker).toBe(speaker ? 'on' : 'off');
    expect(ana.playback.on).toBe(speaker);
    // The voice reaches whoever listens, and nobody else.
    expect(ana.sent).toEqual(microphone || speaker ? [microphone ? ana.device.last : null] : []);
    expect(ben.sent).toEqual(microphone || speaker ? [speaker ? ben.device.last : null] : []);
  });

  it('switches the microphone on and off within one call and lets the device go', async () => {
    const ana = room.join('ana', undefined, { microphone: false, speaker: true });
    room.join('ben', undefined, both);
    await pass(3000);
    ana.chat.toggleMicrophone();
    await pass(300);
    expect(ana.sent).toEqual([ana.device.last]);
    ana.chat.toggleMicrophone();
    expect(ana.sent).toEqual([null]);
    expect(ana.device.last.stopped).toBe(true);
    expect(ana.connections).toHaveLength(1);
  });
});

describe('blocking', () => {
  it('ends the call at once, leaves the others alone, and brings it back when it is taken back', async () => {
    const [ana, ben, cora] = ['ana', 'ben', 'cora'].map((id) => room.join(id, undefined, both));
    await pass(3000);
    expect([ana, ben, cora].map((one) => one?.sent.length)).toEqual([2, 2, 2]);
    room.apart.add('ana ben');
    await pass(300);
    expect([ana, ben, cora].map((one) => one?.sent.length)).toEqual([1, 1, 2]);
    // Nothing keeps trying, and nobody is told that a network is to blame.
    const { signals } = room;
    await pass(60_000);
    expect(room.signals).toBe(signals);
    expect(ana?.chat.view.unreachable).toEqual([]);
    expect(ben?.chat.view.unreachable).toEqual([]);

    room.apart.clear();
    await pass(5000);
    expect([ana, ben, cora].map((one) => one?.sent.length)).toEqual([2, 2, 2]);
  });

  it('does not answer whoever calls anyway, because an answer has an address in it', async () => {
    room.apart.add('ana ben');
    const ana = room.join('ana', undefined, both);
    await pass(300);
    room.players.set('ben', { displayName: 'ben', connected: true, ...both });
    ana.chat.receive('ben', { type: 'offer', call: 1, sdp: 'sdp-x' });
    await pass(3000);
    expect(ana.connections).toHaveLength(0);
  });
});

describe('staying on', () => {
  it('sends and hears without a break for a whole match', async () => {
    const ana = room.join('ana', undefined, both);
    const ben = room.join('ben', undefined, both);
    await pass(3000);
    const { announcements, signals } = room;
    await pass(30 * 60_000);
    expect(ana.sent).toEqual([ana.device.last]);
    expect(ben.sent).toEqual([ben.device.last]);
    expect(ana.device.tracks).toHaveLength(1);
    expect(ana.connections).toHaveLength(1);
    expect([room.announcements, room.signals]).toEqual([announcements, signals]);
  });

  it('remembers both choices for the next visit', async () => {
    const first = room.join('ana');
    first.chat.toggleMicrophone();
    first.chat.answerQuestion(true);
    first.chat.toggleSpeaker();
    await pass(300);
    first.chat.dispose();
    expect(first.device.last.stopped).toBe(true);
    expect(loadVoice()).toMatchObject({ ...both, informed: true, warned: true });
    // Nothing but the choices is kept.
    expect([...storage.values()]).toEqual([
      '{"microphone":true,"speaker":true,"informed":true,"warned":true,"attracts":true}',
    ]);

    const { microphone, speaker } = loadVoice();
    const second = room.join('ana', undefined, { microphone, speaker });
    await pass(300);
    expect(second.chat.view).toMatchObject({ microphone: 'on', speaker: 'on' });
  });

  it('goes on after the player lost the server for a while', async () => {
    const ana = room.join('ana', undefined, both);
    const ben = room.join('ben', undefined, both);
    await pass(3000);
    room.drop('ana');
    await pass(20_000);
    expect(ana.chat.view).toMatchObject({ microphone: 'on', speaker: 'on' });
    expect(ana.sent).toEqual([ana.device.last]);
    room.comeBack('ana');
    await pass(3000);
    expect(ana.sent).toEqual([ana.device.last]);
    expect(ben.sent).toEqual([ben.device.last]);
    expect(ana.connections).toHaveLength(1);
  });

  it.each(['ana', 'ben'])('calls again after %s reloaded the page', async (who) => {
    const other = room.join(who === 'ana' ? 'ben' : 'ana', undefined, both);
    const before = room.join(who, undefined, both);
    await pass(3000);
    expect(before.sent).toHaveLength(1);
    before.chat.dispose();
    await pass(1000);
    const back = room.join(who, undefined, both);
    await pass(25_000);
    expect(back.sent).toEqual([back.device.last]);
    expect(other.sent).toEqual([other.device.last]);
  });

  it.each(['ana', 'ben'])('waits until the server knows %s again after a reload', async (who) => {
    const other = room.join(who === 'ana' ? 'ben' : 'ana', undefined, both);
    room.join(who, undefined, both);
    await pass(3000);
    room.chats.get(who)?.dispose();
    room.player(who).connected = false;
    await pass(500);
    const back = room.join(who, undefined, both);
    await pass(1500);
    room.player(who).connected = true;
    await pass(4000);
    expect(back.sent).toEqual([back.device.last]);
    expect(other.sent).toEqual([other.device.last]);
  });

  it('does not start again when a late hello arrives for a fresh call', async () => {
    const ana = room.join('ana', undefined, both);
    room.join('ben', undefined, both);
    await pass(1000);
    expect(ana.connections).toHaveLength(1);
    ana.chat.receive('ben', { type: 'hello' });
    await pass(1000);
    expect(ana.connections).toHaveLength(1);
  });

  it('calls again when the connection breaks', async () => {
    const ana = room.join('ana', undefined, both);
    const ben = room.join('ben', undefined, both);
    await pass(3000);
    ana.connections[0]?.become('failed');
    ben.connections[0]?.become('failed');
    await pass(10_000);
    expect(ana.sent).toEqual([ana.device.last]);
    expect(ben.sent).toEqual([ben.device.last]);
    expect(ana.chat.view.unreachable).toEqual([]);
  });

  it('closes the call when the teammate leaves', async () => {
    const ana = room.join('ana', undefined, both);
    room.join('ben', undefined, both);
    await pass(3000);
    room.players.delete('ben');
    await pass(300);
    expect(ana.connections[0]?.connectionState).toBe('closed');
  });
});

describe('the dead', () => {
  it('are told in one word how loud the player is, and only when that changes', async () => {
    const ana = room.join('ana', undefined, both);
    await pass(2000);
    expect(ana.levels).toEqual([]);
    ana.ear.level = VOICE;
    await pass(2000);
    expect(ana.levels).toEqual(['talking']);
    expect(ana.chat.view.attracting).toBe(true);
    ana.ear.level = SHOUT;
    await pass(500);
    ana.ear.level = ROOM;
    await pass(2000);
    expect(ana.levels.at(-1)).toBe('quiet');
    expect(ana.levels).toContain('shouting');
    expect(ana.chat.view.attracting).toBe(false);
  });

  it('hear nothing of a microphone that is off, and stop when it goes off', async () => {
    const ana = room.join('ana', undefined, { microphone: false, speaker: true });
    ana.ear.level = VOICE;
    await pass(1000);
    expect(ana.levels).toEqual([]);
    ana.chat.toggleMicrophone();
    await pass(1000);
    expect(ana.levels).toEqual(['talking']);
    ana.chat.toggleMicrophone();
    await pass(200);
    expect(ana.levels).toEqual(['talking', 'quiet']);
    expect(ana.ear.open).toBe(0);
  });

  it('can be switched off without touching the microphone', async () => {
    const ana = room.join('ana', undefined, both);
    ana.ear.level = VOICE;
    await pass(1000);
    ana.chat.setAttracts(false);
    expect(ana.levels).toEqual(['talking', 'quiet']);
    await pass(2000);
    expect(ana.levels).toHaveLength(2);
    expect(ana.chat.view.microphone).toBe('on');
    expect(loadVoice().attracts).toBe(false);
  });

  it('are told again after the player lost the server', async () => {
    const ana = room.join('ana', undefined, both);
    ana.ear.level = VOICE;
    await pass(1000);
    room.drop('ana');
    await pass(1000);
    room.comeBack('ana');
    await pass(500);
    expect(ana.levels).toEqual(['talking', 'talking']);
  });

  it('are mentioned once more to who had the microphone on before they could hear it', async () => {
    storage.set(
      'brownout.voice',
      JSON.stringify({ microphone: true, speaker: true, informed: true }),
    );
    const device = new FakeDevice();
    const { players } = room;
    players.set('ana', {
      ...{ displayName: 'ana', connected: true },
      ...{ microphone: false, speaker: false },
    });
    const options = {
      sessionId: 'ana',
      players: () => players,
      isOnline: () => true,
      mayTalk: () => true,
      announce: vi.fn(),
      signal: vi.fn(),
      tellLevel: vi.fn(),
      listen: () => null,
      microphone: device,
      playback: () => ({ setOn: vi.fn(), retry: vi.fn(), dispose: vi.fn() }) as unknown as Playback,
    };
    const chat = new VoiceChat(options);
    room.chats.set('ana', chat);
    chat.start();
    await pass(500);
    expect(chat.view).toMatchObject({ asking: 'microphone', microphone: 'off', speaker: 'on' });
    expect(device.asked).toBe(0);
    chat.answerQuestion(true);
    await pass(500);
    expect(chat.view).toMatchObject({ asking: null, microphone: 'on' });
    expect(loadVoice().asksAgain).toBe(false);
  });
});

describe('Loudness', () => {
  const STEP = 0.08;
  const listen = (loudness: Loudness, level: number, seconds: number): VoiceLevel => {
    let result: VoiceLevel = 'quiet';
    for (let time = 0; time < seconds; time += STEP) result = loudness.add(level, STEP);
    return result;
  };

  it('gets used to a fan, but not to a voice', () => {
    const loudness = new Loudness();
    expect(listen(loudness, 0.01, 30)).toBe('quiet');
    // Nobody talks without a pause.
    for (let word = 0; word < 40; word += 1) {
      expect(listen(loudness, 0.1, 0.5)).toBe('talking');
      listen(loudness, 0.01, 0.2);
    }
    expect(listen(loudness, 0.01, 2)).toBe('quiet');
  });

  it('does not end between two words', () => {
    const loudness = new Loudness();
    listen(loudness, ROOM, 1);
    for (let word = 0; word < 40; word += 1) {
      expect(listen(loudness, VOICE, 0.4)).toBe('talking');
      expect(listen(loudness, ROOM, 0.3)).toBe('talking');
    }
  });

  it('hears nothing in silence, however long', () => {
    const loudness = new Loudness();
    expect(listen(loudness, 0, 60)).toBe('quiet');
    expect(listen(loudness, VOICE, 1)).toBe('talking');
  });
});

describe('trouble', () => {
  it.each([
    ['NotAllowedError', 'blocked'],
    ['NotFoundError', 'missing'],
    ['NotReadableError', 'busy'],
  ])('says so on %s and keeps the choice', async (error, problem) => {
    const device = new FakeDevice();
    device.error = error;
    const { chat } = room.join('ana', device, both);
    await pass(300);
    expect(chat.view).toMatchObject({ microphone: 'waiting', microphoneProblem: problem });
    expect(describeTrouble(chat.view)?.canRetry).toBe(true);
    expect(loadVoice().microphone).toBe(true);
    expect(room.player('ana').microphone).toBe(false);

    device.error = null;
    chat.retry();
    await pass(1500);
    expect(chat.view).toMatchObject({ microphone: 'on', microphoneProblem: null });
    expect(describeTrouble(chat.view)).toBeNull();
    expect(room.player('ana').microphone).toBe(true);
  });

  it('does not surprise a returning player with a question from the browser', async () => {
    const device = new FakeDevice();
    device.state = 'prompt';
    const { chat } = room.join('ana', device, both);
    await pass(300);
    expect(device.asked).toBe(0);
    expect(chat.view).toMatchObject({ microphone: 'waiting', microphoneProblem: 'unasked' });
    chat.retry();
    await pass(300);
    expect(chat.view.microphone).toBe('on');
  });

  it('warns when the browser takes the microphone away', async () => {
    const { chat, device } = room.join('ana', undefined, both);
    await pass(300);
    device.last.dispatchEvent(new Event('ended'));
    expect(chat.view).toMatchObject({ microphone: 'waiting', microphoneProblem: 'lost' });
    expect(chat.view.speaker).toBe('on');
  });

  it('notices a microphone that ended without a word', async () => {
    const { chat, device } = room.join('ana', undefined, both);
    await pass(300);
    device.last.readyState = 'ended';
    await pass(300);
    expect(chat.view).toMatchObject({ microphone: 'waiting', microphoneProblem: 'lost' });
  });

  it('warns while the device is silenced and goes on by itself', async () => {
    const { chat, device } = room.join('ana', undefined, both);
    await pass(300);
    device.last.dispatchEvent(new Event('mute'));
    expect(chat.view).toMatchObject({ microphone: 'waiting', microphoneProblem: 'silenced' });
    device.last.dispatchEvent(new Event('unmute'));
    expect(chat.view.microphone).toBe('on');
  });

  it('names the teammate it cannot reach, and finds them when the network lets it', async () => {
    FakeConnection.blocked = true;
    const { chat } = room.join('ana', undefined, both);
    room.join('ben', undefined, both);
    await pass(60_000);
    expect(chat.view.unreachable).toEqual(['ben']);
    expect(describeTrouble(chat.view)?.text).toContain('ben');
    FakeConnection.blocked = false;
    chat.retry();
    await pass(3000);
    expect(chat.view.unreachable).toEqual([]);
  });

  it('does not blame the network when a teammate has no voice chat', async () => {
    const { chat } = room.join('ana', undefined, both);
    room.join('ben', undefined, { microphone: false, speaker: false });
    await pass(60_000);
    expect(chat.view.unreachable).toEqual([]);
  });

  it('says when the browser waits for a tap before it plays sound', async () => {
    const ana = room.join('ana', undefined, both);
    await pass(300);
    ana.refuse();
    expect(ana.chat.view).toMatchObject({ speaker: 'waiting', playbackRefused: true });
    ana.chat.touched();
    expect(ana.chat.view.speaker).toBe('on');
  });

  it('ignores calls from players it does not talk to', async () => {
    room.join('ana');
    // Ben would be the one to answer.
    const ben = room.join('ben');
    ben.chat.receive('ana', { type: 'offer', call: 1, sdp: 'x' });
    ben.chat.receive('nobody', { type: 'offer', call: 1, sdp: 'x' });
    await pass(300);
    expect(ben.connections).toHaveLength(0);
  });
});

it('stays far below the limit of messages in a full room', async () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const players = names.map((name) => room.join(name, undefined, both));
  let busiest = 0;
  for (let second = 0; second < 15; second += 1) {
    const before = room.signals;
    await pass(1000);
    busiest = Math.max(busiest, (room.signals - before) / names.length);
  }
  expect(busiest).toBeLessThan(20);
  for (const player of players) expect(player.sent).toHaveLength(7);
});

describe('compactSdp', () => {
  const head = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2'];
  const fmtp = 'a=fmtp:111 minptime=10;useinbandfec=1';
  const host = (n: number): string => `a=candidate:${n} 1 udp 21 192.168.1.${n} 5000 typ host`;
  const outside = 'a=candidate:99 1 udp 16 203.0.113.7 5000 typ srflx raddr 0.0.0.0 rport 0';

  it('leaves out TCP and asks for little data', () => {
    const tcp = 'a=candidate:5 1 tcp 15 192.168.1.5 9 typ host tcptype active';
    const text = compactSdp([...head, fmtp, host(1), tcp, outside, ''].join('\r\n'));
    expect(text).toBe(
      [...head, `${fmtp};usedtx=1;maxaveragebitrate=24000`, host(1), outside, ''].join('\r\n'),
    );
  });

  it('fits the message and keeps the address that works from outside', () => {
    const many = Array.from({ length: 200 }, (_, n) => host(n));
    const text = compactSdp([...head, fmtp, ...many, outside, ''].join('\r\n'));
    expect(text.length).toBeLessThanOrEqual(MAX_SDP_LENGTH);
    expect(text).toContain(outside);
    expect(text).toContain(host(0));
  });
});
