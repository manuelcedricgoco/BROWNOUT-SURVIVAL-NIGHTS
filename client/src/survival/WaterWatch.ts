import { CANTEEN_DRINKS, countOf, type PlayerState } from '@brownout/shared';

/** Someone who drinks is less thirsty at once by at least this much. */
const A_SIP = 5;

interface Water {
  readonly thirst: number;
  readonly drinks: number;
  /** Bottles and canteens in the bag, full or empty. */
  readonly vessels: number;
}

/** Notices when the player drinks, or fills something at a pump, so it can be heard. */
export class WaterWatch {
  private before: Water | null = null;

  /** True in the frame in which water was poured. */
  update(player: PlayerState): boolean {
    const { before } = this;
    const now = look(player);
    this.before = now;
    if (!before) return false;
    if (player.status === 'alive' && now.thirst - before.thirst > A_SIP) return true;
    // Bottles that were picked up or taken out of a chest are more vessels, too.
    return now.drinks > before.drinks && now.vessels === before.vessels;
  }
}

function look(player: PlayerState): Water {
  let drinks = countOf(player, 'water');
  // A canteen counts what is missing from it.
  for (const { kind, loaded } of player.slots) {
    if (kind === 'canteen') drinks += CANTEEN_DRINKS - loaded;
  }
  const vessels = (['water', 'canteen', 'emptyBottle', 'emptyCanteen'] as const).reduce(
    (sum, kind) => sum + countOf(player, kind),
    0,
  );
  return { thirst: player.thirst, drinks, vessels };
}
