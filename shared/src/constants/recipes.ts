import type { ItemKind } from './items.js';

/** What the crafting table makes. Each recipe is named after the item that comes out. */
export const RECIPE_IDS = [
  'bandage',
  'firstAidKit',
  'lightVest',
  'spikedBat',
  'molotov',
  'pistolAmmo',
  'shotgunAmmo',
  'steelPlate',
] as const satisfies readonly ItemKind[];
export type RecipeId = (typeof RECIPE_IDS)[number];

export interface Ingredient {
  readonly kind: ItemKind;
  readonly quantity: number;
}

export interface Recipe {
  /** Units made at a time. */
  readonly quantity: number;
  readonly needs: readonly Ingredient[];
}

function recipe(quantity: number, needs: Partial<Record<ItemKind, number>>): Recipe {
  return {
    quantity,
    needs: Object.entries(needs).map(([kind, count]) => ({
      kind: kind as ItemKind,
      quantity: count,
    })),
  };
}

export const RECIPES: Readonly<Record<RecipeId, Recipe>> = {
  bandage: recipe(2, { cloth: 2 }),
  firstAidKit: recipe(1, { bandage: 2, tape: 1 }),
  lightVest: recipe(1, { cloth: 4, tape: 2, scrap: 1 }),
  spikedBat: recipe(1, { wood: 1, nails: 2 }),
  molotov: recipe(2, { emptyBottle: 2, cloth: 1, fuel: 1 }),
  pistolAmmo: recipe(12, { gunpowder: 1, scrap: 1 }),
  shotgunAmmo: recipe(5, { gunpowder: 1, nails: 1 }),
  steelPlate: recipe(1, { scrap: 2, nails: 1, tape: 1 }),
};
