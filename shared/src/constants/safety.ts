/** What a player can report another one for. The words for each are up to the client. */
export const REPORT_REASONS = ['voice', 'name', 'behaviour', 'cheating'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Stands in the match history where a player was who has deleted their account. */
export const DELETED_PLAYER_NAME = 'Deleted player';
