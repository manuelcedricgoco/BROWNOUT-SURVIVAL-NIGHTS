import { heartOf } from '../constants/heart.js';
import type { StartTownId } from '../constants/island/layout.js';
import type { ItemKind } from '../constants/items.js';
import { BITE_HEIGHT } from '../constants/climbing.js';
import { INTERACT_RANGE } from '../constants/player.js';
import { RECIPES, type Ingredient, type RecipeId } from '../constants/recipes.js';
import type { GamePhase } from '../types/game.js';
import {
  distanceToStructure,
  hasLineOfSight,
  heightAbove,
  nearestEdge,
  type Standing,
} from './collision.js';
import { countOf, type Bag } from './slots.js';
import type { ReadableMap, Rider } from './vehicles.js';

/**
 * Questions about crafting, asked by the server to decide and by the client to show the same answer.
 * Things are made by server/src/inventory/CraftingSystem.ts.
 */

type Contents = Pick<Bag, 'slots'>;

/** The table stands against a wall, which nobody reaches through. */
export function atTable(town: StartTownId, player: Standing & Pick<Rider, 'vehicle'>): boolean {
  const { table } = heartOf(town);
  return (
    player.vehicle === '' &&
    heightAbove(player) <= BITE_HEIGHT &&
    distanceToStructure(player, table) <= INTERACT_RANGE &&
    hasLineOfSight(player, nearestEdge(table, player), table.height + 0.3)
  );
}

/** What a player can use at the table: their own things and those of the team. */
export function available(player: Contents, stash: ReadableMap<number>, kind: ItemKind): number {
  return countOf(player, kind) + (stash.get(kind) ?? 0);
}

/** What is still needed to make something. Empty when it can be made. */
export function missingFor(
  id: RecipeId,
  player: Contents,
  stash: ReadableMap<number>,
): Ingredient[] {
  return RECIPES[id].needs
    .map(({ kind, quantity }) => ({ kind, quantity: quantity - available(player, stash, kind) }))
    .filter(({ quantity }) => quantity > 0);
}

/** What the generator still needs before morning and would no longer be there. */
export function neededTonight(
  id: RecipeId,
  state: {
    readonly phase: GamePhase;
    readonly scrapDelivered: number;
    readonly scrapRequired: number;
    readonly fuelDelivered: number;
    readonly fuelRequired: number;
    readonly stash: ReadableMap<number>;
  },
  player: Contents,
): 'scrap' | 'fuel' | null {
  if (state.phase === 'dawn') return null;
  const undelivered = {
    scrap: state.scrapRequired - state.scrapDelivered,
    fuel: state.fuelRequired - state.fuelDelivered,
  };
  for (const { kind, quantity } of RECIPES[id].needs) {
    if (kind !== 'scrap' && kind !== 'fuel') continue;
    if (undelivered[kind] <= 0) continue;
    if (available(player, state.stash, kind) - quantity < undelivered[kind]) return kind;
  }
  return null;
}
