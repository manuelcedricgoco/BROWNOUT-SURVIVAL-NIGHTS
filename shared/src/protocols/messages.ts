import type { ItemKind } from '../constants/items.js';
import type { WeaponId } from '../constants/weapons.js';
import type { ZombieKind } from '../constants/zombies.js';
import type { VoiceSignal } from '../schemas/messages.js';
import type { MatchResult } from '../types/persistence.js';

export const SURVIVAL_ROOM = 'survival';

/** Messages a client may send. Payloads are validated by the schemas in schemas/messages.ts. */
export const ClientMessage = {
  /** Proves who is reconnecting. Until then the server ignores everything else they send. */
  Authenticate: 'authenticate',
  Input: 'input',
  Attack: 'attack',
  Reload: 'reload',
  /** Holds a weapon, puts something on, or eats, drinks or applies one unit. */
  UseSlot: 'useSlot',
  /** Stacks onto the same item, or trades places. */
  MoveSlot: 'moveSlot',
  ToggleFlashlight: 'toggleFlashlight',
  /** Puts an item on the ground for teammates. */
  DropSlot: 'dropSlot',
  /** Takes something in hand to throw it, or puts it away. The attack button throws it. */
  ReadyThrow: 'readyThrow',
  /** Moves a whole slot into the safehouse stash. */
  StoreSlot: 'storeSlot',
  /** Takes one bundle out of the safehouse stash. */
  TakeItem: 'takeItem',
  /** Everything that fits, out of the container or trunk one stands at. */
  TakeAll: 'takeAll',
  TakeOff: 'takeOff',
  /** Four digits, at the door of a strongroom. */
  EnterPin: 'enterPin',
  /** Starts making something at the crafting table. */
  Craft: 'craft',
  /** What the interact button builds or takes down from now on. The server finds the place by itself. */
  Build: 'build',
  SetReady: 'setReady',
  /** Where the match begins. Only the host can say, and only in the lobby. */
  ChooseTown: 'chooseTown',
  StartMatch: 'startMatch',
  /** Teammates see where it comes from, and zombies come. */
  Shout: 'shout',
  /** Whether the driver holds the horn. */
  Horn: 'horn',
  /** How loud a player is, in one of three words. */
  VoiceLevel: 'voiceLevel',
  /** Microphone and speaker on or off. */
  Voice: 'voice',
  /** Helps two browsers find each other for voice chat. */
  VoiceSignal: 'voiceSignal',
  /** Tells whoever runs the game about another player. */
  Report: 'report',
  /** Ends voice chat with another player for good, or allows it again. */
  Block: 'block',
} as const;
export type ClientMessageType = (typeof ClientMessage)[keyof typeof ClientMessage];

/** One-off events from the server. Anything that persists belongs in the room state instead. */
export const ServerMessage = {
  AttackPerformed: 'attackPerformed',
  ItemThrown: 'itemThrown',
  ItemLanded: 'itemLanded',
  /** Somebody shouted. */
  Called: 'called',
  ZombieDied: 'zombieDied',
  PlayerHurt: 'playerHurt',
  ItemPickedUp: 'itemPickedUp',
  ItemMade: 'itemMade',
  /** A wrong code, only to whoever typed it. */
  PinRefused: 'pinRefused',
  AlarmRaised: 'alarmRaised',
  MatchEnded: 'matchEnded',
  VoiceSignal: 'voiceSignal',
  /** Whether a report was saved, only to whoever sent it. */
  Reported: 'reported',
  VoiceLimits: 'voiceLimits',
} as const;

/** Session IDs, which each player only hears about themselves. */
export interface VoiceLimits {
  /** Whom they have blocked. */
  readonly blocked: readonly string[];
  /** With whom they have no voice chat, whichever of the two wants it so. */
  readonly apart: readonly string[];
}

export interface ServerMessagePayloads {
  /** `wood` when the blade went into a tree. */
  [ServerMessage.AttackPerformed]: {
    sessionId: string;
    weapon: WeaponId;
    hit: boolean;
    wood?: boolean;
  };
  /** From the feet of whoever threw it. The rest of its way follows; see stepFlight. */
  [ServerMessage.ItemThrown]: {
    sessionId: string;
    kind: ItemKind;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  };
  /** What broke or fell down. A molotov cocktail leaves a fire in the room state instead. */
  [ServerMessage.ItemLanded]: { kind: ItemKind; x: number; y: number; z: number };
  [ServerMessage.Called]: { sessionId: string; x: number; z: number };
  [ServerMessage.ZombieDied]: { zombieId: string; kind: ZombieKind; killerSessionId: string };
  [ServerMessage.PlayerHurt]: { damage: number };
  [ServerMessage.ItemPickedUp]: { kind: ItemKind; quantity: number };
  /** `stored` of them went into the stash for lack of room. */
  [ServerMessage.ItemMade]: { kind: ItemKind; quantity: number; stored: number };
  /** `pause` is how many seconds the keypad takes nothing. */
  [ServerMessage.PinRefused]: { triesLeft: number; pause: number };
  [ServerMessage.AlarmRaised]: { x: number; z: number };
  [ServerMessage.VoiceSignal]: { from: string; signal: VoiceSignal };
  [ServerMessage.Reported]: { sessionId: string; saved: boolean };
  [ServerMessage.VoiceLimits]: VoiceLimits;
  [ServerMessage.MatchEnded]: Omit<MatchResult, 'players'> & {
    players: Omit<MatchResult['players'][number], 'uid'>[];
  };
}
