import type { Firestore, Query } from 'firebase-admin/firestore';
import { COLLECTIONS, DELETED_PLAYER_NAME, type MatchHistoryDocument } from '@brownout/shared';

/** Firestore takes 500 writes at once at most. */
const PAGE = 200;

/** Deletes everything Firestore holds about a player. Repeating it is safe, also after half of it failed. */
export class AccountRepository {
  constructor(private readonly firestore: Firestore) {}

  async delete(uid: string): Promise<void> {
    const db = this.firestore;
    // The profile goes first. A match that is saved from now on finds none and leaves the player out.
    const own = db.batch();
    for (const collection of [
      COLLECTIONS.users,
      COLLECTIONS.playerStats,
      COLLECTIONS.campaignProgress,
      COLLECTIONS.achievements,
      COLLECTIONS.blocks,
    ]) {
      own.delete(db.collection(collection).doc(uid));
    }
    await own.commit();

    await this.leaveHistory(uid);
    const reports = db.collection(COLLECTIONS.reports);
    await this.deleteAll(reports.where('reporterUid', '==', uid));
    await this.deleteAll(reports.where('reportedUid', '==', uid));
    await this.leaveBlocks(uid);
  }

  /** The match belongs to the others too, so it stays, without saying who this player was. */
  private async leaveHistory(uid: string): Promise<void> {
    const mine = this.firestore
      .collection(COLLECTIONS.matchHistory)
      .where('participantUids', 'array-contains', uid)
      .limit(PAGE);
    await repeat(() =>
      this.firestore.runTransaction(async (transaction) => {
        const found = await transaction.get(mine);
        for (const { ref, data } of found.docs.map((entry) => ({
          ref: entry.ref,
          data: entry.data() as MatchHistoryDocument<unknown>,
        }))) {
          transaction.update(ref, {
            participantUids: data.participantUids.filter((other) => other !== uid),
            players: data.players.map((player) =>
              player.uid === uid
                ? { ...player, uid: '', displayName: DELETED_PLAYER_NAME }
                : player,
            ),
          });
        }
        return found.size;
      }),
    );
  }

  private async leaveBlocks(uid: string): Promise<void> {
    const others = this.firestore
      .collection(COLLECTIONS.blocks)
      .where('uids', 'array-contains', uid)
      .limit(PAGE);
    await repeat(() =>
      this.firestore.runTransaction(async (transaction) => {
        const found = await transaction.get(others);
        for (const entry of found.docs) {
          const { uids } = entry.data() as { uids: string[] };
          transaction.update(entry.ref, { uids: uids.filter((other) => other !== uid) });
        }
        return found.size;
      }),
    );
  }

  private async deleteAll(query: Query): Promise<void> {
    await repeat(async () => {
      const found = await query.limit(PAGE).get();
      const batch = this.firestore.batch();
      for (const { ref } of found.docs) batch.delete(ref);
      await batch.commit();
      return found.size;
    });
  }
}

/** What was handled no longer matches the query, so the next page is always the first one. */
async function repeat(page: () => Promise<number>): Promise<void> {
  while ((await page()) === PAGE);
}
