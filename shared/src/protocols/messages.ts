import type { ItemKind } from '../constants/items.js';
import type { WeaponId } from '../constants/weapons.js';
import type { ZombieKind } from '../constants/zombies.js';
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
  SetReady: 'setReady',
  StartMatch: 'startMatch',
} as const;
export type ClientMessageType = (typeof ClientMessage)[keyof typeof ClientMessage];

/** One-off events from the server. Anything that persists belongs in the room state instead. */
export const ServerMessage = {
  AttackPerformed: 'attackPerformed',
  ZombieDied: 'zombieDied',
  PlayerHurt: 'playerHurt',
  ItemPickedUp: 'itemPickedUp',
  MatchEnded: 'matchEnded',
} as const;

export interface ServerMessagePayloads {
  [ServerMessage.AttackPerformed]: { sessionId: string; weapon: WeaponId; hit: boolean };
  [ServerMessage.ZombieDied]: { zombieId: string; kind: ZombieKind; killerSessionId: string };
  [ServerMessage.PlayerHurt]: { damage: number };
  [ServerMessage.ItemPickedUp]: { kind: ItemKind; quantity: number };
  [ServerMessage.MatchEnded]: Omit<MatchResult, 'players'> & {
    players: Omit<MatchResult['players'][number], 'uid'>[];
  };
}
