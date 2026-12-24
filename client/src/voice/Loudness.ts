import type { VoiceLevel } from '@brownout/shared';

/** Someone who talks is this much louder than their room, in decibels... */
const ABOVE_ROOM = 12;
/** ...and at least this loud, where 0 is the loudest a microphone can take. */
const AUDIBLE = -48;
/** Browsers even out how loud people are, so only what comes close to the limit is a shout. */
const SHOUT = -15;
/** Between two words nobody is silent. */
const PAUSE_SECONDS = 0.6;
/** How fast it gets used to a louder room, in decibels a second. A quieter one it notices at once. */
const ROOM_RISES = 1.5;
const SILENCE = -100;

/** Tells from how loud a microphone is whether somebody talks or shouts, whatever the room sounds like. */
export class Loudness {
  private room: number | null = null;
  private talkedAt = -Infinity;
  private shoutedAt = -Infinity;
  private time = 0;

  /** `level` is the root mean square of the latest samples, from 0 to 1. */
  add(level: number, seconds: number): VoiceLevel {
    this.time += seconds;
    const decibels = Math.max(SILENCE, 20 * Math.log10(Math.max(level, 1e-9)));
    // Digital silence says that nothing is recorded, and nothing about the room.
    if (decibels > SILENCE) {
      this.room ??= Math.min(decibels, AUDIBLE);
      this.room = Math.min(decibels, this.room + ROOM_RISES * seconds);
      if (decibels > Math.max(AUDIBLE, this.room + ABOVE_ROOM)) {
        this.talkedAt = this.time;
        if (decibels > SHOUT) this.shoutedAt = this.time;
      }
    }
    if (this.time - this.shoutedAt < PAUSE_SECONDS) return 'shouting';
    return this.time - this.talkedAt < PAUSE_SECONDS ? 'talking' : 'quiet';
  }
}

/** Something that knows how loud a recording is right now. */
export interface Ear {
  /** The root mean square of the latest samples, from 0 to 1. */
  level: () => number;
  /** Browsers only let it listen after the player clicked or tapped. */
  wake: () => void;
  close: () => void;
}

const SAMPLES = 4096;

/** Listens to a recording in this browser. The sound goes nowhere from here, not even to the speakers. */
export function listenTo(track: MediaStreamTrack): Ear | null {
  if (typeof AudioContext === 'undefined') return null;
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = SAMPLES;
  context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
  const samples = new Float32Array(SAMPLES);
  return {
    level: () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      return Math.sqrt(sum / SAMPLES);
    },
    wake: () => {
      if (context.state === 'suspended') void context.resume();
    },
    close: () => void context.close(),
  };
}
