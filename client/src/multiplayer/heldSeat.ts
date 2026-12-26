/**
 * Remembers which room the player is in, so that opening the page or the app again returns to the match.
 * Phones close apps in the background whenever they need the memory, so this has to outlive the tab.
 */
const KEY = 'brownout.seat';

export interface HeldSeat {
  readonly uid: string;
  /** Names the place while the server holds it. Changes with every connection. */
  readonly token: string;
  /** The room's code, which still works after the place was given up. */
  readonly roomId: string;
}

export function holdSeat({ uid, token, roomId }: HeldSeat): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid, token, roomId }));
  } catch {
    // Without storage, opening the page again simply leads to the menu.
  }
}

/** With a token, only if it is still that place: another page may have taken over in the meantime. */
export function releaseSeat(token?: string): void {
  try {
    if (token !== undefined && read()?.token !== token) return;
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

/** The place this account last had on this device, if it did not leave. */
export function findHeldSeat(uid: string): HeldSeat | null {
  try {
    const seat = read();
    if (seat?.uid !== uid) return null;
    const { token, roomId } = seat;
    return typeof token === 'string' && typeof roomId === 'string' ? { uid, token, roomId } : null;
  } catch {
    return null;
  }
}

function read(): Partial<HeldSeat> | null {
  return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<HeldSeat> | null;
}
