import {
  ZOMBIES,
  type ThrownSound,
  type WeaponId,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';

/** Where a sound comes from, relative to nothing: world coordinates. */
export interface SoundPlace {
  readonly x: number;
  readonly z: number;
}

export type SoundName =
  | 'rung'
  | 'wire'
  | 'grip'
  | 'sheet'
  | 'rustle'
  | 'creak'
  | 'collapse'
  | 'landing'
  | 'bolo'
  | 'pistol'
  | 'shotgun'
  | 'rifle'
  | 'hit'
  | 'hurt'
  | 'pickup'
  | 'hammer'
  | 'crack'
  | 'groan'
  | 'scream'
  | 'shriek'
  | 'roar'
  | 'wail'
  | 'breath'
  | 'pant'
  | 'rumble'
  | 'click'
  | 'sigh'
  | 'shout'
  | 'thud'
  | 'clank'
  | 'death'
  | 'bark'
  | 'snarl'
  | 'bellow'
  | 'puff'
  | 'shatter'
  | 'crackle'
  | 'heartbeat'
  | 'powerDown'
  | 'powerUp'
  | 'bell'
  | 'dryFire'
  | 'doorOpen'
  | 'doorClose'
  | 'splinter'
  | 'chop'
  | 'timber'
  | 'salvage'
  | 'pour'
  | 'glass'
  | 'lock'
  | 'container'
  | 'key'
  | 'refused'
  | 'alarm';

/** When a zombie has noticed somebody, in metres. */
export const SCREAM_RANGE = 45;
/** Of zombies that stand around. It fades out a little further away than they are heard at all. */
export const BREATH_RANGE = 11;

/** How far away a sound fades out, in metres. */
const RANGES: Partial<Record<SoundName, number>> = {
  pistol: 90,
  shotgun: 110,
  rifle: 110,
  groan: 26,
  scream: SCREAM_RANGE,
  shriek: SCREAM_RANGE,
  roar: SCREAM_RANGE,
  wail: SCREAM_RANGE,
  bark: SCREAM_RANGE,
  breath: BREATH_RANGE,
  pant: BREATH_RANGE,
  rumble: BREATH_RANGE,
  click: BREATH_RANGE,
  sigh: 26,
  shout: 80,
  bellow: 40,
  hammer: 34,
  crack: 40,
  shatter: 40,
  crackle: 18,
  rung: 14,
  wire: 16,
  grip: 10,
  sheet: 18,
  rustle: 10,
  creak: 30,
  collapse: 80,
  splinter: 45,
  chop: 34,
  timber: 60,
  salvage: 34,
  pour: 14,
  glass: 40,
  // As far as it calls the dead.
  alarm: 90,
};
const DEFAULT_RANGE = 25;

/** What something thrown sounds like when it lands. */
export const LANDING_SOUNDS: Readonly<Record<ThrownSound, SoundName>> = {
  soft: 'thud',
  hard: 'clank',
  glass: 'glass',
};

/** Kinds that sound alike. */
type Voice = 'common' | 'quick' | 'heavy' | 'grown' | 'dog';
const VOICES: Readonly<Record<ZombieKind, Voice>> = {
  walker: 'common',
  crawler: 'common',
  runner: 'quick',
  brute: 'heavy',
  carabao: 'heavy',
  mutation: 'heavy',
  mushroom: 'grown',
  root: 'grown',
  dog: 'dog',
};
const SCREAMS = {
  common: 'scream',
  quick: 'shriek',
  heavy: 'roar',
  grown: 'wail',
  dog: 'bark',
} as const satisfies Record<Voice, SoundName>;
const BREATHS = {
  common: 'breath',
  quick: 'pant',
  heavy: 'rumble',
  grown: 'click',
  dog: 'pant',
} as const satisfies Record<Voice, SoundName>;

/** Weapons that sound alike share a sound. */
export function weaponSound(id: WeaponId): SoundName {
  switch (id) {
    case 'fists':
    case 'knife':
    case 'bolo':
    case 'machete':
    case 'sword':
    case 'spikedBat':
    case 'crowbar':
    case 'axe':
    case 'molotov':
      return 'bolo';
    case 'pistol':
    case 'shotgun':
      return id;
    case 'semiAuto':
    case 'machineGun':
    case 'sniper':
      return 'rifle';
  }
}

/** What is heard when a zombie starts doing something. Each is a warning that players can learn. */
export function zombieSound(kind: ZombieKind, mode: ZombieMode): SoundName | null {
  // They have noticed someone.
  if (mode === 'detect') return SCREAMS[VOICES[kind]];
  if (mode === 'aim') return 'bellow';
  if (mode === 'dead') return ZOMBIES[kind].spores ? 'puff' : 'death';
  return null;
}

/** What gives away a zombie close by, also one that only stands there. */
export function zombieBreath(kind: ZombieKind): SoundName {
  return BREATHS[VOICES[kind]];
}

/** What a zombie sounds like in between. */
export function zombieVoice(kind: ZombieKind): SoundName {
  return kind === 'dog' ? 'snarl' : 'groan';
}

/** A tone that goes on for as long as it is held. */
interface Horn {
  readonly oscillators: readonly OscillatorNode[];
  readonly volume: GainNode;
  readonly panner: StereoPannerNode;
}

interface Engine {
  readonly oscillators: readonly OscillatorNode[];
  readonly filter: BiquadFilterNode;
  readonly volume: GainNode;
  readonly panner: StereoPannerNode;
}

function createEngine(context: AudioContext, output: AudioNode): Engine {
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  const volume = context.createGain();
  volume.gain.value = 0;
  const panner = context.createStereoPanner();
  const oscillators = (['sawtooth', 'square'] as const).map((type) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.connect(filter);
    oscillator.start();
    return oscillator;
  });
  filter.connect(volume).connect(panner).connect(output);
  return { oscillators, filter, volume, panner };
}

function createHorn(context: AudioContext, output: AudioNode): Horn {
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2200;
  const volume = context.createGain();
  volume.gain.value = 0;
  const panner = context.createStereoPanner();
  const oscillators = [0, 1].map(() => {
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.connect(filter);
    oscillator.start();
    return oscillator;
  });
  filter.connect(volume).connect(panner).connect(output);
  return { oscillators, volume, panner };
}

/**
 * Generates every sound with Web Audio, so there are no files to download. These are placeholders:
 * to use recordings, replace the bodies in `synthesise` with buffer playback.
 */
export class SoundBoard {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: GainNode | null = null;
  private hum: GainNode | null = null;
  private engine: Engine | null = null;
  private horn: Horn | null = null;
  private volume = 0.7;
  private listener = { x: 0, z: 0, yaw: 0 };

  /** Browsers only allow sound after a click, key or touch. Safe to call every time. */
  unlock(): void {
    if (!this.context) this.create();
    if (this.context?.state === 'suspended') void this.context.resume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.master) this.master.gain.value = volume;
  }

  setListener(x: number, z: number, yaw: number): void {
    this.listener = { x, z, yaw };
  }

  /** Loops that are always there. Values from 0 to 1. */
  setAmbience(levels: { wind: number; hum: number }): void {
    const { context } = this;
    if (!context) return;
    this.wind?.gain.setTargetAtTime(levels.wind * 0.12, context.currentTime, 1);
    this.hum?.gain.setTargetAtTime(levels.hum * 0.12, context.currentTime, 0.3);
  }

  /** The one engine that is heard, or null. `tone` is in hertz and `loudness` from 0 to 1. */
  setEngine(heard: { at: SoundPlace; tone: number; loudness: number } | null): void {
    const { context, engine } = this;
    if (!context || !engine) return;
    const now = context.currentTime;
    engine.volume.gain.setTargetAtTime((heard?.loudness ?? 0) * 0.16, now, 0.15);
    if (!heard) return;
    engine.panner.pan.setTargetAtTime(this.pan(heard.at), now, 0.1);
    engine.filter.frequency.setTargetAtTime(180 + heard.tone * 4, now, 0.15);
    engine.oscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(heard.tone * (index === 0 ? 1 : 0.505), now, 0.15);
    });
  }

  /** The one horn that is heard, or null. `notes` are in hertz and `loudness` goes from 0 to 1. */
  setHorn(
    heard: { at: SoundPlace; notes: readonly [number, number]; loudness: number } | null,
  ): void {
    const { context, horn } = this;
    if (!context || !horn) return;
    const now = context.currentTime;
    // Fast enough for a short beep, and slow enough not to click.
    horn.volume.gain.setTargetAtTime((heard?.loudness ?? 0) * 0.22, now, 0.015);
    if (!heard) return;
    horn.panner.pan.setTargetAtTime(this.pan(heard.at), now, 0.05);
    horn.oscillators.forEach((oscillator, index) => {
      oscillator.frequency.setValueAtTime(heard.notes[index] ?? heard.notes[0], now);
    });
  }

  /** `muffled` is for what sounds behind a wall. */
  play(name: SoundName, at?: SoundPlace, muffled = false): void {
    const { context, master } = this;
    if (!context || !master || context.state !== 'running') return;
    let output: AudioNode = master;
    if (at) {
      const distance = Math.hypot(at.x - this.listener.x, at.z - this.listener.z);
      const range = RANGES[name] ?? DEFAULT_RANGE;
      if (distance >= range) return;
      const gain = context.createGain();
      gain.gain.value = (1 - distance / range) ** 2 * (muffled ? 0.6 : 1);
      const panner = context.createStereoPanner();
      panner.pan.value = this.pan(at);
      gain.connect(panner).connect(master);
      output = gain;
      if (muffled) {
        const wall = context.createBiquadFilter();
        wall.type = 'lowpass';
        wall.frequency.value = 380;
        wall.connect(gain);
        output = wall;
      }
    }
    this.synthesise(name, output);
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
  }

  /** From -0.8 for the left ear to 0.8 for the right. */
  private pan(at: SoundPlace): number {
    const { x, z, yaw } = this.listener;
    const [dx, dz] = [at.x - x, at.z - z];
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return (right / Math.max(Math.hypot(dx, dz), 1)) * 0.8;
  }

  private create(): void {
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(context.destination);

    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

    this.wind = this.createWind(context, this.master);
    this.hum = this.createHum(context, this.master);
    this.engine = createEngine(context, this.master);
    this.horn = createHorn(context, this.master);
  }

  private createWind(context: AudioContext, output: AudioNode): GainNode {
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.8;
    // A slow wobble makes it gust.
    const gusts = context.createOscillator();
    gusts.frequency.value = 0.09;
    const depth = context.createGain();
    depth.gain.value = 170;
    gusts.connect(depth).connect(filter.frequency);
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(output);
    source.start();
    gusts.start();
    return gain;
  }

  private createHum(context: AudioContext, output: AudioNode): GainNode {
    const gain = context.createGain();
    gain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    for (const frequency of [48, 60.5, 121]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.connect(filter);
      oscillator.start();
    }
    filter.connect(gain).connect(output);
    return gain;
  }

  private synthesise(name: SoundName, output: AudioNode): void {
    const vary = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'bolo':
        this.burst(output, { type: 'bandpass', from: 700, to: 2600, seconds: 0.16, gain: 0.35 });
        break;
      case 'pistol':
        this.burst(output, { type: 'lowpass', from: 5200, to: 300, seconds: 0.24, gain: 0.8 });
        this.tone(output, { wave: 'triangle', from: 190, to: 45, seconds: 0.14, gain: 0.6 });
        break;
      case 'shotgun':
        this.burst(output, { type: 'lowpass', from: 3600, to: 140, seconds: 0.5, gain: 1 });
        this.tone(output, { wave: 'triangle', from: 130, to: 32, seconds: 0.28, gain: 0.9 });
        break;
      case 'rifle':
        this.burst(output, { type: 'lowpass', from: 6500, to: 200, seconds: 0.3, gain: 0.85 });
        this.tone(output, { wave: 'triangle', from: 160, to: 38, seconds: 0.16, gain: 0.65 });
        break;
      case 'dryFire':
        this.burst(output, { type: 'highpass', from: 3000, to: 3000, seconds: 0.03, gain: 0.3 });
        break;
      case 'hit':
        this.burst(output, { type: 'lowpass', from: 900, to: 180, seconds: 0.1, gain: 0.5 });
        break;
      case 'hurt':
        this.tone(output, { wave: 'sawtooth', from: 170, to: 80, seconds: 0.22, gain: 0.3 });
        this.burst(output, { type: 'lowpass', from: 1200, to: 200, seconds: 0.18, gain: 0.5 });
        break;
      case 'pickup':
        this.tone(output, { wave: 'triangle', from: 520, to: 780, seconds: 0.09, gain: 0.18 });
        break;
      case 'rung':
        this.tone(output, {
          wave: 'triangle',
          from: 230 * vary,
          to: 150,
          seconds: 0.07,
          gain: 0.3,
        });
        this.burst(output, { type: 'lowpass', from: 600, to: 200, seconds: 0.05, gain: 0.35 });
        break;
      case 'wire':
        this.burst(output, {
          type: 'bandpass',
          from: 3400 * vary,
          to: 2300,
          seconds: 0.16,
          gain: 0.4,
        });
        for (const delay of [0, 0.05, 0.11]) {
          const pitch = (1300 + delay * 2600) * vary;
          this.tone(output, {
            wave: 'triangle',
            from: pitch,
            to: pitch * 0.9,
            seconds: 0.05,
            gain: 0.07,
            delay,
          });
        }
        break;
      case 'grip':
        this.burst(output, {
          type: 'lowpass',
          from: 520 * vary,
          to: 160,
          seconds: 0.08,
          gain: 0.4,
        });
        break;
      case 'sheet':
        // Iron sheets give way a little under every step.
        this.tone(output, {
          wave: 'triangle',
          from: 170 * vary,
          to: 120,
          seconds: 0.16,
          gain: 0.3,
          rough: 40,
        });
        this.burst(output, { type: 'bandpass', from: 1300, to: 700, seconds: 0.09, gain: 0.35 });
        break;
      case 'rustle':
        this.burst(output, {
          type: 'highpass',
          from: 2600 * vary,
          to: 3600,
          seconds: 0.18,
          gain: 0.14,
        });
        break;
      case 'creak':
        this.tone(output, {
          wave: 'sawtooth',
          from: 95 * vary,
          to: 150 * vary,
          seconds: 0.5,
          gain: 0.12,
          rough: 60,
        });
        this.burst(output, { type: 'lowpass', from: 420, to: 110, seconds: 0.22, gain: 0.8 });
        break;
      case 'collapse':
        this.burst(output, { type: 'lowpass', from: 900, to: 60, seconds: 1.5, gain: 1 });
        this.burst(output, { type: 'bandpass', from: 1700, to: 300, seconds: 0.8, gain: 0.7 });
        this.tone(output, { wave: 'triangle', from: 90, to: 28, seconds: 0.9, gain: 0.8 });
        break;
      case 'landing':
        this.burst(output, { type: 'lowpass', from: 360, to: 60, seconds: 0.2, gain: 0.9 });
        this.tone(output, { wave: 'sine', from: 80, to: 38, seconds: 0.16, gain: 0.6 });
        break;
      case 'hammer':
        this.burst(output, { type: 'bandpass', from: 1500, to: 500, seconds: 0.09, gain: 0.8 });
        this.tone(output, { wave: 'square', from: 240, to: 110, seconds: 0.06, gain: 0.2 });
        break;
      case 'crack':
        this.burst(output, { type: 'bandpass', from: 900, to: 220, seconds: 0.2, gain: 0.9 });
        break;
      case 'groan':
        this.tone(output, {
          wave: 'sawtooth',
          from: 92 * vary,
          to: 58 * vary,
          seconds: 0.9 + Math.random() * 0.7,
          gain: 0.32,
          rough: 26,
        });
        break;
      case 'scream':
        // Hoarse, and up before it falls.
        this.tone(output, {
          wave: 'sawtooth',
          from: 210 * vary,
          to: 420 * vary,
          seconds: 0.28,
          gain: 0.6,
          rough: 70,
        });
        this.tone(output, {
          wave: 'sawtooth',
          from: 410 * vary,
          to: 150 * vary,
          seconds: 0.95,
          gain: 0.75,
          rough: 85,
          delay: 0.2,
        });
        this.burst(output, { type: 'bandpass', from: 1500, to: 600, seconds: 1.1, gain: 0.5 });
        break;
      case 'shriek':
        this.tone(output, {
          wave: 'sawtooth',
          from: 620 * vary,
          to: 980 * vary,
          seconds: 0.75,
          gain: 0.7,
          rough: 160,
        });
        this.burst(output, { type: 'bandpass', from: 2600, to: 1700, seconds: 0.8, gain: 0.55 });
        break;
      case 'roar':
        this.tone(output, {
          wave: 'sawtooth',
          from: 96 * vary,
          to: 52 * vary,
          seconds: 1.4,
          gain: 0.9,
          rough: 30,
        });
        this.burst(output, { type: 'lowpass', from: 900, to: 180, seconds: 1.3, gain: 0.8 });
        break;
      case 'wail':
        for (const [from, to, gain] of [
          [300, 470, 0.45],
          [316, 440, 0.45],
        ] as const) {
          this.tone(output, {
            wave: 'triangle',
            from: from * vary,
            to: to * vary,
            seconds: 1.3,
            gain,
            rough: 24,
          });
        }
        this.burst(output, { type: 'bandpass', from: 700, to: 1300, seconds: 1.2, gain: 0.4 });
        break;
      case 'breath':
        // In, and out with a rattle.
        this.burst(output, {
          type: 'bandpass',
          from: 480 * vary,
          to: 900 * vary,
          seconds: 0.5,
          gain: 0.22,
        });
        this.tone(output, {
          wave: 'sawtooth',
          from: 74 * vary,
          to: 52 * vary,
          seconds: 0.8,
          gain: 0.14,
          rough: 34,
          delay: 0.45,
        });
        break;
      case 'pant':
        for (const delay of [0, 0.24, 0.48]) {
          this.tone(output, {
            wave: 'sawtooth',
            from: 150 * vary,
            to: 105 * vary,
            seconds: 0.15,
            gain: 0.12,
            rough: 60,
            delay,
          });
        }
        break;
      case 'rumble':
        this.tone(output, {
          wave: 'sawtooth',
          from: 46 * vary,
          to: 38 * vary,
          seconds: 1.3,
          gain: 0.35,
          rough: 12,
        });
        break;
      case 'click':
        for (const delay of [0, 0.09, 0.17, 0.4]) {
          this.tone(output, {
            wave: 'square',
            from: 900 * vary,
            to: 500 * vary,
            seconds: 0.025,
            gain: 0.12,
            delay,
          });
        }
        break;
      case 'sigh':
        this.tone(output, {
          wave: 'sawtooth',
          from: 88 * vary,
          to: 41 * vary,
          seconds: 1.9,
          gain: 0.4,
          rough: 10,
        });
        break;
      case 'shout':
        // "Hoy!"
        this.tone(output, {
          wave: 'sawtooth',
          from: 250 * vary,
          to: 390 * vary,
          seconds: 0.22,
          gain: 0.6,
        });
        this.tone(output, {
          wave: 'sawtooth',
          from: 390 * vary,
          to: 270 * vary,
          seconds: 0.32,
          gain: 0.6,
          delay: 0.18,
        });
        this.burst(output, { type: 'bandpass', from: 900, to: 1900, seconds: 0.4, gain: 0.25 });
        break;
      case 'thud':
        this.burst(output, { type: 'lowpass', from: 300, to: 70, seconds: 0.16, gain: 0.7 });
        break;
      case 'clank':
        this.burst(output, { type: 'bandpass', from: 2100, to: 900, seconds: 0.07, gain: 0.6 });
        for (const delay of [0, 0.12, 0.2]) {
          this.tone(output, {
            wave: 'triangle',
            from: (720 - delay * 900) * vary,
            to: 520 * vary,
            seconds: 0.08,
            gain: 0.35 - delay,
            delay,
          });
        }
        break;
      case 'death':
        this.tone(output, {
          wave: 'sawtooth',
          from: 120 * vary,
          to: 34,
          seconds: 0.6,
          gain: 0.35,
          rough: 30,
        });
        break;
      case 'bark':
        for (const delay of [0, 0.22]) {
          this.tone(output, {
            wave: 'sawtooth',
            from: 420 * vary,
            to: 170 * vary,
            seconds: 0.13,
            gain: 0.45,
            rough: 70,
            delay,
          });
        }
        break;
      case 'snarl':
        this.tone(output, {
          wave: 'sawtooth',
          from: 125 * vary,
          to: 95 * vary,
          seconds: 0.6 + Math.random() * 0.4,
          gain: 0.3,
          rough: 45,
        });
        break;
      case 'bellow':
        this.tone(output, {
          wave: 'sawtooth',
          from: 74 * vary,
          to: 118 * vary,
          seconds: 0.95,
          gain: 0.6,
          rough: 14,
        });
        this.burst(output, { type: 'lowpass', from: 500, to: 160, seconds: 0.9, gain: 0.35 });
        break;
      case 'puff':
        this.burst(output, { type: 'bandpass', from: 1800, to: 350, seconds: 0.55, gain: 0.6 });
        break;
      case 'shatter':
        // Glass, and then the petrol catching.
        this.burst(output, { type: 'highpass', from: 5200, to: 2400, seconds: 0.18, gain: 0.55 });
        this.burst(output, { type: 'lowpass', from: 260, to: 900, seconds: 0.7, gain: 0.8 });
        break;
      case 'crackle':
        this.burst(output, {
          type: 'bandpass',
          from: 1500 * vary,
          to: 700,
          seconds: 0.05 + Math.random() * 0.06,
          gain: 0.3,
        });
        break;
      case 'heartbeat':
        this.tone(output, { wave: 'sine', from: 62, to: 38, seconds: 0.13, gain: 0.8 });
        this.tone(output, { wave: 'sine', from: 54, to: 34, seconds: 0.15, gain: 0.6, delay: 0.2 });
        break;
      case 'powerDown':
        this.tone(output, { wave: 'sawtooth', from: 118, to: 18, seconds: 2.2, gain: 0.35 });
        this.burst(output, { type: 'lowpass', from: 700, to: 60, seconds: 1.4, gain: 0.5 });
        break;
      case 'bell':
        // The church bell, three times. A struck bell sounds in tones that are no plain chord.
        for (const delay of [0, 1.1, 2.2]) {
          for (const [pitch, gain] of [
            [196, 0.22],
            [392, 0.16],
            [466, 0.12],
            [784, 0.06],
          ] as const) {
            this.tone(output, {
              wave: 'sine',
              from: pitch,
              to: pitch * 0.995,
              seconds: 2,
              gain,
              delay,
            });
          }
        }
        break;
      case 'doorOpen':
        this.tone(output, {
          wave: 'sawtooth',
          from: 210 * vary,
          to: 330 * vary,
          seconds: 0.35,
          gain: 0.07,
          rough: 90,
        });
        this.burst(output, { type: 'lowpass', from: 500, to: 160, seconds: 0.12, gain: 0.35 });
        break;
      case 'doorClose':
        this.burst(output, { type: 'lowpass', from: 420 * vary, to: 90, seconds: 0.16, gain: 0.8 });
        this.tone(output, { wave: 'square', from: 95, to: 55, seconds: 0.09, gain: 0.2 });
        break;
      case 'chop':
        this.burst(output, { type: 'bandpass', from: 1500, to: 420, seconds: 0.09, gain: 0.9 });
        this.tone(output, {
          ...{ wave: 'triangle', from: 260 * vary, to: 120, seconds: 0.09, gain: 0.6 },
        });
        break;
      case 'timber':
        // It creaks, tears, and hits the ground when the drawing does.
        for (const delay of [0, 0.22, 0.5, 0.78]) {
          this.tone(output, {
            ...{ wave: 'sawtooth', from: (150 + delay * 90) * vary, to: 70, seconds: 0.2 },
            ...{ gain: 0.16, delay },
          });
        }
        this.burst(output, { type: 'bandpass', from: 700, to: 1900, seconds: 1.1, gain: 0.3 });
        this.tone(output, {
          ...{ wave: 'triangle', from: 82, to: 30, seconds: 0.4, gain: 0.9, delay: 1.35 },
        });
        break;
      case 'salvage':
        this.burst(output, { type: 'bandpass', from: 2600, to: 700, seconds: 0.3, gain: 0.7 });
        for (const delay of [0, 0.1, 0.24]) {
          this.tone(output, {
            ...{ wave: 'square', from: (540 - delay * 700) * vary, to: 300, seconds: 0.07 },
            ...{ gain: 0.16, delay },
          });
        }
        break;
      case 'pour':
        this.burst(output, {
          type: 'bandpass',
          from: 900 * vary,
          to: 1700,
          seconds: 0.5,
          gain: 0.3,
        });
        break;
      case 'splinter':
        this.burst(output, { type: 'bandpass', from: 1100, to: 180, seconds: 0.45, gain: 1 });
        this.burst(output, { type: 'highpass', from: 2600, to: 1200, seconds: 0.22, gain: 0.4 });
        this.tone(output, { wave: 'triangle', from: 120, to: 40, seconds: 0.25, gain: 0.6 });
        break;
      case 'glass':
        this.burst(output, { type: 'highpass', from: 6200, to: 3000, seconds: 0.28, gain: 0.6 });
        for (const delay of [0, 0.07, 0.16]) {
          const pitch = (900 + Math.random() * 900) * vary;
          this.tone(output, {
            wave: 'triangle',
            from: pitch,
            to: pitch,
            seconds: 0.1,
            gain: 0.12,
            delay,
          });
        }
        break;
      case 'lock':
        for (const delay of [0, 0.11]) {
          this.tone(output, {
            wave: 'square',
            from: 760,
            to: 420,
            seconds: 0.035,
            gain: 0.25,
            delay,
          });
        }
        this.burst(output, { type: 'bandpass', from: 2400, to: 1300, seconds: 0.06, gain: 0.5 });
        break;
      case 'container':
        this.burst(output, {
          type: 'bandpass',
          from: 700 * vary,
          to: 300,
          seconds: 0.22,
          gain: 0.45,
        });
        this.tone(output, { wave: 'square', from: 150, to: 90, seconds: 0.06, gain: 0.12 });
        break;
      case 'key':
        this.tone(output, { wave: 'square', from: 880, to: 880, seconds: 0.06, gain: 0.08 });
        break;
      case 'refused':
        for (const delay of [0, 0.16]) {
          this.tone(output, {
            wave: 'square',
            from: 220,
            to: 200,
            seconds: 0.12,
            gain: 0.18,
            delay,
          });
        }
        break;
      case 'alarm':
        for (let wail = 0; wail < 8; wail += 1) {
          this.tone(output, {
            wave: 'square',
            from: wail % 2 ? 620 : 930,
            to: wail % 2 ? 600 : 960,
            seconds: 0.42,
            gain: 0.35,
            delay: wail * 0.42,
          });
        }
        break;
      case 'powerUp':
        this.tone(output, { wave: 'sawtooth', from: 24, to: 96, seconds: 1.3, gain: 0.3 });
        break;
    }
  }

  private burst(
    output: AudioNode,
    options: { type: BiquadFilterType; from: number; to: number; seconds: number; gain: number },
  ): void {
    const { context, noise } = this;
    if (!context || !noise) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = options.type;
    filter.frequency.setValueAtTime(options.from, now);
    filter.frequency.exponentialRampToValueAtTime(options.to, now + options.seconds);
    source.connect(filter).connect(this.envelope(output, options.gain, options.seconds, now));
    source.start(now, Math.random());
    source.stop(now + options.seconds);
  }

  private tone(
    output: AudioNode,
    options: {
      wave: OscillatorType;
      from: number;
      to: number;
      seconds: number;
      gain: number;
      delay?: number;
      /** Depth of a fast wobble in hertz, which turns a note into a growl. */
      rough?: number;
    },
  ): void {
    const { context } = this;
    if (!context) return;
    const now = context.currentTime + (options.delay ?? 0);
    const oscillator = context.createOscillator();
    oscillator.type = options.wave;
    oscillator.frequency.setValueAtTime(options.from, now);
    oscillator.frequency.exponentialRampToValueAtTime(options.to, now + options.seconds);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    if (options.rough !== undefined) {
      const wobble = context.createOscillator();
      wobble.frequency.value = 23 + Math.random() * 12;
      const depth = context.createGain();
      depth.gain.value = options.rough;
      wobble.connect(depth).connect(oscillator.frequency);
      wobble.start(now);
      wobble.stop(now + options.seconds);
    }
    oscillator.connect(filter).connect(this.envelope(output, options.gain, options.seconds, now));
    oscillator.start(now);
    oscillator.stop(now + options.seconds);
  }

  private envelope(output: AudioNode, gain: number, seconds: number, start: number): AudioNode {
    if (!this.context) return output;
    const node = this.context.createGain();
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, seconds / 4));
    node.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    node.connect(output);
    return node;
  }
}
