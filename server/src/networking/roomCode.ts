import { randomInt } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@brownout/shared';

const ATTEMPTS = 10;

/** A short code players can read out to each other, unused by any open room. */
export async function createRoomCode(isTaken: (code: string) => Promise<boolean>): Promise<string> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const code = Array.from(
      { length: ROOM_CODE_LENGTH },
      () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
    ).join('');
    if (!(await isTaken(code))) return code;
  }
  throw new Error('Could not find a free room code');
}
