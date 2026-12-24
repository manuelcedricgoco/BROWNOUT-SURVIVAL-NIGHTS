import {
  driverOf,
  NOISE,
  ServerMessage,
  SHOUT_SECONDS,
  type VehicleState,
  type VoiceLevel,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';
import type { PlayerSession } from './PlayerSession.js';

/** How often a voice or a horn that goes on is heard again, in milliseconds. */
const REPEAT_MS = 500;

/** Noises players make on purpose: shouts, horns and what they say into their microphones. */
export class CallSystem {
  private nextAt = 0;

  constructor(private readonly world: World) {}

  /** Also for those who are down, but not for the dead. */
  shout(session: PlayerSession): void {
    const { state, sessionId } = session;
    if (!this.canCall(session) || this.world.now < session.nextShoutAt) return;
    session.nextShoutAt = this.world.now + SHOUT_SECONDS * 1000;
    this.world.makeNoise(state, NOISE.shout, session);
    const { x, z } = state;
    this.world.emit({ type: ServerMessage.Called, payload: { sessionId, x, z } });
  }

  /** The horn sounds for as long as the driver holds it. */
  honk(session: PlayerSession, on: boolean): void {
    session.honking = on;
  }

  /** How loud a player is, as their own browser says. */
  speak(session: PlayerSession, level: VoiceLevel): void {
    session.voice = level;
  }

  update(): void {
    const { state, sessions, now } = this.world;
    const repeats = now >= this.nextAt;
    if (repeats) this.nextAt = now + REPEAT_MS;
    for (const vehicle of state.vehicles.values()) {
      const driver = this.honkerOf(vehicle);
      const starts = driver !== null && !vehicle.horn;
      vehicle.horn = driver !== null;
      if (driver && (starts || repeats)) this.world.makeNoise(vehicle, NOISE.horn, driver);
    }
    if (!repeats) return;
    for (const session of sessions.values()) {
      if (session.voice === 'quiet' || !session.state.microphone || !this.canCall(session))
        continue;
      const reach = session.voice === 'talking' ? NOISE.talk : NOISE.cry;
      this.world.makeNoise(session.state, reach, session);
    }
  }

  private honkerOf(vehicle: VehicleState): PlayerSession | null {
    const { state, sessions } = this.world;
    const driver = sessions.get(driverOf(state.players, vehicle.kind) ?? '');
    const sounds = driver?.honking && driver.state.status === 'alive' && vehicle.health > 0;
    return sounds ? driver : null;
  }

  private canCall({ state }: PlayerSession): boolean {
    return this.world.isPlaying && state.connected && state.status !== 'dead';
  }
}
