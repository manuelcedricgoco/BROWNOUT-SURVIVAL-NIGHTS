/**
 * Remembers which room this tab is in, so reloading the page returns to the match while the server
 * still holds the player's place. Session storage is private to the tab and ends with it.
 */
const KEY = 'brownout.seat';

interface HeldSeat {
  readonly uid: string;
  readonly token: string;
}

export function holdSeat(seat: HeldSeat): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(seat));
  } catch {
    // Without storage a reload simply returns to the menu.
  }
}

export function releaseSeat(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

/** The reconnection token this account left behind in this tab, if any. */
export function findHeldSeat(uid: string): string | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<HeldSeat> | null;
    return seat?.uid === uid && typeof seat.token === 'string' ? seat.token : null;
  } catch {
    return null;
  }
}
