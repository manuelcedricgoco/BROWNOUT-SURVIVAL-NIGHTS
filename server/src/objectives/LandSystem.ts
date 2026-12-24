import {
  distanceToStructure,
  REGIONS,
  WAKE_DISTANCE,
  type NightDefinition,
  type Region,
} from '@brownout/shared';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import type { World } from '../rooms/World.js';
import type { SpawnDirector } from '../zombies/SpawnDirector.js';

const LOOK_SECONDS = 0.5;

/**
 * The island is too large to fill every day. Each part gets its finds and its zombies when the first player comes near,
 * once a day, and as much of both as if it had been there since dawn.
 */
export class LandSystem {
  private readonly asleep = new Set<Region>();
  private night: NightDefinition | null = null;
  private untilLook = 0;

  constructor(
    private readonly world: World,
    private readonly systems: {
      readonly inventory: InventorySystem;
      readonly spawner: SpawnDirector;
    },
  ) {}

  beginDay(night: NightDefinition): void {
    this.night = night;
    this.systems.inventory.clear();
    this.systems.inventory.layOutKeys();
    for (const region of REGIONS) this.asleep.add(region);
    this.look();
  }

  update(dt: number): void {
    this.untilLook -= dt;
    if (this.untilLook > 0) return;
    this.look();
  }

  private look(): void {
    this.untilLook = LOOK_SECONDS;
    const players = this.world.livingPlayers();
    for (const region of this.asleep) {
      const area = { kind: 'earth', ...region.area, height: 0 } as const;
      if (players.some((player) => distanceToStructure(player, area) <= WAKE_DISTANCE)) {
        this.wake(region);
      }
    }
  }

  /** Puts today's finds and zombies there, unless they are already. */
  wake(region: Region): void {
    if (!this.night || !this.asleep.delete(region)) return;
    this.systems.inventory.stock(this.night, region);
    // At night the horde comes to the players instead.
    if (this.world.state.phase !== 'night') this.systems.spawner.populate(this.night, region);
  }
}
