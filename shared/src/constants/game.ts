export const GAME_TITLE = 'BROWNOUT: SURVIVAL NIGHTS';
export const GAME_TAGLINE = 'When the lights go out, the dead come alive.';

/** Bump whenever the messages, room state or shared simulation change incompatibly. */
export const PROTOCOL_VERSION = 15;

export const MAX_PLAYERS_PER_ROOM = 8;
export const TOTAL_NIGHTS = 7;

/** The simulation runs at a fixed step on both client (prediction) and server (authority). */
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;
export const TICK_SECONDS = 1 / TICK_RATE;

/** Phase lengths in seconds. Night length varies per night; see constants/nights.ts. */
export const DAY_SECONDS = 240;
export const DUSK_SECONDS = 25;
export const DAWN_SECONDS = 20;

/** Room codes leave out characters that are easy to confuse, such as 0 and O. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

/** How long a dropped player keeps their place while others play on. After that the room's code still works. */
export const RECONNECT_SECONDS = 60;
/**
 * The same for the last one connected. Nobody is kept waiting, and phones easily close a game whose
 * player only went to another app to send the room's code.
 */
export const ALONE_RECONNECT_SECONDS = 300;
/** How long a returning player has to prove with a Firebase ID token that the place is theirs. */
export const REAUTHENTICATE_SECONDS = 10;

/** How long a finished room stays open so players can read the results. */
export const RESULTS_SECONDS = 30;
