import {
  available,
  ITEMS,
  missingFor,
  neededTonight,
  RECIPE_IDS,
  RECIPES,
  type ItemKind,
  type PlayerState,
  type RecipeId,
  type ServerMessage,
  type ServerMessagePayloads,
  type SurvivalState,
} from '@brownout/shared';

/** How long to wait for the server before something can be asked for again. */
const ANSWER_MS = 700;

/** Names for more than one. */
const PLURALS: Partial<Readonly<Record<RecipeId, string>>> = {
  bandage: 'bandages',
  molotov: 'molotov cocktails',
  nails: 'nails',
  pistolAmmo: 'pistol rounds',
  shotgunAmmo: 'shotgun shells',
};

export interface RecipeView {
  readonly title: string;
  readonly needs: readonly {
    readonly kind: ItemKind;
    /** How many there are, and how many it takes. */
    readonly count: string;
    readonly text: string;
    readonly enough: boolean;
  }[];
  readonly canMake: boolean;
  readonly warning: string | null;
}

export function describeRecipe(
  id: RecipeId,
  state: SurvivalState,
  player: PlayerState,
): RecipeView {
  const { quantity, needs } = RECIPES[id];
  const plural = PLURALS[id];
  const canMake = missingFor(id, player, state.stash).length === 0;
  const needed = canMake ? neededTonight(id, state, player) : null;
  return {
    title: plural ? `${quantity} ${plural}` : ITEMS[id].name,
    needs: needs.map(({ kind, quantity: takes }) => {
      const carried = available(player, state.stash, kind);
      const count = `${carried}/${takes}`;
      return { kind, count, text: `${ITEMS[kind].name} ${count}`, enough: carried >= takes };
    }),
    canMake,
    warning: needed && `The generator still needs this ${needed} tonight.`,
  };
}

export function describeMade({
  kind,
  quantity,
  stored,
}: ServerMessagePayloads[typeof ServerMessage.ItemMade]): string {
  const made = ITEMS[kind].name + (quantity > 1 ? ` x${quantity}` : '');
  if (stored === 0) return made;
  if (stored === quantity) return `${made}. Your bag is full, so it is in the stash.`;
  return `${made}. Your bag is full: ${stored} are in the stash.`;
}

/** The order of the recipes and what is being made, without the drawing. */
export class CraftingList {
  /** Set when the list opens and kept until it opens again, so no button moves under a finger. */
  order: readonly RecipeId[] = RECIPE_IDS;
  private asked: RecipeId | null = null;
  private waitUntil = 0;
  private working = false;

  open(state: SurvivalState, player: PlayerState): void {
    const canMake = (id: RecipeId) => missingFor(id, player, state.stash).length === 0;
    this.order = [
      ...RECIPE_IDS.filter((id) => canMake(id)),
      ...RECIPE_IDS.filter((id) => !canMake(id)),
    ];
  }

  /** Whether to send the request. The server works on one thing at a time. */
  ask(id: RecipeId, now: number): boolean {
    if (this.busy) return false;
    this.asked = id;
    this.waitUntil = now + ANSWER_MS;
    return true;
  }

  /** Takes the progress of the player's work from the server, 0 when there is none. */
  update(progress: number, now: number): void {
    const finished = this.working && progress === 0;
    this.working = progress > 0;
    if (finished || (!this.working && now >= this.waitUntil)) this.asked = null;
  }

  get busy(): boolean {
    return this.working || this.asked !== null;
  }

  get making(): RecipeId | null {
    return this.working ? this.asked : null;
  }
}
