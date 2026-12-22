import {
  directionFromAngles,
  distanceToStructure,
  INTERACT_RANGE,
  ITEM_SPAWNS,
  ITEMS,
  ItemState,
  resolveCircle,
  roomFor,
  ServerMessage,
  STASH,
  type ItemKind,
  type ItemSpawn,
  type NightDefinition,
  type TransferItemPayload,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';

const DROP_DISTANCE = 0.9;

/** Places supplies around town, and moves items between the ground, players and the stash. */
export class InventorySystem {
  /** Items placed by the game, as opposed to dropped by a player. */
  private readonly placed = new Set<string>();

  constructor(private readonly world: World) {}

  /** Replaces the supplies nobody took with a fresh set. What players dropped stays. */
  stock(night: NightDefinition): void {
    const { state, sessions, random } = this.world;
    for (const id of this.placed) state.items.delete(id);
    this.placed.clear();

    const free = shuffle(ITEM_SPAWNS, random);
    for (const [kind, quantity] of planSupplies(night, sessions.size)) {
      const index = this.choosePoint(free, kind);
      const [point] = free.splice(index, 1);
      if (!point) return;
      const id = this.world.createId();
      state.items.set(id, new ItemState({ kind, quantity, x: point.x, z: point.z }));
      this.placed.add(id);
    }
  }

  /** Takes as much of an item on the ground as fits. */
  pickUp(session: PlayerSession, itemId: string): void {
    const { items } = this.world.state;
    const { inventory } = session.state;
    const item = items.get(itemId);
    if (!item) return;
    const { kind } = item;
    const taken = Math.min(item.quantity, roomFor(inventory, kind));
    if (taken < 1) return;
    inventory[kind] += taken;
    item.quantity -= taken;
    if (item.quantity === 0) {
      items.delete(itemId);
      this.placed.delete(itemId);
    }
    this.world.emit({
      type: ServerMessage.ItemPickedUp,
      payload: { kind, quantity: taken },
      to: session.sessionId,
    });
  }

  /** Puts one bundle on the ground in front of the player. */
  drop(session: PlayerSession, kind: ItemKind): void {
    const { state } = session;
    if (!this.world.isPlaying || state.status !== 'alive') return;
    const quantity = this.takeBundle(session, kind);
    if (quantity === 0) return;
    const forward = directionFromAngles(state.yaw, 0);
    const point = resolveCircle(
      { x: state.x + forward.x * DROP_DISTANCE, z: state.z + forward.z * DROP_DISTANCE },
      0.3,
    );
    this.world.state.items.set(
      this.world.createId(),
      new ItemState({ kind, quantity, x: point.x, z: point.z }),
    );
  }

  /** Moves one bundle between a player and the safehouse stash. */
  transfer(session: PlayerSession, { item, direction }: TransferItemPayload): void {
    const { state } = session;
    const { stash } = this.world.state;
    if (!this.world.isPlaying || state.status !== 'alive') return;
    if (distanceToStructure(state, STASH) > INTERACT_RANGE) return;

    if (direction === 'store') {
      stash[item] += this.takeBundle(session, item);
      return;
    }
    const taken = Math.min(ITEMS[item].bundle, stash[item], roomFor(state.inventory, item));
    stash[item] -= taken;
    state.inventory[item] += taken;
  }

  private takeBundle({ state }: PlayerSession, kind: ItemKind): number {
    const { inventory } = state;
    const quantity = Math.min(ITEMS[kind].bundle, inventory[kind]);
    inventory[kind] -= quantity;
    if (kind === 'shotgun' && quantity > 0) {
      // The shells in the gun stay with the player.
      inventory.shotgunAmmo += state.shotgunMagazine;
      state.shotgunMagazine = 0;
      if (state.weapon === 'shotgun') {
        state.weapon = 'bolo';
        state.reloading = false;
      }
    }
    return quantity;
  }

  /** Usually somewhere the item makes sense, but not always, so searching stays interesting. */
  private choosePoint(free: readonly ItemSpawn[], kind: ItemKind): number {
    for (const area of ITEMS[kind].areas) {
      const index = free.findIndex((point) => point.area === area);
      if (index >= 0 && this.world.random() < 0.6) return index;
    }
    return 0;
  }
}

/** What to place for one day, most important first. */
function planSupplies(night: NightDefinition, players: number): [ItemKind, number][] {
  // Larger teams find bigger piles, because there are only so many places to look.
  const pile = players > 4 ? 2 : 1;
  const piles = (kind: ItemKind, count: number, size = pile): [ItemKind, number][] =>
    Array.from({ length: Math.ceil(count / size) }, () => [kind, size * ITEMS[kind].bundle]);

  return [
    // One spare of each, so a missed one does not fail the objective.
    ...piles('fuel', night.fuelRequired + 1, 1),
    ...piles('scrap', night.scrapRequired + 1, 1),
    ...piles('water', players + 1),
    ...piles('food', players + 1),
    ...piles('medkit', 1 + Math.ceil(players / 2)),
    ...piles('pistolAmmo', 2 + Math.floor(night.night / 3) + Math.floor(players * 0.8)),
    ...piles('wood', 3 + Math.floor(night.night / 2) + Math.floor(players / 2)),
    ...piles('battery', 1 + Math.ceil(players / 3)),
    ...(night.night >= 2 ? [...piles('shotgun', 1, 1), ...piles('shotgunAmmo', 2 * pile)] : []),
  ];
}

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  return values
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value);
}
