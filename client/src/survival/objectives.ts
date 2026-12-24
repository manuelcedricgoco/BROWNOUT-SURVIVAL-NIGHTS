import { BARRICADE_IDS, openingAt, safehouseOpening, type SurvivalState } from '@brownout/shared';

export interface Objective {
  readonly text: string;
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
  return `Dusk in ${Math.ceil(phaseRemaining)} seconds. Head back.`;
}

/** What the team should do now. Shared by everyone, because it only reads shared state. */
export function currentObjectives(state: SurvivalState): Objective[] {
  const { phase } = state;
  if (phase === 'lobby' || phase === 'ended') return [];
  if (phase === 'dawn') return [{ text: 'You made it. Catch your breath.', done: true }];

  const boarded = BARRICADE_IDS.filter((side) => {
    return openingAt(state.openings, safehouseOpening(state.town, side)).boards > 0;
  }).length;
  const objectives: Objective[] = [
    {
      text: `Repair the generator with scrap ${state.scrapDelivered}/${state.scrapRequired}`,
      done: state.scrapDelivered >= state.scrapRequired,
    },
    {
      text: `Fill it with fuel ${state.fuelDelivered}/${state.fuelRequired}`,
      done: state.fuelDelivered >= state.fuelRequired,
    },
    {
      text: `Board up the safehouse ${boarded}/${BARRICADE_IDS.length}`,
      done: boarded === BARRICADE_IDS.length,
    },
  ];
  if (phase === 'night') objectives.push({ text: 'Survive until sunrise', done: false });
  return objectives;
}
