import {
  MAX_SLOTS,
  PlayerState,
  SlotState,
  STARTING_SLOTS,
  type BuildId,
  type PlayerInput,
  type RecipeId,
  type Target,
  type Turn,
  type VoiceLevel,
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
  /** For how long it has been held, in seconds. Infinite once it did something that is no tap. */
  heldSeconds: number;
  /** The button was let go again after a moment, which opens doors. */
  tapped: boolean;
  /** What the last press was meant for, when the player tapped on it. Otherwise for whatever matters most. */
  target: Target | undefined;
  /** What the player is holding the interact button for, and for how long. */
  work: { readonly key: string; seconds: number } | null;
  /** What the interact button builds, or takes down, instead of everything else it does. */
  building: { readonly what: BuildId | 'takeDown'; readonly turn: Turn } | null;
  /** What the player is making at the table, and for how long. */
  crafting: { readonly recipe: RecipeId; seconds: number } | null;
  /** Simulation times in milliseconds. */
  nextAttackAt: number;
  nextPickUpAt: number;
  nextShoutAt: number;
  /** When nothing is left to hear of the last noise they made. */
  quietAt: number;
  /** Seconds left. They only pass while the player is on their feet and connected. */
  bandageSeconds: number;
  boostSeconds: number;
  slowSeconds: number;
  /** The highest their feet have been since they last stood somewhere. */
  peak: number;
  /** The gun being reloaded. Reloading stops when it is no longer the one in hand. */
  reload: { readonly slot: number; readonly weapon: WeaponId; readonly doneAt: number } | null;
  /** Slot of what is ready to be thrown. */
  throwSlot: number;
  /** Holds the button of the horn. It only sounds at the wheel. */
  honking: boolean;
  /** How loud they are, as their browser says. */
  voice: VoiceLevel;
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
    heldSeconds: 0,
    tapped: false,
    target: undefined,
    work: null,
    building: null,
    crafting: null,
    nextAttackAt: 0,
    nextPickUpAt: 0,
    nextShoutAt: 0,
    quietAt: 0,
    bandageSeconds: 0,
    boostSeconds: 0,
    slowSeconds: 0,
    peak: 0,
    reload: null,
    throwSlot: 0,
    honking: false,
    voice: 'quiet',
    pouringUntil: null,
  };
}
