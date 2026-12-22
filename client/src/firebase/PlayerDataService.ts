import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import {
  COLLECTIONS,
  EMPTY_CAMPAIGN_PROGRESS,
  EMPTY_PLAYER_STATS,
  type AchievementId,
  type CampaignProgress,
  type MatchHistoryDocument,
  type PlayerAchievements,
  type PlayerStats,
  type UserProfile,
} from '@brownout/shared';

const RECENT_MATCHES = 5;

export interface PlayerRecord {
  readonly stats: PlayerStats;
  readonly progress: CampaignProgress;
  readonly achievements: readonly AchievementId[];
}

/** Reads the signed-in player's documents. Only the profile is writable from the client. */
export class PlayerDataService {
  constructor(private readonly firestore: Firestore) {}

  async getProfile(uid: string): Promise<UserProfile<Timestamp> | null> {
    const snapshot = await getDoc(doc(this.firestore, COLLECTIONS.users, uid));
    return snapshot.exists() ? (snapshot.data() as UserProfile<Timestamp>) : null;
  }

  async createProfile(uid: string, displayName: string): Promise<void> {
    await setDoc(doc(this.firestore, COLLECTIONS.users, uid), {
      displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  async updateDisplayName(uid: string, displayName: string): Promise<void> {
    await updateDoc(doc(this.firestore, COLLECTIONS.users, uid), {
      displayName,
      updatedAt: serverTimestamp(),
    });
  }

  /**
   * Follows the player's record until the returned function is called. The server saves a match
   * after it ends, sometimes seconds after the player is back in the menu, so reading only once
   * would show old numbers. Missing documents mean a player who has not joined a match yet.
   */
  watchRecord(
    uid: string,
    onChange: (record: PlayerRecord) => void,
    onError: (error: unknown) => void,
  ): () => void {
    let stats: PlayerStats | null = null;
    let progress: CampaignProgress | null = null;
    let achievements: AchievementId[] | null = null;
    const publish = (): void => {
      if (stats && progress && achievements) onChange({ stats, progress, achievements });
    };
    const stops = [
      onSnapshot(
        doc(this.firestore, COLLECTIONS.playerStats, uid),
        (snapshot) => {
          const data = snapshot.data() as Partial<PlayerStats> | undefined;
          stats = { ...EMPTY_PLAYER_STATS, ...data };
          publish();
        },
        onError,
      ),
      onSnapshot(
        doc(this.firestore, COLLECTIONS.campaignProgress, uid),
        (snapshot) => {
          const data = snapshot.data() as Partial<CampaignProgress> | undefined;
          progress = { ...EMPTY_CAMPAIGN_PROGRESS, ...data };
          publish();
        },
        onError,
      ),
      onSnapshot(
        doc(this.firestore, COLLECTIONS.achievements, uid),
        (snapshot) => {
          const data = snapshot.data() as PlayerAchievements<Timestamp> | undefined;
          achievements = Object.keys(data?.unlocked ?? {}) as AchievementId[];
          publish();
        },
        onError,
      ),
    ];
    return () => stops.forEach((stop) => stop());
  }

  /** Follows the player's latest matches, newest first. */
  watchRecentMatches(
    uid: string,
    onChange: (matches: MatchHistoryDocument<Timestamp>[]) => void,
    onError: (error: unknown) => void,
  ): () => void {
    return onSnapshot(
      query(
        collection(this.firestore, COLLECTIONS.matchHistory),
        where('participantUids', 'array-contains', uid),
        orderBy('endedAt', 'desc'),
        limit(RECENT_MATCHES),
      ),
      (snapshot) =>
        onChange(snapshot.docs.map((entry) => entry.data() as MatchHistoryDocument<Timestamp>)),
      onError,
    );
  }
}
