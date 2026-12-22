import type { AchievementId } from '../constants/achievements.js';
import type { MatchOutcome } from './game.js';

/**
 * Firestore document shapes. The timestamp type is generic because the client SDK and the Admin
 * SDK have separate Timestamp classes, and `shared` depends on neither.
 */

/** users/{uid}: created by the owner; only displayName can change afterwards. */
export interface UserProfile<TTimestamp> {
  displayName: string;
  createdAt: TTimestamp;
  updatedAt: TTimestamp;
}

/** playerStats/{uid}: server-written lifetime totals. */
export interface PlayerStats {
  matchesPlayed: number;
  victories: number;
  nightsSurvived: number;
  zombiesKilled: number;
  timesDowned: number;
  deaths: number;
  revives: number;
  fuelDelivered: number;
  secondsPlayed: number;
}

/** campaignProgress/{uid}: server-written. */
export interface CampaignProgress {
  /** Nights survived at least once, in order and without repeats. */
  completedNights: number[];
  highestNightSurvived: number;
  campaignsCompleted: number;
}

/** achievements/{uid}: server-written map of achievement to unlock time. */
export interface PlayerAchievements<TTimestamp> {
  unlocked: Partial<Record<AchievementId, TTimestamp>>;
}

/** One player's part in a match. */
export interface MatchPlayerResult {
  uid: string;
  displayName: string;
  completedNights: number[];
  nightsSurvived: number;
  highestNightSurvived: number;
  zombiesKilled: number;
  timesDowned: number;
  deaths: number;
  revives: number;
  fuelDelivered: number;
  secondsPlayed: number;
}

/** The result of a match, produced by the server simulation and never by a client. */
export interface MatchResult {
  matchId: string;
  outcome: MatchOutcome;
  startNight: number;
  /** The night in progress when the match ended. */
  finalNight: number;
  nightsCompleted: number;
  durationSeconds: number;
  zombiesSpawned: number;
  players: MatchPlayerResult[];
}

/** matchHistory/{matchId}: server-written, readable by its participants. */
export interface MatchHistoryDocument<TTimestamp> extends Omit<MatchResult, 'matchId'> {
  /** Duplicates players[].uid so security rules and queries can check membership. */
  participantUids: string[];
  endedAt: TTimestamp;
}

export const EMPTY_PLAYER_STATS: Readonly<PlayerStats> = {
  matchesPlayed: 0,
  victories: 0,
  nightsSurvived: 0,
  zombiesKilled: 0,
  timesDowned: 0,
  deaths: 0,
  revives: 0,
  fuelDelivered: 0,
  secondsPlayed: 0,
};

export const EMPTY_CAMPAIGN_PROGRESS: Readonly<CampaignProgress> = {
  completedNights: [],
  highestNightSurvived: 0,
  campaignsCompleted: 0,
};
