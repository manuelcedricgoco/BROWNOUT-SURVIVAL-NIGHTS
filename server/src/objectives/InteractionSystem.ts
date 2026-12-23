import { findInteraction, NOISE, WORK_SECONDS, type Interaction } from '@brownout/shared';
import { removeItem } from '../inventory/bag.js';
import type { CraftingSystem } from '../inventory/CraftingSystem.js';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import type { BarricadeSystem } from './BarricadeSystem.js';
import type { GeneratorSystem } from './GeneratorSystem.js';

const PICK_UP_INTERVAL_MS = 250;

interface InteractionSystems {
  readonly survival: SurvivalSystem;
  readonly inventory: InventorySystem;
  readonly crafting: CraftingSystem;
  readonly generator: GeneratorSystem;
  readonly barricades: BarricadeSystem;
  readonly vehicles: VehicleSystem;
}

/** Carries out whatever a player holding the interact button is standing next to. */
export class InteractionSystem {
  constructor(
    private readonly world: World,
    private readonly systems: InteractionSystems,
  ) {}

  update(dt: number): void {
    for (const session of this.world.sessions.values()) {
      const interaction =
        session.interacting && session.state.status === 'alive'
          ? findInteraction(this.world.state, session.state, session.sessionId)
          : null;
      // Hands that do something else let go of what they were making.
      if (interaction && interaction.type !== 'table') session.crafting = null;
      const progress = interaction ? this.perform(session, interaction, dt) : 0;
      if (progress === 0) session.work = null;
      // A press counts for whatever was in reach right then.
      session.pressed = false;
      session.state.workProgress =
        progress ||
        this.systems.crafting.update(session, dt) ||
        this.systems.vehicles.pourProgress(session);
    }
  }

  /** Returns the progress of work that takes time, from 0 to 1. */
  private perform(session: PlayerSession, interaction: Interaction, dt: number): number {
    const { survival, inventory, generator, barricades, vehicles } = this.systems;
    switch (interaction.type) {
      case 'revive':
        return survival.revive(session, interaction.id, dt);
      case 'pickUp':
        if (this.world.now >= session.nextPickUpAt) {
          session.nextPickUpAt = this.world.now + PICK_UP_INTERVAL_MS;
          inventory.pickUp(session, interaction.id);
        }
        return 0;
      case 'repair':
        return this.work(session, 'repair', WORK_SECONDS.repair, dt, () =>
          generator.addScrap(session),
        );
      case 'refuel':
        return this.work(session, 'refuel', WORK_SECONDS.refuel, dt, () =>
          generator.addFuel(session),
        );
      case 'barricade':
        return this.work(session, interaction.id, WORK_SECONDS.barricade, dt, () => {
          if (removeItem(session.state, 'wood', 1) > 0) barricades.addPlank(interaction.id);
        });
      case 'plate':
        return this.work(session, `plate ${interaction.id}`, WORK_SECONDS.plate, dt, () => {
          if (removeItem(session.state, 'steelPlate', 1) > 0) barricades.addPlate(interaction.id);
        });
      case 'refill':
        return this.work(session, 'refill', WORK_SECONDS.refill, dt, () =>
          inventory.refill(session),
        );
      case 'unlock':
        return this.work(session, `unlock ${interaction.id}`, WORK_SECONDS.unlock, dt, () =>
          vehicles.unlock(session, interaction.id),
        );
      case 'enter':
        if (session.pressed) vehicles.enter(session, interaction.id);
        return 0;
      case 'exit':
        if (session.pressed) vehicles.exit(session);
        return 0;
      case 'mend':
        return this.work(session, `mend ${interaction.id}`, WORK_SECONDS.mend, dt, () =>
          vehicles.mend(session, interaction.id),
        );
      // Menus on the client; what is chosen there arrives as messages.
      case 'stash':
      case 'table':
      case 'trunk':
      case 'unavailable':
        return 0;
    }
  }

  private work(
    session: PlayerSession,
    key: string,
    seconds: number,
    dt: number,
    complete: () => void,
  ): number {
    if (session.work?.key !== key) session.work = { key, seconds: 0 };
    session.work.seconds += dt;
    if (session.work.seconds < seconds) return session.work.seconds / seconds;
    this.world.makeNoise(session.state, NOISE.work);
    complete();
    return 0;
  }
}
