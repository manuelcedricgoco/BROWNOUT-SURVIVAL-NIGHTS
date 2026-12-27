import {
  CONTAINER_NAMES,
  CONTAINERS,
  driverOf,
  findInteraction,
  isDriver,
  ITEMS,
  refuelProblem,
  roofUnder,
  surroundings,
  VEHICLES,
  type Board,
  type Interaction,
  type ItemKind,
  type PlayerState,
  type RefuelProblem,
  type SurvivalState,
  type Target,
} from '@brownout/shared';
import { shownName } from '../multiplayer/blocking';
import { lockedThing } from './locks';

type Unavailable = Interaction & { type: 'unavailable' };

interface Doing {
  readonly text: string;
  /** Shown as a picture: what it takes, or what there is to pick up. */
  readonly item?: ItemKind;
  /** A tap is not enough. */
  readonly hold?: true;
  /** What holding the button does where a tap does something else. */
  readonly held?: string;
}

const MISSING: Readonly<
  Record<Exclude<Unavailable['reason'], 'needsKey' | 'tooFast' | 'locked'>, Doing>
> = {
  needsScrap: { text: 'Needs scrap', item: 'scrap' },
  needsFuel: { text: 'Needs fuel', item: 'fuel' },
  needsWood: { text: 'Needs wood', item: 'wood' },
  noRoom: { text: 'You cannot carry more' },
  mendWood: { text: 'Needs wood', item: 'wood' },
  mendScrap: { text: 'Needs scrap', item: 'scrap' },
  needsBottle: { text: 'Needs an empty bottle', item: 'emptyBottle' },
  tooHigh: { text: 'Too high for the ladder' },
  noSeat: { text: 'No free seat' },
  wrecked: { text: 'Wreck. Needs scrap', item: 'scrap' },
};

export interface Prompt extends Doing {
  /** False when it only explains what is missing. */
  readonly available: boolean;
}

/** One key or button and what it does now. */
export interface Step {
  /** Empty where there is nothing to press, and on a touchscreen, where the buttons light up. */
  readonly key: string;
  readonly hold: boolean;
  readonly text: string;
}

export interface PromptLine {
  readonly available: boolean;
  readonly item: ItemKind | null;
  /** Shows a hammer instead of a hand on a touchscreen. */
  readonly building?: true;
  readonly steps: readonly Step[];
}

/**
 * What the interact button would do now, or a tap on the target, from the same function the server
 * acts on.
 */
export function interactionPrompt(
  state: SurvivalState,
  player: PlayerState,
  sessionId: string,
  target?: Target,
): Prompt | null {
  if (player.status !== 'alive') return null;
  const interaction = findInteraction(state, player, sessionId, target);
  if (!interaction) return null;
  if (interaction.type === 'unavailable') {
    const doing = missing(interaction);
    return doing && { ...doing, available: false };
  }
  return { ...describe(state, interaction), available: true };
}

/** The same with the keys to press, for the middle of the screen. */
export function promptLine(
  state: SurvivalState,
  player: PlayerState,
  sessionId: string,
  touch: boolean,
  target?: Target,
): PromptLine | null {
  const prompt = interactionPrompt(state, player, sessionId, target);
  if (!prompt) return null;
  const { text, available, hold = false, held, item = null } = prompt;
  if (!available) return { available, item, steps: [{ key: '', hold: false, text }] };
  // On a touchscreen the buttons change their pictures instead.
  if (touch && player.vehicle !== '') return null;
  const step = (key: string, does: string, holding = false): Step => ({
    key: touch ? '' : key,
    hold: holding,
    text: does,
  });
  const steps = [step('E', text, hold)];
  if (held !== undefined) steps.push(step('E', held, true));
  if (canRefuel(state, player)) steps.push(step('R', 'Refuel'));
  if (canTakeWheel(state, player)) steps.push(step('Space', 'Drive'));
  return { available, item, steps };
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
function missing(interaction: Unavailable): Doing | null {
  if (interaction.reason === 'tooFast') return null;
  if (interaction.reason === 'locked') {
    const place = lockedThing(interaction.id)?.place;
    return {
      text: `Locked. Key${place ? ` in ${place}` : ' nearby'}, or a crowbar`,
      item: 'crowbar',
    };
  }
  if (interaction.reason !== 'needsKey') return MISSING[interaction.reason];
  const { name, key } = VEHICLES[interaction.id];
  return { text: `Locked. Needs the ${name} key`, item: key };
}

function describe(
  state: SurvivalState,
  interaction: Exclude<Interaction, { type: 'unavailable' }>,
): Doing {
  switch (interaction.type) {
    case 'revive': {
      const mate = state.players.get(interaction.id);
      return {
        text: `Revive ${mate ? shownName(interaction.id, mate) : 'a teammate'}`,
        hold: true,
      };
    }
    case 'repair':
      return {
        text: `Repair ${state.scrapDelivered}/${state.scrapRequired}`,
        item: 'scrap',
        hold: true,
      };
    case 'refuel':
      return { text: 'Refuel', item: 'fuel', hold: true };
    case 'board':
      return { text: BOARDING[interaction.board], item: interaction.board, hold: true };
    case 'door': {
      const { open, board } = interaction;
      const text = open ? 'Close' : 'Open';
      return board === null ? { text } : { text, item: board, held: BOARDING[board] };
    }
    case 'openLock':
      return { text: 'Unlock', hold: true };
    case 'pry':
      return { text: 'Pry open (loud)', item: 'crowbar', hold: true };
    case 'keypad':
      return { text: 'Enter the code' };
    case 'search':
      return { text: `Open the ${containerName(interaction.id)}`, hold: true };
    case 'container':
      return { text: 'Look inside' };
    case 'refill':
      return { text: 'Fill', item: 'water', hold: true };
    case 'salvage':
      return { text: 'Take scrap (loud)', item: 'scrap', hold: true };
    case 'hang':
      return { text: 'Hang the door', item: interaction.door, hold: true };
    case 'fix':
      return { text: 'Mend', item: interaction.with, hold: true };
    case 'raiseLadder':
      return { text: 'Put up', item: 'ladder', hold: true };
    case 'takeLadder':
      return { text: 'Take', item: 'ladder' };
    case 'stash':
      return { text: 'Stash' };
    case 'table':
      return { text: 'Craft' };
    case 'unlock':
      return { text: 'Unlock', item: VEHICLES[interaction.id].key, hold: true };
    case 'enter': {
      return { text: driverOf(state.players, interaction.id) === null ? 'Drive' : 'Ride' };
    }
    case 'exit':
      return { text: 'Get out' };
    case 'trunk':
      return { text: 'Trunk' };
    case 'mend': {
      const { health } = VEHICLES[interaction.id];
      const left = (state.vehicles.get(interaction.id)?.health ?? 0) / health;
      return { text: `Repair ${Math.round(left * 100)}%`, item: 'scrap', hold: true };
    }
    case 'pickUp': {
      const item = state.items.get(interaction.id);
      if (!item) return { text: 'Pick up' };
      const count = item.quantity > 1 ? ` x${item.quantity}` : '';
      return { text: ITEMS[item.kind].name + count, item: item.kind };
    }
  }
}

const BOARDING: Readonly<Record<Board, string>> = {
  wood: 'Board up',
  steelPlate: 'Bolt on steel',
};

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
