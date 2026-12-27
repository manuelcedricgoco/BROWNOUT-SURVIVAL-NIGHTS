import {
  BUILD,
  findInteraction,
  NOISE,
  SALVAGED,
  TAP_SECONDS,
  WORK_SECONDS,
  type Board,
  type Interaction,
} from '@brownout/shared';
import { removeItem } from '../inventory/bag.js';
import type { CraftingSystem } from '../inventory/CraftingSystem.js';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import type { VehicleSystem } from '../vehicles/VehicleSystem.js';
import type { ContainerSystem } from '../inventory/ContainerSystem.js';
import type { BuildingSystem } from './BuildingSystem.js';
import type { GatheringSystem } from './GatheringSystem.js';
import type { GeneratorSystem } from './GeneratorSystem.js';
import type { LadderSystem } from './LadderSystem.js';
import type { LockSystem } from './LockSystem.js';
import type { OpeningSystem } from './OpeningSystem.js';

const PICK_UP_INTERVAL_MS = 250;

interface InteractionSystems {
  readonly survival: SurvivalSystem;
  readonly inventory: InventorySystem;
  readonly crafting: CraftingSystem;
  readonly generator: GeneratorSystem;
  readonly ladders: LadderSystem;
  readonly openings: OpeningSystem;
  readonly building: BuildingSystem;
  readonly gathering: GatheringSystem;
  readonly locks: LockSystem;
  readonly containers: ContainerSystem;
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
      if (session.building) {
        this.build(session, dt);
        continue;
      }
      if (session.tapped) this.tap(session);
      const interaction =
        session.interacting && session.state.status === 'alive' ? this.find(session) : null;
      // Hands that do something else let go of what they were making.
      if (interaction && interaction.type !== 'table') session.crafting = null;
      // Letting go after that opens no door.
      if (interaction && interaction.type !== 'door') session.heldSeconds = Infinity;
      const done = interaction ? this.perform(session, interaction, dt) : 0;
      if (done === 0) session.work = null;
      // It may still become a tap.
      const progress = interaction?.type === 'door' && session.heldSeconds < TAP_SECONDS ? 0 : done;
      // A press counts for whatever was in reach right then.
      session.pressed = false;
      session.state.workProgress =
        progress ||
        this.systems.crafting.update(session, dt) ||
        this.systems.vehicles.pourProgress(session);
    }
  }

  private find({ state, sessionId, target }: PlayerSession): Interaction | null {
    return findInteraction(this.world.state, state, sessionId, target);
  }

  /** Whoever builds does nothing else with that button. */
  private build(session: PlayerSession, dt: number): void {
    const { building, crafting } = this.systems;
    const done = session.interacting ? building.work(session, dt) : 0;
    if (done === 0) session.work = null;
    else session.crafting = null;
    session.pressed = false;
    session.tapped = false;
    // Holding on after that opens no door.
    session.heldSeconds = Infinity;
    session.state.workProgress = done || crafting.update(session, dt);
  }

  /** A door that could be boarded up opens when the button is let go in time. */
  private tap(session: PlayerSession): void {
    session.tapped = false;
    if (session.state.status !== 'alive') return;
    const interaction = this.find(session);
    if (interaction?.type === 'door' && interaction.board) {
      this.toggle(session, interaction.id);
    }
  }

  private toggle(session: PlayerSession, id: string): void {
    this.systems.openings.toggle(id);
    this.world.makeNoise(session.state, NOISE.door, session);
  }

  private board(session: PlayerSession, id: string, board: Board, dt: number): number {
    const { openings } = this.systems;
    return this.work(session, `${board} ${id}`, WORK_SECONDS.board, dt, () => {
      if (removeItem(session.state, board, 1) < 1) return;
      if (board === 'wood') openings.addPlank(id);
      else openings.addPlate(id);
    });
  }

  /** Returns the progress of work that takes time, from 0 to 1. */
  private perform(session: PlayerSession, interaction: Interaction, dt: number): number {
    const { survival, inventory, generator, locks, containers, vehicles, ladders } = this.systems;
    const { gathering, openings } = this.systems;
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
      case 'board':
        return this.board(session, interaction.id, interaction.board, dt);
      case 'door':
        if (interaction.board) return this.board(session, interaction.id, interaction.board, dt);
        if (session.pressed) this.toggle(session, interaction.id);
        // It has been used, so letting go does not turn it back.
        session.heldSeconds = Infinity;
        return 0;
      case 'raiseLadder':
        return this.work(session, 'ladder', WORK_SECONDS.ladder, dt, () => ladders.raise(session));
      case 'takeLadder':
        if (session.pressed) ladders.take(session, interaction.id);
        return 0;
      case 'openLock':
        if (session.pressed) locks.open(interaction.id);
        return 0;
      case 'pry':
        return this.work(
          session,
          `pry ${interaction.id}`,
          WORK_SECONDS.pry,
          dt,
          () => locks.open(interaction.id),
          NOISE.pry,
        );
      case 'search':
        return this.work(
          session,
          `search ${interaction.id}`,
          WORK_SECONDS.search,
          dt,
          () => containers.open(interaction.id),
          NOISE.search,
        );
      case 'refill':
        return this.work(
          session,
          'refill',
          WORK_SECONDS.refill,
          dt,
          () => inventory.refill(session),
          NOISE.water,
        );
      case 'salvage':
        return this.work(
          session,
          `salvage ${interaction.id}`,
          SALVAGED.seconds,
          dt,
          () => gathering.salvage(session, interaction.id),
          SALVAGED.noise,
        );
      case 'hang':
        return this.work(session, `hang ${interaction.id}`, WORK_SECONDS.board, dt, () => {
          if (removeItem(session.state, interaction.door, 1) < 1) return;
          openings.hang(interaction.id, interaction.door);
        });
      case 'fix':
        return this.work(session, `fix ${interaction.id}`, WORK_SECONDS.mend, dt, () => {
          if (removeItem(session.state, interaction.with, 1) < 1) return;
          openings.mend(interaction.id, BUILD.mend);
        });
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
      case 'container':
      case 'keypad':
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
    noise: number = NOISE.work,
  ): number {
    if (session.work?.key !== key) session.work = { key, seconds: 0 };
    session.work.seconds += dt;
    if (session.work.seconds < seconds) return session.work.seconds / seconds;
    this.world.makeNoise(session.state, noise, session);
    complete();
    return 0;
  }
}
