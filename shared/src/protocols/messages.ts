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
  /** Moves a whole slot into the safehouse stash. */
  StoreSlot: 'storeSlot',
  /** Takes one bundle out of the safehouse stash. */
  TakeItem: 'takeItem',
  TakeOff: 'takeOff',
  /** Starts making something at the crafting table. */
  Craft: 'craft',
  SetReady: 'setReady',
  StartMatch: 'startMatch',
  /** Microphone and speaker on or off. */
  Voice: 'voice',
  /** Helps two browsers find each other for voice chat. */
  VoiceSignal: 'voiceSignal',
} as const;
export type ClientMessageType = (typeof ClientMessage)[keyof typeof ClientMessage];

/** One-off events from the server. Anything that persists belongs in the room state instead. */
export const ServerMessage = {
  AttackPerformed: 'attackPerformed',
  BottleThrown: 'bottleThrown',
  ZombieDied: 'zombieDied',
  PlayerHurt: 'playerHurt',
  ItemPickedUp: 'itemPickedUp',
  ItemMade: 'itemMade',
  MatchEnded: 'matchEnded',
  VoiceSignal: 'voiceSignal',
} as const;

export interface ServerMessagePayloads {
  [ServerMessage.AttackPerformed]: { sessionId: string; weapon: WeaponId; hit: boolean };
  /** From the feet of whoever threw it. The rest of its way follows; see stepFlight. */
  [ServerMessage.BottleThrown]: {
    sessionId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  };
  [ServerMessage.ZombieDied]: { zombieId: string; kind: ZombieKind; killerSessionId: string };
  [ServerMessage.PlayerHurt]: { damage: number };
  [ServerMessage.ItemPickedUp]: { kind: ItemKind; quantity: number };
  /** `stored` of them went into the stash for lack of room. */
  [ServerMessage.ItemMade]: { kind: ItemKind; quantity: number; stored: number };
  [ServerMessage.VoiceSignal]: { from: string; signal: VoiceSignal };
  [ServerMessage.MatchEnded]: Omit<MatchResult, 'players'> & {
    players: Omit<MatchResult['players'][number], 'uid'>[];
  };
}
