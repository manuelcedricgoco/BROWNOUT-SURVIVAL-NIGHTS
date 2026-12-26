import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS } from '@brownout/shared';
import type { BlockChange, Report } from '../players/Safety.js';

/** Reports and blocks. No client can read either: they name the accounts of other players. */
export class SafetyRepository {
  constructor(private readonly firestore: Firestore) {}

  async saveReport(report: Report): Promise<void> {
    const { matchId, reporterUid, reportedUid } = report;
    // The same report always has the same place, so sending it twice changes nothing.
    await this.firestore
      .collection(COLLECTIONS.reports)
      .doc(`${matchId}-${reporterUid}-${reportedUid}`)
      .set({ ...report, createdAt: FieldValue.serverTimestamp() });
  }

  async saveBlock({ uid, other, on }: BlockChange): Promise<void> {
    await this.firestore
      .collection(COLLECTIONS.blocks)
      .doc(uid)
      .set(
        { uids: on ? FieldValue.arrayUnion(other) : FieldValue.arrayRemove(other) },
        { merge: true },
      );
  }
}
