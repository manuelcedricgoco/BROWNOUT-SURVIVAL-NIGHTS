import {
  MAX_SLOTS,
  PlayerState,
  SlotState,
  STARTING_SLOTS,
  type PlayerInput,
  type RecipeId,
  type WeaponId,
} from '@brownout/shared';

/** What one player did during a match. Saved to Firestore when the match ends. */
export interface PlayerTally {
  completedNights: number[];
  nightsSurvived: number;
  highestNightSurvived: number;
  zombiesKilled: number;
  timesDowned: number;
  deaths: number;
  revives: number;
  fuelDelivered: number;
  secondsPlayed: number;
}

export function createTally(): PlayerTally {
  return {
    completedNights: [],
    nightsSurvived: 0,
    highestNightSurvived: 0,
    zombiesKilled: 0,
    timesDowned: 0,
    deaths: 0,
    revives: 0,
    fuelDelivered: 0,
    secondsPlayed: 0,
  };
}

/** Server-only data about a player in a room, next to the state that is replicated. */
export interface PlayerSession {
  readonly sessionId: string;
  readonly uid: string;
  readonly state: PlayerState;
  tally: PlayerTally;
  /** Inputs received but not simulated yet. */
  readonly inputs: PlayerInput[];
  /** Highest sequence number received; older or repeated inputs are ignored. */
  receivedSeq: number;
  /** Ticks of movement the player may still simulate. Refills by one per tick. */
  inputBudget: number;
  interacting: boolean;
  /** The interact button was pressed since it last did something. Getting in and out need that. */
  pressed: boolean;
  /** What the player is holding the interact button for, and for how long. */
  work: { readonly key: string; seconds: number } | null;
  /** What the player is making at the table, and for how long. */
  crafting: { readonly recipe: RecipeId; seconds: number } | null;
  /** Simulation times in milliseconds. */
  nextAttackAt: number;
  nextPickUpAt: number;
  /** Seconds left. They only pass while the player is on their feet and connected. */
  bandageSeconds: number;
  boostSeconds: number;
  slowSeconds: number;
  /** The gun being reloaded. Reloading stops when it is no longer the one in hand. */
  reload: { readonly slot: number; readonly weapon: WeaponId; readonly doneAt: number } | null;
  /** When the can this driver is pouring into the tank will be empty. */
  pouringUntil: number | null;
}

/** The rounds are still in the bag, so nothing is lost. */
export function stopReload(session: PlayerSession): void {
  session.reload = null;
  session.state.reloading = false;
}

export function createSession(options: {
  sessionId: string;
  uid: string;
  displayName: string;
}): PlayerSession {
  const state = new PlayerState({ displayName: options.displayName });
  for (let index = 0; index < MAX_SLOTS; index += 1) {
    const start = STARTING_SLOTS.find(({ slot }) => slot === index);
    const { kind = '', quantity = 0, loaded = 0 } = start ?? {};
    state.slots.push(new SlotState({ kind, quantity, loaded }));
  }
  return {
    sessionId: options.sessionId,
    uid: options.uid,
    state,
    tally: createTally(),
    inputs: [],
    receivedSeq: 0,
    inputBudget: 0,
    interacting: false,
    pressed: false,
    work: null,
    crafting: null,
    nextAttackAt: 0,
    nextPickUpAt: 0,
    bandageSeconds: 0,
    boostSeconds: 0,
    slowSeconds: 0,
    reload: null,
    pouringUntil: null,
  };
}
