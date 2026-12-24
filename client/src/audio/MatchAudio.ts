import {
  areaOfBuilt,
  CONTAINERS,
  distanceSquared,
  findOpening,
  hasLineOfSight,
  heartOf,
  isGeneratorRunning,
  KNOWN_BUILDINGS,
  openingAt,
  placeOfBuilt,
  ROOFS,
  SALVAGE,
  surroundings,
  TREES_BY_ID,
  type OpeningView,
  type Point,
  type SurvivalState,
  type ZombieMode,
} from '@brownout/shared';
import { duskWarning } from '../survival/objectives';
import { Footing } from './Footing';
import { engineTone, HORNS, loudestEngine, loudestHorn } from './engines';
import {
  SCREAM_RANGE,
  zombieBreath,
  zombieSound,
  zombieVoice,
  type SoundBoard,
  type SoundName,
  type SoundPlace,
} from './SoundBoard';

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
/** From this close they are heard even when they only stand there, in metres... */
const NEAR = 9;
/** ...this many times per second, each. */
const BREATHS = 0.45;
/** Screams that come this soon after another count as the same one, in seconds. */
const ONE_SCREAM = 1.2;
const EAR_HEIGHT = 1.4;
/** Without a word about any door. */
const NOTHING = new Map<string, OpeningView>();
/** How often a fire crackles, per second. */
const CRACKLES = 7;

/** Turns changes in the room state into sound. Events with a sender are played by GameSession. */
export class MatchAudio {
  /** Null until the first look: what was open, broken or searched before makes no sound. */
  private openings: Map<string, OpeningView> | null = null;
  private containers: Set<string> | null = null;
  private locks: Set<string> | null = null;
  private roofs: Map<string, number> | null = null;
  private ladders: Map<string, SoundPlace & { readonly health: number }> | null = null;
  /** Trees, heaps, wrecks and parts, and where they are. */
  private gathered: Map<string, Point> | null = null;
  private readonly footing = new Map<string, Footing>();
  private readonly modes = new Map<string, ZombieMode>();
  private readonly vehicles = new Map<string, number>();
  /** Fires that were heard already. Null until the first look, which finds what was there before. */
  private fires: Set<string> | null = null;
  private delivered = 0;
  private wasLate = false;
  private wasNight = false;
  private wasRunning = false;
  private heartbeat = 0;
  private sinceScream = Infinity;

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
    const { generator } = heartOf(state.town);
    const distance = Math.sqrt(distanceSquared(listener, generator));
    sounds.setAmbience({
      wind: night ? 1 : state.phase === 'dusk' ? 0.7 : 0.4,
      hum: running ? Math.max(0, 1 - distance / HUM_RANGE) ** 2 : 0,
    });
    // The church bell calls everyone back, wherever they are.
    const late = duskWarning(state) !== null;
    if (late && !this.wasLate) sounds.play('bell');
    this.wasLate = late;
    if (night && !this.wasNight) sounds.play('powerDown');
    if (running && !this.wasRunning) sounds.play('powerUp', generator);
    if (!running && this.wasRunning && night) sounds.play('powerDown', generator);
    this.wasNight = night;
    this.wasRunning = running;

    this.updateBase(state);
    this.updateRoofs(state);
    this.updateGathering(state);
    this.updateFeet(state, deltaSeconds);
    this.updateVehicles(state, listener);
    this.updateFires(state, deltaSeconds);
    this.updateZombies(state, listener, deltaSeconds);

    this.heartbeat -= deltaSeconds;
    if (health > 0 && health <= HEARTBEAT_HEALTH && this.heartbeat <= 0) {
      this.heartbeat = 0.7 + health / 60;
      sounds.play('heartbeat');
    }
  }

  private updateBase(state: SurvivalState): void {
    this.updateOpenings(state);
    const containers = new Set(state.containers.keys());
    for (const id of containers) {
      if (!this.containers || this.containers.has(id)) continue;
      const container = CONTAINERS.get(id);
      if (container) this.sounds.play('container', container.box);
    }
    this.containers = containers;
    for (const id of this.locks ?? []) {
      if (state.locks.has(id)) continue;
      const at = KNOWN_BUILDINGS.get(id)?.openings[0]?.passage ?? CONTAINERS.get(id)?.box;
      if (at) this.sounds.play('lock', at);
    }
    this.locks = new Set(state.locks.keys());

    const { generator } = heartOf(state.town);
    const delivered = state.scrapDelivered + state.fuelDelivered;
    if (delivered > this.delivered) this.sounds.play('hammer', generator);
    this.delivered = delivered;
  }

  /** Trees that fall, metal that is taken, and walls that are built or gone. */
  private updateGathering({ felled, stripped, built }: SurvivalState): void {
    const before = this.gathered;
    const now = new Map<string, Point>();
    const look = (id: string, at: Point | undefined, sound: SoundName): void => {
      if (!at) return;
      now.set(id, at);
      if (before && !before.has(id)) this.sounds.play(sound, at);
    };
    felled.forEach((_, id) => look(id, TREES_BY_ID.get(id), 'timber'));
    stripped.forEach((_, id) => look(id, SALVAGE.get(id)?.box, 'salvage'));
    built.forEach((_, id) => {
      const place = placeOfBuilt(id);
      look(id, place ? areaOfBuilt(place) : undefined, 'hammer');
    });
    for (const [id, at] of before ?? []) {
      if (!now.has(id) && placeOfBuilt(id)) this.sounds.play('splinter', at);
    }
    this.gathered = now;
  }

  private updateOpenings(state: SurvivalState): void {
    const { openings } = state;
    const known = this.openings;
    const seen = new Map<string, OpeningView>();
    openings.forEach(({ open, health, boards }, id) => {
      seen.set(id, { open, health, boards });
      const opening = findOpening(state, id);
      // Those that were just built are heard as walls.
      if (!known || !opening || (!known.has(id) && placeOfBuilt(id))) return;
      // One without an entry was closed and whole.
      const before = known.get(id) ?? openingAt(NOTHING, id);
      const { sounds } = this;
      const at = opening.passage;
      if (boards > before.boards) sounds.play('hammer', at);
      if (boards < before.boards) sounds.play('crack', at);
      // Someone hung a door, or mended a wall.
      if (health > before.health) sounds.play('hammer', at);
      if (health < before.health) {
        const glass = opening.material === 'glass';
        sounds.play(health > 0 ? 'crack' : glass ? 'glass' : 'splinter', at);
      } else if (open !== before.open) {
        sounds.play(open ? 'doorOpen' : 'doorClose', at);
      }
    });
    // Closed and whole again.
    for (const [id, { open }] of known ?? []) {
      const at = findOpening(state, id)?.passage;
      if (open && at && !seen.has(id)) this.sounds.play('doorClose', at);
    }
    this.openings = seen;
  }

  private updateRoofs({ roofs, ladders }: SurvivalState): void {
    const struck = new Map<string, number>();
    roofs.forEach((health, id) => {
      struck.set(id, health);
      const roof = ROOFS.get(id);
      if (!this.roofs || !roof || health >= (this.roofs.get(id) ?? roof.strength)) return;
      this.sounds.play(health > 0 ? 'creak' : 'collapse', roof.area);
    });
    this.roofs = struck;

    const known = this.ladders;
    const standing = new Map<string, SoundPlace & { readonly health: number }>();
    ladders.forEach(({ x, z, health }, id) => {
      standing.set(id, { x, z, health });
      const before = known?.get(id);
      if (known && !before) this.sounds.play('rung', { x, z });
      if (before && health < before.health) this.sounds.play('crack', { x, z });
    });
    for (const [id, ladder] of known ?? []) {
      if (!standing.has(id)) this.sounds.play('clank', ladder);
    }
    this.ladders = standing;
  }

  private updateFeet(state: SurvivalState, deltaSeconds: number): void {
    state.players.forEach((player, id) => {
      let footing = this.footing.get(id);
      if (!footing) this.footing.set(id, (footing = new Footing()));
      const sound = footing.update(state, player, deltaSeconds);
      if (sound) this.sounds.play(sound, { x: player.x, z: player.z });
    });
    for (const id of this.footing.keys()) if (!state.players.has(id)) this.footing.delete(id);
  }

  private updateVehicles(state: SurvivalState, listener: SoundPlace): void {
    state.vehicles.forEach((vehicle) => {
      const { kind, health } = vehicle;
      const before = this.vehicles.get(kind) ?? health;
      if (health > before) this.sounds.play('hammer', vehicle);
      if (health < before) this.sounds.play('crack', vehicle);
      this.vehicles.set(kind, health);
    });
    const heard = loudestEngine(state, listener);
    if (!heard) this.sounds.setEngine(null);
    else {
      const { vehicle, loudness } = heard;
      const tone = engineTone(vehicle.kind, vehicle.speed);
      this.sounds.setEngine({ at: vehicle, tone, loudness });
    }
    const horn = loudestHorn(state, listener);
    this.sounds.setHorn(
      horn && { at: horn.vehicle, notes: HORNS[horn.vehicle.kind], loudness: horn.loudness },
    );
  }

  private updateFires({ fires }: SurvivalState, deltaSeconds: number): void {
    const before = this.fires;
    this.fires = new Set(fires.keys());
    fires.forEach((fire, id) => {
      if (before && !before.has(id)) this.sounds.play('shatter', fire);
      if (Math.random() < CRACKLES * deltaSeconds) this.sounds.play('crackle', fire);
    });
  }

  private updateZombies(state: SurvivalState, listener: SoundPlace, deltaSeconds: number): void {
    this.sinceScream += deltaSeconds;
    const around = surroundings(state);
    state.zombies.forEach((zombie, id) => {
      const { kind, mode } = zombie;
      const before = this.modes.get(id);
      this.modes.set(id, mode);
      const distance = Math.sqrt(distanceSquared(zombie, listener));
      if (distance > SCREAM_RANGE) return;
      const play = (sound: SoundName): void => {
        const isOpen = hasLineOfSight(zombie, listener, EAR_HEIGHT, around);
        this.sounds.play(sound, zombie, !isOpen);
      };
      if (mode !== before && before !== undefined) {
        const isScream = mode === 'detect';
        const sound = zombieSound(kind, mode);
        if (sound && !(isScream && this.sinceScream < ONE_SCREAM)) play(sound);
        if (isScream && this.sinceScream >= ONE_SCREAM) this.sinceScream = 0;
        // By day it has lost interest, and whoever hid can move again.
        if (before === 'search' && mode === 'idle') play('sigh');
      }
      if (distance > EARSHOT) return;
      if (Math.random() < VOICES[mode] * deltaSeconds) play(zombieVoice(kind));
      if (distance < NEAR && mode !== 'dead' && Math.random() < BREATHS * deltaSeconds) {
        play(zombieBreath(kind));
      }
    });
    for (const id of this.modes.keys()) if (!state.zombies.has(id)) this.modes.delete(id);
  }
}
