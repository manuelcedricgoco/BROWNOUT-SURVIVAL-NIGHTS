import { FieldValue, type Firestore, type Timestamp } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  DELETED_PLAYER_NAME,
  EMPTY_CAMPAIGN_PROGRESS,
  EMPTY_PLAYER_STATS,
  type CampaignProgress,
  type MatchHistoryDocument,
  type MatchPlayerResult,
  type MatchResult,
  type PlayerAchievements,
  type PlayerStats,
} from '@brownout/shared';
import { findNewAchievements } from './achievements.js';
import { validateMatchResult } from './validateMatchResult.js';

export class MatchRepository {
  constructor(private readonly firestore: Firestore) {}

  /**
   * Saves a finished match and every participant's totals in one transaction. Saving the same
   * match again does nothing, so callers can retry safely. Whoever deleted their account since then is only
   * counted, not named.
   */
  async save(result: MatchResult): Promise<void> {
    const problems = validateMatchResult(result);
    if (problems.length > 0) {
      throw new InvalidMatchResultError(result.matchId, problems);
    }

    const db = this.firestore;
    const matchRef = db.collection(COLLECTIONS.matchHistory).doc(result.matchId);

    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(matchRef);
      if (existing.exists) return;

      const loaded = await Promise.all(
        result.players.map(async (player) => {
          const refs = {
            user: db.collection(COLLECTIONS.users).doc(player.uid),
            stats: db.collection(COLLECTIONS.playerStats).doc(player.uid),
            progress: db.collection(COLLECTIONS.campaignProgress).doc(player.uid),
            achievements: db.collection(COLLECTIONS.achievements).doc(player.uid),
          };
          const [user, stats, progress, achievements] = await transaction.getAll(
            refs.user,
            refs.stats,
            refs.progress,
            refs.achievements,
          );
          return {
            player,
            refs,
            deleted: user?.exists !== true,
            stats: {
              ...EMPTY_PLAYER_STATS,
              ...(stats?.data() as Partial<PlayerStats> | undefined),
            },
            progress: {
              ...EMPTY_CAMPAIGN_PROGRESS,
              ...(progress?.data() as Partial<CampaignProgress> | undefined),
            },
            held: new Set(
              Object.keys(
                (achievements?.data() as PlayerAchievements<Timestamp> | undefined)?.unlocked ?? {},
              ),
            ),
          };
        }),
      );

      for (const { player, refs, deleted, stats, progress, held } of loaded) {
        if (deleted) continue;
        const nextStats = addToStats(stats, player, result.outcome === 'victory');
        const nextProgress = addToProgress(progress, player, result);
        transaction.set(refs.stats, nextStats);
        transaction.set(refs.progress, nextProgress);

        const earned = findNewAchievements(nextStats, nextProgress, held);
        if (earned.length > 0) {
          const unlocked = Object.fromEntries(
            earned.map((id) => [id, FieldValue.serverTimestamp()]),
          );
          transaction.set(refs.achievements, { unlocked }, { merge: true });
        }
      }

      const { matchId: _matchId, ...rest } = result;
      const document: MatchHistoryDocument<FieldValue> = {
        ...rest,
        players: loaded.map(({ player, deleted }) =>
          deleted ? { ...player, uid: '', displayName: DELETED_PLAYER_NAME } : player,
        ),
        participantUids: loaded.filter(({ deleted }) => !deleted).map(({ player }) => player.uid),
        endedAt: FieldValue.serverTimestamp(),
      };
      transaction.set(matchRef, document);
    });
  }
}

export class InvalidMatchResultError extends Error {
  constructor(matchId: string, problems: readonly string[]) {
    super(`Match ${matchId} was rejected: ${problems.join('; ')}`);
    this.name = 'InvalidMatchResultError';
  }
}

function addToStats(stats: PlayerStats, player: MatchPlayerResult, won: boolean): PlayerStats {
  return {
    matchesPlayed: stats.matchesPlayed + 1,
    victories: stats.victories + (won ? 1 : 0),
    nightsSurvived: stats.nightsSurvived + player.nightsSurvived,
    zombiesKilled: stats.zombiesKilled + player.zombiesKilled,
    timesDowned: stats.timesDowned + player.timesDowned,
    deaths: stats.deaths + player.deaths,
    revives: stats.revives + player.revives,
    fuelDelivered: stats.fuelDelivered + player.fuelDelivered,
    secondsPlayed: stats.secondsPlayed + player.secondsPlayed,
  };
}

function addToProgress(
  progress: CampaignProgress,
  player: MatchPlayerResult,
  result: MatchResult,
): CampaignProgress {
  // A campaign counts only for players who were there from the first night to the last.
  const wholeCampaign =
    result.outcome === 'victory' &&
    result.startNight === 1 &&
    player.nightsSurvived === result.finalNight;
  const completed = new Set([...progress.completedNights, ...player.completedNights]);
  return {
    completedNights: [...completed].sort((a, b) => a - b),
    highestNightSurvived: Math.max(progress.highestNightSurvived, player.highestNightSurvived),
    campaignsCompleted: progress.campaignsCompleted + (wholeCampaign ? 1 : 0),
  };
}
