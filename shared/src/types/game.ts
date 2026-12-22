export const GAME_PHASES = ['lobby', 'day', 'dusk', 'night', 'dawn', 'ended'] as const;
export type GamePhase = (typeof GAME_PHASES)[number];

export const MATCH_OUTCOMES = ['victory', 'defeat', 'abandoned'] as const;
export type MatchOutcome = (typeof MATCH_OUTCOMES)[number];

export const PLAYER_STATUSES = ['alive', 'downed', 'dead'] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

/**
 * What a zombie is doing.
 *
 * idle, patrol: unaware, near its home.
 * investigate: walking to a noise.
 * detect: has just seen a player and is about to give chase.
 * chase, attack: hunting a player, or breaking a barricade in the way.
 * search: lost the player and is looking around where it last saw them.
 * return: walking back home.
 * dead: falling down; removed shortly after.
 */
export const ZOMBIE_MODES = [
  'idle',
  'patrol',
  'investigate',
  'detect',
  'chase',
  'attack',
  'search',
  'return',
  'dead',
] as const;
export type ZombieMode = (typeof ZOMBIE_MODES)[number];
