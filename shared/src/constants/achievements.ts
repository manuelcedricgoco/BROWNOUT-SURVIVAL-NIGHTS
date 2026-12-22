export const ACHIEVEMENT_IDS = [
  'first_light',
  'seven_nights',
  'keeper_of_the_light',
  'bayanihan',
  'undertaker',
] as const;
export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

export interface AchievementDefinition {
  readonly name: string;
  readonly description: string;
}

export const ACHIEVEMENTS: Readonly<Record<AchievementId, AchievementDefinition>> = {
  first_light: { name: 'First Light', description: 'Survive a night.' },
  seven_nights: { name: 'Seven Nights', description: 'Survive the seventh night.' },
  keeper_of_the_light: {
    name: 'Keeper of the Light',
    description: 'Deliver 25 fuel cans to the generator.',
  },
  bayanihan: { name: 'Bayanihan', description: 'Revive teammates 10 times.' },
  undertaker: { name: 'Undertaker', description: 'Put down 500 of the dead.' },
};
