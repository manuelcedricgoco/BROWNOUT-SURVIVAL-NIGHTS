import type { ReportReason, VoiceLimits } from '@brownout/shared';

/** Every change is one write to the database, which is limited for everybody together. */
export const MAX_BLOCK_CHANGES = 20;

export interface Report {
  readonly matchId: string;
  readonly roomCode: string;
  readonly reason: ReportReason;
  readonly reporterUid: string;
  readonly reportedUid: string;
  /** As the others saw it, because the name itself can be the reason. */
  readonly reportedName: string;
}

export interface BlockChange {
  readonly uid: string;
  readonly other: string;
  readonly on: boolean;
}

interface Person {
  readonly uid: string;
  readonly displayName: string;
}

/**
 * Who has blocked and reported whom in one room. It knows people by their UID, so neither leaving nor coming back
 * changes anything, but only ever names session IDs to clients.
 */
export class Safety {
  /** Everybody who has been here, by session ID, also after they left. */
  private readonly people = new Map<string, Person>();
  private readonly blocks = new Map<string, Set<string>>();
  private readonly changes = new Map<string, number>();
  private readonly reports = new Set<string>();

  constructor(
    private readonly matchId: string,
    private readonly roomCode: string,
  ) {}

  join(player: Person & { sessionId: string; blocked: readonly string[] }): void {
    const { sessionId, uid, displayName, blocked } = player;
    this.people.set(sessionId, { uid, displayName });
    // For whoever comes back, this room knows better than the database.
    if (!this.blocks.has(uid)) this.blocks.set(uid, new Set(blocked));
  }

  mayTalk(a: string, b: string): boolean {
    const [one, other] = [this.people.get(a), this.people.get(b)];
    if (!one || !other) return false;
    return !this.hasBlocked(one.uid, other.uid) && !this.hasBlocked(other.uid, one.uid);
  }

  limitsOf(sessionId: string): VoiceLimits {
    const me = this.people.get(sessionId);
    if (!me) return { blocked: [], apart: [] };
    const others = [...this.people].filter(([, { uid }]) => uid !== me.uid);
    return {
      blocked: others.filter(([, { uid }]) => this.hasBlocked(me.uid, uid)).map(([id]) => id),
      apart: others.filter(([id]) => !this.mayTalk(sessionId, id)).map(([id]) => id),
    };
  }

  /** Returns what has to be saved, or null when nothing changed. */
  block(from: string, to: string, on: boolean): BlockChange | null {
    const pair = this.pair(from, to);
    if (!pair) return null;
    const { uid, other } = pair;
    const mine = this.blocks.get(uid) ?? new Set<string>();
    const count = this.changes.get(uid) ?? 0;
    if (mine.has(other) === on || count >= MAX_BLOCK_CHANGES) return null;
    if (on) mine.add(other);
    else mine.delete(other);
    this.blocks.set(uid, mine);
    this.changes.set(uid, count + 1);
    return { uid, other, on };
  }

  /** Returns what has to be saved, or null when there is nothing to report or it was reported before. */
  report(from: string, to: string, reason: ReportReason): Report | null {
    const pair = this.pair(from, to);
    if (!pair || this.reports.has(`${pair.uid} ${pair.other}`)) return null;
    return {
      matchId: this.matchId,
      roomCode: this.roomCode,
      reason,
      reporterUid: pair.uid,
      reportedUid: pair.other,
      reportedName: this.people.get(to)?.displayName ?? '',
    };
  }

  /** The report is saved. Until then it can be sent again. */
  reported(uid: string, other: string): void {
    this.reports.add(`${uid} ${other}`);
  }

  private hasBlocked(uid: string, other: string): boolean {
    return this.blocks.get(uid)?.has(other) ?? false;
  }

  private pair(from: string, to: string): { uid: string; other: string } | null {
    const [me, them] = [this.people.get(from), this.people.get(to)];
    if (!me || !them || me.uid === them.uid) return null;
    return { uid: me.uid, other: them.uid };
  }
}
