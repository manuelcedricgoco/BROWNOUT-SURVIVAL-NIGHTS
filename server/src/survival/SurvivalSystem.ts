import {
  BATTERY_DRAIN_PER_SECOND,
  BLEEDOUT_SECONDS,
  CONSUMABLES,
  HUNGER_DRAIN_PER_SECOND,
  MAX_BATTERY,
  MAX_HUNGER,
  MAX_THIRST,
  PLAYER_MAX_HEALTH,
  REVIVE_HEALTH,
  ServerMessage,
  STARVING_DAMAGE_PER_SECOND,
  STARVING_HEALTH_FLOOR,
  THIRST_DRAIN_PER_SECOND,
  WORK_SECONDS,
  type ConsumableKind,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

/** What items can refill, and up to where. */
const REFILLS = {
  hunger: MAX_HUNGER,
  thirst: MAX_THIRST,
  health: PLAYER_MAX_HEALTH,
  battery: MAX_BATTERY,
} as const;

/** An item is kept when it would restore less than this. */
const MIN_BENEFIT = 5;

/** Health, hunger, thirst, bleeding out, reviving and flashlight batteries. */
export class SurvivalSystem {
  /** Downed players someone worked on during this tick. */
  private readonly beingRevived = new Set<string>();

  constructor(private readonly world: World) {}

  update(dt: number): void {
    for (const session of this.world.sessions.values()) {
      const { state } = session;
      // Someone who lost their connection should not come back starving.
      if (state.status === 'alive' && state.connected) this.updateNeeds(session, dt);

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

  damage(session: PlayerSession, amount: number): void {
    const { state } = session;
    if (state.status !== 'alive') return;
    state.health = Math.max(0, state.health - amount);
    this.world.emit({
      type: ServerMessage.PlayerHurt,
      payload: { damage: amount },
      to: session.sessionId,
    });
    if (state.health > 0) return;

    state.status = 'downed';
    state.bleedout = BLEEDOUT_SECONDS;
    state.reviveProgress = 0;
    state.reloading = false;
    session.interacting = false;
    session.tally.timesDowned += 1;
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
  consume({ state }: PlayerSession, kind: ConsumableKind): boolean {
    const effect = CONSUMABLES[kind];
    let helped = false;
    for (const stat of ['hunger', 'thirst', 'health', 'battery'] as const) {
      const amount = effect[stat] ?? 0;
      if (Math.min(amount, REFILLS[stat] - state[stat]) >= MIN_BENEFIT) helped = true;
    }
    if (!helped) return false;
    for (const stat of ['hunger', 'thirst', 'health', 'battery'] as const) {
      state[stat] = Math.min(REFILLS[stat], state[stat] + (effect[stat] ?? 0));
    }
    return true;
  }

  toggleFlashlight(session: PlayerSession): void {
    const { state } = session;
    if (state.status !== 'alive') return;
    state.flashlightOn = !state.flashlightOn && state.battery > 0;
  }

  private updateNeeds({ state }: PlayerSession, dt: number): void {
    if (state.flashlightOn) {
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
  }
}
