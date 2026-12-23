import type { Point } from '@brownout/shared';
import type { PlayerSession } from './PlayerSession.js';

const SAMPLE_MS = 1000;
/** How far back it looks. Turning round on the spot does not change where someone is going. */
const SAMPLES = 5;
/** Slower than this, in m/s, someone is not on their way anywhere. */
const LEAST_SPEED = 2;
/** Nothing gets this fast in m/s, so it was a respawn. */
const MOST_SPEED = 25;

/** Follows where players are going on foot, for the horde to meet them there. */
export class TravelTracker {
  private readonly tracks = new Map<string, Point[]>();
  private nextSampleAt = 0;

  update(now: number, sessions: ReadonlyMap<string, PlayerSession>): void {
    if (now < this.nextSampleAt) return;
    this.nextSampleAt = now + SAMPLE_MS;
    for (const id of this.tracks.keys()) if (!sessions.has(id)) this.tracks.delete(id);
    for (const [id, { state }] of sessions) {
      if (state.vehicle !== '') {
        this.tracks.delete(id);
        continue;
      }
      const track = this.tracks.get(id) ?? [];
      track.push({ x: state.x, z: state.z });
      if (track.length > SAMPLES + 1) track.shift();
      this.tracks.set(id, track);
    }
  }

  /** Metres a second along x and z, or null for someone who is not walking anywhere. */
  of(sessionId: string): Point | null {
    const track = this.tracks.get(sessionId) ?? [];
    const [first, last] = [track[0], track.at(-1)];
    if (!first || !last || track.length <= SAMPLES) return null;
    const seconds = (SAMPLES * SAMPLE_MS) / 1000;
    const velocity = { x: (last.x - first.x) / seconds, z: (last.z - first.z) / seconds };
    const speed = Math.hypot(velocity.x, velocity.z);
    return speed >= LEAST_SPEED && speed <= MOST_SPEED ? velocity : null;
  }
}
