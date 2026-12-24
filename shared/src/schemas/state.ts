import { schema, t, type SchemaType } from '@colyseus/schema';
import type { BackpackKind, ClothingKind, ItemKind, VestKind } from '../constants/items.js';
import {
  MAX_BATTERY,
  MAX_HUNGER,
  MAX_STAMINA,
  MAX_THIRST,
  PLAYER_MAX_HEALTH,
} from '../constants/player.js';
import type { StartTownId } from '../constants/island/layout.js';
import type { Turn } from '../constants/island/plans.js';
import type { HungDoor } from '../simulation/construction.js';
import type { VehicleKind } from '../constants/vehicles.js';
import type { ZombieKind } from '../constants/zombies.js';
import type { GamePhase, MatchOutcome, PlayerStatus, ZombieMode } from '../types/game.js';

/**
 * Room state that Colyseus replicates to every client. Only the server writes to it. It lives in
 * memory for the length of a match and is never stored in Firestore.
 *
 * Nothing private belongs here: every player in the room receives all of it. In particular,
 * Firebase UIDs stay on the server.
 */

/** One place in a bag. Empty slots have no kind. */
export const SlotState = schema(
  {
    kind: t.string<ItemKind | ''>().default(''),
    quantity: t.uint16().default(0),
    /** Rounds inside a gun. */
    loaded: t.uint8().default(0),
  },
  'SlotState',
);
export type SlotState = SchemaType<typeof SlotState>;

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
    boosted: t.boolean().default(false),
    slowed: t.boolean().default(false),
    /** Hangs on by the hands, on a fence or a ladder, so they are busy. */
    climbing: t.boolean().default(false),
    /** Has held the jump button since climbing something, which is no jump. */
    gripping: t.boolean().default(false),
    /** Sequence number of the last input applied by the server. */
    lastInputSeq: t.float64().default(0),

    yaw: t.float32().default(0),
    pitch: t.float32().default(0),
    health: t.float32().default(PLAYER_MAX_HEALTH),
    hunger: t.float32().default(MAX_HUNGER),
    thirst: t.float32().default(MAX_THIRST),
    battery: t.float32().default(MAX_BATTERY),
    flashlightOn: t.boolean().default(false),

    /** Quick slot of the weapon in hand; see heldWeapon. */
    activeSlot: t.uint8().default(0),
    reloading: t.boolean().default(false),
    /** What is in hand to be thrown next, in place of the weapon. */
    throwing: t.string<ItemKind | ''>().default(''),
    /** Always MAX_SLOTS long. Quick slots come first; the backpack decides how many can be used. */
    slots: t.array(SlotState),
    backpack: t.string<BackpackKind>().default('smallBackpack'),
    vest: t.string<VestKind | ''>().default(''),
    clothing: t.string<ClothingKind | ''>().default(''),

    infected: t.boolean().default(false),
    /** A bandage is slowing the infection. */
    bandaged: t.boolean().default(false),

    /** Seconds until a downed player dies. */
    bleedout: t.float32().default(0),
    /** 0 to 1 while a teammate is reviving this player. */
    reviveProgress: t.float32().default(0),

    /** 0 to 1 while this player holds the interact button on something that takes time. */
    workProgress: t.float32().default(0),

    /** What the player sits in, and where; seat 0 is the driver's. Riders move with it. */
    vehicle: t.string<VehicleKind | ''>().default(''),
    seat: t.uint8().default(0),

    kills: t.uint16().default(0),

    /** From how far away zombies can hear this player right now, in metres, and whether one is after them. */
    noise: t.uint8().default(0),
    hunted: t.boolean().default(false),

    /** Whether teammates can hear them right now, and whether they hear teammates. */
    microphone: t.boolean().default(false),
    speaker: t.boolean().default(false),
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
    /** Rounds inside a gun. */
    loaded: t.uint8().default(0),
    x: t.float32().default(0),
    z: t.float32().default(0),
  },
  'ItemState',
);
export type ItemState = SchemaType<typeof ItemState>;

export const VehicleState = schema(
  {
    kind: t.string<VehicleKind>().default('tricycle'),
    // Full precision, because its driver replays unacknowledged inputs from these values.
    x: t.float64().default(0),
    z: t.float64().default(0),
    yaw: t.float64().default(0),
    speed: t.float64().default(0),
    /** At zero it is a wreck. */
    health: t.float32().default(0),
    /** Seconds the engine can still run. */
    fuel: t.float32().default(0),
    locked: t.boolean().default(true),
    /** Whether its driver sounds the horn. */
    horn: t.boolean().default(false),
    /** Units of each item in the trunk, by ItemKind. */
    trunk: t.map('uint16'),
  },
  'VehicleState',
);
export type VehicleState = SchemaType<typeof VehicleState>;

/** A door or window that is not closed and whole any more. See openingAt. */
export const OpeningState = schema(
  {
    open: t.boolean().default(false),
    health: t.uint16().default(0),
    boards: t.uint16().default(0),
    /** What a player hung there in place of the old door. */
    hung: t.string<HungDoor | ''>().default(''),
  },
  'OpeningState',
);
export type OpeningState = SchemaType<typeof OpeningState>;

/** A ladder that leans against a wall. See LadderView. */
export const LadderState = schema(
  {
    // Full precision, because clients climb it before the server answers.
    x: t.float64().default(0),
    z: t.float64().default(0),
    side: t.uint8<Turn>().default(0),
    height: t.float64().default(0),
    roof: t.string().default(''),
    health: t.uint8().default(0),
  },
  'LadderState',
);
export type LadderState = SchemaType<typeof LadderState>;

/** Something that was opened, and what is in it now. */
export const ContainerState = schema(
  {
    /** Units of each item, by ItemKind. */
    items: t.map('uint16'),
  },
  'ContainerState',
);
export type ContainerState = SchemaType<typeof ContainerState>;

/** Where a molotov cocktail burns. */
export const FireState = schema(
  {
    x: t.float32().default(0),
    z: t.float32().default(0),
  },
  'FireState',
);
export type FireState = SchemaType<typeof FireState>;

export const SurvivalState = schema(
  {
    phase: t.string<GamePhase>().default('lobby'),
    night: t.uint8().default(1),
    /** Seconds left in the current phase. */
    phaseRemaining: t.float32().default(0),
    hostSessionId: t.string().default(''),
    /** Where the match begins. The host chooses it in the lobby. */
    town: t.string<StartTownId>().default('dalisay'),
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
    fires: t.map(FireState),
    /** By VehicleKind; there is one of each. */
    vehicles: t.map(VehicleState),
    /** Doors and windows by ID; only those that changed. What is missing here is closed and whole. */
    openings: t.map(OpeningState),
    /** Health of the roofs that were struck, by the ID of the building. */
    roofs: t.map('uint16'),
    ladders: t.map(LadderState),
    /** What players built, by the ID that says where; see construction.ts. How much is left of it is in `openings`. */
    built: t.map('string'),
    /** Goes up with every change to `built`. */
    builtVersion: t.uint16().default(0),
    /** Trees that are gone, each with the way it fell, in 256ths of a turn. */
    felled: t.map('uint8'),
    /** Heaps and wrecks that have nothing left. */
    stripped: t.map('boolean'),
    /** Containers by ID; only those that someone has opened. */
    containers: t.map(ContainerState),
    /** What is locked: buildings and weapon cases by ID, each with the kind of its lock. */
    locks: t.map('string'),
    /** What the team has found: 'key', or the code of a strongroom, by the ID of what it opens. */
    clues: t.map('string'),
    /** Units of each item in the safehouse, by ItemKind. Shared and without a limit. */
    stash: t.map('uint16'),
  },
  'SurvivalState',
);
export type SurvivalState = SchemaType<typeof SurvivalState>;
