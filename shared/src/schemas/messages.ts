import { z } from 'zod';
import { BUILD_IDS } from '../constants/building.js';
import { PROTOCOL_VERSION, TOTAL_NIGHTS } from '../constants/game.js';
import { START_TOWN_IDS } from '../constants/island/layout.js';
import { ITEM_KINDS } from '../constants/items.js';
import { PIN_LENGTH } from '../constants/locks.js';
import { MAX_PITCH } from '../constants/player.js';
import { RECIPE_IDS } from '../constants/recipes.js';
import { REPORT_REASONS } from '../constants/safety.js';
import { TARGET_KINDS } from '../simulation/interaction.js';
import { MAX_SLOTS } from '../simulation/slots.js';

/** z.number() already rejects NaN and Infinity. */
const axis = z.number().min(-1).max(1);
const yaw = z
  .number()
  .min(-Math.PI * 2)
  .max(Math.PI * 2);
const pitch = z.number().min(-MAX_PITCH).max(MAX_PITCH);

/** One fixed simulation step of player intent. Clients never send positions. */
export const inputSchema = z.object({
  seq: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  moveX: axis,
  moveZ: axis,
  yaw,
  pitch,
  sprint: z.boolean(),
  jump: z.boolean(),
  interact: z.boolean(),
  /** What the interact button is meant for, when the player tapped on it. The server sees whether they can. */
  target: z.object({ kind: z.enum(TARGET_KINDS), id: z.string().max(64) }).optional(),
});
export type PlayerInput = z.infer<typeof inputSchema>;

/** Firebase ID tokens are about 1 KB. The limit keeps the message under the server's 4 KB. */
export const authenticateSchema = z.object({ idToken: z.string().min(1).max(3500) });

/** Where a player aims. It uses whatever is in hand, also something to throw. */
export const attackSchema = z.object({ yaw, pitch });
export type AttackPayload = z.infer<typeof attackSchema>;

/** Players say which slot they mean. What is in it is up to the server. */
const slot = z
  .number()
  .int()
  .min(0)
  .max(MAX_SLOTS - 1);
export const useSlotSchema = z.object({ slot });
export const moveSlotSchema = z.object({ from: slot, to: slot });
export type MoveSlotPayload = z.infer<typeof moveSlotSchema>;
export const dropSlotSchema = z.object({ slot });
/** Without a slot, whatever was ready is put away. */
export const readyThrowSchema = z.object({ slot: slot.nullable() });
export const storeSlotSchema = z.object({ slot });
export const takeItemSchema = z.object({ item: z.enum(ITEM_KINDS) });
/** A backpack can only be exchanged for another one. */
export const takeOffSchema = z.object({ place: z.enum(['vest', 'clothing']) });
export type RemovablePlace = z.infer<typeof takeOffSchema>['place'];

/** Typed at the keypad of the door in front of the player. Only the server knows the right one. */
export const enterPinSchema = z.object({
  code: z.string().regex(new RegExp(`^[0-9]{${PIN_LENGTH}}$`)),
});

export const craftSchema = z.object({ recipe: z.enum(RECIPE_IDS) });

/** Nothing ends building. `turn` counts quarter turns from the way the player looks. */
export const buildSchema = z.object({
  what: z.enum([...BUILD_IDS, 'takeDown']).nullable(),
  turn: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});
export type BuildPayload = z.infer<typeof buildSchema>;

/** The horn sounds for as long as the driver holds the button. */
export const hornSchema = z.object({ on: z.boolean() });

/** How loud a player is, for zombies. Their browser measures it, and tells nothing else about the sound. */
export const VOICE_LEVELS = ['quiet', 'talking', 'shouting'] as const;
export type VoiceLevel = (typeof VOICE_LEVELS)[number];
export const voiceLevelSchema = z.object({ level: z.enum(VOICE_LEVELS) });

/** Whether a player can be heard and wants to hear. The sound itself never passes the server. */
export const voiceSchema = z.object({ microphone: z.boolean(), speaker: z.boolean() });
export type VoiceSwitches = z.infer<typeof voiceSchema>;

/** Descriptions of a call are the largest messages there are. The server takes 4 KB at most. */
export const MAX_SDP_LENGTH = 3500;
const description = { call: z.number().int().nonnegative(), sdp: z.string().max(MAX_SDP_LENGTH) };
/** What two browsers tell each other to connect. The server only passes it on. */
export const voiceSignalSchema = z.object({
  to: z.string().min(1).max(64),
  signal: z.discriminatedUnion('type', [
    /** Asks the other side to start the call, which only one of the two may do. */
    z.object({ type: z.literal('hello') }),
    z.object({ type: z.literal('offer'), ...description }),
    z.object({ type: z.literal('answer'), ...description }),
  ]),
});
export type VoiceSignalPayload = z.infer<typeof voiceSignalSchema>;
export type VoiceSignal = VoiceSignalPayload['signal'];

const otherPlayer = { sessionId: z.string().min(1).max(64) };
export const reportSchema = z.object({ ...otherPlayer, reason: z.enum(REPORT_REASONS) });
export type ReportPayload = z.infer<typeof reportSchema>;
export const blockSchema = z.object({ ...otherPlayer, on: z.boolean() });
export type BlockPayload = z.infer<typeof blockSchema>;

/** Whether two players need a connection. Both listening is enough, so nobody's first word is lost. */
export function shareVoice(a: VoiceSwitches, b: VoiceSwitches): boolean {
  return (a.speaker && (b.microphone || b.speaker)) || (b.speaker && a.microphone);
}

export const setReadySchema = z.object({ ready: z.boolean() });

export const chooseTownSchema = z.object({ town: z.enum(START_TOWN_IDS) });

export const DISPLAY_NAME_MIN = 3;
export const DISPLAY_NAME_MAX = 20;
/** Mirrored in firebase/firestore.rules; change both together. */
export const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_ ]*[A-Za-z0-9_]$/;

export const displayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN, `Use at least ${DISPLAY_NAME_MIN} characters.`)
  .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters.`)
  .regex(DISPLAY_NAME_PATTERN, 'Use letters, numbers, underscores and spaces only.');

/** Only the creator's startNight and isPrivate matter; the server checks startNight is unlocked. */
export const joinOptionsSchema = z.object({
  protocolVersion: z.number().int(),
  startNight: z.number().int().min(1).max(TOTAL_NIGHTS).default(1),
  isPrivate: z.boolean().default(false),
});
export type JoinOptions = z.input<typeof joinOptionsSchema>;

export function buildJoinOptions(options: Omit<JoinOptions, 'protocolVersion'> = {}): JoinOptions {
  return { ...options, protocolVersion: PROTOCOL_VERSION };
}
