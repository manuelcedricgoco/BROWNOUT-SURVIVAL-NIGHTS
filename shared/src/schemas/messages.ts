import { z } from 'zod';
import { PROTOCOL_VERSION, TOTAL_NIGHTS } from '../constants/game.js';
import { ITEM_KINDS, USABLE_ITEMS } from '../constants/items.js';
import { MAX_PITCH } from '../constants/player.js';
import { WEAPON_IDS } from '../constants/weapons.js';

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
});
export type PlayerInput = z.infer<typeof inputSchema>;

/** Firebase ID tokens are about 1 KB. The limit keeps the message under the server's 4 KB. */
export const authenticateSchema = z.object({ idToken: z.string().min(1).max(3500) });

export const attackSchema = z.object({ yaw, pitch });
export type AttackPayload = z.infer<typeof attackSchema>;

export const selectWeaponSchema = z.object({ weapon: z.enum(WEAPON_IDS) });
export const useItemSchema = z.object({ item: z.enum(USABLE_ITEMS) });

export const dropItemSchema = z.object({ item: z.enum(ITEM_KINDS) });

export const transferItemSchema = z.object({
  item: z.enum(ITEM_KINDS),
  direction: z.enum(['store', 'take']),
});
export type TransferItemPayload = z.infer<typeof transferItemSchema>;

export const setReadySchema = z.object({ ready: z.boolean() });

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
