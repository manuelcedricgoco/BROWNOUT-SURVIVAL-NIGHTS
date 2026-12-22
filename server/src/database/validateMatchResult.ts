import { getNight, MAX_PLAYERS_PER_ROOM, TOTAL_NIGHTS, type MatchResult } from '@brownout/shared';

/**
 * A last check before anything becomes permanent. The simulation already produces these numbers,
 * so a failure here means a bug or an exploit, and the result must not be saved.
 * Returns a list of problems; empty means valid.
 */
export function validateMatchResult(result: MatchResult): string[] {
  const problems: string[] = [];
  const check = (valid: boolean, problem: string): void => {
    if (!valid) problems.push(problem);
  };
  const isCount = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
  const isNight = (value: number): boolean =>
    Number.isInteger(value) && value >= 1 && value <= TOTAL_NIGHTS;

  check(/^[A-Za-z0-9_-]{1,128}$/.test(result.matchId), 'matchId is malformed');
  check(isCount(result.zombiesSpawned), 'zombiesSpawned is not a count');
  check(isCount(result.durationSeconds), 'durationSeconds is not a count');
  if (!isNight(result.startNight) || !isNight(result.finalNight)) {
    return [...problems, 'night is out of range'];
  }
  check(result.finalNight >= result.startNight, 'finalNight is before startNight');

  // The final night counts as completed only if the match ended after its sunrise.
  const completedNights = result.nightsCompleted;
  const earlierNights = result.finalNight - result.startNight;
  if (completedNights !== earlierNights && completedNights !== earlierNights + 1) {
    return [...problems, 'nightsCompleted does not match the nights played'];
  }
  if (result.outcome === 'victory') {
    check(
      result.finalNight === TOTAL_NIGHTS && completedNights === earlierNights + 1,
      'victory without finishing the last night',
    );
  }
  let minimumDuration = 0;
  for (let offset = 0; offset < completedNights; offset += 1) {
    minimumDuration += getNight(result.startNight + offset).durationSeconds;
  }
  check(result.durationSeconds >= minimumDuration, 'match is shorter than the nights survived');

  // Players can leave and be replaced, so more than eight may have taken part, but not without end.
  check(
    result.players.length >= 1 && result.players.length <= MAX_PLAYERS_PER_ROOM * 4,
    'player count is out of range',
  );
  check(
    new Set(result.players.map((player) => player.uid)).size === result.players.length,
    'uid is repeated',
  );

  let kills = 0;
  for (const player of result.players) {
    const counts = [
      player.nightsSurvived,
      player.highestNightSurvived,
      player.zombiesKilled,
      player.timesDowned,
      player.deaths,
      player.revives,
      player.fuelDelivered,
      player.secondsPlayed,
    ];
    const { completedNights: nights } = player;
    const lastNight = result.startNight + completedNights - 1;
    check(
      nights.every(
        (night, index) =>
          Number.isInteger(night) &&
          night >= result.startNight &&
          night <= lastNight &&
          night > (nights[index - 1] ?? 0),
      ),
      `${player.uid}: completed nights were not played`,
    );
    check(
      player.nightsSurvived === nights.length &&
        player.highestNightSurvived === (nights.at(-1) ?? 0),
      `${player.uid}: night totals do not match the completed nights`,
    );
    check(player.uid.length > 0, 'uid is empty');
    check(counts.every(isCount), `${player.uid}: a value is not a count`);
    check(player.secondsPlayed <= result.durationSeconds + 1, `${player.uid}: played too long`);
    kills += player.zombiesKilled;
  }
  check(kills <= result.zombiesSpawned, 'more kills than zombies');

  return problems;
}
