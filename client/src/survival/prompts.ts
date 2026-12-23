import {
  BARRICADES,
  driverOf,
  findInteraction,
  ITEMS,
  VEHICLES,
  type Interaction,
  type PlayerState,
  type SurvivalState,
} from '@brownout/shared';

type Unavailable = Interaction & { type: 'unavailable' };

const MISSING: Readonly<Record<Exclude<Unavailable['reason'], 'needsKey' | 'tooFast'>, string>> = {
  needsScrap: 'The generator is broken. Bring scrap to repair it.',
  needsFuel: 'The generator needs fuel.',
  needsWood: 'Wood is needed to board this up.',
  noRoom: 'You cannot carry more of this.',
  needsBottle: 'Empty bottles can be filled here.',
  noSeat: 'Every seat is taken.',
  wrecked: 'A wreck. Scrap repairs it.',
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
    const text = missing(interaction);
    return text === null ? null : { text, available: false };
  }
  return { text: describe(state, interaction), available: true };
}

/** Null for what would be in the way all the time one is driving. */
function missing(interaction: Unavailable): string | null {
  if (interaction.reason === 'tooFast') return null;
  if (interaction.reason !== 'needsKey') return MISSING[interaction.reason];
  return `Locked. Find the ${VEHICLES[interaction.id].name} key.`;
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
    case 'unlock':
      return `Hold to unlock the ${VEHICLES[interaction.id].name}`;
    case 'enter': {
      const { name, protects } = VEHICLES[interaction.id];
      if (driverOf(state.players, interaction.id) === null) return `Drive the ${name}`;
      return `Ride ${protects ? 'in' : 'on'} the ${name}`;
    }
    case 'exit':
      return 'Get out';
    case 'trunk':
      return 'Open the trunk';
    case 'mend': {
      const { name, health } = VEHICLES[interaction.id];
      const left = (state.vehicles.get(interaction.id)?.health ?? 0) / health;
      return `Hold to repair the ${name} with scrap (${Math.round(left * 100)}%)`;
    }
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
