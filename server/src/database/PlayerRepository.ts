import type { Firestore, Timestamp } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  displayNameSchema,
  EMPTY_CAMPAIGN_PROGRESS,
  EMPTY_PLAYER_STATS,
  type CampaignProgress,
  type PlayerAchievements,
} from '@brownout/shared';

export interface LoadedPlayer {
  readonly displayName: string;
  readonly progress: CampaignProgress;
  /** UIDs of whom they have blocked. They must never reach a client. */
  readonly blocked: readonly string[];
}

export class PlayerRepository {
  constructor(private readonly firestore: Firestore) {}

  /**
   * Loads what a room needs to admit a player and creates any missing server-owned documents.
   * Returns null when the player has not created a profile yet.
   */
  async loadForMatch(uid: string): Promise<LoadedPlayer | null> {
    const db = this.firestore;
    const userRef = db.collection(COLLECTIONS.users).doc(uid);
    const statsRef = db.collection(COLLECTIONS.playerStats).doc(uid);
    const progressRef = db.collection(COLLECTIONS.campaignProgress).doc(uid);
    const achievementsRef = db.collection(COLLECTIONS.achievements).doc(uid);
    const blocksRef = db.collection(COLLECTIONS.blocks).doc(uid);

    return db.runTransaction(async (transaction) => {
      const [user, stats, progress, achievements, blocks] = await transaction.getAll(
        userRef,
        statsRef,
        progressRef,
        achievementsRef,
        blocksRef,
      );
      const displayName = displayNameSchema.safeParse(user?.get('displayName'));
      if (!displayName.success) return null;

      if (!stats?.exists) transaction.set(statsRef, EMPTY_PLAYER_STATS);
      if (!progress?.exists) transaction.set(progressRef, EMPTY_CAMPAIGN_PROGRESS);
      if (!achievements?.exists) {
        const empty: PlayerAchievements<Timestamp> = { unlocked: {} };
        transaction.set(achievementsRef, empty);
      }

      return {
        displayName: displayName.data,
        progress: {
          ...EMPTY_CAMPAIGN_PROGRESS,
          ...(progress?.data() as Partial<CampaignProgress> | undefined),
        },
        blocked: (blocks?.get('uids') as string[] | undefined) ?? [],
      };
    });
  }
}
