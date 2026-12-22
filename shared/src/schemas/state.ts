import { schema, t, type SchemaType } from '@colyseus/schema';
import type { ItemKind } from '../constants/items.js';
import {
  MAX_BATTERY,
  MAX_HUNGER,
  MAX_STAMINA,
  MAX_THIRST,
  PLAYER_MAX_HEALTH,
} from '../constants/player.js';
import type { WeaponId } from '../constants/weapons.js';
import type { ZombieKind } from '../constants/zombies.js';
import type { GamePhase, MatchOutcome, PlayerStatus, ZombieMode } from '../types/game.js';

/**
 * Room state that Colyseus replicates to every client. Only the server writes to it. It lives in
 * memory for the length of a match and is never stored in Firestore.
 *
 * Nothing private belongs here: every player in the room receives all of it. In particular,
 * Firebase UIDs stay on the server.
 */

/** Used for each player's inventory and for the shared stash. */
export const InventoryState = schema(
  {
    food: t.uint16().default(0),
    water: t.uint16().default(0),
    medkit: t.uint16().default(0),
    battery: t.uint16().default(0),
    wood: t.uint16().default(0),
    scrap: t.uint16().default(0),
    fuel: t.uint16().default(0),
    pistolAmmo: t.uint16().default(0),
    shotgunAmmo: t.uint16().default(0),
    shotgun: t.uint16().default(0),
  },
  'InventoryState',
);
export type InventoryState = SchemaType<typeof InventoryState>;

export const PlayerState = schema(
  {
    displayName: t.string().default(''),
    connected: t.boolean().default(true),
    /** Only meaningful in the lobby. */
    ready: t.boolean().default(false),
    status: t.string<PlayerStatus>().default('alive'),

    // Full precision, because clients replay unacknowledged inputs from these values.
    x: t.float64().default(0),
    y: t.float64().default(0),
    z: t.float64().default(0),
    velocityY: t.float64().default(0),
    stamina: t.float64().default(MAX_STAMINA),
    exhausted: t.boolean().default(false),
    weakened: t.boolean().default(false),
    /** Sequence number of the last input applied by the server. */
    lastInputSeq: t.float64().default(0),

    yaw: t.float32().default(0),
    pitch: t.float32().default(0),
    health: t.float32().default(PLAYER_MAX_HEALTH),
    hunger: t.float32().default(MAX_HUNGER),
    thirst: t.float32().default(MAX_THIRST),
    battery: t.float32().default(MAX_BATTERY),
    flashlightOn: t.boolean().default(false),

    weapon: t.string<WeaponId>().default('bolo'),
    pistolMagazine: t.uint8().default(12),
    shotgunMagazine: t.uint8().default(0),
    reloading: t.boolean().default(false),
    inventory: t.ref(InventoryState),

    /** Seconds until a downed player dies. */
    bleedout: t.float32().default(0),
    /** 0 to 1 while a teammate is reviving this player. */
    reviveProgress: t.float32().default(0),

    /** 0 to 1 while this player holds the interact button on something that takes time. */
    workProgress: t.float32().default(0),

    kills: t.uint16().default(0),
  },
  'PlayerState',
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const ZombieState = schema(
  {
    kind: t.string<ZombieKind>().default('walker'),
    x: t.float32().default(0),
    z: t.float32().default(0),
    yaw: t.float32().default(0),
    mode: t.string<ZombieMode>().default('idle'),
  },
  'ZombieState',
);
export type ZombieState = SchemaType<typeof ZombieState>;

export const ItemState = schema(
  {
    kind: t.string<ItemKind>().default('fuel'),
    quantity: t.uint16().default(1),
    x: t.float32().default(0),
    z: t.float32().default(0),
  },
  'ItemState',
);
export type ItemState = SchemaType<typeof ItemState>;

export const SurvivalState = schema(
  {
    phase: t.string<GamePhase>().default('lobby'),
    night: t.uint8().default(1),
    /** Seconds left in the current phase. */
    phaseRemaining: t.float32().default(0),
    hostSessionId: t.string().default(''),
    outcome: t.string<MatchOutcome | ''>().default(''),

    /** Length of the current phase in seconds, so clients can show how far along it is. */
    phaseLength: t.float32().default(0),

    scrapDelivered: t.uint8().default(0),
    scrapRequired: t.uint8().default(0),
    /** Seconds of generator fuel left. It only runs once it has been repaired. */
    generatorFuel: t.float32().default(0),
    fuelDelivered: t.uint8().default(0),
    fuelRequired: t.uint8().default(0),

    players: t.map(PlayerState),
    zombies: t.map(ZombieState),
    items: t.map(ItemState),
    /** Health of each safehouse barricade by BarricadeId. Zero means open. */
    barricades: t.map('float32'),
    stash: t.ref(InventoryState),
  },
  'SurvivalState',
);
export type SurvivalState = SchemaType<typeof SurvivalState>;
