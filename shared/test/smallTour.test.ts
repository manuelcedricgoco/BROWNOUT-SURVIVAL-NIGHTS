import { expect, it } from 'vitest';
import {
  BLOCK_IDS,
  HEARTS,
  OUTSIDE_IDS,
  PLACES,
  START_TOWN_IDS,
  type Rectangle,
} from '../src/index';
import { tour } from './driver';

/** In two files, so both run at the same time. */
it.each(['tricycle', 'motorcycle'] as const)(
  'a %s can follow the roads to every town and place of the island',
  (kind) => {
    const goals = new Map<string, Rectangle>([
      ...START_TOWN_IDS.map((id) => [id, HEARTS[id].safehouse] as const),
      ...[...OUTSIDE_IDS, ...BLOCK_IDS].map((id) => [id, PLACES[id]] as const),
    ]);
    expect(tour(kind, goals)).toEqual([]);
  },
  60_000,
);
