/** Firestore collection names. Keep in step with firebase/firestore.rules. */
export const COLLECTIONS = {
  users: 'users',
  playerStats: 'playerStats',
  campaignProgress: 'campaignProgress',
  achievements: 'achievements',
  matchHistory: 'matchHistory',
  /** Only the server reads and writes these two. */
  reports: 'reports',
  blocks: 'blocks',
} as const;
