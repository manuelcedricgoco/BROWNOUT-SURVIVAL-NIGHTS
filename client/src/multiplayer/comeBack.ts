import type { HeldSeat } from './heldSeat';
import { isRefusal, type NetworkClient, type SurvivalRoomConnection } from './NetworkClient';

/**
 * How long to wait for the held place. The server only gives it back once it noticed that the old
 * connection is gone, and a page that is still open somewhere can keep that one alive for good.
 */
const RESUME_MS = 4000;
/** A request that was sent while the network changed can hang. */
const JOIN_MS = 15_000;
const RETRY_MS = 2000;

const pause = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Resolves once the player looks at this page, which is at once if they do already. */
export function untilSeen(): Promise<void> {
  if (document.visibilityState === 'visible') return Promise.resolve();
  return new Promise((resolve) => {
    const look = (): void => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', look);
      resolve();
    };
    document.addEventListener('visibilitychange', look);
  });
}

/**
 * Brings a player back into their room, for as long as it takes to reach the server. The held place
 * keeps everything as it was; the room's code also works after that place was given up. Null when
 * the room is gone, or once `stopped` says so. A page that nobody looks at waits: it would take the place away
 * from the one the player went on with.
 */
export async function comeBack(
  network: Pick<NetworkClient, 'resume' | 'join'>,
  { token, roomId }: Pick<HeldSeat, 'token' | 'roomId'>,
  stopped: () => boolean,
  wait: (milliseconds: number) => Promise<void> = pause,
  seen: () => Promise<void> = untilSeen,
): Promise<SurvivalRoomConnection | null> {
  for (;;) {
    await seen();
    if (stopped()) break;
    try {
      return await within(RESUME_MS, network.resume(token));
    } catch {
      // Whatever the reason, the code is the next thing to try.
    }
    if (stopped()) break;
    try {
      return await within(JOIN_MS, network.join({ mode: 'code', code: roomId }));
    } catch (error) {
      if (isRefusal(error)) return null;
    }
    await wait(RETRY_MS);
  }
  return null;
}

/** Leaves the room again if it answers after all, since the player is somewhere else by then. */
function within(
  milliseconds: number,
  joining: Promise<SurvivalRoomConnection>,
): Promise<SurvivalRoomConnection> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      reject(new Error('No answer in time'));
    }, milliseconds);
    joining.then(
      (room) => {
        clearTimeout(timer);
        if (late) void room.leave();
        else resolve(room);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
