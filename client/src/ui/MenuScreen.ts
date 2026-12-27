import type { Timestamp } from 'firebase/firestore';
import {
  ACHIEVEMENT_IDS,
  ACHIEVEMENTS,
  GAME_TAGLINE,
  GAME_TITLE,
  NIGHTS,
  ROOM_CODE_LENGTH,
  TOTAL_NIGHTS,
  type MatchHistoryDocument,
} from '@brownout/shared';
import type { PlayerRecord } from '../firebase/PlayerDataService';
import { describeJoinError, type JoinRequest } from '../multiplayer/NetworkClient';
import { button, el, field, runAction, titleBlock } from './dom';
import { legalLinks } from './legal';

export interface MenuOptions {
  displayName: string;
  record: PlayerRecord;
  notice?: string | undefined;
  /** The room the player left while the match went on, already filled in. */
  lastRoom?: string | undefined;
  join: (request: JoinRequest) => Promise<void>;
  editName: () => void;
  logout: () => void;
  deleteAccount: () => void;
}

export interface MenuScreen {
  readonly root: HTMLElement;
  /** These update parts of the page, so a room code being typed is not lost. */
  setRecord: (record: PlayerRecord) => void;
  setMatches: (matches: readonly MatchHistoryDocument<Timestamp>[]) => void;
}

const OUTCOME_LABELS = {
  victory: 'Survived',
  defeat: 'Overrun',
  abandoned: 'Left early',
} as const;

/** Longer than a normal join, so only a server that is still starting shows the message. */
const SLOW_JOIN_MS = 5000;

export function createMenuScreen(options: MenuOptions): MenuScreen {
  const status = el('p', {
    class: 'form-error',
    text: options.notice ?? '',
    attributes: { role: 'alert' },
  });

  const waiting = el('p', { class: 'muted', attributes: { role: 'status' } });

  const night = el('select', { attributes: { 'aria-label': 'Starting night' } });
  const startNight = (): number => Number(night.value);
  const totals = el('dl', { class: 'stats' });
  const nights = el('ol', { class: 'nights' });
  const achievements = el('ul', { class: 'achievements' });
  const matches = el('div');

  const join = (request: () => JoinRequest): void => {
    const slow = setTimeout(() => {
      waiting.textContent = 'The game server is waking up. This can take about a minute.';
    }, SLOW_JOIN_MS);
    void runAction(controls, status, () => options.join(request()), describeJoinError).finally(
      () => {
        clearTimeout(slow);
        waiting.textContent = '';
      },
    );
  };
  const quick = button(
    'Quick play',
    () => join(() => ({ mode: 'quick', startNight: startNight() })),
    'primary',
  );
  const host = button('Create room', () =>
    join(() => ({ mode: 'private', startNight: startNight() })),
  );

  const code = field('Room code', {
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    minlength: String(ROOM_CODE_LENGTH),
    maxlength: String(ROOM_CODE_LENGTH),
  });
  code.input.classList.add('code-input');
  code.input.value = options.lastRoom ?? '';
  const joinCode = el('button', { text: 'Join room', attributes: { type: 'submit' } });
  const codeForm = el('form', { class: 'inline-form' }, [code.root, joinCode]);
  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    join(() => ({ mode: 'code', code: code.input.value }));
  });
  const controls = [night, quick, host, code.input, joinCode];

  const setRecord = ({ stats, progress, achievements: held }: PlayerRecord): void => {
    const selected = night.value;
    const unlocked = Math.min(TOTAL_NIGHTS, progress.highestNightSurvived + 1);
    night.replaceChildren(
      ...NIGHTS.slice(0, unlocked).map((entry) =>
        el('option', {
          text: `Night ${entry.night}: ${entry.name}`,
          attributes: { value: String(entry.night) },
        }),
      ),
    );
    // Nights are only ever unlocked, so an earlier choice is still available.
    if (selected) night.value = selected;

    nights.replaceChildren(
      ...NIGHTS.map((entry) => {
        const done = progress.completedNights.includes(entry.night);
        return el('li', {
          class: done ? 'done' : '',
          text: String(entry.night),
          attributes: { title: `${entry.name}: ${done ? 'survived' : 'not survived yet'}` },
        });
      }),
    );

    const rows: [string, number][] = [
      ['Nights survived', stats.nightsSurvived],
      ['Dead put down', stats.zombiesKilled],
      ['Teammates revived', stats.revives],
      ['Fuel delivered', stats.fuelDelivered],
      ['Campaigns finished', progress.campaignsCompleted],
    ];
    totals.replaceChildren(
      ...rows.flatMap(([label, value]) => [
        el('dt', { text: label }),
        el('dd', { text: value.toLocaleString() }),
      ]),
    );
    achievements.replaceChildren(
      ...ACHIEVEMENT_IDS.map((id) =>
        el('li', { class: held.includes(id) ? 'unlocked' : 'locked' }, [
          el('strong', { text: ACHIEVEMENTS[id].name }),
          el('span', { text: ACHIEVEMENTS[id].description }),
        ]),
      ),
    );
  };

  const setMatches = (entries: readonly MatchHistoryDocument<Timestamp>[]): void => {
    matches.replaceChildren(
      entries.length === 0
        ? el('p', { class: 'muted', text: 'Matches you finish appear here.' })
        : el(
            'ul',
            { class: 'matches' },
            entries.map(({ outcome, finalNight, players }) =>
              el('li', {}, [
                el('strong', { text: OUTCOME_LABELS[outcome] }),
                el('span', {
                  text: `Night ${finalNight}, ${players.length} ${players.length === 1 ? 'player' : 'players'}`,
                }),
              ]),
            ),
          ),
    );
  };

  setRecord(options.record);
  setMatches([]);

  const root = el('main', { class: 'screen menu' }, [
    titleBlock(GAME_TITLE, GAME_TAGLINE),
    el('div', { class: 'menu-grid' }, [
      el('section', { class: 'panel' }, [
        el('h2', { text: 'Play' }),
        el('label', { class: 'field' }, [el('span', { text: 'Starting night' }), night]),
        quick,
        host,
        codeForm,
        waiting,
        status,
      ]),
      el('section', { class: 'panel' }, [
        el('h2', { text: options.displayName }),
        nights,
        totals,
        el('div', { class: 'row' }, [
          button('Change name', options.editName),
          button('Log out', options.logout),
        ]),
        button('Delete account', options.deleteAccount, 'link'),
      ]),
      el('section', { class: 'panel' }, [el('h2', { text: 'Achievements' }), achievements]),
      el('section', { class: 'panel' }, [el('h2', { text: 'Recent matches' }), matches]),
    ]),
    legalLinks(),
  ]);
  return { root, setRecord, setMatches };
}
