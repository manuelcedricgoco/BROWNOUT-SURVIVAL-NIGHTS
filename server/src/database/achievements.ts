import {
  TOTAL_NIGHTS,
  type AchievementId,
  type CampaignProgress,
  type PlayerStats,
} from '@brownout/shared';

type Rule = (stats: PlayerStats, progress: CampaignProgress) => boolean;

const RULES: Readonly<Record<AchievementId, Rule>> = {
  first_light: (stats) => stats.nightsSurvived >= 1,
  seven_nights: (_stats, progress) => progress.highestNightSurvived >= TOTAL_NIGHTS,
  keeper_of_the_light: (stats) => stats.fuelDelivered >= 25,
  bayanihan: (stats) => stats.revives >= 10,
  undertaker: (stats) => stats.zombiesKilled >= 500,
};

/** Achievements earned by these totals that the player does not hold yet. */
export function findNewAchievements(
  stats: PlayerStats,
  progress: CampaignProgress,
  held: ReadonlySet<string>,
): AchievementId[] {
  return (Object.keys(RULES) as AchievementId[]).filter(
    (id) => !held.has(id) && RULES[id](stats, progress),
  );
}
