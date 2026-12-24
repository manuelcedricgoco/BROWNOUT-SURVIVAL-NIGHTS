import {
  CONTAINER_NAMES,
  CONTAINERS,
  driverOf,
  findInteraction,
  findOpening,
  isDriver,
  ITEMS,
  refuelProblem,
  roofUnder,
  SALVAGE,
  surroundings,
  VEHICLES,
  type Board,
  type Interaction,
  type PlayerState,
  type RefuelProblem,
  type SurvivalState,
} from '@brownout/shared';
import { lockedThing } from './locks';

type Unavailable = Interaction & { type: 'unavailable' };

const MISSING: Readonly<
  Record<Exclude<Unavailable['reason'], 'needsKey' | 'tooFast' | 'locked'>, string>
> = {
  needsScrap: 'The generator is broken. Bring scrap to repair it.',
  needsFuel: 'The generator needs fuel.',
  needsWood: 'Wood is needed to board this up.',
  noRoom: 'You cannot carry more of this.',
  mendWood: 'Wood mends this.',
  mendScrap: 'Scrap mends this.',
  needsBottle: 'Empty bottles and canteens can be filled here.',
  tooHigh: 'This roof is too high for the ladder.',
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
  return { text: describe(state, interaction, player.y < 1), available: true };
}

/** The same with the key or button to press, for the middle of the screen. */
export function promptLine(
  state: SurvivalState,
  player: PlayerState,
  sessionId: string,
  touch: boolean,
): Prompt | null {
  const prompt = interactionPrompt(state, player, sessionId);
  if (!prompt?.available) return prompt;
  if (player.vehicle === '') {
    return { ...prompt, text: `${touch ? 'Use' : 'E'}: ${prompt.text}` };
  }
  // On a touchscreen the buttons change their names instead.
  if (touch) return null;
  const others = [
    canRefuel(state, player) ? ', R: Refuel' : '',
    canTakeWheel(state, player) ? ', Space: Take the wheel' : '',
  ];
  return { ...prompt, text: `E: ${prompt.text}${others.join('')}` };
}

export function canRefuel(state: SurvivalState, player: PlayerState): boolean {
  return isDriver(player) && refuelProblem(state, player) === null;
}

/** Whether a passenger can slide over to the driver's seat. */
export function canTakeWheel({ players }: SurvivalState, { vehicle, seat }: PlayerState): boolean {
  return vehicle !== '' && seat !== 0 && driverOf(players, vehicle) === null;
}

/** What to tell a driver who tries to refuel. */
export const REFUEL_PROBLEMS: Readonly<Record<RefuelProblem, string>> = {
  dark: 'Too dark to refuel. Wait for dawn.',
  moving: 'Stop to refuel.',
  full: 'The tank is full.',
  noFuel: 'You need a fuel can, in your bag or in the trunk.',
};

/** Null for what would be in the way all the time one is driving. */
function missing(interaction: Unavailable): string | null {
  if (interaction.reason === 'tooFast') return null;
  if (interaction.reason === 'locked') {
    const place = lockedThing(interaction.id)?.place;
    return `Locked. Find the key${place ? ` in ${place}` : ' nearby'}, or a crowbar.`;
  }
  if (interaction.reason !== 'needsKey') return MISSING[interaction.reason];
  return `Locked. Find the ${VEHICLES[interaction.id].name} key.`;
}

function describe(
  state: SurvivalState,
  interaction: Exclude<Interaction, { type: 'unavailable' }>,
  onGround: boolean,
): string {
  switch (interaction.type) {
    case 'revive':
      return `Hold to revive ${state.players.get(interaction.id)?.displayName ?? 'a teammate'}`;
    case 'repair':
      return `Hold to repair the generator (${state.scrapDelivered}/${state.scrapRequired})`;
    case 'refuel':
      return 'Hold to refuel the generator';
    case 'board':
      return `Hold to ${BOARDING[interaction.board]} the ${nameOf(state, interaction.id)}`;
    case 'door': {
      const { id, open, board } = interaction;
      const hold = board === null ? '' : `. ${HOLDING[board]}`;
      return `${open ? 'Close' : 'Open'} the ${nameOf(state, id)}${hold}`;
    }
    case 'openLock':
      return `Hold to unlock the ${lockedThing(interaction.id)?.name ?? 'door'}`;
    case 'pry':
      return `Hold to pry the ${lockedThing(interaction.id)?.name ?? 'door'} open. It is loud.`;
    case 'keypad':
      return 'Use the keypad';
    case 'search':
      return `Hold to open the ${containerName(interaction.id)}`;
    case 'container':
      return `Look into the ${containerName(interaction.id)}`;
    case 'refill':
      return 'Hold to fill bottles and canteens';
    case 'salvage':
      return `Hold to take scrap from the ${SALVAGE.get(interaction.id)?.kind ?? 'heap'}. It is loud.`;
    case 'hang':
      return `Hold to hang the ${ITEMS[interaction.door].name.toLowerCase()}`;
    case 'fix':
      return `Hold to mend the ${nameOf(state, interaction.id)} with ${interaction.with}`;
    case 'raiseLadder':
      return 'Hold to put up the ladder';
    case 'takeLadder':
      return onGround ? 'Take the ladder. Walk against it to climb.' : 'Take the ladder';
    case 'stash':
      return 'Open the team stash';
    case 'table':
      return 'Use the crafting table';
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

const BOARDING: Readonly<Record<Board, string>> = {
  wood: 'board up',
  steelPlate: 'bolt a steel plate over',
};

/** The same at a door, which a tap opens. */
const HOLDING: Readonly<Record<Board, string>> = {
  wood: 'Hold to board it up',
  steelPlate: 'Hold to bolt a steel plate over it',
};

function nameOf(state: SurvivalState, opening: string): string {
  return findOpening(state, opening)?.name ?? 'door';
}

function containerName(id: string): string {
  const kind = CONTAINERS.get(id)?.kind;
  return kind ? CONTAINER_NAMES[kind] : 'container';
}

/** Told to whoever stands on a roof that will not hold much longer. */
export function roofWarning(state: SurvivalState, player: PlayerState): string {
  if (player.status === 'dead' || player.vehicle !== '') return '';
  const roof = roofUnder(player, player.y, surroundings(state));
  if (!roof) return '';
  const health = state.roofs.get(roof.id) ?? roof.strength;
  return health <= roof.strength / 2 ? 'The roof is giving way' : '';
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
