import type { ServerMessage, ServerMessagePayloads } from '@brownout/shared';
import { button, el } from './dom';

export type MatchSummary = ServerMessagePayloads[typeof ServerMessage.MatchEnded];

export function createResultsScreen(summary: MatchSummary, onClose: () => void): HTMLElement {
  const won = summary.outcome === 'victory';
  const columns = ['Survivor', 'Nights', 'Kills', 'Revives', 'Fuel', 'Downed'];
  return el('main', { class: 'screen' }, [
    el('section', { class: 'panel wide' }, [
      el('h2', {
        text: won ? 'The lights are back on.' : `Overrun on night ${summary.finalNight}.`,
      }),
      el('div', { class: 'table-scroll' }, [
        el('table', {}, [
          el('thead', {}, [
            el(
              'tr',
              {},
              columns.map((text) => el('th', { text, attributes: { scope: 'col' } })),
            ),
          ]),
          el(
            'tbody',
            {},
            summary.players.map((player) =>
              el('tr', {}, [
                el('td', { text: player.displayName }),
                ...[
                  player.nightsSurvived,
                  player.zombiesKilled,
                  player.revives,
                  player.fuelDelivered,
                  player.timesDowned,
                ].map((value) => el('td', { text: String(value) })),
              ]),
            ),
          ),
        ]),
      ]),
      button('Back to menu', onClose, 'primary'),
    ]),
  ]);
}
