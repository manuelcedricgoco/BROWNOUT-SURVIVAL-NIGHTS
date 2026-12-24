import {
  atTable,
  missingFor,
  NOISE,
  RECIPES,
  ServerMessage,
  WORK_SECONDS,
  type RecipeId,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import { addItem, removeItem } from './bag.js';
import { put, takeOut } from './storage.js';

/** Turns what lies in a player's bag and in the stash into something else, at the table. */
export class CraftingSystem {
  constructor(private readonly world: World) {}

  /** Asking for something else has to wait until this is done. */
  start(session: PlayerSession, recipe: RecipeId): void {
    if (session.crafting === null && this.canMake(session, recipe)) {
      session.crafting = { recipe, seconds: 0 };
    }
  }

  /** One tick of work. Returns the progress from 0 to 1. Nothing is used up before the end. */
  update(session: PlayerSession, dt: number): number {
    const { crafting } = session;
    if (!crafting) return 0;
    if (!this.canMake(session, crafting.recipe)) {
      session.crafting = null;
      return 0;
    }
    crafting.seconds += dt;
    // Ticks do not add up to exactly two seconds.
    if (crafting.seconds < WORK_SECONDS.craft - dt / 2) {
      return crafting.seconds / WORK_SECONDS.craft;
    }
    session.crafting = null;
    this.make(session, crafting.recipe);
    return 0;
  }

  private canMake({ state }: PlayerSession, recipe: RecipeId): boolean {
    return (
      this.world.isPlaying &&
      state.connected &&
      state.status === 'alive' &&
      atTable(this.world.state.town, state) &&
      missingFor(recipe, state, this.world.state.stash).length === 0
    );
  }

  private make(session: PlayerSession, recipe: RecipeId): void {
    const { sessionId, state } = session;
    const { stash } = this.world.state;
    const { needs, quantity } = RECIPES[recipe];
    for (const { kind, quantity: needed } of needs) {
      takeOut(stash, kind, needed - removeItem(state, kind, needed));
    }
    const stored = quantity - addItem(state, recipe, quantity);
    put(stash, recipe, stored);
    this.world.makeNoise(state, NOISE.work, session);
    this.world.emit({
      type: ServerMessage.ItemMade,
      payload: { kind: recipe, quantity, stored },
      to: sessionId,
    });
  }
}
