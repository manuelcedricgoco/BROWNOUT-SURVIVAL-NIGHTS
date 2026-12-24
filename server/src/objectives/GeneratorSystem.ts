import {
  FUEL_SECONDS_PER_CAN,
  isGeneratorRunning,
  SCRAP_AT_ONCE,
  type NightDefinition,
} from '@brownout/shared';
import { removeItem } from '../inventory/bag.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

/** The shared objective: repair the generator, then keep it fuelled through the night. */
export class GeneratorSystem {
  constructor(private readonly world: World) {}

  /** It breaks down every day. Fuel left in the tank stays there. */
  prepare(night: NightDefinition): void {
    const { state } = this.world;
    state.scrapDelivered = 0;
    state.scrapRequired = night.scrapRequired;
    state.fuelDelivered = 0;
    state.fuelRequired = night.fuelRequired;
  }

  /** Fuel is saved until nightfall, when the town grid fails. */
  update(dt: number): void {
    const { state } = this.world;
    if (isGeneratorRunning(state)) state.generatorFuel = Math.max(0, state.generatorFuel - dt);
  }

  addScrap(session: PlayerSession): void {
    const { state } = this.world;
    const wanted = Math.min(SCRAP_AT_ONCE, state.scrapRequired - state.scrapDelivered);
    if (wanted > 0) state.scrapDelivered += removeItem(session.state, 'scrap', wanted);
  }

  addFuel(session: PlayerSession): void {
    const { state } = this.world;
    if (removeItem(session.state, 'fuel', 1) < 1) return;
    session.tally.fuelDelivered += 1;
    state.fuelDelivered += 1;
    state.generatorFuel += FUEL_SECONDS_PER_CAN;
  }
}
