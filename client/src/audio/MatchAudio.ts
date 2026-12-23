import {
  BARRICADE_IDS,
  BARRICADES,
  distanceSquared,
  GENERATOR,
  isGeneratorRunning,
  type SurvivalState,
  type ZombieMode,
} from '@brownout/shared';
import type { SoundBoard, SoundPlace } from './SoundBoard';

const HEARTBEAT_HEALTH = 30;
const HUM_RANGE = 22;
/** Chance per second that a zombie within earshot makes a sound. */
const VOICES: Readonly<Record<ZombieMode, number>> = {
  idle: 0.06,
  patrol: 0.08,
  investigate: 0.14,
  detect: 0,
  chase: 0.35,
  attack: 0.5,
  search: 0.18,
  return: 0.08,
  aim: 0,
  charge: 0.6,
  recover: 0.3,
  dead: 0,
};
const EARSHOT = 26;

/** Turns changes in the room state into sound. Events with a sender are played by GameSession. */
export class MatchAudio {
  private readonly barricades = new Map<string, number>();
  private readonly modes = new Map<string, ZombieMode>();
  private delivered = 0;
  private wasNight = false;
  private wasRunning = false;
  private heartbeat = 0;

  constructor(private readonly sounds: SoundBoard) {}

  update(
    state: SurvivalState,
    listener: SoundPlace & { readonly yaw: number },
    health: number,
    deltaSeconds: number,
  ): void {
    const { sounds } = this;
    sounds.setListener(listener.x, listener.z, listener.yaw);
    const night = state.phase === 'night';
    const running = isGeneratorRunning(state);
    const distance = Math.sqrt(distanceSquared(listener, GENERATOR));
    sounds.setAmbience({
      wind: night ? 1 : state.phase === 'dusk' ? 0.7 : 0.4,
      hum: running ? Math.max(0, 1 - distance / HUM_RANGE) ** 2 : 0,
    });
    if (night && !this.wasNight) sounds.play('powerDown');
    if (running && !this.wasRunning) sounds.play('powerUp', GENERATOR);
    if (!running && this.wasRunning && night) sounds.play('powerDown', GENERATOR);
    this.wasNight = night;
    this.wasRunning = running;

    this.updateBase(state);
    this.updateZombies(state, listener, deltaSeconds);

    this.heartbeat -= deltaSeconds;
    if (health > 0 && health <= HEARTBEAT_HEALTH && this.heartbeat <= 0) {
      this.heartbeat = 0.7 + health / 60;
      sounds.play('heartbeat');
    }
  }

  private updateBase(state: SurvivalState): void {
    for (const id of BARRICADE_IDS) {
      const health = state.barricades.get(id) ?? 0;
      const before = this.barricades.get(id) ?? health;
      if (health > before) this.sounds.play('hammer', BARRICADES[id]);
      if (health < before) this.sounds.play('crack', BARRICADES[id]);
      this.barricades.set(id, health);
    }
    const delivered = state.scrapDelivered + state.fuelDelivered;
    if (delivered > this.delivered) this.sounds.play('hammer', GENERATOR);
    this.delivered = delivered;
  }

  private updateZombies(state: SurvivalState, listener: SoundPlace, deltaSeconds: number): void {
    state.zombies.forEach((zombie, id) => {
      const { mode } = zombie;
      const before = this.modes.get(id);
      this.modes.set(id, mode);
      if (distanceSquared(zombie, listener) > EARSHOT ** 2) return;
      if (mode !== before && before !== undefined) {
        // The scream is the player's warning that they have been seen.
        if (mode === 'detect') this.sounds.play('scream', zombie);
        if (mode === 'dead') this.sounds.play('death', zombie);
      }
      if (Math.random() < VOICES[mode] * deltaSeconds) this.sounds.play('groan', zombie);
    });
    for (const id of this.modes.keys()) if (!state.zombies.has(id)) this.modes.delete(id);
  }
}
