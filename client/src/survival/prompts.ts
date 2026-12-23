import {
  BARRICADES,
  findInteraction,
  ITEMS,
  type Interaction,
  type PlayerState,
  type SurvivalState,
} from '@brownout/shared';

const MISSING: Readonly<Record<(Interaction & { type: 'unavailable' })['reason'], string>> = {
  needsScrap: 'The generator is broken. Bring scrap to repair it.',
  needsFuel: 'The generator needs fuel.',
  needsWood: 'Wood is needed to board this up.',
  noRoom: 'You cannot carry more of this.',
  needsBottle: 'Empty bottles can be filled here.',
};

export interface Prompt {
  readonly text: string;
  /** False when it only explains what is missing. */
  readonly available: boolean;
}

/** What the interact button would do now, from the same function the server acts on. */
export function interactionPrompt(
  state: SurvivalState,
  player: PlayerState,
  sessionId: string,
): Prompt | null {
  if (player.status !== 'alive') return null;
  const interaction = findInteraction(state, player, sessionId);
  if (!interaction) return null;
  if (interaction.type === 'unavailable') {
    return { text: MISSING[interaction.reason], available: false };
  }
  return { text: describe(state, interaction), available: true };
}

function describe(
  state: SurvivalState,
  interaction: Exclude<Interaction, { type: 'unavailable' }>,
): string {
  switch (interaction.type) {
    case 'revive':
      return `Hold to revive ${state.players.get(interaction.id)?.displayName ?? 'a teammate'}`;
    case 'repair':
      return `Hold to repair the generator (${state.scrapDelivered}/${state.scrapRequired})`;
    case 'refuel':
      return 'Hold to refuel the generator';
    case 'barricade':
      return `Hold to board up the ${BARRICADES[interaction.id].name}`;
    case 'refill':
      return 'Hold to refill bottles';
    case 'stash':
      return 'Open the team stash';
    case 'pickUp': {
      const item = state.items.get(interaction.id);
      if (!item) return 'Pick up';
      const count = item.quantity > 1 ? ` x${item.quantity}` : '';
      return `Pick up ${ITEMS[item.kind].name}${count}`;
    }
  }
}

/** What is wrong with a player, or nothing. */
export function conditionText({
  infected,
  bandaged,
  slowed,
}: Pick<PlayerState, 'infected' | 'bandaged' | 'slowed'>): string {
  const infection = !infected ? '' : bandaged ? 'Infected, bandaged' : 'Infected';
  return [infection, slowed ? 'Slowed' : ''].filter(Boolean).join(' · ');
}
