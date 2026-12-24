import { BARRICADE_IDS, openingAt, safehouseOpening, type SurvivalState } from '@brownout/shared';

export interface Objective {
  readonly icon: 'repair' | 'fuel' | 'boards';
  /** For the map, where there is room for words. */
  readonly text: string;
  readonly count: string;
  readonly done: boolean;
}

/** Long enough to come back from the next town, for whoever leaves at once. */
const DUSK_WARNING_SECONDS = 75;

/** What to tell everyone shortly before dusk, or null while there is time. */
export function duskWarning({
  phase,
  phaseRemaining,
}: Pick<SurvivalState, 'phase' | 'phaseRemaining'>): string | null {
  if (phase !== 'day' || phaseRemaining <= 0 || phaseRemaining > DUSK_WARNING_SECONDS) return null;
  return `Dusk in ${Math.ceil(phaseRemaining)} s. Head back.`;
}

/** What the team should do now. Shared by everyone, because it only reads shared state. */
export function currentObjectives(state: SurvivalState): Objective[] {
  const { phase } = state;
  if (phase === 'lobby' || phase === 'dawn' || phase === 'ended') return [];

  const boarded = BARRICADE_IDS.filter((side) => {
    return openingAt(state.openings, safehouseOpening(state.town, side)).boards > 0;
  }).length;
  return [
    {
      icon: 'repair',
      text: 'Repair the generator with scrap',
      count: `${state.scrapDelivered}/${state.scrapRequired}`,
      done: state.scrapDelivered >= state.scrapRequired,
    },
    {
      icon: 'fuel',
      text: 'Fill it with fuel',
      count: `${state.fuelDelivered}/${state.fuelRequired}`,
      done: state.fuelDelivered >= state.fuelRequired,
    },
    {
      icon: 'boards',
      text: 'Board up the safehouse',
      count: `${boarded}/${BARRICADE_IDS.length}`,
      done: boarded === BARRICADE_IDS.length,
    },
  ];
}
