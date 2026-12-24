import {
  BANDAGED_FACTOR,
  BATTERY_DRAIN_PER_SECOND,
  BITE_HEIGHT,
  BLEEDOUT_SECONDS,
  CLOTHING,
  CONSUMABLES,
  distanceSquared,
  FALL,
  fallDamage,
  hasLineOfSight,
  heightAbove,
  HUNGER_DRAIN_PER_SECOND,
  INFECTION_DAMAGE_PER_SECOND,
  MAX_BATTERY,
  MAX_HUNGER,
  MAX_THIRST,
  NOISE,
  PLAYER_MAX_HEALTH,
  REVIVE_HEALTH,
  ServerMessage,
  STARVING_DAMAGE_PER_SECOND,
  STARVING_HEALTH_FLOOR,
  THIRST_DRAIN_PER_SECOND,
  VESTS,
  WORK_SECONDS,
  ZOMBIES,
  type ConsumableKind,
  type PlayerState,
  type Point,
  type ZombieKind,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';

/** What items can refill, and up to where. */
const REFILLS = {
  hunger: MAX_HUNGER,
  thirst: MAX_THIRST,
  health: PLAYER_MAX_HEALTH,
  battery: MAX_BATTERY,
} as const;

/** An item is kept when it would restore less than this, or add fewer seconds than this. */
const MIN_BENEFIT = 5;
/** Height at which spores spread, in metres. */
const SPORE_HEIGHT = 1;

/** Health, infection, hunger, thirst, bleeding out, reviving and flashlight batteries. */
export class SurvivalSystem {
  /** Downed players someone worked on during this tick. */
  private readonly beingRevived = new Set<string>();

  constructor(
    private readonly world: World,
    private readonly vehicles: VehicleSystem,
  ) {}

  update(dt: number): void {
    for (const session of this.world.sessions.values()) {
      const { state } = session;
      // Someone who lost their connection should not come back starving, or with a used up bandage.
      const active = state.status === 'alive' && state.connected;
      if (active) {
        session.bandageSeconds = Math.max(0, session.bandageSeconds - dt);
        session.boostSeconds = Math.max(0, session.boostSeconds - dt);
        session.slowSeconds = Math.max(0, session.slowSeconds - dt);
      }
      state.bandaged = state.infected && session.bandageSeconds > 0;
      state.boosted = session.boostSeconds > 0;
      state.slowed = session.slowSeconds > 0;
      if (active) this.updateNeeds(session, dt);

      // Bleeding pauses during a revive so a save at the last second works.
      if (state.status === 'downed' && !this.beingRevived.has(session.sessionId)) {
        state.reviveProgress = 0;
        state.bleedout = Math.max(0, state.bleedout - dt);
        if (state.bleedout === 0) {
          state.status = 'dead';
          session.tally.deaths += 1;
        }
      }
    }
    this.beingRevived.clear();
  }

  /**
   * A zombie's hit. Vests and clothing soften it, and clothing makes an infection less likely. Around
   * someone in a closed vehicle it lands on that instead.
   */
  bite(session: PlayerSession, kind: ZombieKind): void {
    const { state } = session;
    if (state.status !== 'alive') return;
    const { damage, infectionChance, barricadeDamage, slowSeconds = 0 } = ZOMBIES[kind];
    const shelter = this.vehicles.shelterOf(state);
    if (shelter) {
      this.vehicles.damage(shelter, barricadeDamage);
      return;
    }
    this.expose(session, infectionChance);
    session.slowSeconds = Math.max(session.slowSeconds, slowSeconds);
    this.damage(session, damage * unprotected(state));
  }

  /** Being run over. It is no bite, so it does not infect. */
  ram(session: PlayerSession, kind: ZombieKind): void {
    const { damage = 0, barricadeDamage = 0 } = ZOMBIES[kind].charge ?? {};
    const shelter = this.vehicles.shelterOf(session.state);
    if (shelter) this.vehicles.damage(shelter, barricadeDamage);
    else this.damage(session, damage * unprotected(session.state));
  }

  /** Hitting the ground after so many metres. No vest helps against that. */
  land(session: PlayerSession, height: number): void {
    const damage = Math.round(fallDamage(height));
    if (height > FALL.audible) {
      this.world.makeNoise(session.state, damage > 0 ? NOISE.fall : NOISE.landing, session);
    }
    if (damage === 0) return;
    session.slowSeconds = Math.max(session.slowSeconds, FALL.limpSeconds);
    this.damage(session, damage);
  }

  /** What a killed zombie leaves in the air may infect everyone around it. */
  releaseSpores(at: Point, kind: ZombieKind): void {
    const { spores } = ZOMBIES[kind];
    if (!spores) return;
    for (const session of this.world.activeSessions()) {
      const { state } = session;
      if (this.vehicles.shelterOf(state) || heightAbove(state) > BITE_HEIGHT) continue;
      if (distanceSquared(at, state) > spores.radius ** 2) continue;
      if (hasLineOfSight(at, state, SPORE_HEIGHT, this.world.surroundings))
        this.expose(session, spores.infectionChance);
    }
  }

  damage(session: PlayerSession, amount: number): void {
    if (session.state.status !== 'alive') return;
    this.world.emit({
      type: ServerMessage.PlayerHurt,
      payload: { damage: amount },
      to: session.sessionId,
    });
    this.loseHealth(session, amount);
  }

  /** One tick of work on a downed teammate. Returns the progress from 0 to 1. */
  revive(rescuer: PlayerSession, targetId: string, dt: number): number {
    const target = this.world.sessions.get(targetId);
    if (target?.state.status !== 'downed') return 0;

    // Two rescuers do not revive twice as fast.
    if (!this.beingRevived.has(targetId)) {
      this.beingRevived.add(targetId);
      target.state.reviveProgress = Math.min(
        1,
        target.state.reviveProgress + dt / WORK_SECONDS.revive,
      );
    }
    if (target.state.reviveProgress < 1) return target.state.reviveProgress;
    this.restore(target, REVIVE_HEALTH);
    rescuer.tally.revives += 1;
    return 0;
  }

  restore(session: PlayerSession, health: number): void {
    const { state } = session;
    state.status = 'alive';
    state.health = Math.max(state.health, health);
    state.bleedout = 0;
    state.reviveProgress = 0;
  }

  /** Applies one unit of an item. False when it would do nothing, so it is kept. */
  consume(session: PlayerSession, kind: ConsumableKind): boolean {
    const { state } = session;
    const effect = CONSUMABLES[kind];
    const bandageSeconds = state.infected ? (effect.bandageSeconds ?? 0) : 0;
    const boostSeconds = effect.boostSeconds ?? 0;
    let helped =
      (effect.cures === true && state.infected) ||
      bandageSeconds - session.bandageSeconds >= MIN_BENEFIT ||
      boostSeconds - session.boostSeconds >= MIN_BENEFIT;
    for (const stat of ['hunger', 'thirst', 'health', 'battery'] as const) {
      const amount = effect[stat] ?? 0;
      if (Math.min(amount, REFILLS[stat] - state[stat]) >= MIN_BENEFIT) helped = true;
    }
    if (!helped) return false;
    if (effect.cures) state.infected = false;
    session.bandageSeconds = Math.max(session.bandageSeconds, bandageSeconds);
    session.boostSeconds = Math.max(session.boostSeconds, boostSeconds);
    for (const stat of ['hunger', 'thirst', 'health', 'battery'] as const) {
      state[stat] = Math.min(REFILLS[stat], state[stat] + (effect[stat] ?? 0));
    }
    return true;
  }

  toggleFlashlight(session: PlayerSession): void {
    const { state } = session;
    if (state.status !== 'alive') return;
    state.flashlightOn = !state.flashlightOn && (state.battery > 0 || this.vehicles.powers(state));
  }

  /** Infects by chance. Clothing makes it less likely. */
  private expose(session: PlayerSession, chance: number): void {
    const { state } = session;
    const factor = state.clothing === '' ? 1 : CLOTHING[state.clothing].infectionFactor;
    if (state.infected || this.world.random() >= chance * factor) return;
    state.infected = true;
    session.bandageSeconds = 0;
  }

  /** Lowers health without the signs of being hit, and brings the player down at zero. */
  private loseHealth(session: PlayerSession, amount: number): void {
    const { state } = session;
    state.health = Math.max(0, state.health - amount);
    if (state.health > 0) return;

    state.status = 'downed';
    state.bleedout = BLEEDOUT_SECONDS;
    state.reviveProgress = 0;
    state.reloading = false;
    session.interacting = false;
    session.tally.timesDowned += 1;
  }

  private updateNeeds(session: PlayerSession, dt: number): void {
    const { state } = session;
    // Headlights run on the engine.
    if (state.flashlightOn && !this.vehicles.powers(state)) {
      state.battery = Math.max(0, state.battery - BATTERY_DRAIN_PER_SECOND * dt);
      if (state.battery === 0) state.flashlightOn = false;
    }
    state.hunger = Math.max(0, state.hunger - HUNGER_DRAIN_PER_SECOND * dt);
    state.thirst = Math.max(0, state.thirst - THIRST_DRAIN_PER_SECOND * dt);

    const empty = Number(state.hunger === 0) + Number(state.thirst === 0);
    state.weakened = empty > 0;
    if (empty > 0 && state.health > STARVING_HEALTH_FLOOR) {
      const loss = STARVING_DAMAGE_PER_SECOND * empty * dt;
      state.health = Math.max(STARVING_HEALTH_FLOOR, state.health - loss);
    }
    // Last, because it can bring the player down.
    if (state.infected) {
      const factor = state.bandaged ? BANDAGED_FACTOR : 1;
      this.loseHealth(session, INFECTION_DAMAGE_PER_SECOND * factor * dt);
    }
  }
}

/** The share of a hit that gets through a vest and clothing. */
function unprotected({ vest, clothing }: PlayerState): number {
  return (
    (1 - (vest === '' ? 0 : VESTS[vest].protection)) *
    (1 - (clothing === '' ? 0 : CLOTHING[clothing].protection))
  );
}
